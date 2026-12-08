document.addEventListener('click',async event=>{
  const link=event.target.closest?.('a[data-logout]');
  if(!link)return;
  event.preventDefault();
  try {await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'});} catch {}
  location.assign('/');
});
