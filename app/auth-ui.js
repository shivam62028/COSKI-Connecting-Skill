const signup = location.pathname.endsWith('/signup.html');
if (!signup) sessionStorage.removeItem('coski-signup');
const status = document.getElementById('authStatus');
const email = document.getElementById('authEmail');
const code = document.getElementById('authCode');
const emailForm = document.getElementById('emailForm');
const codeForm = document.getElementById('codeForm');
const sendButton = document.getElementById('sendCode');
const verifyButton = document.getElementById('verifyCode');
const params = new URLSearchParams(location.search);
if (signup) {
  const role = params.get('role');
  document.querySelector(`input[name="role"][value="${['learner','tutor','both'].includes(role)?role:'learner'}"]`).checked = true;
}
function message(text, bad = false) { status.textContent = text; status.classList.toggle('bad', bad); }
let resendTimer;
// The server allows one code a minute, so show the wait instead of an error.
function waitToResend() {
  const button = document.getElementById('resendCode');
  let left = 60;
  clearInterval(resendTimer);
  const tick = () => {
    button.disabled = left > 0;
    button.textContent = left > 0 ? `Send a new code in ${left} s` : 'Send a new code';
    if (left-- <= 0) clearInterval(resendTimer);
  };
  tick(); resendTimer = setInterval(tick, 1000);
}
function prepareSignup() {
  if (!signup) return true;
  const nameField = document.getElementById('joinName');
  if (!nameField.reportValidity()) return false;
  const name = nameField.value.trim();
  if (!name) { message('Enter your name first.'); nameField.focus(); return false; }
  const role = document.querySelector('input[name="role"]:checked').value;
  sessionStorage.setItem('coski-signup', JSON.stringify({name,role}));
  return true;
}
async function post(action, data) {
  const response = await fetch('/api/auth/'+action, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),credentials:'same-origin'});
  const result = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(result.error || 'Please try again.');
  return result;
}
async function requestCode() {
  if (!prepareSignup()) return;
  sendButton.disabled = true; message('Sending your code…');
  try {
    await post('request-otp',{email:email.value.trim()});
    document.getElementById('sentTo').textContent = email.value.trim();
    emailForm.hidden = true; codeForm.hidden = false; googleArea.hidden = true;
    code.value = ''; code.focus(); waitToResend();
    message('The code works for 10 minutes. Check your spam folder too.');
  } catch (error) { message(error.message, true); }
  finally { sendButton.disabled = false; }
}
const googleArea = document.getElementById('googleArea');
emailForm.addEventListener('submit', event => { event.preventDefault(); requestCode(); });
document.getElementById('resendCode').addEventListener('click', requestCode);
document.getElementById('changeEmail').addEventListener('click', () => {
  codeForm.hidden = true; emailForm.hidden = false; googleArea.hidden = inApp; message(''); email.focus();
});
codeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!prepareSignup()) return;
  verifyButton.disabled = true; message('Verifying…');
  try {
    await post('verify-otp',{email:email.value.trim(),code:code.value.trim()});
    location.replace('/portal.html');
  } catch (error) { message(error.message, true); verifyButton.disabled = false; }
});
const inApp = navigator.userAgent.includes('CoskiAndroid/');
async function startGoogle() {
  // Google blocks its sign-in inside app web views, so the Android app uses email codes.
  if(inApp){
    googleArea.hidden = true;
    document.querySelector('.brand').removeAttribute('href');
    window.CoskiApp?.chrome?.('#14263e','#ffffff',false);
    window.CoskiApp?.ready?.();
    return;
  }
  const response = await fetch('/api/auth/config',{cache:'no-store'});
  if (!response.ok) throw new Error('Sign-in setup is unavailable.');
  const config = await response.json();
  if (!config.otpEnabled) {
    sendButton.disabled = true;
    sendButton.textContent = 'Email codes available soon';
  }
  if (!config.googleClientId) {
    googleArea.hidden = true;
    return;
  }
  await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';script.async=true;script.defer=true;
    script.onload=resolve;script.onerror=()=>reject(new Error('Google sign-in could not load.'));
    document.head.appendChild(script);
  });
  google.accounts.id.initialize({client_id:config.googleClientId,callback:async result=>{
    if (!prepareSignup()) return;
    message('Signing in with Google…');
    try { await post('google',{credential:result.credential}); location.replace('/portal.html'); }
    catch (error) { message(error.message, true); }
  }});
  google.accounts.id.renderButton(document.getElementById('googleButton'),{theme:'outline',size:'large',text:'continue_with',shape:'rectangular',logo_alignment:'center',width:Math.min(350,document.getElementById('googleButton').clientWidth)});
}
startGoogle().catch(error=>message(error.message, true));
