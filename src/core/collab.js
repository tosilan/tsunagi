// 共有サーバー版: プロジェクトをサーバーに置き、同じプロジェクトを開いている人どうしで変更を送り合う
// 決まり
//  - 変更は「クリップ1つ」「段1つ」「素材1つ」「プロジェクトの設定1つ」の単位で送る（server/ops.mjs）
//  - サーバーに届いた順が正しい順。同じ単位を同時に変えたら、後から届いた方が残る
//  - 自分が送ってまだサーバーから返事のない単位には、他の人の変更を当てない（すぐ後に自分の変更が上書きするため）
//  - この端末にも今まで通り保存する。つながっていない間の編集は、つながった時にまとめて送る
//  - 取り消しは自分の変更だけを戻す（戻した後に、それ以降の他の人の変更を当て直す）
import { S, bus, save, migrate } from './store.js';
import { db } from './db.js';
import { diff, apply } from '../../server/ops.mjs';

const J = (v) => JSON.parse(JSON.stringify(v));
export const ON = typeof SERVER !== 'undefined' && SERVER;
const COLORS = ['#ff6b5a', '#ffb23e', '#3ccf8e', '#33b7ff', '#a88bff', '#ff73c6', '#2ee6d6', '#c8e04a'];
export const me = (() => { let m = {}; try { m = JSON.parse(localStorage.getItem('tsunagi-me') || '{}'); } catch {} if (!m.color) m.color = COLORS[(Math.random() * COLORS.length) | 0]; return m; })();
export const setMe = (o) => { Object.assign(me, o); try { localStorage.setItem('tsunagi-me', JSON.stringify(me)); } catch {} bus.emit('peers'); };
const dev = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone/iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : '';

// ---- サーバーへの問い合わせ
export async function api(p, o = {}) {
  const r = await fetch('/api/' + p, { credentials: 'same-origin', ...o, headers: o.body instanceof Blob ? o.headers : { 'Content-Type': 'application/json', ...(o.headers || {}) } });
  if (r.status === 401 && p !== 'login') { bus.emit('need-login'); throw Object.assign(Error('合言葉が必要です'), { code: 401 }); }
  if (!r.ok) throw Object.assign(Error((await r.json().catch(() => ({}))).error || 'サーバーの返事: ' + r.status), { code: r.status });
  return (r.headers.get('content-type') || '').includes('json') ? r.json() : r;
}
let sid = ''; const tag = (id) => id + '@' + sid; // どのサーバーとそろえた内容かを区別する（別のサーバーにつないだ時に、消えたと勘違いしないため）
export const info = () => api('info').then((i) => { if (i?.sid) sid = i.sid; return i; }).catch(() => null);
export const login = (password) => api('login', { method: 'POST', body: JSON.stringify({ password }) });

// ---- 素材（動画・画像・音）。サーバーにも置き、他の人の端末では必要になった時に受け取る
const upQ = new Map(); let upBusy = false;
export const stat = { up: 0, upDone: 0 };
export function queueUpload(id, blob) { if (!ON || !id) return; upQ.set(id, blob || null); stat.up++; bus.emit('upload'); runUploads(); }
async function runUploads() {
  if (upBusy) return; upBusy = true;
  try {
    while (upQ.size) {
      const [id, b0] = upQ.entries().next().value; let ok = false;
      for (let k = 0; k < 5 && !ok; k++) {
        try { const b = b0 || (await db.get('blobs', id)); if (!b) { ok = true; break; } const h = await api('blobs/' + id + '/size'); if (h.size === b.size) { ok = true; break; } await api('blobs/' + id, { method: 'PUT', body: b, headers: { 'Content-Type': 'application/octet-stream' } }); ok = true; wsSend({ t: 'blob', id }); }
        catch (e) { if (e.code === 401 || e.code === 413) break; await new Promise((r) => setTimeout(r, 1500 * (k + 1))); }
      }
      upQ.delete(id); stat.upDone++; bus.emit('upload');
    }
  } finally { upBusy = false; if (upQ.size) runUploads(); else { stat.up = stat.upDone = 0; bus.emit('upload'); } }
}
/** この端末に無い素材をサーバーから受け取る（無ければ null） */
export async function fetchBlob(id) {
  if (!ON) return null;
  let sz = -1; try { sz = (await api('blobs/' + encodeURIComponent(id) + '/size')).size; } catch {} if (sz < 0) return null;
  const r = await fetch('/api/blobs/' + encodeURIComponent(id), { credentials: 'same-origin' }); if (!r.ok) return null;
  const b = await r.blob(); if (b.size !== sz) return null; try { await db.set('blobs', id, b); } catch {} return b;
}

// ---- いっしょに編集
let seen = 0, ws = null, pid = null, ready = false, myId = '', conf = null, shadow = null, nn = 0, retry = 0, retryT = 0, flushT = 0, lastFlush = 0, presT = 0;
const pend = new Map(), sent = new Map(), log = []; // pend: 単位 → 返事待ちの数 / sent: 番号 → 単位の一覧 / log: 他の人の変更（取り消しの当て直し用）
export const peers = new Map(); S.peers = peers; let lastList = new Map();
export const link = { state: 'off', n: 0 }; // off / connecting / on / lost
const setState = (s) => { link.state = s; bus.emit('link'); };
const wsSend = (m) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };

S.recExtra = (p, old) => (ON ? (p.id === pid && conf ? { sb: JSON.stringify(conf), srv: tag(p.id), sq: seen } : { sb: old?.sb, srv: old?.srv, sq: old?.sq }) : {});
S.replay = (doc, n) => { if (S.proj?.id !== pid) return; for (const e of log) if (e.n > n) apply(doc, J(e.ops)); };

async function connect() {
  if (!ON || !S.proj) return; clearTimeout(retryT);
  if (ws) { const o = ws; ws = null; o.onclose = o.onmessage = null; try { o.close(); } catch {} }
  pid = S.proj.id; ready = false; setState(link.state === 'on' || link.state === 'lost' ? 'lost' : 'connecting');
  if (!me.name) bus.emit('need-name');
  if (conf === null) { const r = await db.get('projects', pid).catch(() => null); if (!sid) await info(); conf = r?.sb && sid && r.srv === tag(pid) ? JSON.parse(r.sb) : false; if (conf) seen = r.sq || 0; }
  if (!S.proj || S.proj.id !== pid) return;
  const s = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?pid=' + encodeURIComponent(pid)); ws = s;
  s.onopen = () => { s.send(JSON.stringify({ t: 'hello', name: me.name || 'ゲスト', color: me.color, dev, create: conf ? undefined : S.proj })); };
  s.onmessage = (e) => { if (ws === s) try { onMsg(JSON.parse(e.data)); } catch (er) { console.error(er); } };
  s.onclose = () => { if (ws !== s) return; ws = null; ready = false; peers.clear(); bus.emit('peers'); if (!S.proj || S.proj.id !== pid) return setState('off'); setState('lost'); retryT = setTimeout(connect, Math.min(15000, 800 * 2 ** retry++)); };
}
function disconnect() { clearTimeout(retryT); clearTimeout(flushT); const o = ws; ws = null; if (o) { o.onclose = null; try { o.close(); } catch {} } ready = false; pid = null; conf = shadow = null; seen = 0; pend.clear(); sent.clear(); log.length = 0; peers.clear(); S.shared = false; setState('off'); bus.emit('peers'); }

function onMsg(m) {
  if (m.t === 'state') {
    myId = m.me; retry = 0;
    const D = m.doc, local = S.proj;
    // サーバーに確かめられていない、この端末の変更（つながっていない間の編集）
    // サーバーが止まって、こちらが受け取った最後の変更より古い状態に戻っていたら、この端末の内容をすべて送り直す
    const lost = conf && m.seq < seen, mine = lost ? diff(D, local) : conf ? diff(conf, local) : [], keys = new Set(mine.map((o) => o.k)); seen = m.seq;
    // その間に他の人がした変更（取り消しの当て直し用に控える）
    if (conf && !lost) { const theirs = diff(conf, D).filter((o) => !keys.has(o.k)); if (theirs.length) log.push({ n: (S.rn = (S.rn || 0) + 1), ops: J(theirs) }); }
    conf = J(D); shadow = J(D); pend.clear(); sent.clear();
    let doc = J(D); apply(doc, J(mine)); try { doc = migrate(doc); } catch {}
    const sel = S.sel; S.proj = doc; for (const i of [...sel]) if (!findIn(doc, i)) sel.delete(i);
    peers.clear(); for (const p of m.peers || []) peers.set(p.id, p);
    ready = true; S.shared = true; setState('on'); bus.emit('peers'); bus.emit('change', { remote: true }); bus.emit('select', {});
    flush(true); pres();
    for (const id of m.missing || []) queueUpload(id);
    return;
  }
  if (m.t === 'ops') {
    if (m.seq > seen) seen = m.seq;
    if (m.from && m.from === myId) { // 自分の変更への返事
      apply(conf, m.ops); const ks = sent.get(m.n) || []; sent.delete(m.n); for (const k of ks) { const c = (pend.get(k) || 1) - 1; c ? pend.set(k, c) : pend.delete(k); } return;
    }
    flush(true); // 先にこちらの変更を送っておく
    apply(conf, J(m.ops));
    const use = m.ops.filter((o) => !pend.has(o.k)); if (!use.length) return;
    apply(shadow, J(use)); apply(S.proj, J(use));
    log.push({ n: (S.rn = (S.rn || 0) + 1), ops: J(use) }); if (log.length > 4000) log.splice(0, log.length - 4000);
    for (const i of [...S.sel]) if (!findIn(S.proj, i)) S.sel.delete(i);
    save(); bus.emit('change', { remote: true }); bus.emit('select', {});
    return;
  }
  if (m.t === 'join') { peers.set(m.peer.id, { ...m.peer, sel: [], at: 0 }); bus.emit('peers'); bus.emit('toast', `${m.peer.name} さんが参加しました`); pres(); return; }
  if (m.t === 'leave') { const p = peers.get(m.id); peers.delete(m.id); bus.emit('peers'); if (p) bus.emit('toast', `${p.name} さんが抜けました`); return; }
  if (m.t === 'pres') { const p = peers.get(m.id); if (p) { p.sel = m.sel; p.at = m.at; bus.emit('peers'); } return; }
  if (m.t === 'blob') { bus.emit('blob-ready', m.id); return; }
  if (m.t === 'gone') { const n = S.proj?.name; disconnect(); bus.emit('toast', `「${n}」は他の人がサーバーから削除しました。この画面の内容はこの端末に残っています`); conf = false; return; }
  if (m.t === 'missing') { conf = false; connect(); return; }
  if (m.t === 'error') { console.warn('サーバー:', m.error); if (m.n != null) { const ks = sent.get(m.n) || []; sent.delete(m.n); for (const k of ks) pend.delete(k); } return; }
}
const findIn = (p, id) => p.tracks.some((t) => t.clips.some((c) => c.id === id));

/** この端末の変更を送る。ドラッグ中は少し間をあけて送る */
function flush(now) {
  clearTimeout(flushT); if (!ready || !S.proj || S.proj.id !== pid || S.peek || S.draft) return;
  const wait = 70 - (performance.now() - lastFlush); if (!now && wait > 0) { flushT = setTimeout(() => flush(true), wait); return; }
  const ops = diff(shadow, S.proj); if (!ops.length) return; lastFlush = performance.now();
  const n = ++nn, copy = J(ops); if (!wsSend({ t: 'ops', ops: copy, n })) return;
  apply(shadow, J(copy)); sent.set(n, copy.map((o) => o.k)); for (const o of copy) pend.set(o.k, (pend.get(o.k) || 0) + 1);
}
function pres() { clearTimeout(presT); presT = setTimeout(() => wsSend({ t: 'pres', sel: [...S.sel], at: +S.t.toFixed(3) }), 120); }
let thumbAt = 0;
if (ON) {
  bus.on('open', async () => { if (S.proj?.id !== pid) { disconnect(); conf = null; } const id = S.proj?.id; while (S.draft && S.proj?.id === id) await new Promise((r) => setTimeout(r, 250)); if (S.proj && S.proj.id === id) connect(); }); // 素材を選んでいる途中（下書き）はまだ送らない
  bus.on('close', () => disconnect());
  bus.on('change', (e) => { if (!e?.remote) flush(); });
  bus.on('select', pres); bus.on('time', pres);
  bus.on('saving', (v) => { if (!v) flush(); if (v || !ready || Date.now() - thumbAt < 15000) return; thumbAt = Date.now(); let th; try { th = S.thumbFn?.(); } catch {} if (th) wsSend({ t: 'thumb', thumb: th }); });
  bus.on('blob-added', (id, b) => queueUpload(id, b));
  addEventListener('online', () => { if (S.proj && link.state === 'lost') { retry = 0; connect(); } });
}

// ---- ホーム: サーバーとこの端末のプロジェクト一覧をそろえる
const DELS = 'tsunagi-srvdel';
const dels = () => { try { return JSON.parse(localStorage.getItem(DELS) || '[]'); } catch { return []; } };
async function storeRec(doc, thumb, old, sq = 0) {
  const data = JSON.stringify(doc); let d = 0; for (const t of doc.tracks || []) for (const c of t.clips || []) d = Math.max(d, c.start + c.dur);
  await db.set('projects', doc.id, { ...(old || {}), id: doc.id, name: doc.name, updated: doc.updated || Date.now(), dur: d, w: doc.w, h: doc.h, thumb: thumb || old?.thumb, data, tab: 'srv', saved: Date.now(), sb: data, srv: tag(doc.id), sq });
}
/** 戻り値: true=そろえた / false=サーバーにつながらない */
export async function syncAll() {
  if (!ON) return false;
  if (!sid) await info(); if (!sid) return false;
  let list; try { list = await api('projects'); } catch { return false; }
  const srv = new Map(list.map((x) => [x.id, x])), left = []; lastList = new Map(srv);
  for (const id of dels()) { try { await api('projects/' + id, { method: 'DELETE' }); srv.delete(id); } catch { left.push(id); } }
  try { localStorage.setItem(DELS, JSON.stringify(left)); } catch {}
  const loc = await db.all('projects'), have = new Set();
  for (const r of loc) {
    have.add(r.id); const s = srv.get(r.id);
    try {
      if (!s) { if (r.srv === tag(r.id)) await db.del('projects', r.id); else await upload(r); continue; } // 他の人が消した / まだ送っていない
      let base = r.sb && r.srv === tag(r.id) ? JSON.parse(r.sb) : null; const doc = JSON.parse(r.data);
      if (base && (r.sq || 0) > (s.seq || 0)) base = (await api('projects/' + r.id)).doc; // サーバーが古い状態に戻っていたら、この端末の内容で上書きしてそろえる
      const ops = base ? diff(base, doc) : diff({ tracks: [], media: [] }, doc).filter((o) => !o.k.startsWith('p:')); // 元が分からない時は、消さずに足すだけ
      if (ops.length) { const res = await api('projects/' + r.id + '/ops', { method: 'POST', body: JSON.stringify({ ops, by: me.name || '', thumb: r.thumb }) }); await storeRec(res.doc, r.thumb, r, res.seq); upMedia(res.doc); }
      else if (!base || s.updated !== base.updated || JSON.stringify(base) !== r.data) { const g = await api('projects/' + r.id); await storeRec(g.doc, g.thumb || r.thumb, r, g.seq); }
      else if (s.thumb && s.thumb !== r.thumb) await db.set('projects', r.id, { ...r, thumb: s.thumb });
    } catch (e) { console.warn('そろえられませんでした', r.id, e); }
  }
  for (const [id] of srv) if (!have.has(id)) { try { const g = await api('projects/' + id); await storeRec(g.doc, g.thumb, null, g.seq); } catch (e) { console.warn(e); } }
  return true;
}
async function upload(r) { const doc = JSON.parse(r.data), res = await api('projects/' + r.id + '/ops', { method: 'POST', body: JSON.stringify({ ops: [], create: doc, by: me.name || '', thumb: r.thumb }) }); await storeRec(res.doc, r.thumb, r, res.seq); upMedia(doc); }
const upMedia = (doc) => { for (const m of doc.media || []) if (!m.path) queueUpload(m.id); };
/** ホームでの削除: サーバーからも消す（つながらない時は、次につながった時に消す） */
export async function srvDelete(id) { if (!ON) return; try { await api('projects/' + id, { method: 'DELETE' }); } catch { const d = dels(); if (!d.includes(id)) d.push(id); try { localStorage.setItem(DELS, JSON.stringify(d)); } catch {} } }
/** id なし: だれかが編集中のプロジェクトがあるか */
export const editingOf = (id) => (id ? lastList.get(id)?.editing || [] : [...lastList.values()].some((x) => x.editing?.length));
export async function refreshList() { try { lastList = new Map((await api('projects')).map((x) => [x.id, x])); } catch {} return lastList; }
