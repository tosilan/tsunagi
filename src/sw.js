// オフラインで使えるようにするための仕組み（Cloudflare Pages 版だけで使う）
// - 画面の本体（index.html・app.js・app.css など）は入れた時に保存し、通信できる時は新しい版を取りに行く
// - フォントと背景切り抜きのデータは、一度使ったものを保存して次からは通信なしで使う
const V = '__VERSION__', SHELL = 'shell-' + V, KEEP = 'keep-v1', ASSETS = __SHELL__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('shell-') && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const keepable = (u) => /\/(fonts|mp|icons)\//.test(u.pathname); // 字幕の学習データは、アプリ自身が端末に保存するのでここでは持たない
async function fresh(req, key) { const c = await caches.open(SHELL); try { const r = await fetch(req, { cache: 'no-cache' }); if (r.ok) c.put(key || req, r.clone()); return r; } catch (e) { const hit = (await c.match(key || req, { ignoreSearch: true })) || (await caches.match(key || req, { ignoreSearch: true })); if (hit) return hit; throw e; } }
async function kept(req) { const c = await caches.open(KEEP), hit = await c.match(req); if (hit) return hit; const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
self.addEventListener('fetch', (e) => { const req = e.request; if (req.method !== 'GET') return; const u = new URL(req.url); if (u.origin !== location.origin) return;
  if (req.mode === 'navigate') return e.respondWith(fresh(req, './index.html'));
  if (keepable(u)) return e.respondWith(kept(req));
  if (/\/asr\/meta\.json$/.test(u.pathname) || ASSETS.some((a) => u.pathname.endsWith(a.replace(/^\.\//, '/')))) return e.respondWith(fresh(req));
});
self.addEventListener('message', (e) => { if (e.data === 'version') e.source?.postMessage({ version: V }); });
