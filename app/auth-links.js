document.addEventListener('click',async event=>{
  const link=event.target.closest?.('a[data-logout]');
  if(!link)return;
  event.preventDefault();
  try {await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'});} catch {}
  // The app has no landing page, so it returns to sign-in.
  location.replace(/CoskiAndroid\//.test(navigator.userAgent)?'/signin.html':'/');
});
