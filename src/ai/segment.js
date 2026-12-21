// 背景削除（人物の切り抜き）。端末内で処理し、映像は外部へ送らない
import { sleep } from '../core/util.js';
import { S, bus, media } from '../core/store.js';
let inst = null, loading = null, busy = false; export let segError = null;
const locate = async (f) => (window.TS_ASSET ? window.TS_ASSET('mp/' + f) : new URL('mp/' + f, document.baseURI).href);
export function loadSeg() {
  return (loading ||= (async () => {
    const files = {}; for (const f of ['selfie_segmentation.binarypb', 'selfie_segmentation.tflite', 'selfie_segmentation_solution_simd_wasm_bin.js', 'selfie_segmentation_solution_simd_wasm_bin.wasm', 'selfie_segmentation_solution_wasm_bin.js', 'selfie_segmentation_solution_wasm_bin.wasm', 'selfie_segmentation_landscape.tflite']) files[f] = await locate(f);
    if (!window.SelfieSegmentation) await new Promise(async (r, j) => { const s = document.createElement('script'); s.src = await locate('selfie_segmentation.js'); s.onload = r; s.onerror = () => j(Error('切り抜きモデルを読み込めません')); document.head.append(s); });
    const m = new window.SelfieSegmentation({ locateFile: (f) => files[f.split('/').pop()] || f }); m.setOptions({ modelSelection: 0, selfieMode: false }); m.onResults((r) => { m._r = r; }); await m.initialize(); inst = m; return m;
  })().catch((e) => { segError = e; loading = null; console.error('seg', e); bus.emit('toast', '背景削除を開始できませんでした: ' + e.message); throw e; }));
}
export async function segment(img, out) { const m = await loadSeg(); while (busy) await sleep(2); busy = true; try { const w = img.videoWidth || img.naturalWidth || img.width, h = img.videoHeight || img.naturalHeight || img.height, k = 256 / Math.max(w, h), c = (m._in ||= document.createElement('canvas')); c.width = Math.max(1, Math.round(w * k * 2)); c.height = Math.max(1, Math.round(h * k * 2)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); await m.send({ image: c }); const r = m._r; if (!r) return null; const x = out.getContext('2d', { willReadFrequently: false }); out.width = 256; out.height = Math.max(16, Math.round((256 * h) / w)); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, out.width, out.height); x.drawImage(r.segmentationMask, 0, 0, out.width, out.height); return out; } finally { busy = false; } }
// プレビュー用: 最新の結果を使い回しながら裏で更新
const live = new Map();
export function liveMask(c, key, el) { let e = live.get(c.id); if (!e) live.set(c.id, (e = { cv: [document.createElement('canvas'), document.createElement('canvas')], i: 0, ver: 0 })); if (e.key !== key && !e.run && el && !segError) { e.run = true; const n = 1 - e.i; segment(el, e.cv[n]).then((r) => { if (r) { e.i = n; e.ver++; e.ok = true; e.key = key; bus.emit('frame'); } }).catch(() => {}).finally(() => (e.run = false)); } return e.ok ? { el: e.cv[e.i], ver: e.ver } : null; }
/** 人物のいる範囲（0..1）を返す */
export async function personBox(img) { const c = document.createElement('canvas'); if (!(await segment(img, c))) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, n = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4] > 140) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (n < c.width * c.height * 0.01) return null; const h = Math.min(y1 - y0, (x1 - x0) * 0.9); return { x: (x0 + x1) / 2 / c.width, y: (y0 + h * 0.45) / c.height, w: ((x1 - x0) * 0.6) / c.width, h: (h * 0.8) / c.height }; }
