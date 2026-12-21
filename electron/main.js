// デスクトップ版の本体
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, session, powerSaveBlocker, Menu, utilityProcess } = require('electron');
const fs = require('node:fs'), fsp = fs.promises, path = require('node:path'), { Readable } = require('node:stream');
const ROOT = path.join(__dirname, '..', 'dist', 'desktop'), DEV = !app.isPackaged;
// データの置き場所を名前で固定する。アプリ名や版が変わっても、以前のプロジェクトをそのまま読む
app.setPath('userData', process.env.TSUNAGI_DATA || path.join(app.getPath('appData'), 'つなぎ'));
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'tsapp', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }, { scheme: 'tsmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
let win, openQueue = null, blocker = 0;

// ---- 読み込みを許可したファイルだけを画面側へ渡す
const listFile = () => path.join(app.getPath('userData'), 'files.json'); let allowed = new Set(); const saveList = () => fsp.writeFile(listFile(), JSON.stringify([...allowed].slice(-5000))).catch(() => {});
const allow = (p) => { p = path.resolve(p); if (!allowed.has(p)) { allowed.add(p); saveList(); } return p; }; const writable = new Set(), handles = new Map(); let hid = 0;
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', wasm: 'application/wasm', woff2: 'font/woff2', json: 'application/json' };
const mime = (p) => MIME[path.extname(p).slice(1).toLowerCase()] || 'application/octet-stream';
async function serve(file, req, extra = {}) {
  let st; try { st = await fsp.stat(file); if (!st.isFile()) throw 0; } catch { return new Response('not found', { status: 404, headers: extra }); } const h = { 'Content-Type': mime(file), 'Accept-Ranges': 'bytes', ...extra }, r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''); let a = 0, b = st.size - 1, status = 200;
  if (r && (r[1] || r[2])) { if (r[1]) { a = +r[1]; if (r[2]) b = Math.min(b, +r[2]); } else a = Math.max(0, st.size - +r[2]); if (a > b || a >= st.size) return new Response(null, { status: 416, headers: { ...h, 'Content-Range': `bytes */${st.size}` } }); status = 206; h['Content-Range'] = `bytes ${a}-${b}/${st.size}`; }
  h['Content-Length'] = String(Math.max(0, b - a + 1)); if (req.method === 'HEAD' || st.size === 0) return new Response(null, { status, headers: h }); const s = fs.createReadStream(file, { start: a, end: b, highWaterMark: 1 << 20 }); s.on('error', () => {}); return new Response(Readable.toWeb(s), { status, headers: h });
}
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: tsmedia:; media-src 'self' data: blob: tsmedia:; connect-src 'self' data: blob: tsmedia:; font-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-src 'none'";

/** 閉じる前・更新を入れる前に、編集中の内容を保存し終えるまで待つ（最大5秒） */
let fn = 0, quitting = false; app.on('before-quit', () => { quitting = true; }); const waits = new Map(); ipcMain.on('flushed', (_, id) => { waits.get(id)?.(); waits.delete(id); });
const flush = () => new Promise((r) => { if (!win || win.isDestroyed() || win.webContents.isCrashed()) return r(); const id = ++fn; waits.set(id, r); win.webContents.send('flush', id); setTimeout(() => { waits.delete(id); r(); }, 5000); });
function create() {
  let b = {}; const bf = path.join(app.getPath('userData'), 'window.json'); try { b = JSON.parse(fs.readFileSync(bf, 'utf8')); } catch {}
  win = new BrowserWindow({ width: b.width || 1440, height: b.height || 900, x: b.x, y: b.y, minWidth: 360, minHeight: 480, show: false, backgroundColor: '#1c1d1f', title: 'つなぎ', icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false } });
  if (b.max) win.maximize(); win.once('ready-to-show', () => win.show()); let done = false; win.on('close', (e) => { try { fs.writeFileSync(bf, JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch {} if (done) return; e.preventDefault(); flush().finally(() => { done = true; if (quitting) app.quit(); else win.close(); }); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('tsapp://app/')) e.preventDefault(); });
  win.webContents.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit') { dialog.showMessageBoxSync(win, { type: 'warning', message: '画面が止まったため、読み込み直します。', detail: '編集内容は自動保存されています。' }); win.reload(); } });
  win.loadURL('tsapp://app/index.html' + (process.env.TSUNAGI_DEBUG ? '#debug' : ''));
}
const fromArgs = (a) => a.find((x) => /\.tsunagi$/i.test(x) && fs.existsSync(x)); const openFile = (p) => { if (!p) return; allow(p); if (win && !win.webContents.isLoading()) win.webContents.send('open-file', p); else openQueue = p; };
app.on('second-instance', (_, a) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } openFile(fromArgs(a)); }); app.on('open-file', (e, p) => { e.preventDefault(); openFile(p); });

app.whenReady().then(async () => {
  try { allowed = new Set(JSON.parse(await fsp.readFile(listFile(), 'utf8'))); } catch {}
  protocol.handle('tsapp', (req) => { const u = new URL(req.url), f = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname))); if (u.host !== 'app' || !f.startsWith(ROOT + path.sep)) return new Response('', { status: 403 }); return serve(f, req, { 'Content-Security-Policy': CSP, 'Cache-Control': 'no-cache' }); });
  protocol.handle('tsmedia', (req) => { const f = path.resolve(Buffer.from(new URL(req.url).pathname.slice(1), 'base64url').toString('utf8')), c = { 'Access-Control-Allow-Origin': 'tsapp://app', 'Access-Control-Allow-Headers': 'range', 'Access-Control-Expose-Headers': 'content-range,content-length,accept-ranges' }; if (req.method === 'OPTIONS') return new Response(null, { headers: c }); return allowed.has(f) ? serve(f, req, c) : new Response('', { status: 403, headers: c }); });
  const okp = ['media', 'local-fonts', 'fullscreen', 'clipboard-sanitized-write', 'persistent-storage']; session.defaultSession.setPermissionRequestHandler((wc, p, cb, d) => cb(okp.includes(p) && (p !== 'media' || !(d.mediaTypes || []).includes('video')))); session.defaultSession.setPermissionCheckHandler((wc, p) => okp.includes(p));
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null); if (process.platform !== 'darwin') openQueue = fromArgs(process.argv); if (openQueue) allow(openQueue); create(); app.on('activate', () => BrowserWindow.getAllWindows().length || create());
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ---- 画面側からの依頼
const mine = (e) => { if (!win || e.sender !== win.webContents || !e.senderFrame?.url.startsWith('tsapp://app/')) throw Error('denied'); }, on = (n, f) => ipcMain.handle(n, (e, ...a) => { mine(e); return f(...a); });
ipcMain.on('allow', (e, p) => { try { mine(e); allow(p); e.returnValue = p; } catch { e.returnValue = ''; } }); ipcMain.on('version', (e) => (e.returnValue = app.getVersion())); on('ready', () => { const p = openQueue; openQueue = null; return p; });
on('save-dialog', async (name) => { const r = process.env.TSUNAGI_SAVE ? { filePath: path.join(process.env.TSUNAGI_SAVE, path.basename(name)) } : await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath(/\.(mp4|mov|webm)$/.test(name) ? 'videos' : 'documents'), path.basename(name)) }); if (!r.filePath) return null; writable.add(r.filePath); return r.filePath; });
on('open-write', async (p) => { if (!writable.has(p)) throw Error('保存先が正しくありません'); const id = ++hid; handles.set(id, { fh: await fsp.open(p + '.part', 'w'), p }); return id; });
on('write', async (id, data, pos) => { const h = handles.get(id); if (!h) throw Error('書き込み先が閉じています'); const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength); let o = 0; while (o < b.length) o += (await h.fh.write(b, o, b.length - o, pos + o)).bytesWritten; });
on('close-write', async (id, cancel) => { const h = handles.get(id); if (!h) return; handles.delete(id); await h.fh.close(); if (cancel) await fsp.rm(h.p + '.part', { force: true }); else await fsp.rename(h.p + '.part', h.p); });
on('reveal', (p) => { if (writable.has(p)) shell.showItemInFolder(p); }); on('progress', (v) => win.setProgressBar(v)); on('awake', (v) => { if (v) blocker ||= powerSaveBlocker.start('prevent-app-suspension'); else if (blocker) { powerSaveBlocker.stop(blocker); blocker = 0; } });
app.on('before-quit', () => { for (const h of handles.values()) { h.fh.close().catch(() => {}); fs.rmSync(h.p + '.part', { force: true }); } asr?.kill(); });

// ---- 字幕の音声認識（別プロセス・端末内で完結）
const M = require('./model.js'); let asr = null, seq = 0; const wait = new Map();
on('transcribe', async (pcm, lang) => { const dir = await M.ensure((v) => win?.webContents.send('model-progress', v)); if (!asr) { asr = utilityProcess.fork(path.join(__dirname, 'asr.js'), [dir], { serviceName: 'tsunagi-asr' }); asr.on('message', (m) => { const w = wait.get(m.id); if (!w) return; wait.delete(m.id); m.error ? w[1](Error(m.error)) : w[0](m.result); }); asr.on('exit', () => { asr = null; for (const w of wait.values()) w[1](Error('音声認識が停止しました。もう一度お試しください')); wait.clear(); }); } const id = ++seq; return new Promise((r, j) => { wait.set(id, [r, j]); asr.postMessage({ id, pcm, lang }); }); });
on('model-info', () => M.info()); on('model-delete', async () => { asr?.kill(); await M.remove(); });

require('./updater.js')(on, () => win, flush);
