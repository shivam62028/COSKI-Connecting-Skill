// Both the app and website start here. Keep the explicit landing page accessible.
if (location.pathname === '/' && !location.search && !location.hash) {
  const start = location.href;
  let interacting = false;
  const markActive = () => { interacting = true; };
  window.addEventListener('pointerdown', markActive, {once: true});
  window.addEventListener('keydown', markActive, {once: true});
  fetch('/api/auth/session', {cache: 'no-store'})
    .then(response => response.ok ? response.json() : null)
    .then(session => {
      if (session?.authenticated && !interacting && location.href === start) {
        location.replace('/portal.html');
      }
    })
    .catch(() => {}); // Visitors can still read the public page.
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/offline.js').catch(() => {});
}
