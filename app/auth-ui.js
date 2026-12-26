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
function message(text) { status.textContent = text; }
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
  const feature = action === 'google' ? 'Google sign-in' : 'Email sign-in';
  return featureRequest(feature, '/api/auth/'+action, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),credentials:'same-origin'});
}
emailForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!prepareSignup()) return;
  sendButton.disabled = true; message('Sending your code…');
  try {
    await post('request-otp',{email:email.value.trim()});
    email.readOnly = true;
    codeForm.hidden = false;
    code.focus();
    message('Check your email for a six-digit code. It expires in 10 minutes.');
  } catch (error) { message(error.message); }
  finally { sendButton.disabled = sendButton.classList.contains('service-offline'); }
});
codeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!prepareSignup()) return;
  verifyButton.disabled = true; message('Verifying…');
  try {
    await post('verify-otp',{email:email.value.trim(),code:code.value.trim()});
    location.replace('/portal.html');
  } catch (error) { message(error.message); verifyButton.disabled = false; }
});
function googleUnavailable() {
  const button = document.getElementById('googleButton');
  if (!button) return;
  button.setAttribute('role', 'status');
  button.classList.add('service-offline');
  button.textContent = 'Google sign-in is temporarily unavailable.';
}
async function startGoogle() {
  if(navigator.userAgent.includes('CoskiAndroid/')){
    // Legacy app releases draw their own wordmark above the WebView.
    if (navigator.userAgent.includes('CoskiAndroid/1')) document.querySelector('.auth-header')?.remove();
    document.getElementById('googleButton').remove();
    document.querySelector('.auth-separator').remove();
    if(!signup){
      document.querySelector('.auth-card h2 + p').textContent='Enter your email to receive a one-time code.';
    }
  }
  const config = await featureRequest('Sign-in setup', '/api/auth/config', {cache:'no-store'});
  if (config.otpEnabled === false) {
    sendButton.disabled = true;
    sendButton.textContent = 'Email codes are temporarily unavailable';
    sendButton.classList.add('service-offline');
  }
  if (!document.getElementById('googleButton')) return;
  if (!config.googleClientId) return googleUnavailable();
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
    catch (error) { message(error.message); }
  }});
  google.accounts.id.renderButton(document.getElementById('googleButton'),{theme:'outline',size:'large',text:'continue_with',shape:'rectangular',width:Math.min(350,document.getElementById('googleButton').clientWidth)});
}
startGoogle().catch(googleUnavailable);
