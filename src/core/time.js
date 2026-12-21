// イージング・キーフレーム・速度カーブ
import { clamp, lerp, clone } from './util.js';

export function bezier(x1, y1, x2, y2) {
  const f = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 18; i++) { const v = f(x1, x2, t); if (Math.abs(v - x) < 1e-4) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return f(y1, y2, t);
  };
}
const bounce = (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };
const E = (id, name, f) => ({ id, name, f });
export const EASINGS = [
  E('linear', '一定', (t) => t),
  E('sineIO', 'なめらか', bezier(0.37, 0, 0.63, 1)),
  E('cubicIn', '徐々に加速', bezier(0.55, 0, 1, 0.45)),
  E('cubicOut', '徐々に減速', bezier(0, 0.55, 0.45, 1)),
  E('cubicIO', '加速→減速', bezier(0.65, 0, 0.35, 1)),
  E('expoIn', '急加速', bezier(0.7, 0, 0.84, 0)),
  E('expoOut', '急減速', bezier(0.16, 1, 0.3, 1)),
  E('expoIO', 'スナップ', bezier(0.87, 0, 0.13, 1)),
  E('backIn', '引いて飛ぶ', bezier(0.36, 0, 0.66, -0.56)),
  E('backOut', '行き過ぎて戻る', bezier(0.34, 1.56, 0.64, 1)),
  E('backIO', '両側オーバー', bezier(0.68, -0.6, 0.32, 1.6)),
  E('elastic', 'ゴム', (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1)),
  E('spring', 'バネ', (t) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(14 * t))),
  E('bounce', 'バウンド', bounce),
  E('step', 'コマ送り', (t) => Math.floor(t * 6) / 6),
  E('hold', '停止して切替', (t) => (t >= 1 ? 1 : 0)),
];
const EM = Object.fromEntries(EASINGS.map((e) => [e.id, e.f]));
const bzCache = new Map();
export function ease(id, t) {
  if (Array.isArray(id)) { const k = id.join(); let f = bzCache.get(k); if (!f) bzCache.set(k, (f = bezier(...id))); return f(t); }
  return (EM[id] || EM.linear)(t);
}

// ---- プロパティ参照（'mask.x' のようなパスにも対応）
export const getPath = (o, p) => { for (const k of p.split('.')) { if (o == null) return undefined; o = o[k]; } return o; };
export const setPath = (o, p, v) => { const ks = p.split('.'), l = ks.pop(); for (const k of ks) o = o[k] ||= {}; o[l] = v; };
/** クリップ内時刻 lt における値（キーフレームがあれば補間） */
export function pv(c, p, lt, def = 0) {
  const ks = c.kf?.[p];
  if (!ks || !ks.length) return getPath(c, p) ?? def;
  if (lt <= ks[0].t) return ks[0].v;
  const L = ks[ks.length - 1]; if (lt >= L.t) return L.v;
  let i = 0; while (ks[i + 1].t < lt) i++;
  const a = ks[i], b = ks[i + 1];
  return lerp(a.v, b.v, ease(a.e || 'linear', (lt - a.t) / (b.t - a.t || 1)));
}
export function setKey(c, p, lt, v, e) {
  const ks = ((c.kf ||= {})[p] ||= []);
  const k = ks.find((k) => Math.abs(k.t - lt) < 0.02);
  if (k) { k.v = v; if (e) k.e = e; } else { const prev = ks.filter((q) => q.t < lt).pop(); ks.push({ t: lt, v, e: e || prev?.e || 'sineIO' }); ks.sort((a, b) => a.t - b.t); }
}
export const keyTimes = (c, props) => { const s = new Set(); for (const p in c.kf || {}) if (!props || props.includes(p)) c.kf[p].forEach((k) => s.add(Math.round(k.t * 1000) / 1000)); return [...s].sort((a, b) => a - b); };
export function shiftKeys(c, d, max = Infinity) { for (const p in c.kf || {}) { c.kf[p].forEach((k) => (k.t += d)); if (max < Infinity) { const v0 = pv(c, p, 0), v1 = pv(c, p, max); let ks = c.kf[p].filter((k) => k.t >= -1e-3 && k.t <= max + 1e-3); if (ks.length < c.kf[p].length) { if (!ks.length || ks[0].t > 0.02) ks.unshift({ t: 0, v: v0, e: ks[0]?.e || 'linear' }); if (ks[ks.length - 1].t < max - 0.02 && c.kf[p].some((k) => k.t > max)) ks.push({ t: max, v: v1, e: 'linear' }); } c.kf[p] = ks; } } }

// ---- 速度カーブ  pts:[{x:0..1,y:倍率}]（xは出力側の正規化時間）
export const SPEED_CURVES = [
  { id: 'montage', name: 'モンタージュ', pts: [[0, 1], [0.15, 1], [0.3, 4.5], [0.5, 0.5], [0.7, 0.5], [0.85, 4], [1, 1]] },
  { id: 'hero', name: 'ヒーロー', pts: [[0, 4], [0.25, 4], [0.4, 0.4], [0.65, 0.4], [0.8, 4], [1, 4]] },
  { id: 'bullet', name: 'バレット', pts: [[0, 5], [0.35, 5], [0.45, 0.4], [0.6, 0.4], [0.7, 5], [1, 5]] },
  { id: 'jump', name: 'ジャンプカット', pts: [[0, 0.8], [0.4, 0.8], [0.47, 6], [0.54, 6], [0.6, 0.8], [1, 0.8]] },
  { id: 'flashIn', name: 'フラッシュイン', pts: [[0, 6], [0.3, 5], [0.55, 1], [1, 0.8]] },
  { id: 'flashOut', name: 'フラッシュアウト', pts: [[0, 0.8], [0.45, 1], [0.7, 5], [1, 6]] },
  { id: 'wave', name: 'ウェーブ', pts: [[0, 0.5], [0.2, 2.5], [0.4, 0.5], [0.6, 2.5], [0.8, 0.5], [1, 2.5]] },
  { id: 'custom', name: 'カスタム', pts: [[0, 1], [0.25, 1], [0.5, 1], [0.75, 1], [1, 1]] },
].map((c) => ({ ...c, pts: c.pts.map(([x, y]) => ({ x, y })) }));
const N = 200, ctab = new WeakMap();
export const curveAt = (pts, u) => { if (u <= pts[0].x) return pts[0].y; for (let i = 1; i < pts.length; i++) if (u <= pts[i].x) { const a = pts[i - 1], b = pts[i], k = (u - a.x) / (b.x - a.x || 1); const s = k * k * (3 - 2 * k); return Math.exp(lerp(Math.log(a.y), Math.log(b.y), s)); } return pts[pts.length - 1].y; };
function cum(curve) {
  const key = JSON.stringify(curve.pts); let r = ctab.get(curve);
  if (r && r.key === key) return r.t;
  const t = new Float64Array(N + 1); for (let i = 1; i <= N; i++) t[i] = t[i - 1] + curveAt(curve.pts, (i - 0.5) / N) / N;
  ctab.set(curve, { key, t }); return t;
}
const F = (curve, u) => { const t = cum(curve), x = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(t[i], t[i + 1], x - i); };
/** 使用する素材の長さ（秒） */
export const srcLen = (c) => (c.freeze != null ? 0 : c.curve ? c.dur * F(c.curve, 1) : c.dur * (c.speed || 1));
export const durFor = (c, len) => (c.curve ? len / F(c.curve, 1) : len / (c.speed || 1));
export const srcTime = (c, lt) => {
  if (c.freeze != null) return c.freeze;
  if (c.curve) { if (lt < 0) return (c.in || 0) + lt * c.curve.pts[0].y; if (lt > c.dur) return (c.in || 0) + srcLen(c) + (lt - c.dur) * c.curve.pts.at(-1).y; return (c.in || 0) + c.dur * F(c.curve, lt / c.dur); }
  return (c.in || 0) + lt * (c.speed || 1);
};
/** 素材時刻 → クリップ内時刻 */
export const localTime = (c, st) => {
  const s = st - (c.in || 0); if (!c.curve) return s / (c.speed || 1);
  let lo = 0, hi = c.dur; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (c.dur * F(c.curve, m / c.dur) < s) lo = m; else hi = m; } return lo;
};
export const speedAt = (c, lt) => (c.freeze != null ? 0 : c.curve ? curveAt(c.curve.pts, clamp(lt / c.dur, 0, 1)) : c.speed || 1);
export function cropCurve(curve, a, b) { const pts = [{ x: 0, y: curveAt(curve.pts, a) }]; curve.pts.forEach((p) => p.x > a + 0.01 && p.x < b - 0.01 && pts.push({ x: (p.x - a) / (b - a), y: p.y })); pts.push({ x: 1, y: curveAt(curve.pts, b) }); return { ...clone(curve), pts }; }
