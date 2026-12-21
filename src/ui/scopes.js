// 映像の測定（スコープ）: 波形・ベクトル・ヒストグラム・RGBパレード
import { h } from '../core/util.js'; import { bus } from '../core/store.js'; import { cfg, setCfg } from './config.js';
export const SCOPES = [['wave', '波形'], ['vec', 'ベクトルスコープ'], ['hist', 'ヒストグラム'], ['parade', 'RGBパレード']];
const SW = 160, SH = 90, OW = 256, OH = 144; let el, out, lab, smp, sx, view, last = 0, pend = 0;
export function initScopes(stage, cv) {
  view = cv; out = h('canvas', { width: OW, height: OH }); lab = h('b'); el = h('div.scope', { hidden: true, title: '押すと種類を切り替えます', onclick: () => { const i = SCOPES.findIndex((s) => s[0] === cfg.scope); setCfg({ scope: SCOPES[(i + 1) % SCOPES.length][0] }); } }, lab, out); stage.append(el);
  smp = document.createElement('canvas'); smp.width = SW; smp.height = SH; sx = smp.getContext('2d', { willReadFrequently: true });
  bus.on('rendered', () => { if (!cfg.scope) return; const n = performance.now(); if (n - last < 120) { pend ||= setTimeout(() => { pend = 0; draw(); }, 130); return; } draw(); }); bus.on('cfg', sync); sync();
}
function sync() { if (!el) return; el.hidden = !cfg.scope; lab.textContent = SCOPES.find((s) => s[0] === cfg.scope)?.[1] || ''; if (cfg.scope) draw(); }
export const cycleScope = () => { const i = SCOPES.findIndex((s) => s[0] === cfg.scope); setCfg({ scope: i < 0 ? 'wave' : i === SCOPES.length - 1 ? '' : SCOPES[i + 1][0] }); };
function draw() {
  last = performance.now(); if (!view?.width) return; let d; try { sx.drawImage(view, 0, 0, SW, SH); d = sx.getImageData(0, 0, SW, SH).data; } catch { return; }
  const x = out.getContext('2d'), img = x.createImageData(OW, OH), o = img.data, acc = new Float32Array(OW * OH * 3), m = cfg.scope, add = (px, py, r, g, b) => { px |= 0; py |= 0; if (px < 0 || py < 0 || px >= OW || py >= OH) return; const i = (py * OW + px) * 3; acc[i] += r; acc[i + 1] += g; acc[i + 2] += b; };
  if (m === 'hist') { const H = [new Float32Array(256), new Float32Array(256), new Float32Array(256)]; for (let i = 0; i < d.length; i += 4) { H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; } const mx = Math.max(1, ...H.map((a) => Math.max(...a.subarray(2, 254)))); for (let c = 0; c < 3; c++) for (let b = 0; b < 256; b++) { const v = Math.min(1, H[c][b] / mx) * (OH - 4); for (let y = 0; y < v; y++) { const q = ((OH - 1 - y) * OW + b) * 3 + c; acc[q] = 1; } } }
  else for (let y = 0; y < SH; y++) for (let X = 0; X < SW; X++) { const i = (y * SW + X) * 4, r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    if (m === 'wave') { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; add((X / SW) * OW, (1 - l) * (OH - 5) + 2, 0.5, 0.95, 0.6); }
    else if (m === 'parade') { const w = OW / 3, f = X / SW; add(f * w, (1 - r) * (OH - 5) + 2, 1, 0.3, 0.3); add(w + f * w, (1 - g) * (OH - 5) + 2, 0.3, 1, 0.35); add(2 * w + f * w, (1 - b) * (OH - 5) + 2, 0.35, 0.5, 1); }
    else { const U = -0.169 * r - 0.331 * g + 0.5 * b, V = 0.5 * r - 0.419 * g - 0.081 * b; add(OW / 2 + U * 120, OH / 2 - V * 120, 0.55 + r * 0.45, 0.55 + g * 0.45, 0.55 + b * 0.45); } }
  const k = m === 'hist' ? 1 : m === 'vec' ? 0.35 : 0.22; for (let i = 0, j = 0; i < OW * OH; i++, j += 3) { o[i * 4] = Math.min(255, acc[j] * k * 255); o[i * 4 + 1] = Math.min(255, acc[j + 1] * k * 255); o[i * 4 + 2] = Math.min(255, acc[j + 2] * k * 255); o[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1; x.fillStyle = 'rgba(255,255,255,.45)'; x.font = '9px sans-serif';
  if (m === 'wave' || m === 'parade') { for (const v of [0, 0.25, 0.5, 0.75, 1]) { const y = (1 - v) * (OH - 5) + 2.5; x.beginPath(); x.moveTo(0, y); x.lineTo(OW, y); x.stroke(); } x.fillText('100', 2, 10); x.fillText('0', 2, OH - 4); if (m === 'parade') for (const i of [1, 2]) { x.beginPath(); x.moveTo((OW / 3) * i, 0); x.lineTo((OW / 3) * i, OH); x.stroke(); } }
  if (m === 'vec') { const cx = OW / 2, cy = OH / 2; x.beginPath(); x.arc(cx, cy, 60, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx - 64, cy); x.lineTo(cx + 64, cy); x.moveTo(cx, cy - 64); x.lineTo(cx, cy + 64); x.stroke(); for (const [n, r, g, b] of [['R', 1, 0, 0], ['Y', 1, 1, 0], ['G', 0, 1, 0], ['C', 0, 1, 1], ['B', 0, 0, 1], ['M', 1, 0, 1]]) { const U = -0.169 * r - 0.331 * g + 0.5 * b, V = 0.5 * r - 0.419 * g - 0.081 * b; x.strokeRect(cx + U * 120 * 0.75 - 4, cy - V * 120 * 0.75 - 4, 8, 8); x.fillText(n, cx + U * 120 * 0.75 + 6, cy - V * 120 * 0.75 + 3); } x.strokeStyle = 'rgba(255,190,140,.45)'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(-2.15) * 62, cy + Math.sin(-2.15) * 62); x.stroke(); x.fillText('肌', cx + Math.cos(-2.15) * 62 - 12, cy + Math.sin(-2.15) * 62); }
}
