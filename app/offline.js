// No private pages, videos or API responses are stored on the device by this worker.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET' ||
      new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
    <html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Offline · COSKI</title>
    <style>
      body{background:#f5f7fb;color:#14263e;font:16px/1.5 system-ui;margin:0;padding:9vh 7vw}
      main{max-width:28rem;margin:auto}b{font-size:1.4rem}p{color:#50647a}
      button{background:#ff895f;color:#14263e;font:inherit;font-weight:700;border:0;border-radius:12px;padding:12px 22px}
    </style>
    <main><b>COSKI</b><h1>You’re offline</h1><p>Reconnect to the internet to watch videos and open your courses.</p>
    <button onclick="location.reload()">Try again</button></main></html>`, {
    status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}
  })));
});
