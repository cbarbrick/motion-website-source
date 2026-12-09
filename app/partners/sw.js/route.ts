// Service worker for the partner portal, served from /partners/sw.js so its scope is /partners/.
// Deliberately tiny: it never caches pages or API responses (they hold a partner's private
// numbers) — it only shows a branded "you're offline" screen when a page can't be reached.
export const dynamic = 'force-static'

const SW = `
const OFFLINE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title></head><body style="margin:0;background:#06080e;color:#fff;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px"><div><h1 style="font-size:22px;margin:0 0 10px">You are offline</h1><p style="color:#93a1b2;margin:0 0 20px">Reconnect to see your latest numbers.</p><a href="/partners" style="color:#00befe">Try again</a></div></body></html>';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
`

export function GET() {
  return new Response(SW, {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' },
  })
}
