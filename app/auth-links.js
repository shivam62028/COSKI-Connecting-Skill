document.addEventListener('click',async event=>{
  const link=event.target.closest?.('a[data-logout]');
  if(!link)return;
  event.preventDefault();
  try {
    const response = await fetch('/api/auth/logout', {method:'POST', credentials:'same-origin'});
    if (!response.ok) throw Error();
    location.replace('/');
  } catch {
    notify('Could not log out. Check your connection and try again.');
  }
});
