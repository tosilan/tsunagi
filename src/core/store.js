// プロジェクトの状態・編集操作・取り消し・自動保存
import { uid, clamp, clone, Emitter, debounce } from './util.js';
import { srcTime, srcLen, durFor, cropCurve, shiftKeys, pv, setKey, setPath, keyTimes } from './time.js';
import { db } from './db.js'; import { TEXT0 } from '../render/text.js';

export const bus = new Emitter();
export const S = { proj: null, sel: new Set(), t: 0, playing: false, lane: null, clipboard: null, style: null };

export const RATIOS = [['9:16', 9, 16, '縦動画'], ['16:9', 16, 9, 'YouTube'], ['1:1', 1, 1, '正方形'], ['4:5', 4, 5, '投稿'], ['3:4', 3, 4, '縦写真'], ['4:3', 4, 3, '標準'], ['21:9', 21, 9, '映画'], ['2:1', 2, 1, 'パノラマ'], ['5.8"', 1125, 2436, 'スマホ全面']];
export const sizeFor = (a, b, s = 1080) => { const k = s / Math.min(a, b); return [Math.round((a * k) / 2) * 2, Math.round((b * k) / 2) * 2]; };
export const LANE = { video: 'ov', image: 'ov', text: 'tx', fx: 'fx', filter: 'fx', adjust: 'fx', audio: 'au' };
const Z = { main: 0, ov: 1, fx: 2, tx: 3, au: 4 };

export const ADJ0 = { exposure: 0, brightness: 0, contrast: 0, saturation: 0, vibrance: 0, temp: 0, tint: 0, hue: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, fade: 0, sharp: 0, clarity: 0, vignette: 0, grain: 0 };
export const newProject = (o = {}) => ({
  v: 1, id: uid() + uid(), name: o.name || new Date().toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }) + 'のプロジェクト',
  w: 1080, h: 1920, ratio: '9:16', auto: true, fps: 30, created: Date.now(), updated: Date.now(),
  bg: { type: 'color', color: '#000000', stops: [{ p: 0, c: '#5b6ee1' }, { p: 1, c: '#e88fb4' }], ang: 135, blur: 0.5, mid: null, pat: 'dots' },
  magnet: true, link: true, master: { vol: 1, duck: 0 }, media: [], marks: [], range: null, tracks: [{ id: 'main', type: 'main', clips: [] }], ...o,
});
/** 以前の版で保存したプロジェクトを、今の版で読める形にそろえる。足りない項目だけを補い、今ある値は変えない */
export const SCHEMA = 2;
export function migrate(src) {
  const p = { ...newProject(), ...src }, d = newProject(); for (const k of ['bg', 'master']) p[k] = { ...d[k], ...(src[k] || {}) }; for (const k of ['media', 'marks']) if (!Array.isArray(p[k])) p[k] = [];
  if (!Array.isArray(p.tracks)) p.tracks = []; if (!p.tracks.some((t) => t.type === 'main')) p.tracks.unshift({ id: 'main', type: 'main', clips: [] });
  for (const t of p.tracks) { if (!Array.isArray(t.clips)) t.clips = []; t.clips = t.clips.filter((c) => c && typeof c === 'object' && c.type).map((c) => { if (!Number.isFinite(+c.start) || +c.start < 0) c.start = 0; if (!(+c.dur > 0) || !Number.isFinite(+c.dur)) c.dur = 3; // 壊れた数値は直して残す（消さない）
  const b = newClip(c.type); for (const k of Object.keys(b)) if (k !== 'id' && c[k] === undefined) c[k] = b[k]; if (!c.id) c.id = b.id; if (c.text && typeof c.text === 'object') c.text = { ...clone(TEXT0), ...c.text }; return c; }); }
  p.v = SCHEMA; return p;
}
export const newClip = (type, o = {}) => ({
  id: uid(), type, start: 0, dur: 3, ...(type === 'audio' || type === 'video' || type === 'image' ? { in: 0, speed: 1 } : {}),
  ...(type === 'audio' || type === 'video' ? { vol: 1, fadeIn: 0, fadeOut: 0, pitch: true } : {}),
  ...(type === 'audio' || type === 'fx' || type === 'filter' || type === 'adjust' ? {} : { x: 0, y: 0, scale: 1, rot: 0, op: 1, fit: 'contain' }), ...o,
});

// ---- 参照
export const allClips = (p = S.proj) => (p ? p.tracks.flatMap((t) => t.clips) : []);
export const find = (id, p = S.proj) => { if (!p) return null; for (const t of p.tracks) { const c = t.clips.find((c) => c.id === id); if (c) return { clip: c, track: t }; } return null; };
export const media = (id) => S.proj?.media.find((m) => m.id === id);
export const projDur = (p = S.proj) => { let d = 0; if (!p) return 0; for (const t of p.tracks) for (const c of t.clips) d = Math.max(d, c.start + c.dur); return d; };
export const mainTrack = (p = S.proj) => p.tracks[0];
export const selClips = () => [...S.sel].map((i) => find(i)?.clip).filter(Boolean);
export const cur = () => { const a = [...S.sel]; return a.length ? find(a[a.length - 1])?.clip : null; };
export const inClip = (c, t = S.t) => t >= c.start - 1e-4 && t < c.start + c.dur + 1e-4;
export const isVisual = (c) => ['video', 'image', 'text'].includes(c.type);
export const snapF = (t) => Math.round(t * S.proj.fps) / S.proj.fps;

export function select(ids, { add = false, keepPanel = false } = {}) {
  const s = add ? new Set(S.sel) : new Set();
  for (const id of [].concat(ids || [])) {
    const f = find(id); if (!f) continue;
    const g = f.clip.group ? allClips().filter((c) => c.group === f.clip.group && c.id !== id).map((c) => c.id) : [];
    if (add && s.has(id)) [id, ...g].forEach((i) => s.delete(i)); else [...g, id].forEach((i) => { s.delete(i); s.add(i); });
  }
  if (s.size === S.sel.size && [...s].every((i) => S.sel.has(i))) return;
  S.sel = s; bus.emit('select', { keepPanel });
}

/** 選択をすべて外す（複数選択も終える） */
export function clearSel() { if (S.multi) { S.multi = false; bus.emit('multi'); } select([]); }

// ---- 履歴
let undo = [], redo = [], lastKey = '', lastAt = 0, live0 = null;
const snap = () => JSON.stringify(S.proj);
// 取り消しの控えには、その時点で受け取っていた「他の人の変更」の番号を添える。戻した後に、それ以降の他の人の変更を当て直すため
const mk = (s, n = S.rn || 0) => ({ s, n });
export const canUndo = () => undo.length > 0, canRedo = () => redo.length > 0;
function anchors() {
  const m = mainTrack().clips, r = [];
  if (!S.proj.link || !m.length) return r;
  for (const t of S.proj.tracks) if (t.type !== 'main' && t.type !== 'au') for (const c of t.clips) { const a = m.find((x) => c.start >= x.start - 1e-3 && c.start < x.start + x.dur); if (a) r.push([c.id, c.start, a.id, a.start]); }
  return r;
}
function settle(anc) {
  const p = S.proj, main = mainTrack(p);
  main.clips.sort((a, b) => a.start - b.start);
  if (p.magnet) { let t = 0; for (const c of main.clips) { c.start = t; t += c.dur; } } else { let e = 0; for (const c of main.clips) { if (c.start < e - 1e-6) c.start = e; e = c.start + c.dur; } }
  for (const [id, st, aid, ast] of anc || []) { const f = find(id, p), c = f && f.track.type !== 'main' ? f.clip : null, a = main.clips.find((x) => x.id === aid); if (c && a && Math.abs(c.start - st) < 1e-6) c.start = Math.max(0, c.start + a.start - ast); }
  for (const t of p.tracks) {
    t.clips.sort((a, b) => a.start - b.start);
    for (const c of t.clips) if (c.start < 0) c.start = 0;
  }
  // 重なったクリップは別の段へ逃がす
  for (const t of [...p.tracks]) if (t.type !== 'main') for (let i = 1; i < t.clips.length; i++) { const a = t.clips[i - 1], b = t.clips[i]; if (b.start < a.start + a.dur - 0.004) { t.clips.splice(i--, 1); place(p, b, t.type); } }
  p.tracks = p.tracks.filter((t) => t.type === 'main' || t.clips.length || t.keep);
  for (const id of [...S.sel]) if (!find(id)) S.sel.delete(id);
  p.updated = Date.now();
}
/** 保存した状態を確認している間は、編集を受け付けない */
const peeking = () => { if (S.peek) bus.emit('peek-edit'); return !!S.peek; };
export function commit(fn, { key, quiet, raw } = {}) {
  if (peeking() || !S.proj) return false;
  const b = snap(), n0 = S.rn || 0, an = raw ? [] : anchors(); const r = fn(S.proj); if (r === false) return false;
  settle(an);
  const now = performance.now();
  if (!(key && key === lastKey && now - lastAt < 900)) { undo.push(mk(b, n0)); if (undo.length > 150) undo.shift(); }
  lastKey = key || ''; lastAt = now; redo = [];
  if (!quiet) bus.emit('change', { key }); save(); return r;
}
/** ドラッグ中の変更: begin → touch(何度でも) → end で1回の取り消し単位になる */
export const live = {
  begin() { if (S.peek || !S.proj) return; if (!live0) live0 = { b: snap(), n: S.rn || 0, an: anchors() }; },
  touch(fn) { if (peeking() || !S.proj) return; if (!live0) this.begin(); fn(S.proj); bus.emit('change', { live: true }); },
  end() { if (!live0) return; const { b, n, an } = live0; live0 = null; if (!S.proj) return; settle(an); if (b !== snap()) { undo.push(mk(b, n)); redo = []; lastKey = ''; bus.emit('change', {}); save(); } },
  get on() { return !!live0; },
};
function restore(from, to) { if (!from.length || peeking() || !S.proj) return; to.push(mk(snap())); const id = S.proj.media, it = from.pop(); S.proj = JSON.parse(it.s); S.replay?.(S.proj, it.n); for (const m of id) if (!S.proj.media.find((x) => x.id === m.id)) S.proj.media.push(m); for (const i of [...S.sel]) if (!find(i)) S.sel.delete(i); lastKey = ''; bus.emit('change', { undo: true }); bus.emit('select', { keepPanel: true }); save(); }
export const doUndo = () => restore(undo, redo), doRedo = () => restore(redo, undo);

// ---- 保存
// データを守るための決まり:
// - 保存は一つずつ順番に行う（重なって古い内容が後から書かれないように）
// - 縮小画像が作れなくても、本体の保存は必ず行う
// - 別のタブ・画面が、こちらで開いた後に同じプロジェクトを保存していたら、上書きせずに「別の画面の編集」として複製して残す
// - 失敗したら知らせて、少し待ってやり直す
export const TAB = uid() + uid(); let chain = Promise.resolve(), retry, bc;
try { bc = new BroadcastChannel('tsunagi'); } catch {}
const tell = (m) => { try { bc?.postMessage({ ...m, tab: TAB }); } catch {} };
async function doSave(reason) {
  const p = S.proj; if (!p || S.peek || S.draft) return;
  bus.emit('saving', true); clearTimeout(retry);
  try {
    let thumb; try { thumb = S.thumbFn?.(); } catch {} // 縮小画像は無くても保存する（画面が裏に回った直後など）
    const old = await db.get('projects', p.id);
    if (!S.shared && old && old.tab && old.tab !== TAB && (old.saved || 0) > (S.openedAt || 0)) { // 別の画面が後から保存していた
      const cp = { ...JSON.parse(JSON.stringify(p)), id: uid() + uid(), name: p.name + '（別の画面での編集）', updated: Date.now() }; S.proj = cp; S.openedAt = Date.now();
      bus.emit('toast', '同じプロジェクトが別の画面でも編集されていたため、こちらの内容を「' + cp.name + '」として別に保存しました'); bus.emit('change', {});
      return doSave(reason);
    }
    if (!thumb) thumb = old?.thumb;
    const data = JSON.stringify(p), saved = Date.now(), rec = { id: p.id, name: p.name, updated: p.updated, dur: projDur(p), w: p.w, h: p.h, thumb, data, tab: TAB, saved, ...(S.recExtra?.(p, old) || {}) };
    await db.set('projects', p.id, rec);
    const chk = await db.get('projects', p.id); if (!chk || chk.data.length !== data.length) throw Error('保存した内容を確かめられませんでした');
    const hk = p.id + '/' + (reason === 'アップデート前' ? 'u' : reason ? 'm' : 'a') + Math.floor(Date.now() / (reason ? 1 : 120000));
    await db.set('history', hk, { pid: p.id, at: Date.now(), reason: reason || '自動', thumb, n: allClips(p).length, dur: projDur(p), data });
    const ks = (await db.keys('history')).filter((k) => k.startsWith(p.id + '/a')).sort(); while (ks.length > 40) await db.del('history', ks.shift()); const us = (await db.keys('history')).filter((k) => k.startsWith(p.id + '/u')).sort(); while (us.length > 3) await db.del('history', us.shift());
    S.dirty = false; S.saveFail = 0; try { if (JSON.parse(localStorage.getItem(RESCUE) || 'null')?.pid === p.id) localStorage.removeItem(RESCUE); } catch {} tell({ t: 'saved', pid: p.id, saved }); bus.emit('saving', false);
  } catch (e) { console.error(e); S.saveFail = (S.saveFail || 0) + 1; bus.emit('saveError', e); if (S.proj === p && S.saveFail < 6) retry = setTimeout(() => saveNow(), 4000); }
}
// 画面を閉じる・裏に回す瞬間は、保存が終わる前にページが止められることがある。そこで、まだ保存していない編集をその場で（同期的に）控えておき、次に開いた時に戻す
const RESCUE = 'tsunagi-rescue';
export function rescueNow() { const p = S.proj; if (!p || !S.dirty || S.peek || S.draft) return; try { localStorage.setItem(RESCUE, JSON.stringify({ pid: p.id, at: Date.now(), tab: TAB, data: JSON.stringify(p) })); } catch {} }
/** 前回の控えが保存済みの内容より新しければ戻す。戻した時はプロジェクト名を返す */
export async function recoverRescue() { let r; try { r = JSON.parse(localStorage.getItem(RESCUE) || 'null'); } catch {} if (!r?.pid || !r.data) return null; try { const old = await db.get('projects', r.pid); if (old && (old.saved || old.updated || 0) >= r.at) { localStorage.removeItem(RESCUE); return null; } const p = migrate(JSON.parse(r.data)); await db.set('projects', p.id, { ...(old || {}), id: p.id, name: p.name, updated: p.updated, dur: projDur(p), w: p.w, h: p.h, thumb: old?.thumb, data: JSON.stringify(p), tab: r.tab, saved: r.at }); localStorage.removeItem(RESCUE); return p.name; } catch { return null; } }
export const saveNow = (reason) => { saver?.cancel?.(); const r = chain.then(() => doSave(reason)); chain = r.catch(() => {}); return r; };
// 別のタブ・画面からの知らせ: 同じプロジェクトを開いたら、こちらの最新を先に保存する。向こうが保存したら、こちらが手つかずなら読み直す
bc && (bc.onmessage = async (e) => { const m = e.data || {}; if (m.tab === TAB || !S.proj || m.pid !== S.proj.id) return;
  if (m.t === 'open' && S.dirty) await saveNow();
  if (m.t === 'saved' && !S.shared && !S.dirty && !undo.length && !S.peek && !live0) { const r = await db.get('projects', m.pid); if (r && S.proj?.id === m.pid) { try { const sel = S.sel, t = S.t; S.proj = migrate(JSON.parse(r.data)); S.openedAt = Date.now(); S.sel = new Set([...sel].filter((i) => find(i))); S.t = t; bus.emit('change', {}); bus.emit('select', { keepPanel: true }); } catch {} } }
  else if (m.t === 'saved') bus.emit('toast', 'このプロジェクトは別の画面でも編集されています。同時に編集すると、片方は別のプロジェクトとして保存されます'); });
let saver = debounce(() => saveNow(), 1200);
export const save = () => { S.dirty = true; bus.emit('dirty'); saver(); };
export function setAutosave(ms) { saver.cancel(); saver = debounce(() => saveNow(), ms); }
/** 保存してある状態の一覧（新しい順） */
export async function points(pid = S.proj.id) { const r = []; for (const k of (await db.keys('history')).filter((k) => String(k).startsWith(pid + '/'))) { const v = await db.get('history', k); if (v) r.push({ ...v, k }); } return r.sort((a, b) => b.at - a.at); }
/** 編集中のプロジェクトを閉じる（ホームでの削除・名前変更が、閉じたはずの古い内容で上書きされないように） */
export function closeProject() { saver?.cancel?.(); S.proj = null; S.peek = null; S.sel = new Set(); S.t = 0; undo = []; redo = []; live0 = null; bus.emit('select', {}); bus.emit('close'); }
export function openProject(p) { S.peek = null; S.draft = false; S.dirty = false; S.openedAt = Date.now(); S.proj = p; tell({ t: 'open', pid: p.id }); S.sel = new Set(); S.t = 0; undo = []; redo = []; live0 = null; bus.emit('open'); bus.emit('change', {}); bus.emit('select', {}); }

// ---- 段（レーン）
export function place(p, c, type = LANE[c.type]) {
  const free = (t) => t.clips.every((o) => o.start + o.dur <= c.start + 0.004 || o.start >= c.start + c.dur - 0.004);
  const same = p.tracks.filter((t) => t.type === type && !t.locked); let t = (type === 'au' ? same : same).find(free);
  if (!t) { t = { id: uid(), type, clips: [] }; let i = p.tracks.findIndex((x) => Z[x.type] > Z[type]); if (i < 0) i = p.tracks.length; p.tracks.splice(i, 0, t); }
  t.clips.push(c); t.clips.sort((a, b) => a.start - b.start); return t;
}
export function addToMain(p, c, at) {
  const m = mainTrack(p), i = at == null ? m.clips.length : m.clips.findIndex((x) => at < x.start + x.dur / 2);
  const idx = i < 0 ? m.clips.length : i; m.clips.splice(idx, 0, c);
  if (p.magnet) { let t = 0; for (const x of m.clips) { x.start = t; t += x.dur; } } else { const pr = m.clips[idx - 1]; c.start = Math.max(at ?? 0, pr ? pr.start + pr.dur : 0); for (let k = idx + 1; k < m.clips.length; k++) { const q = m.clips[k - 1]; if (m.clips[k].start < q.start + q.dur) m.clips[k].start = q.start + q.dur; } }
}

// ---- 編集
const maxSrc = (c) => { const m = c.mid && media(c.mid); return m && m.kind !== 'image' ? m.dur : Infinity; };
export function splitClip(track, c, t) {
  const lt = snapF(t) - c.start; if (lt < 0.03 || lt > c.dur - 0.03) return null;
  const r = clone(c); r.id = uid(); r.start = c.start + lt; r.dur = c.dur - lt;
  if (c.in != null && c.freeze == null) r.in = srcTime(c, lt);
  if (c.curve) { const k = lt / c.dur; r.curve = cropCurve(c.curve, k, 1); c.curve = cropCurve(c.curve, 0, k); }
  shiftKeys(r, -lt, r.dur); shiftKeys(c, 0, lt);
  c.dur = lt; delete c.tr; r.fadeIn = 0; c.fadeOut = 0;
  if (c.anim) { r.anim = { ...r.anim, in: null }; c.anim = { ...c.anim, out: null }; }
  if (c.text?.anim) { r.text.anim = { ...r.text.anim, in: null }; c.text.anim = { ...c.text.anim, out: null }; }
  if (c.words) { r.words = c.words.filter((w) => w.b > lt).map((w) => ({ ...w, a: Math.max(0, w.a - lt), b: w.b - lt })); c.words = c.words.filter((w) => w.a < lt); if (c.words.length && r.words.length) { c.text.s = c.words.map((w) => w.s).join(''); r.text.s = r.words.map((w) => w.s).join(''); } }
  track.clips.splice(track.clips.indexOf(c) + 1, 0, r); return r;
}
export function split(t = S.t) {
  let ids = [...S.sel].filter((i) => { const c = find(i)?.clip; return c && inClip(c, t); });
  if (!ids.length) { const c = mainTrack().clips.find((c) => inClip(c, t)); if (c) ids = [c.id]; }
  if (!ids.length) return false; const nw = [];
  commit((p) => { const gm = {}; for (const i of ids) { const { clip, track } = find(i, p), r = splitClip(track, clip, t); if (r) { if (r.group) r.group = gm[r.group] ||= uid(); nw.push(r.id); } } return nw.length ? undefined : false; });
  if (nw.length) { S.sel = new Set(); select(nw[nw.length - 1]); } return nw.length > 0;
}
export function removeClips(ids = [...S.sel]) { if (!ids.length) return; commit((p) => { for (const t of p.tracks) if (!t.locked) t.clips = t.clips.filter((c) => !ids.includes(c.id)); }); bus.emit('select', {}); }
export function trimTo(side, t = S.t) { const c = cur(); if (!c || !inClip(c, t)) return false; commit(() => trim(c, side, side === 'l' ? t - c.start : t - (c.start + c.dur))); }
/** 端をドラッグした時のトリム。d は秒 */
export function trim(c, side, d) {
  const mx = maxSrc(c), min = 1 / S.proj.fps;
  if (side === 'l') {
    let nd = Math.max(c.dur - d, min); if (c.in != null && c.freeze == null && mx < Infinity) nd = Math.min(nd, c.dur + durFor({ ...c, dur: c.dur }, c.in));
    const shift = c.dur - nd; if (c.in != null && c.freeze == null && mx < Infinity) c.in = Math.max(0, srcTime(c, shift));
    if (c.curve && shift > 0) c.curve = cropCurve(c.curve, shift / c.dur, 1);
    for (const k in c.kf || {}) c.kf[k].forEach((q) => (q.t -= shift)); if (c.words) c.words.forEach((w) => { w.a -= shift; w.b -= shift; });
    c.start += shift; c.dur = nd;
  } else {
    let nd = Math.max(c.dur + d, min); if (mx < Infinity && c.freeze == null) nd = Math.min(nd, durFor(c, mx - (c.in || 0)));
    if (c.curve && nd < c.dur) c.curve = cropCurve(c.curve, 0, nd / c.dur);
    c.dur = nd;
  }
}
export function duplicate() {
  const ids = [...S.sel], nw = [], gm = {}; if (!ids.length) return;
  commit((p) => { for (const i of ids) { const { clip, track } = find(i, p), r = clone(clip); r.id = uid(); delete r.tr; if (r.group) r.group = gm[r.group] ||= uid(); nw.push(r.id); r.start = clip.start + clip.dur; if (track.type === 'main') { track.clips.splice(track.clips.indexOf(clip) + 1, 0, r); r.start = clip.start + clip.dur - 1e-4; } else place(p, r, track.type); } });
  select(nw);
}
/** 繰り返す: 選択クリップを合計 n 回ぶん並べる */
export function repeatClip(n) {
  const c = cur(); if (!c) return; commit((p) => { const { track } = find(c.id, p); let at = track.clips.indexOf(c) + 1; const shift = c.dur * (n - 1);
    if (track.type !== 'main') track.clips.slice(at).forEach((x) => (x.start += shift)); else if (!p.magnet) track.clips.slice(at).forEach((x) => (x.start += shift));
    for (let i = 1; i < n; i++) { const r = clone(c); r.id = uid(); delete r.tr; r.start = c.start + c.dur * i - (track.type === 'main' ? 1e-4 : 0); track.clips.splice(at++, 0, r); } });
}
export function freeze(dur = 3) {
  const t = S.t, c = [cur(), mainTrack().clips.find((c) => inClip(c, t))].find((c) => c && c.type === 'video' && inClip(c, t) && c.freeze == null); if (!c) return null; let id;
  commit((p) => { const { track } = find(c.id, p), lt = clamp(t - c.start, 0, c.dur - 1e-3), st = srcTime(c, lt), f = clone(c), base = ['x', 'y', 'scale', 'sx', 'sy', 'rot', 'op']; f.id = id = uid(); f.freeze = st; f.dur = dur; f.vol = 0; delete f.curve; delete f.tr; f.kf = {}; base.forEach((k) => (f[k] = pv(c, k, lt, f[k]))); if (f.anim) f.anim = {};
    const r = splitClip(track, c, t); const i = r ? track.clips.indexOf(r) : lt < c.dur / 2 ? track.clips.indexOf(c) : track.clips.indexOf(c) + 1;
    f.start = r ? r.start : lt < c.dur / 2 ? c.start : c.start + c.dur; track.clips.slice(i).forEach((x) => (x.start += dur)); track.clips.splice(i, 0, f); });
  select(id); return id;
}
export function group() { const ids = [...S.sel]; if (ids.length < 2) return; const g = uid(), col = Math.floor(Math.random() * 360); commit(() => ids.forEach((i) => { const c = find(i).clip; c.group = g; c.gcol = col; })); }
export function ungroup() { commit(() => selClips().forEach((c) => { delete c.group; delete c.gcol; })); }
export function copy() { const cs = selClips(); if (!cs.length) return false; const t0 = Math.min(...cs.map((c) => c.start)); S.clipboard = cs.map((c) => ({ c: clone(c), off: c.start - t0, type: find(c.id).track.type })); return true; }
export function paste() { if (!S.clipboard) return; const nw = [], gm = {}; commit((p) => S.clipboard.forEach(({ c, off, type }) => { const r = clone(c); r.id = uid(); if (r.group) r.group = gm[r.group] ||= uid(); if (r.mid && !p.media.find((m) => m.id === r.mid)) return; r.start = S.t + off; nw.push(r.id); type === 'main' ? addToMain(p, r, r.start) : place(p, r, type); })); select(nw); }
const STYLE = ['x', 'y', 'scale', 'sx', 'sy', 'rot', 'op', 'fit', 'blend', 'mask', 'key', 'seg', 'filter', 'adj', 'curves', 'hsl', 'lut', 'fx', 'anim', 'mb', 'flipH', 'flipV', 'kf'];
export function copyStyle() { const c = cur(); if (!c) return; S.style = { type: c.type, v: clone(Object.fromEntries(STYLE.map((k) => [k, c[k]]))), text: c.text && clone({ ...c.text, s: undefined }) }; }
export function pasteStyle() { if (!S.style) return; commit(() => selClips().forEach((c) => { for (const k of STYLE) { if (c.type === 'text' && S.style.type !== 'text' && ['x', 'y', 'scale'].includes(k)) continue; const v = S.style.v[k]; v === undefined ? delete c[k] : (c[k] = clone(v)); } if (c.text && S.style.text) c.text = { ...clone(S.style.text), s: c.text.s }; })); }
/** メイン ⇄ オーバーレイ */
export function swapLane() {
  const c = cur(); if (!c || !['video', 'image'].includes(c.type)) return;
  commit((p) => { const { track } = find(c.id, p); track.clips.splice(track.clips.indexOf(c), 1); delete c.tr; if (track.type === 'main') place(p, c, 'ov'); else addToMain(p, c, c.start); });
}
export function moveLayer(dir) { const c = cur(); if (!c) return; commit((p) => { const { track } = find(c.id, p), i = p.tracks.indexOf(track), j = i + dir; if (track.type === 'main' || track.type === 'au' || j < 1 || j >= p.tracks.length || p.tracks[j].type === 'au') return false; [p.tracks[i], p.tracks[j]] = [p.tracks[j], p.tracks[i]]; }); }
/** 動画から音声を切り離す */
export function detachAudio() { const c = cur(); if (!c || c.type !== 'video' || !media(c.mid)?.hasAudio) return false; let id; commit((p) => { const a = newClip('audio', { ...clone({ mid: c.mid, in: c.in, speed: c.speed, curve: c.curve, start: c.start, dur: c.dur, vol: c.vol, fadeIn: c.fadeIn, fadeOut: c.fadeOut, voice: c.voice, denoise: c.denoise, eq: c.eq, pitch: c.pitch }), name: media(c.mid).name + ' の音声' }); if (c.kf?.vol) a.kf = { vol: clone(c.kf.vol) }; id = a.id; c.vol = 0; if (c.kf) delete c.kf.vol; place(p, a, 'au'); }); select(id); return true; }

/** 指定範囲 [[a,b]...] をまとめて切り取り、後ろを詰める */
export function cutRanges(p, ranges, { tid = null } = {}) {
  ranges = ranges.map(([a, b]) => [Math.round(a * p.fps) / p.fps, Math.round(b * p.fps) / p.fps]).filter(([a, b]) => b - a > 1 / p.fps).sort((x, y) => y[0] - x[0]);
  for (const [a, b] of ranges) for (const t of p.tracks) {
    const L = b - a, cut = tid ? t.id === tid : t.type === 'main';
    if (cut) { for (const at of [a, b]) { const c = t.clips.find((c) => at > c.start + 0.01 && at < c.start + c.dur - 0.01); if (c) splitClip(t, c, at); } t.clips = t.clips.filter((c) => !(c.start >= a - 0.005 && c.start + c.dur <= b + 0.005)); t.clips.forEach((c) => { if (c.start >= b - 0.005) c.start -= L; }); }
    else if (!tid) t.clips = t.clips.filter((c) => { if (c.start >= b - 0.005) c.start -= L; else if (t.type !== 'au') { const e = c.start + c.dur, ov = Math.min(e, b) - Math.max(c.start, a); if (ov > 0) { if (c.dur - ov < 0.08) return false; c.dur -= ov; if (c.start > a) c.start = a; } } return true; });
  }
}

// ---- 値の変更（キーフレームがあれば再生位置のキーを更新）
export const lt = (c) => clamp(S.t - c.start, 0, c.dur);
export function setProp(c, p, v) { if (!c) return; const ks = c.kf?.[p]; if (ks?.length) setKey(c, p, lt(c), v); else setPath(c, p, v); }
export const val = (c, p, def) => pv(c, p, lt(c), def);
export const hasKeyAt = (c, props) => keyTimes(c, props).some((t) => Math.abs(t - lt(c)) < 0.5 / S.proj.fps + 0.005);
export function toggleKey(c, props) {
  const t = Math.round(lt(c) * 1000) / 1000;
  commit(() => {
    if (hasKeyAt(c, props)) for (const p of props) { if (!c.kf?.[p]) continue; const v = pv(c, p, t); c.kf[p] = c.kf[p].filter((k) => Math.abs(k.t - t) > 0.5 / S.proj.fps + 0.005); if (!c.kf[p].length) { delete c.kf[p]; setPath(c, p, v); } }
    else for (const p of props) { const v = pv(c, p, t); if (typeof v === 'number') setKey(c, p, t, v); }
  });
}
export const POSE = ['x', 'y', 'scale', 'sx', 'sy', 'rot', 'op'];
