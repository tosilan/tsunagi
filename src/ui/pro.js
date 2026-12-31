// プロ向けの編集機能（どれも、つなぎの仕組みに合わせて一から作ったもの）
//  - テキストで編集: 文字起こしの文章を選んで消すと、その部分の映像が詰めてカットされる
//  - シーン検出: 1本につながった動画の、場面が切り替わる所を見つけて分割する
//  - 曲の長さ合わせ（リミックス）: 曲の流れが自然につながる小節で切り貼りして、映像の長さにそろえる
//  - ラウドネス: 放送・配信の基準（BS.1770 の測り方）で音量をそろえる
//  - 色合わせ: 別のクリップの色味に近づくよう、色調整の値を自動で決める
//  - オートリフレーム: 縦・正方形にした時、人物が画面から外れないように横位置を追いかける
//  - クリップ一覧 / 機能を探す
import { h, clamp, fmt, sleep } from '../core/util.js';
import { S, bus, media, find, cur, commit, select, mainTrack, allClips, projDur, cutRanges, splitClip, place, isVisual, snapF } from '../core/store.js';
import { srcLen, srcTime, localTime, setKey } from '../core/time.js';
import { pcmOf, FrameReader, imageReady } from '../core/media.js';
import { detectBeats, fft } from '../audio/dsp.js';
import { audio } from '../audio/engine.js';
import { personBox } from '../ai/segment.js';
import * as CAP from '../ai/captions.js';
import { ic, btn, ib, toast, task, slider, seg, field, toggle, sect, dialog } from './widgets.js';
import { seekTo, pause, ui } from './preview.js';
import { redraw } from './timeline.js';
import { PANELS as P } from './panels.js';
import { TOOLS, runTool, ctxOf } from './tools.js';

const C = cur, open = (id) => bus.emit('open-panel', id), rer = () => bus.emit('rerender');
const need = (t) => h('p.empty', t), is = (...t) => C() && t.includes(C().type);
const T = (id, n, i, o) => ({ id, n, i, ...o });
const dB = (v) => (v <= 1e-9 ? -120 : 20 * Math.log10(v));

// =====================================================================
// テキストで編集
// =====================================================================
const FILLER = /^(?:え[ーっ]*と?|ええ[ーっ]*と?|えっ?と|あ[ーっ]+|あの[ーぉお]*|その[ーぉお]+|うー*ん|ん[ーっ]+|ま[ぁあ]+|まー+|um+|uh+|er+|hmm+)[、,。]?$/i;
function tokens() {
  const out = []; for (const c of CAP.captions()) { const ws = c.words?.length ? c.words : [{ a: 0, b: c.dur, s: c.text.s, whole: 1 }]; ws.forEach((w, i) => out.push({ k: c.id + ':' + i, cid: c.id, i, a: c.start + w.a, b: c.start + Math.max(w.a + 0.02, w.b), s: w.s, whole: !!w.whole })); }
  return out.sort((x, y) => x.a - y.a);
}
/** 選んだ言葉の区間を、前後の間に少しだけ広げてまとめる */
function rangesOf(toks, sel) {
  const R = []; let cur0 = null;
  toks.forEach((t, n) => { if (!sel.has(t.k)) { cur0 = null; return; } const pv = toks[n - 1], nx = toks[n + 1], a = t.a - (pv ? Math.min(0.08, Math.max(0, (t.a - pv.b) / 2)) : 0.08), b = t.b + (nx ? Math.min(0.08, Math.max(0, (nx.a - t.b) / 2)) : 0.08); if (cur0) cur0[1] = b; else R.push((cur0 = [Math.max(0, a), b])); });
  return R;
}
export function cutWords(keys) {
  const toks = tokens(), sel = new Set(keys), R = rangesOf(toks, sel); if (!R.length) return 0;
  commit((p) => {
    // 区間の後ろにある時刻は、消した長さだけ前へ
    const map = (t) => { let d = 0; for (const [a, b] of R) if (t >= b - 1e-4) d += b - a; return t - d; };
    const keep = new Map();
    for (const t of p.tracks) for (const c of t.clips) { if (!(c.type === 'text' && c.cap)) continue; const mine = toks.filter((x) => x.cid === c.id); if (!mine.some((x) => sel.has(x.k))) { if (c.words?.length) keep.set(c.id, mine.map((x) => ({ a: x.a, b: x.b, s: x.s }))); continue; } const left = mine.filter((x) => !sel.has(x.k) && !x.whole); keep.set(c.id, left.length ? left.map((x) => ({ a: x.a, b: x.b, s: x.s })) : null); }
    for (const t of p.tracks) t.clips = t.clips.filter((c) => keep.get(c.id) !== null);
    cutRanges(p, R);
    for (const t of p.tracks) for (const c of t.clips) { const w = keep.get(c.id); if (!w) continue; c.words = w.map((x) => ({ a: Math.max(0, map(x.a) - c.start), b: Math.max(0, map(x.b) - c.start), s: x.s })); c.text.s = w.map((x) => x.s).join(''); }
  });
  return R.reduce((s, [a, b]) => s + b - a, 0);
}
P.tbe = { t: 'テキストで編集', add: 1, r: () => {
  const toks = tokens();
  if (!toks.length) return [h('p', '話している言葉を文章にして、文章を消すように動画をカットできます。'), btn('文字起こしを始める', 'captions', () => { ui.capNew = true; open('caption'); }, 'pri'), h('p.mut', '起こした文章は字幕としても使えます。字幕を出したくない時は、字幕の段の目のマークで隠せます。')];
  const st = (ui.tbe ||= { sel: new Set(), anchor: null }); for (const k of [...st.sel]) if (!toks.some((t) => t.k === k)) st.sel.delete(k);
  const box = h('div.tbe', { role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': '文字起こし' }), info = h('p.mut.tbeinfo'), els = new Map();
  const paint = () => { for (const [k, e] of els) { const on = st.sel.has(k); e.classList.toggle('on', on); e.setAttribute('aria-selected', String(on)); } const R = rangesOf(toks, st.sel), L = R.reduce((s, [a, b]) => s + b - a, 0); info.textContent = st.sel.size ? `${st.sel.size}語・${L.toFixed(1)}秒を選択中` : '言葉をタップすると選べます。続けて別の言葉をタップすると、その間をまとめて選びます。'; cutB.disabled = !st.sel.size; };
  const range = (a, b) => { const i = toks.findIndex((x) => x.k === a), j = toks.findIndex((x) => x.k === b); const [p, q] = i < j ? [i, j] : [j, i]; st.sel = new Set(toks.slice(p, q + 1).map((x) => x.k)); };
  const tapSel = (t, ext) => { if (ext && st.anchor) range(st.anchor, t.k); else if (!st.sel.size || !st.anchor) { st.sel = new Set([t.k]); st.anchor = t.k; } else if (st.sel.has(t.k)) { if (st.sel.size === 1) { st.sel.clear(); st.anchor = null; } else { st.sel = new Set([t.k]); st.anchor = t.k; } } else range(st.anchor, t.k); paint(); };
  let lastC = null, para = null, drag = null, mouse = false;
  for (const t of toks) {
    if (t.cid !== lastC) { lastC = t.cid; para = h('p.tbel', h('button.tm', { type: 'button', tabindex: -1, onclick: () => seekTo(t.a + 0.01) }, fmt(t.a, 30, false))); box.append(para); }
    const e = h('span.w', { role: 'option', tabindex: 0, class: FILLER.test(t.s.trim()) ? 'fl' : '', 'data-k': t.k }, t.s);
    e.onpointerdown = (ev) => { if (ev.pointerType !== 'mouse' || ev.button) return; ev.preventDefault(); if (ev.shiftKey && st.anchor) range(st.anchor, t.k); else { st.sel = new Set([t.k]); st.anchor = t.k; } drag = t; mouse = true; paint(); };
    e.onclick = () => { if (!mouse) tapSel(t); mouse = false; seekTo(t.a + 0.01); };
    e.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tapSel(t, ev.shiftKey); } else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); go(); } };
    els.set(t.k, e); para.append(e);
  }
  box.onpointermove = (ev) => { if (!drag || ev.pointerType !== 'mouse' || !(ev.buttons & 1)) return; const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.w'); const t = el && toks.find((x) => x.k === el.dataset.k); if (t) { range(drag.k, t.k); paint(); } };
  addEventListener('pointerup', () => setTimeout(() => (drag = null)), { once: true, capture: true });
  const go = () => { if (!st.sel.size) return; const n = st.sel.size, L = cutWords([...st.sel]); st.sel.clear(); st.anchor = null; rer(); if (L) toast(`${n}語・${L.toFixed(1)}秒をカットしました`, ['元に戻す', () => bus.emit('act', 'undo')]); };
  const cutB = btn('選んだ部分をカット', 'scissors', go, 'pri');
  const fill = toks.filter((t) => FILLER.test(t.s.trim()));
  const off = bus.on('time', () => { if (!box.isConnected) return off(); const t = toks.find((x) => S.t >= x.a && S.t < x.b); box.querySelector('.w.now')?.classList.remove('now'); if (t) els.get(t.k)?.classList.add('now'); });
  paint();
  return [info, h('div.row.gap.wrap', cutB, btn('選択を解除', 'x', () => { st.sel.clear(); st.anchor = null; paint(); }, 'sm'), fill.length ? btn(`言いよどみを選ぶ（${fill.length}）`, 'filter', () => { st.sel = new Set(fill.map((t) => t.k)); st.anchor = null; paint(); }, 'sm') : ''), box, h('p.mut', '「えー」「あのー」などの言いよどみは色が薄く表示されます。長い間（ま）は「無音カット」でまとめて詰められます。'), btn('無音カットを開く', 'audio-lines', () => open('silence'), 'sm')];
} };

// =====================================================================
// シーン検出
// =====================================================================
const FW = 48, FH = 27;
function feat(g, img) {
  g.drawImage(img, 0, 0, FW, FH); const d = g.getImageData(0, 0, FW, FH).data, hs = new Float32Array(48), bl = new Float32Array(48); // 色の分布（明るさ16・色差16+16）と、6×8 のブロックの明るさ
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const o = (y * FW + x) * 4, r = d[o], gg = d[o + 1], b = d[o + 2], Y = 0.299 * r + 0.587 * gg + 0.114 * b, U = (b - Y) * 0.565 + 128, V = (r - Y) * 0.713 + 128; hs[Math.min(15, Y >> 4)]++; hs[16 + Math.min(15, clamp(U, 0, 255) >> 4)]++; hs[32 + Math.min(15, clamp(V, 0, 255) >> 4)]++; bl[Math.min(5, ((y * 6) / FH) | 0) * 8 + Math.min(7, ((x * 8) / FW) | 0)] += Y; }
  const n = FW * FH; for (let i = 0; i < 48; i++) hs[i] /= n; for (let i = 0; i < 48; i++) bl[i] /= n / 48; return { hs, bl };
}
const fdist = (a, b) => { let h0 = 0, b0 = 0; for (let i = 0; i < 48; i++) { h0 += Math.abs(a.hs[i] - b.hs[i]); b0 += Math.abs(a.bl[i] - b.bl[i]); } return (h0 / 6) * 0.55 + (b0 / 48 / 255) * 0.45 * 2.2; };
export async function detectScenes(c, { sens = 0.5, onp, sig } = {}) {
  const m = media(c.mid), rd = await new FrameReader(m, { width: 96, height: 54, fit: 'fill' }).init(), cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const g = cv.getContext('2d', { willReadFrequently: true });
  try {
    const s0 = c.in, s1 = c.in + srcLen(c), len = s1 - s0, step = len > 1200 ? 0.5 : len > 300 ? 0.25 : 0.125, fps = m.fps || 30; const ts = [], ds = []; let prev = null;
    for (let t = s0; t < s1 - 0.02; t += step) { if (sig?.aborted) throw Error('中止しました'); const f = await rd.get(t); if (!f) continue; const ft = feat(g, f); ds.push(prev ? fdist(prev, ft) : 0); ts.push(t); prev = ft; if (ts.length % 20 === 0) { onp?.((t - s0) / len); await sleep(0); } }
    const thr = 0.5 - 0.36 * sens, cuts = [];
    for (let i = 1; i < ds.length; i++) {
      const win = ds.slice(Math.max(1, i - 12), i + 13).sort((a, b) => a - b), med = win[win.length >> 1] || 0;
      if (ds[i] < thr || ds[i] < med * 2.6 + 0.04) continue; if (ds[i] < Math.max(ds[i - 1] || 0, ds[i + 1] || 0)) continue;
      // 間のコマを細かく見て、切り替わった瞬間を決める
      let best = ts[i], bv = -1, pf = null; for (let t = ts[i - 1]; t <= ts[i] + 1e-6; t += 1 / fps) { const f = await rd.get(t); if (!f) continue; const ft = feat(g, f); if (pf) { const v = fdist(pf, ft); if (v > bv) { bv = v; best = t; } } pf = ft; }
      if (!cuts.length || best - cuts[cuts.length - 1] > 0.6) cuts.push(best);
    }
    return cuts.map((st) => c.start + localTime(c, st)).filter((t) => t > c.start + 0.1 && t < c.start + c.dur - 0.1);
  } finally { await rd.close(); }
}
P.scene = { t: 'シーン検出', r: () => {
  const c = C(); if (!is('video')) return need('1本につながった動画を選ぶと、場面が切り替わる所を見つけて分割できます');
  const st = (ui.scn ||= {}); if (st.cid !== c.id) Object.assign(st, { cid: c.id, cuts: null, sens: st.sens ?? 0.5 });
  const run = async () => { pause(); const r = await task('場面の切り替わりを探しています', (p) => detectScenes(C(), { sens: st.sens, onp: (v) => p.set(v), sig: p.sig })); if (!r) return; st.cuts = r; rer(); toast(r.length ? `${r.length}か所の切り替わりを見つけました` : '切り替わりは見つかりませんでした。感度を上げてみてください'); };
  const doSplit = () => { const L = [...st.cuts].sort((a, b) => b - a); let n = 0; commit((p) => { for (const t of L) { const f = find(c.id, p); if (f && splitClip(f.track, f.clip, t)) n++; } }); toast(`${n}か所で分割しました`, ['元に戻す', () => bus.emit('act', 'undo')]); st.cuts = null; rer(); };
  const doMark = () => { commit((p) => { for (const t of st.cuts) if (!p.marks.some((m) => Math.abs(m.t - t) < 0.05)) p.marks.push({ t: snapF(t), c: '#7fd0ff' }); }); toast(`${st.cuts.length}か所にしるしを付けました`); };
  return [h('p', '動画の中で場面が変わる所（カメラの切り替え・編集でつないだ所）を探します。'), slider({ n: '感度', def: 0.5, get: () => st.sens, set: (v) => { st.sens = v; }, f: (v) => (v < 0.34 ? 'はっきりした切り替えだけ' : v > 0.66 ? '小さな変化も' : 'ふつう') }), btn(st.cuts ? 'もう一度探す' : '切り替わりを探す', 'scan-line', run, st.cuts ? 'sm' : 'pri'),
    st.cuts && st.cuts.length ? [sect(`${st.cuts.length}か所`, h('div.chips', st.cuts.map((t) => h('button', { type: 'button', onclick: () => seekTo(t + 0.01) }, fmt(t, S.proj.fps))))), h('div.row.gap.wrap', btn('この位置で分割', 'scissors', doSplit, 'pri'), btn('しるしだけ付ける', 'map-pin', doMark, 'sm'))] : ''];
} };

// =====================================================================
// 曲の長さ合わせ（リミックス）
// =====================================================================
/** 拍ごとの音色（12帯の強さ）と音量 */
async function beatFeatures(pcm, beats, onp) {
  const sr = pcm.sr, D = Math.max(1, Math.round(sr / 11025)), fs = sr / D, N = 2048, c = pcm.ch, re = new Float64Array(N), im = new Float64Array(N), edges = [], F = [];
  for (let k = 0; k <= 12; k++) edges.push(Math.round((60 * 2 ** ((k * Math.log2(5000 / 60)) / 12) * N) / fs));
  for (let b = 0; b < beats.length - 1; b++) {
    const a = beats[b], e = beats[b + 1], v = new Float32Array(13), steps = Math.max(1, Math.floor(((e - a) * fs) / N)); let n = 0;
    for (let s = 0; s < steps; s++) { const o = Math.floor(a * fs) + s * N; if ((o + N) * D >= pcm.len) break; for (let i = 0; i < N; i++) { const j = (o + i) * D; re[i] = ((c[0][j] + (c[1] ? c[1][j] : c[0][j])) / 65536) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; } fft(re, im); for (let k = 0; k < 12; k++) { let s2 = 0; for (let q = edges[k]; q < Math.max(edges[k] + 1, edges[k + 1]); q++) s2 += re[q] * re[q] + im[q] * im[q]; v[k] += Math.log1p(s2 * 50); } n++; }
    if (n) for (let k = 0; k < 12; k++) v[k] /= n; let s = 0; for (let k = 0; k < 12; k++) s += v[k]; v[12] = s / 12; F.push(v); if (b % 64 === 0) { onp?.(b / beats.length); await sleep(0); }
  }
  return F;
}
const bdist = (F, i, j, w = 4) => { let s = 0, n = 0; for (let k = -w; k < w; k++) { const a = F[i + k], b = F[j + k]; if (!a || !b) { s += 3; n++; continue; } let d = 0; for (let q = 0; q < 13; q++) d += (a[q] - b[q]) ** 2; s += Math.sqrt(d) * (k === -1 || k === 0 ? 2 : 1); n += k === -1 || k === 0 ? 2 : 1; } return s / n; };
/** 曲を target 秒にする切り貼りの計画。戻り値: [[元の始め, 元の終わり], ...] */
export async function planRemix(m, from, target, onp) {
  const pcm = await pcmOf(m, (v) => onp?.(v * 0.3)); if (!pcm) throw Error('音を読み込めませんでした');
  const r = await detectBeats(pcm, (v) => onp?.(0.3 + v * 0.3)); const beats = r.beats.filter((t) => t >= from - 0.01); if (beats.length < 24) throw Error('拍がはっきりしないため、切り貼りする位置を決められませんでした');
  const F = await beatFeatures(pcm, beats, (v) => onp?.(0.6 + v * 0.35)); let end = m.dur; // 曲の最後の無音は数えない
  { const sr = pcm.sr, c = pcm.ch[0]; let i = Math.min(c.length, Math.floor(m.dur * sr)) - 1; while (i > 0 && Math.abs(c[i]) < 160) i--; end = Math.max(from + 1, i / sr + 0.15); }
  const full = end - from; if (Math.abs(full - target) < 0.25) return { segs: [[from, from + target]], bpm: r.bpm, err: 0 };
  const per = (beats.at(-1) - beats[0]) / (beats.length - 1), B = beats.length, best = { s: 1e9 };
  if (full > target) { // 途中の小節をまるごと抜く
    const R = full - target;
    for (let i = 8; i < B - 8; i++) for (let j = i + 4; j < B - 4; j += 4) { const rem = beats[j] - beats[i], err = rem - R; if (err > 0.15) break; if (err < -per * 4.5) continue; const s = bdist(F, i, j) + Math.abs(err) * 0.9; if (s < best.s) Object.assign(best, { s, i, j, err }); }
    if (best.i == null) return { segs: [[from, from + target]], bpm: r.bpm, err: 0, plain: true };
    return { segs: [[from, beats[best.i]], [beats[best.j], end]], bpm: r.bpm, err: -best.err, cut: [beats[best.i], beats[best.j]] };
  }
  // 足りない時: よく似た所へ戻って、ひとかたまりを繰り返す
  const R = target - full;
  for (let i = 12; i < B - 4; i++) for (let j = i - 4; j >= 4; j -= 4) { const add = beats[i] - beats[j]; const k = Math.max(1, Math.round(R / add)); if (k > 6) continue; const err = add * k - R; if (err < -0.15 || err > per * 4.5) continue; const s = bdist(F, i, j) + Math.abs(err) * 0.9 + (k - 1) * 0.3; if (s < best.s) Object.assign(best, { s, i, j, k, err }); }
  if (best.i == null) throw Error('つなげやすい場所が見つかりませんでした');
  const segs = [[from, beats[best.i]]]; for (let q = 1; q < best.k; q++) segs.push([beats[best.j], beats[best.i]]); segs.push([beats[best.j], end]);
  return { segs, bpm: r.bpm, err: -best.err, loop: [beats[best.j], beats[best.i], best.k] };
}
P.remix = { t: '曲の長さ合わせ', r: () => {
  const c = C(); if (!is('audio')) return need('BGMにする音楽（オーディオのクリップ）を選んでください');
  const m = media(c.mid), st = (ui.rmx ||= {}); if (st.cid !== c.id) Object.assign(st, { cid: c.id, len: Math.round(Math.max(1, mainTrack().clips.length ? mainTrack().clips.reduce((e, x) => Math.max(e, x.start + x.dur), 0) - c.start : projDur() - c.start) * 10) / 10 });
  const go = async () => {
    pause(); const sp = c.speed || 1, r = await task('曲の流れを調べています', (p) => planRemix(m, c.in, st.len * sp, (v) => p.set(v))); if (!r) return;
    const fx = 0.012; commit((p) => {
      const f = find(c.id, p); if (!f) return false; const base = f.clip, tr = f.track; tr.clips = tr.clips.filter((x) => x.id !== base.id); let t = base.start; const gid = 'rmx' + base.id;
      r.segs.forEach(([a, b], n) => { const d = (b - a) / sp, x = { ...JSON.parse(JSON.stringify(base)), id: n ? base.id + 'r' + n : base.id, start: t, in: a, dur: d, fadeIn: n ? fx : base.fadeIn, fadeOut: n < r.segs.length - 1 ? fx : base.fadeOut, group: gid, gcol: 200 }; delete x.kf; delete x.beats; delete x.bd; if (n === r.segs.length - 1 && t + d > base.start + st.len + 0.05) { x.dur = base.start + st.len - t; x.fadeOut = Math.min(2, x.dur / 3); } tr.clips.push(x); t += x.dur; });
      tr.clips.sort((a, b) => a.start - b.start);
    }, { raw: true });
    toast(r.plain ? '自然につなげる所が見つからなかったため、最後をフェードアウトして長さをそろえました' : r.loop ? `一部を${r.loop[2]}回くり返して、${fmt(st.len, 30, false)}にしました` : `途中の${fmt(r.cut[1] - r.cut[0], 30, false)}を抜いて、${fmt(st.len, 30, false)}にしました（${r.bpm} BPM）`, ['元に戻す', () => bus.emit('act', 'undo')]); rer();
  };
  return [h('p', '曲の始まりと終わりはそのままに、途中の小節を抜いたりくり返したりして、指定した長さにします。つなぎ目は音の流れが似ている拍を選びます。'),
    slider({ n: '仕上がりの長さ', min: 3, max: Math.max(30, Math.ceil(projDur() * 2)), step: 0.1, def: st.len, get: () => st.len, set: (v) => { st.len = v; }, f: (v) => fmt(v, 30, false) }),
    h('div.row.gap.wrap', btn('動画の長さに合わせる', 'ruler', () => { const e = mainTrack().clips.reduce((q, x) => Math.max(q, x.start + x.dur), 0) || projDur(); st.len = Math.max(3, Math.round((e - c.start) * 10) / 10); rer(); }, 'sm'), btn('長さを合わせる', 'wand-sparkles', go, 'pri')),
    h('p.mut', `今の長さ ${fmt(c.dur, 30, false)} ／ 曲全体 ${fmt(m.dur, 30, false)}`)];
} };

// =====================================================================
// ラウドネス（ITU-R BS.1770 の測り方: K特性 → 400ms の区間 → 2段階のゲート）
// =====================================================================
function kFilters(fs) {
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan((Math.PI * f0) / fs); const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
  const s1 = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan((Math.PI * f0) / fs); const d = 1 + K / Q + K * K;
  return [s1, [1, -2, 1, (2 * (K * K - 1)) / d, (1 - K / Q + K * K) / d]];
}
/** chans: Float32Array か Int16Array の配列。戻り値 { lufs, peak(dBFS) } */
export function loudness(chans, fs, a = 0, b = chans[0].length, scale = 1) {
  const fl = kFilters(fs), blk = Math.round(fs * 0.4), hop = Math.round(fs * 0.1), n = Math.max(0, b - a), nb = n >= blk ? Math.floor((n - blk) / hop) + 1 : 0; if (!nb) return { lufs: -Infinity, peak: -Infinity };
  const hopE = new Float64Array(Math.ceil(n / hop) + 1); let peak = 0;
  for (const ch of chans.slice(0, 2)) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, z1 = 0, z2 = 0; const [p, q] = fl; for (let i = 0; i < n; i++) { const x = ch[a + i] * scale; const ax = Math.abs(x); if (ax > peak) peak = ax; const y = p[0] * x + p[1] * x1 + p[2] * x2 - p[3] * y1 - p[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; const z = q[0] * y + q[1] * u1 + q[2] * u2 - q[3] * z1 - q[4] * z2; u2 = u1; u1 = y; z2 = z1; z1 = z; hopE[(i / hop) | 0] += z * z; } }
  const dm = chans.length === 1 ? 2 : 1, ms = new Float64Array(nb); for (let k = 0; k < nb; k++) { let s = 0; for (let j = 0; j < 4; j++) s += hopE[k + j]; ms[k] = (s * dm) / blk; }
  const L = (v) => -0.691 + 10 * Math.log10(v), gated = [...ms].filter((v) => L(v) > -70); if (!gated.length) return { lufs: -Infinity, peak: dB(peak) };
  const rel = L(gated.reduce((s, v) => s + v, 0) / gated.length) - 10, g2 = gated.filter((v) => L(v) > rel);
  return { lufs: L(g2.reduce((s, v) => s + v, 0) / g2.length), peak: dB(peak) };
}
async function clipLoud(c) { const m = media(c.mid); const pcm = await pcmOf(m); if (!pcm) return null; const a = Math.floor(c.in * pcm.sr), b = Math.min(pcm.len, Math.floor((c.in + srcLen(c)) * pcm.sr)); return loudness(pcm.ch, pcm.sr, a, b, 1 / 32768); }
const TARGETS = [['web', 'YouTube・SNS', -14], ['pod', 'ポッドキャスト', -16], ['tv', 'テレビ（ARIB TR-B32）', -24], ['soft', '控えめ', -20]];
const audible = () => allClips().filter((c) => (c.type === 'video' || c.type === 'audio') && media(c.mid)?.hasAudio && c.dur >= 1.5);
const isBgm = (c) => !!(c.bgm || c.duck === false || (c.type === 'audio' && (media(c.mid)?.lib === 'bgm' || /bgm|music|音楽/i.test(media(c.mid)?.name || ''))));
P.loud = { t: '音量（ラウドネス）をそろえる', add: 1, r: () => {
  const st = (ui.loud ||= { tg: 'web', bgm: true, res: null }), tgt = () => TARGETS.find((t) => t[0] === st.tg)[2], sel = C(), one = sel && (sel.type === 'video' || sel.type === 'audio') && media(sel.mid)?.hasAudio;
  const out = h('div.lmeter'), show = (r) => { if (!r) return; const ok = Math.abs(r.lufs - tgt()) <= 1, f = (v) => (isFinite(v) ? v.toFixed(1) : '—'); out.replaceChildren(h('div', h('b', f(r.lufs)), h('small', 'LUFS（全体の大きさ）')), h('div', h('b', f(r.peak)), h('small', 'dBFS（いちばん大きい所）')), h('p.mut', isFinite(r.lufs) ? ok ? '目標どおりです' : r.lufs > tgt() ? `目標より${(r.lufs - tgt()).toFixed(1)}dB大きめです` : `目標より${(tgt() - r.lufs).toFixed(1)}dB小さめです` : '音がありません')); };
  if (st.res) show(st.res);
  const measure = async () => { pause(); const r = await task('全体の音量を測っています', async (p) => { p.set(0.1); const b = await audio.mix(S.proj, 0, projDur(), 48000); p.set(0.7); const ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)); return loudness(ch, 48000); }, { cancel: false }); if (r) { st.res = r; show(r); } };
  const apply = async (list) => {
    pause(); const res = await task('音量を測っています', async (p) => { const out2 = []; for (let i = 0; i < list.length; i++) { out2.push([list[i], await clipLoud(list[i])]); p.set((i + 1) / list.length); } return out2; }, { cancel: false }); if (!res) return;
    let n = 0, lim = 0; commit((p) => { for (const [c0, r] of res) { if (!r || !isFinite(r.lufs)) continue; const c = find(c0.id, p)?.clip; if (!c) continue; const want = tgt() - (st.bgm && isBgm(c) && list.length > 1 ? 9 : 0); let g = 10 ** ((want - r.lufs) / 20); const pk = 10 ** (r.peak / 20); if (pk * g > 0.89) { g = 0.89 / pk; lim++; } const v = clamp(g, 0.05, 4), k = v / (c.vol || 1); c.vol = Math.round(v * 1000) / 1000; if (c.kf?.vol) c.kf.vol.forEach((q) => (q.v = clamp(q.v * k, 0, 4))); n++; } });
    st.res = null; toast(`${n}本の音量を${tgt()} LUFSの基準でそろえました` + (lim ? `（${lim}本は音割れを防ぐため控えめにしました）` : ''), ['元に戻す', () => bus.emit('act', 'undo')]); rer();
  };
  return [h('p', '配信先の基準に合わせて、聞こえる大きさ（ラウドネス）をそろえます。声と音楽の聞こえ方の差も考えて測ります。'),
    field('目標', seg(TARGETS.map(([v, n]) => [v, n]), () => st.tg, (v) => { st.tg = v; rer(); })), h('p.mut', `目標値 ${tgt()} LUFS`),
    toggle('BGMは声より小さめにする（-9dB）', () => st.bgm, (v) => { st.bgm = v; }),
    h('div.row.gap.wrap', one ? btn('選んだクリップをそろえる', 'gauge', () => apply([sel]), 'pri') : '', btn('すべてのクリップをそろえる', 'gauge', () => apply(audible()), one ? 'sm' : 'pri'), btn('全体を測る', 'activity', measure, 'sm')), out];
} };

// =====================================================================
// 色合わせ
// =====================================================================
async function frameOf(c, lt) { const m = media(c.mid); if (c.type === 'image') return imageReady(m); const rd = await new FrameReader(m, { width: 160, height: 90, fit: 'fill' }).init(); try { const f = await rd.get(srcTime(c, lt)); if (!f) return null; const k = document.createElement('canvas'); k.width = 64; k.height = 36; k.getContext('2d').drawImage(f, 0, 0, 64, 36); return k; } finally { await rd.close(); } }
function pixels(img) { const k = document.createElement('canvas'); k.width = 64; k.height = 36; const g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data, out = []; for (let i = 0; i < d.length; i += 4) out.push([d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]); return out; }
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** 色調整の一部（露出・コントラスト・彩度・色温度・色合い）を、描画と同じ式で当てる */
function grade5(c, a) { let [r, g, b] = c; const e = 2 ** (a.exposure * 1.6); r *= e; g *= e; b *= e; const k = 1 + a.contrast * (a.contrast > 0 ? 1.3 : 0.75); r = (r - 0.5) * k + 0.5; g = (g - 0.5) * k + 0.5; b = (b - 0.5) * k + 0.5; r *= (1 + a.temp * 0.32) * (1 + a.tint * 0.12); g *= (1 + a.temp * 0.03) * (1 - a.tint * 0.16); b *= (1 - a.temp * 0.36) * (1 + a.tint * 0.14); const l = lum([r, g, b]), s = 1 + a.saturation; return [l + (r - l) * s, l + (g - l) * s, l + (b - l) * s].map((v) => clamp(v, 0, 1)); }
function stats(px) { let L = 0, L2 = 0, rb = 0, gm = 0, ch = 0; for (const p of px) { const l = lum(p); L += l; L2 += l * l; rb += p[0] - p[2]; gm += p[1] - (p[0] + p[2]) / 2; ch += Math.max(...p) - Math.min(...p); } const n = px.length; return [L / n, Math.sqrt(Math.max(0, L2 / n - (L / n) ** 2)), rb / n, gm / n, ch / n]; }
export function matchColor(srcPx, refPx) {
  const want = stats(refPx), W = [3, 3, 2, 2, 2], a = { exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0 }, keys = Object.keys(a), sub = srcPx.filter((_, i) => i % 3 === 0);
  const cost = () => { const s = stats(sub.map((p) => grade5(p, a))); let e = 0; for (let i = 0; i < 5; i++) e += W[i] * (s[i] - want[i]) ** 2; for (const k of keys) e += 0.002 * a[k] ** 2; return e; };
  let best = cost(); for (const step of [0.2, 0.08, 0.03, 0.01]) for (let it = 0; it < 6; it++) { let moved = false; for (const k of keys) for (const d of [step, -step]) { const v0 = a[k]; a[k] = clamp(v0 + d, -0.8, 0.8); const e = cost(); if (e < best - 1e-7) { best = e; moved = true; } else a[k] = v0; } if (!moved) break; }
  for (const k of keys) a[k] = Math.round(a[k] * 100) / 100; return a;
}
P.cmatch = { t: '色合わせ', r: () => {
  const c = C(); if (!is('video', 'image')) return need('色を直したいクリップを選んでください');
  const others = allClips().filter((x) => x.id !== c.id && (x.type === 'video' || x.type === 'image'));
  if (!others.length) return need('見本にする別の動画・写真を追加してください');
  const go = async (ref) => { pause(); const r = await task('色を比べています', async () => { const [a, b] = await Promise.all([frameOf(c, Math.min(c.dur / 2, Math.max(0, S.t - c.start))), frameOf(ref, ref.dur / 2)]); if (!a || !b) throw Error('映像を読み取れませんでした'); const ra = { exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0, ...(ref.adj || {}) }; return matchColor(pixels(a), pixels(b).map((q) => grade5(q, ra))); }, { cancel: false }); if (!r) return; commit((p) => { const x = find(c.id, p).clip; x.adj = { ...(x.adj || {}), ...r }; }); toast('見本の色味に近づけました。「色調整」で細かく直せます', ['元に戻す', () => bus.emit('act', 'undo')]); };
  return [h('p', '見本にするクリップを選ぶと、明るさ・コントラスト・彩度・色温度を合わせます。別のカメラやスマホで撮った映像の色をそろえる時に便利です。'), h('div.cmlist', others.slice(0, 40).map((x) => h('button.cm', { type: 'button', onclick: () => go(x) }, h('b', media(x.mid)?.name || '素材'), h('small', fmt(x.start, 30, false)))))];
} };

// =====================================================================
// オートリフレーム
// =====================================================================
export async function reframe(c, { onp, sig, every = 0.5, sm = 0.6 } = {}) {
  const m = media(c.mid), rd = await new FrameReader(m, { width: 320, height: Math.round((320 * m.h) / m.w) || 180, fit: 'fill' }).init(), pts = [];
  try { for (let t = 0; t <= c.dur + 1e-3; t += every) { if (sig?.aborted) throw Error('中止しました'); const f = await rd.get(srcTime(c, Math.min(t, c.dur - 0.01))); const b = f && (await personBox(f)); pts.push([t, b ? b.x : null]); onp?.(t / c.dur); } } finally { await rd.close(); }
  const known = pts.filter((p) => p[1] != null); if (!known.length) return null;
  for (const p of pts) if (p[1] == null) p[1] = known.reduce((a, q) => (Math.abs(q[0] - p[0]) < Math.abs(a[0] - p[0]) ? q : a))[1];
  // 小さな揺れは無視して、ゆっくり追う（カメラマンが振るような動き）
  const out = pts.map((p, i) => { let s = 0, w = 0; for (const q of pts) { const k = Math.exp(-(((q[0] - p[0]) / (sm * 2)) ** 2)); s += q[1] * k; w += k; } return [p[0], s / w]; });
  const keep = [out[0]]; for (let i = 1; i < out.length - 1; i++) if (Math.abs(out[i][1] - keep[keep.length - 1][1]) > 0.025) keep.push(out[i]); keep.push(out[out.length - 1]); return keep;
}
P.reframe = { t: 'オートリフレーム', r: () => {
  const c = C(); if (!is('video')) return need('人物が映っている動画を選んでください');
  const m = media(c.mid), p = S.proj, wide = m.w / m.h > p.w / p.h + 0.05;
  const go = async () => { pause(); const k = await task('人物の位置を追っています', (q) => reframe(C(), { onp: (v) => q.set(v), sig: q.sig })); if (!k) { if (k === null) toast('人物を見つけられませんでした'); return; } commit((P2) => { const x = find(c.id, P2).clip; x.fit = 'cover'; const rw = ((m.w * Math.max(p.w / m.w, p.h / m.h)) / p.w) * (x.scale || 1), lim = Math.max(0, (rw - 1) / 2); if (x.kf) delete x.kf.x; for (const [t, u] of k) setKey(x, 'x', t, Math.round(clamp(-(u - 0.5) * rw, -lim, lim) * 1000) / 1000, 'sineIO'); if (k.length === 1) { x.x = x.kf.x[0].v; delete x.kf.x; } }); toast('人物が画面に入るように、横の位置を自動で動かしました', ['元に戻す', () => bus.emit('act', 'undo')]); };
  return [h('p', '横長の動画を縦長や正方形の画面に入れた時、人物が画面から外れないように、映像の横位置を自動で動かします。'), wide ? '' : h('p.warn', 'この動画は画面より横長ではないため、動かす余地がほとんどありません。先に「比率と背景」で縦長などに変えてください。'), btn('人物を追って画面に収める', 'scan-face', go, 'pri'), h('p.mut', '結果は「基本」の横位置にキーフレームとして入ります。あとから1つずつ直せます。')];
} };

// =====================================================================
// クリップ一覧（全部のクリップを時間順に。探して選ぶ）
// =====================================================================
const KIND = { video: ['動画', 'film'], image: ['写真', 'image'], audio: ['音', 'music'], text: ['文字', 'type'], sticker: ['スタンプ', 'smile'], fx: ['エフェクト', 'sparkles'], filter: ['フィルター', 'aperture'], adjust: ['調整', 'sliders-horizontal'] };
const nameOf = (c) => (c.type === 'text' ? c.text?.s?.replace(/\n/g, ' ') || '文字' : media(c.mid)?.name || KIND[c.type]?.[0] || c.type);
P.index = { t: 'クリップ一覧', add: 1, r: () => {
  const st = (ui.idx ||= { q: '', k: 'all' }), list = h('div.idx');
  const draw = () => { const q = st.q.toLowerCase(), L = allClips().filter((c) => (st.k === 'all' || c.type === st.k || (st.k === 'visual' && isVisual(c) && c.type !== 'text')) && (!q || nameOf(c).toLowerCase().includes(q))).sort((a, b) => a.start - b.start); list.replaceChildren(...(L.length ? L.slice(0, 400).map((c) => h('button.ix', { type: 'button', class: S.sel.has(c.id) ? 'on' : '', onclick: () => { select(c.id, { keepPanel: true }); seekTo(c.start + 0.01); draw(); } }, ic(KIND[c.type]?.[1] || 'square', 16), h('span', nameOf(c)), h('small', fmt(c.start, 30, false) + ' ・ ' + c.dur.toFixed(1) + '秒'))) : [h('p.empty', '見つかりませんでした')])); };
  draw(); return [h('input.txt', { type: 'search', placeholder: '名前や文字で探す', value: st.q, 'aria-label': 'クリップを探す', oninput: (e) => { st.q = e.target.value.trim(); draw(); } }), seg([['all', 'すべて'], ['visual', '映像'], ['text', '文字'], ['audio', '音']], () => st.k, (v) => { st.k = v; draw(); }), list];
} };

// =====================================================================
// ツールに加える
// =====================================================================
const ROOT = ['root'];
TOOLS.push(
  T('tbe', 'テキストで編集', 'text-select', { g: ROOT, p: 'tbe', kw: '文字起こし トランスクリプト 文章 カット 言いよどみ フィラー えー あの' }),
  T('loudR', '音量をそろえる', 'gauge', { g: ROOT, p: 'loud', kw: 'ラウドネス LUFS 音量 ノーマライズ 正規化 テレビ YouTube' }),
  T('index', 'クリップ一覧', 'list', { g: ROOT, p: 'index', kw: 'シーケンス 一覧 探す 検索' }),
  T('scene', 'シーン検出', 'scan-line', { g: ['video'], p: 'scene', kw: 'シーン 場面 切り替わり 自動 分割 カット検出' }),
  T('reframe', 'オートリフレーム', 'scan-face', { g: ['video'], p: 'reframe', kw: 'リフレーム 縦長 縦動画 ショート 人物 追う 被写体' }),
  T('cmatch', '色合わせ', 'pipette', { g: ['video', 'image'], p: 'cmatch', kw: 'カラーマッチ 色 そろえる 合わせる' }),
  T('remix', '長さ合わせ', 'audio-waveform', { g: ['audio'], p: 'remix', kw: 'リミックス BGM 曲 長さ 合わせる 尺' }),
  T('loud', 'ラウドネス', 'gauge', { g: ['video', 'audio'], p: 'loud', kw: 'ラウドネス LUFS 音量 そろえる' }),
);

// =====================================================================
// 機能を探す（Ctrl+K / ⌘K）
// =====================================================================
const KW = { split: '分割 カット 切る ハサミ', del: '削除 消す リップル', speed: '速度 スロー 早送り タイムリマップ', silence: '無音 間 詰める ジャンプカット', caption: '字幕 キャプション テロップ 文字起こし 自動', trans: 'トランジション 切り替え つなぎ目', adjust: 'カラー 色補正 ルメトリ 明るさ', mask: 'マスク 切り抜き', cutout: 'クロマキー グリーンバック 背景削除', stab: 'スタビライズ ブレ 手ブレ補正', track: 'トラッキング 追従 追いかける', beat: 'ビート 拍 BPM リズム', freeze: 'フリーズフレーム 静止', reverse: 'リバース 逆再生', canvas: '比率 アスペクト 縦 横 サイズ 背景', ease: 'イージング 加速 減速 キーフレーム', anim: 'アニメーション 動き 登場', volume: '音量 フェード ノイズ除去 イコライザー', mark: 'マーカー しるし', record: 'ナレーション 録音 アフレコ', text: 'テキスト タイトル 文字', effects: 'エフェクト 特殊効果', filterR: 'フィルター LUT ルック', sticker: 'スタンプ ステッカー 絵文字', audio: 'BGM 効果音 音楽 SE', restore: '復元 履歴 バックアップ', detach: 'オーディオ 分離 切り離す', group: 'グループ まとめる' };
export function palette() {
  if (!S.proj || document.querySelector('.pal')) return; const q0 = h('input.txt', { type: 'search', placeholder: 'やりたいことを入力（例: 音量、縦長、字幕）', 'aria-label': '機能を探す', autofocus: true }), list = h('div.palist', { role: 'listbox' }); let items = [], at = 0;
  const ctx = ctxOf(), ok = (t) => t.g.includes(ctx) || (ctx !== 'root' && t.g.includes('*')) || t.g.includes('root');
  const draw = () => { const q = q0.value.trim().toLowerCase(), seen = new Set(); items = TOOLS.filter((t) => { if (seen.has(t.n)) return false; const hit = !q || (t.n + ' ' + (t.kw || '') + ' ' + (KW[t.id] || '') + ' ' + (P[t.p]?.t || '')).toLowerCase().includes(q); if (hit) seen.add(t.n); return hit; }).sort((a, b) => ok(b) - ok(a)).slice(0, 30); at = Math.min(at, items.length - 1); list.replaceChildren(...(items.length ? items.map((t, i) => h('button.pa', { type: 'button', role: 'option', 'aria-selected': String(i === at), class: (i === at ? 'on ' : '') + (ok(t) ? '' : 'dim'), onclick: () => run(t) }, ic(t.i, 18), h('span', t.n, P[t.p] && P[t.p].t !== t.n ? h('small', P[t.p].t) : ''), ok(t) ? '' : h('small.need', t.g.includes('text') ? '文字を選ぶと使えます' : t.g.includes('audio') && !t.g.includes('video') ? '音を選ぶと使えます' : 'クリップを選ぶと使えます'))) : [h('p.empty', '見つかりませんでした')])); };
  const run = (t) => { if (!ok(t)) return toast(t.g.includes('text') ? '先に文字のクリップを選んでください' : 'タイムラインで先にクリップを選んでください'); d.close(); runTool(t); };
  q0.oninput = () => { at = 0; draw(); }; q0.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1); draw(); list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter' && !e.isComposing && items[at]) { e.preventDefault(); run(items[at]); } };
  const d = dialog('機能を探す', [q0, list], { cls: 'pal' }); draw();
}
addEventListener('keydown', (e) => { if (document.body.dataset.view !== 'edit' || e.isComposing) return; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } }, true);
