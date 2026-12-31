#!/usr/bin/env node
// つなぎ 共有サーバー
// 同じネットワークの PC・スマホから接続して、同じプロジェクトをいっしょに編集できるようにする。
// データ（プロジェクト・素材・自動の控え）は、このサーバーを動かしているパソコンの data フォルダーに保存する。
// 必要なもの: Node.js 18 以降のみ（追加の部品は使わない）
//
//   起動:      node index.mjs           （または npm start）
//   設定（どれも省略できる）:
//     PORT=8787              待ち受ける番号
//     TSUNAGI_PASSWORD=...   合言葉。設定すると、接続する時に入力が必要になる
//     TSUNAGI_DATA=./data    データを置く場所
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { apply } from './ops.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 8787, HOST = process.env.HOST || '0.0.0.0';
const DATA = path.resolve(process.env.TSUNAGI_DATA || path.join(HERE, 'data'));
const PUB = [path.join(HERE, 'public'), path.join(HERE, '..', 'dist', 'server')].find((d) => fs.existsSync(path.join(d, 'index.html')));
const PASS = process.env.TSUNAGI_PASSWORD || '';
const VERSION = (() => { try { return JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version; } catch { return '?'; } })();
const KEEP_HISTORY = 80, HISTORY_EVERY = 120e3, MAX_JSON = 64 << 20, MAX_BLOB = 8 * 1024 ** 3;

const D = { pj: path.join(DATA, 'projects'), bl: path.join(DATA, 'blobs'), hi: path.join(DATA, 'history'), tr: path.join(DATA, 'trash'), tmp: path.join(DATA, 'tmp') };
for (const d of Object.values(D)) fs.mkdirSync(d, { recursive: true });
if (!PUB) console.warn('！ アプリの画面（public フォルダー）が見つかりません。開発中は先に「node build.mjs server」を実行してください。');

// ---- 合言葉
const SECRET = (() => { const f = path.join(DATA, 'secret'); try { return fs.readFileSync(f, 'utf8'); } catch { const s = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(f, s, { mode: 0o600 }); return s; } })();
const SID = crypto.createHash('sha256').update('sid:' + SECRET).digest('hex').slice(0, 12);
const TOKEN = crypto.createHmac('sha256', SECRET).update('tsunagi:' + PASS).digest('hex');
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((x) => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const authed = (req) => !PASS || safeEq(cookies(req).tsunagi_key || '', TOKEN);
function safeEq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const tries = new Map(); // 合言葉の総当たりを防ぐ
const okId = (id) => typeof id === 'string' && /^[\w-]{1,80}$/.test(id);

// ---- ファイルへの安全な書き込み（書き終えてから置き換えるので、途中で止まっても前の内容が残る）
async function writeSafe(file, data) {
  const tmp = path.join(D.tmp, path.basename(file) + '.' + crypto.randomBytes(6).toString('hex'));
  const fh = await fsp.open(tmp, 'w'); try { await fh.writeFile(data); await fh.sync(); } finally { await fh.close(); }
  await fsp.rename(tmp, file);
}

// ---- プロジェクト（中身はメモリーに持ち、変わったら少し待ってファイルへ）
const P = new Map(); // id → { doc, seq, thumb, by, dirty, histAt, histData }
for (const f of fs.readdirSync(D.pj)) {
  if (!f.endsWith('.json') || f.endsWith('.meta.json')) continue;
  const id = f.slice(0, -5);
  try { const doc = JSON.parse(fs.readFileSync(path.join(D.pj, f), 'utf8')); let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(D.pj, id + '.meta.json'), 'utf8')); } catch {} P.set(id, { doc, seq: meta.seq || 0, thumb: meta.thumb || '', by: meta.by || '', histAt: 0, histData: '' }); }
  catch (e) { console.error('読めないプロジェクトをとばしました:', f, e.message); }
}
const dur = (p) => { let d = 0; for (const t of p.tracks || []) for (const c of t.clips || []) d = Math.max(d, (+c.start || 0) + (+c.dur || 0)); return d; };
const metaOf = (id, r) => ({ id, name: r.doc.name || '無題', updated: r.doc.updated || 0, dur: dur(r.doc), w: r.doc.w, h: r.doc.h, thumb: r.thumb, seq: r.seq, by: r.by, editing: [...(rooms.get(id)?.values() || [])].map((c) => c.peer) });
let flushT = null;
function touch(id) { const r = P.get(id); if (!r) return; r.dirty = true; if (!flushT) flushT = setTimeout(() => { flushT = null; flush(); }, 700); } // 編集が続いても0.7秒ごとには書き出す
let flushing = Promise.resolve();
function flush() {
  flushing = flushing.then(async () => {
    for (const [id, r] of P) {
      if (!r.dirty) continue; r.dirty = false;
      try {
        const data = JSON.stringify(r.doc);
        await writeSafe(path.join(D.pj, id + '.json'), data);
        await writeSafe(path.join(D.pj, id + '.meta.json'), JSON.stringify({ seq: r.seq, thumb: r.thumb, by: r.by }));
        if (Date.now() - r.histAt > HISTORY_EVERY && data !== r.histData) { // 自動の控え
          r.histAt = Date.now(); r.histData = data; const hd = path.join(D.hi, id); await fsp.mkdir(hd, { recursive: true });
          await writeSafe(path.join(hd, Date.now() + '.json'), data);
          const ks = (await fsp.readdir(hd)).filter((f) => f.endsWith('.json')).sort(); while (ks.length > KEEP_HISTORY) await fsp.rm(path.join(hd, ks.shift()), { force: true });
        }
      } catch (e) { r.dirty = true; console.error('保存に失敗しました。あとでもう一度保存します:', id, e.message); clearTimeout(flushT); flushT = setTimeout(() => { flushT = null; flush(); }, 3000); }
    }
  });
  return flushing;
}
function cleanDoc(doc) { if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw Error('プロジェクトの形が正しくありません'); if (!Array.isArray(doc.tracks)) doc.tracks = []; if (!Array.isArray(doc.media)) doc.media = []; return doc; }
function applyOps(id, ops, by, create) {
  if (!Array.isArray(ops) || ops.some((o) => !o || typeof o.k !== 'string' || o.k.length > 200)) throw Error('変更の形が正しくありません');
  let r = P.get(id);
  if (!r) { if (!create) throw Object.assign(Error('プロジェクトがありません'), { code: 404 }); r = { doc: cleanDoc(structuredClone(create)), seq: 0, thumb: '', by, histAt: 0, histData: '' }; r.doc.id = id; P.set(id, r); }
  apply(r.doc, ops); r.doc.id = id; r.seq++; r.by = by || r.by; touch(id); return r;
}

// ---- HTTP
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.tflite': 'application/octet-stream', '.binarypb': 'application/octet-stream' };
const send = (res, code, body, type = 'application/json') => { if (res.headersSent) return res.end(); res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
function readJson(req) {
  return new Promise((ok, ng) => { let n = 0; const ch = []; req.on('data', (b) => { n += b.length; if (n > MAX_JSON) { ng(Object.assign(Error('大きすぎます'), { code: 413 })); req.destroy(); } else ch.push(b); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(ch).toString('utf8') || '{}')); } catch { ng(Object.assign(Error('JSONが読めません'), { code: 400 })); } }); req.on('error', ng); });
}
async function serveStatic(req, res, url) {
  if (!PUB) return send(res, 503, 'public フォルダーがありません。README の手順で用意してください。', 'text/plain; charset=utf-8');
  let p = decodeURIComponent(url.pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(PUB, path.normalize(p).replace(/^([/\\])+/, '')); if (!f.startsWith(PUB + path.sep)) return send(res, 403, '');
  let st; try { st = await fsp.stat(f); } catch { return send(res, 404, '見つかりません', 'text/plain; charset=utf-8'); }
  if (st.isDirectory()) return send(res, 404, '');
  const ext = path.extname(f), long = /\/(fonts|mp|icons)\/|\/asr\/sensevoice-/.test(p);
  const etag = '"' + st.size.toString(36) + '-' + st.mtimeMs.toString(36) + '"';
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': st.size, ETag: etag, 'Cache-Control': long ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(f).pipe(res);
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (!url.pathname.startsWith('/api/')) return await serveStatic(req, res, url);
    const seg = url.pathname.split('/').slice(2); // ['projects', id, ...]
    if (seg[0] === 'info') return send(res, 200, { app: 'tsunagi', version: VERSION, auth: !!PASS, ok: authed(req), host: os.hostname(), sid: authed(req) ? SID : '' });
    if (seg[0] === 'login' && req.method === 'POST') {
      const ip = req.socket.remoteAddress, t = tries.get(ip) || { n: 0, at: 0 }; if (t.n >= 8 && Date.now() - t.at < 60e3) return send(res, 429, { error: '何度も間違えたため、1分ほど待ってから入力してください' });
      const { password } = await readJson(req); if (!safeEq(password || '', PASS)) { tries.set(ip, { n: t.n + 1, at: Date.now() }); return send(res, 401, { error: '合言葉が違います' }); }
      tries.delete(ip); res.setHeader('Set-Cookie', `tsunagi_key=${TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`); return send(res, 200, { ok: true });
    }
    if (!authed(req)) return send(res, 401, { error: '合言葉が必要です' });
    if (seg[0] === 'projects') {
      const id = seg[1];
      if (!id) return send(res, 200, [...P].map(([id, r]) => metaOf(id, r)));
      if (!okId(id)) return send(res, 400, { error: 'idが正しくありません' });
      const r = P.get(id);
      if (!seg[2] && req.method === 'GET') return r ? send(res, 200, { doc: r.doc, seq: r.seq, thumb: r.thumb }) : send(res, 404, { error: 'ありません' });
      if (!seg[2] && req.method === 'DELETE') { if (r) { await flush(); P.delete(id); const tr = path.join(D.tr, id + '-' + Date.now()); await fsp.mkdir(tr, { recursive: true }); for (const f of [id + '.json', id + '.meta.json']) await fsp.rename(path.join(D.pj, f), path.join(tr, f)).catch(() => {}); for (const c of rooms.get(id)?.values() || []) c.send({ t: 'gone' }); } return send(res, 200, { ok: true }); }
      if (seg[2] === 'ops' && req.method === 'POST') { const b = await readJson(req); const n = applyOps(id, b.ops || [], String(b.by || '').slice(0, 40), b.create); if (b.thumb) n.thumb = String(b.thumb).slice(0, 400000); broadcast(id, { t: 'ops', ops: b.ops || [], seq: n.seq, from: '' }); return send(res, 200, { seq: n.seq, doc: n.doc }); }
      if (seg[2] === 'thumb' && req.method === 'PUT') { if (!r) return send(res, 404, {}); r.thumb = String((await readJson(req)).thumb || '').slice(0, 400000); touch(id); return send(res, 200, { ok: true }); }
      if (seg[2] === 'history') {
        const hd = path.join(D.hi, id); if (!seg[3]) { let ks = []; try { ks = (await fsp.readdir(hd)).filter((f) => f.endsWith('.json')).sort().reverse(); } catch {} return send(res, 200, ks.map((f) => ({ k: f.slice(0, -5), at: +f.slice(0, -5) }))); }
        if (!/^\d+$/.test(seg[3])) return send(res, 400, {}); try { return send(res, 200, await fsp.readFile(path.join(hd, seg[3] + '.json'), 'utf8')); } catch { return send(res, 404, {}); }
      }
    }
    if (seg[0] === 'blobs' && okId(seg[1])) {
      const f = path.join(D.bl, seg[1]);
      if (seg[2] === 'size') { try { return send(res, 200, { size: (await fsp.stat(f)).size }); } catch { return send(res, 200, { size: -1 }); } }
      if (req.method === 'GET' || req.method === 'HEAD') {
        let st; try { st = await fsp.stat(f); } catch { return send(res, 404, {}); }
        const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); let a = 0, b = st.size - 1;
        if (rg && st.size) { a = rg[1] ? +rg[1] : st.size - +rg[2]; b = rg[1] && rg[2] ? Math.min(+rg[2], st.size - 1) : st.size - 1; if (a > b || a < 0) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); } }
        res.writeHead(rg ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable', ...(rg ? { 'Content-Range': `bytes ${a}-${b}/${st.size}` } : {}) });
        if (req.method === 'HEAD' || !st.size) return res.end(); return fs.createReadStream(f, { start: a, end: b }).pipe(res);
      }
      if (req.method === 'PUT') {
        const want = +req.headers['content-length']; if (!(want >= 0) || want > MAX_BLOB) return send(res, 413, { error: '大きすぎます' });
        try { const st = await fsp.stat(f); if (st.size === want) { req.resume(); return send(res, 200, { ok: true, same: true }); } } catch {}
        const tmp = path.join(D.tmp, seg[1] + '.' + crypto.randomBytes(6).toString('hex')), ws = fs.createWriteStream(tmp); let n = 0;
        req.on('data', (b) => { n += b.length; }); req.pipe(ws);
        await new Promise((ok, ng) => { ws.on('finish', ok); ws.on('error', ng); req.on('aborted', () => ng(Error('途中で切れました'))); });
        if (n !== want) { await fsp.rm(tmp, { force: true }); return send(res, 400, { error: '途中で切れました' }); }
        await fsp.rename(tmp, f); return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: '見つかりません' });
  } catch (e) { if (!e.code || typeof e.code !== 'number') console.error(e); send(res, typeof e.code === 'number' ? e.code : 500, { error: e.message }); }
});

// ---- WebSocket（いっしょに編集している人どうしで、変更と「どこを触っているか」を送り合う）
const rooms = new Map(); // pid → Map(connId → conn)
function broadcast(pid, msg, except) { const s = JSON.stringify(msg); for (const c of rooms.get(pid)?.values() || []) if (c !== except) c.raw(s); }
server.on('upgrade', (req, sock) => {
  const url = new URL(req.url, 'http://x'), pid = url.searchParams.get('pid');
  const bad = (code) => { sock.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`); };
  if (url.pathname !== '/ws' || !okId(pid) || req.headers.upgrade?.toLowerCase() !== 'websocket') return bad('400 Bad Request');
  if (!authed(req)) return bad('401 Unauthorized');
  const key = req.headers['sec-websocket-key']; if (!key) return bad('400 Bad Request');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);
  const c = { id: crypto.randomBytes(5).toString('hex'), pid, peer: null, alive: true };
  c.raw = (s) => { if (sock.writable) sock.write(frame(1, Buffer.from(s))); };
  c.send = (m) => c.raw(JSON.stringify(m));
  let buf = Buffer.alloc(0), parts = [], closed = false;
  const close = () => { if (closed) return; closed = true; const room = rooms.get(pid); if (room?.delete(c.id) && c.peer) broadcast(pid, { t: 'leave', id: c.id }); if (room && !room.size) rooms.delete(pid); sock.destroy(); };
  sock.on('data', (d) => {
    buf = buf.length ? Buffer.concat([buf, d]) : d;
    for (;;) {
      if (buf.length < 2) return; const fin = buf[0] & 128, op = buf[0] & 15, masked = buf[1] & 128; let len = buf[1] & 127, o = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); o = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); o = 10; }
      if (len > MAX_JSON) return close();
      if (buf.length < o + (masked ? 4 : 0) + len) return;
      let pay = buf.subarray(o + (masked ? 4 : 0), o + (masked ? 4 : 0) + len);
      if (masked) { const m = buf.subarray(o, o + 4); pay = Buffer.from(pay); for (let i = 0; i < pay.length; i++) pay[i] ^= m[i & 3]; }
      buf = buf.subarray(o + (masked ? 4 : 0) + len);
      if (op === 8) { if (sock.writable) sock.write(frame(8, Buffer.alloc(0))); return close(); }
      if (op === 9) { sock.write(frame(10, pay)); continue; }
      if (op === 10) { c.alive = true; continue; }
      if (op === 0 || op === 1 || op === 2) { parts.push(pay); if (!fin) continue; const all = Buffer.concat(parts); parts = []; if (op !== 2) onMsg(c, all.toString('utf8')); }
    }
  });
  sock.on('close', close); sock.on('error', close); sock.on('end', close);
  c.ping = () => { if (!c.alive) return close(); c.alive = false; if (sock.writable) sock.write(frame(9, Buffer.alloc(0))); };
});
function frame(op, pay) { const n = pay.length, h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 128 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); return Buffer.concat([h, pay]); }
function onMsg(c, s) {
  let m; try { m = JSON.parse(s); } catch { return; }
  const pid = c.pid;
  try {
    if (m.t === 'hello') {
      c.peer = { id: c.id, name: String(m.name || 'ゲスト').slice(0, 24), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#4a9eff', dev: String(m.dev || '').slice(0, 20) };
      let r = P.get(pid); if (!r && m.create) { r = applyOps(pid, [], c.peer.name, m.create); }
      if (!r) return c.send({ t: 'missing' });
      if (!rooms.has(pid)) rooms.set(pid, new Map()); const room = rooms.get(pid);
      const peers = [...room.values()].filter((x) => x.peer).map((x) => ({ ...x.peer, sel: x.sel, at: x.at })); room.set(c.id, c);
      const missing = (r.doc.media || []).filter((x) => !x.path && !fs.existsSync(path.join(D.bl, String(x.id).replace(/[^\w-]/g, '')))).map((x) => x.id);
      c.send({ t: 'state', me: c.id, doc: r.doc, seq: r.seq, peers, missing });
      broadcast(pid, { t: 'join', peer: c.peer }, c);
    } else if (!c.peer) return;
    else if (m.t === 'ops') { const r = applyOps(pid, m.ops, c.peer.name); broadcast(pid, { t: 'ops', ops: m.ops, seq: r.seq, from: c.id, n: m.n }); }
    else if (m.t === 'pres') { c.sel = Array.isArray(m.sel) ? m.sel.slice(0, 200) : []; c.at = +m.at || 0; broadcast(pid, { t: 'pres', id: c.id, sel: c.sel, at: c.at }, c); }
    else if (m.t === 'thumb') { const r = P.get(pid); if (r) { r.thumb = String(m.thumb || '').slice(0, 400000); touch(pid); } }
    else if (m.t === 'blob') broadcast(pid, { t: 'blob', id: m.id }, c); // 素材が届いた知らせ
  } catch (e) { c.send({ t: 'error', error: e.message, n: m.n }); if (e.code === 404) c.send({ t: 'missing' }); }
}
setInterval(() => { for (const room of rooms.values()) for (const c of room.values()) c.ping(); }, 25e3).unref();

// ---- 起動と終了
let quitting = false;
async function quit() { if (quitting) return; quitting = true; console.log('\n保存しています…'); clearTimeout(flushT); flushT = null; await flush(); await flushing; console.log('終了しました'); process.exit(0); }
process.on('SIGINT', quit); process.on('SIGTERM', quit);
server.listen(PORT, HOST, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address);
  console.log(`\nつなぎ 共有サーバー v${VERSION}`);
  console.log('データの保存先: ' + DATA);
  console.log('\n同じネットワークの PC・スマホのブラウザーで、次のどれかを開いてください:');
  for (const ip of ips) console.log(`  http://${ip}:${PORT}`);
  console.log(`  http://localhost:${PORT}  （このパソコンから）`);
  console.log(PASS ? '\n合言葉: 設定済み（接続する時に入力します）' : '\n合言葉: なし（TSUNAGI_PASSWORD を設定すると、知らない人が入れなくなります）');
  console.log('\n止める時は Ctrl+C を押してください（保存してから止まります）\n');
});
