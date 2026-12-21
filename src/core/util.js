// 共通ユーティリティ
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
export const hex2rgb = (h) => {
  h = (h || '#000').replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const rgba = (h, a = 1) => {
  const [r, g, b] = hex2rgb(h);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
};
export const rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export const fmt = (s, fps = 30, frames = true) => {
  s = Math.max(0, s);
  const f = Math.floor((s % 1) * fps + 1e-4), t = Math.floor(s + 1e-6);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  const p = (n) => String(n).padStart(2, '0');
  return (h ? h + ':' : '') + p(m) + ':' + p(x) + (frames ? '.' + p(f) : '');
};
export const fmtSize = (b) => (b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB');
export const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.cancel = () => clearTimeout(t); return f; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ych = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null, yq = []; if (ych) ych.port1.onmessage = () => yq.shift()?.();
/** 画面側へ一瞬だけ処理を譲る。タイマーと違い、最小化中でも遅くならない */
export const nextFrame = () => new Promise((r) => { if (!ych) return setTimeout(r); yq.push(r); ych.port2.postMessage(0); });
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class Emitter {
  constructor() { this.m = {}; }
  on(e, f) { e.split(' ').forEach((k) => (this.m[k] ||= new Set()).add(f)); return () => e.split(' ').forEach((k) => this.m[k].delete(f)); }
  emit(e, ...a) { this.m[e]?.forEach((f) => { try { f(...a); } catch (err) { console.error('[' + e + ']', err); } }); }
}

/** DOM生成: h('button.foo', {onclick}, children...) 文字列は必ずテキストノードになる */
export function h(tag, attrs, ...kids) {
  if (attrs == null || typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs)) { kids.unshift(attrs); attrs = {}; }
  const [head, ...cls] = tag.split('.'), [name, id] = head.split('#');
  const e = document.createElement(name || 'div'); if (id) e.id = id;
  if (cls.length) e.className = cls.join(' ');
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className += ' ' + v;
    else if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : (e.style[s] = v[s]);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else e.append(c.nodeType ? c : String(c)); };
  kids.forEach(add);
  return e;
}
