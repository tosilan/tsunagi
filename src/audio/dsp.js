// 音声処理: 音程を保つ速度変更・ノイズ除去・無音検出・拍検出
import { clamp } from '../core/util.js';

/** 時間伸縮(WSOLA)。map(出力秒)→入力秒 */
export function stretch(ch, sr, outLen, map) {
  const win = Math.round(sr * 0.046) & ~1, hop = win / 2, rad = Math.round(sr * 0.012), n = ch[0].length, w = new Float32Array(win); for (let i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win);
  const out = ch.map(() => new Float32Array(outLen + win)), a = ch[0]; let prev = -1;
  for (let o = 0; o < outLen; o += hop) {
    let s = Math.round(map(o / sr) * sr);
    if (prev >= 0) {
      const ref = prev + hop, score = (p, st) => { if (p < 0 || p + hop >= n || ref + hop >= n) return -1e30; let c = 0, e = 1e-6; for (let i = 0; i < hop; i += st) { c += a[p + i] * a[ref + i]; e += a[p + i] * a[p + i]; } return c / Math.sqrt(e); };
      let best = -1e30, bi = s; for (let d = -rad; d <= rad; d += 4) { const c = score(s + d, 6); if (c > best) { best = c; bi = s + d; } }
      best = -1e30; s = bi; for (let d = -3; d <= 3; d++) { const c = score(bi + d, 3); if (c > best) { best = c; s = bi + d; } }
    }
    for (let c = 0; c < ch.length; c++) { const x = ch[c], y = out[c]; for (let i = 0; i < win; i++) { const k = s + i; if (k >= 0 && k < n) y[o + i] += x[k] * w[i]; } }
    prev = s;
  }
  return out.map((y) => { for (let i = 0; i < Math.min(hop, outLen); i++) y[i] /= Math.max(w[i], 0.2); return y.subarray(0, outLen); });
}
export function resample(ch, outLen, pos) { return ch.map((x) => { const y = new Float32Array(outLen), n = x.length - 2; for (let i = 0; i < outLen; i++) { const p = pos(i), k = Math.floor(p); if (k >= 0 && k < n) { const f = p - k, a = x[k - 1] || x[k], b = x[k], c = x[k + 1], d = x[k + 2]; y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); } } return y; }); }
/** 音程変更（半音単位） */
export function pitchShift(ch, sr, semi) { const r = 2 ** (semi / 12), n = ch[0].length, up = stretch(ch, sr, Math.round(n * r), (t) => t / r); return resample(up, n, (i) => i * r); }

// ---- FFT
const twC = {};
export function fft(re, im, inv) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  const tw = (twC[n] ||= (() => { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos((2 * Math.PI * i) / n); s[i] = -Math.sin((2 * Math.PI * i) / n); } return { c, s }; })());
  for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, st = n / len; for (let i = 0; i < n; i += len) for (let j = 0; j < h; j++) { const wr = tw.c[j * st], wi = inv ? -tw.s[j * st] : tw.s[j * st], k = i + j + h, vr = re[k] * wr - im[k] * wi, vi = re[k] * wi + im[k] * wr; re[k] = re[i + j] - vr; im[k] = im[i + j] - vi; re[i + j] += vr; im[i + j] += vi; } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** ノイズ除去（静かな区間から雑音の特徴を推定して引く） */
export function denoise(x, amt) {
  const N = 1024, H = 256, n = x.length, F = Math.max(1, Math.floor((n - N) / H) + 1), w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); if (n < N * 4) return x;
  const en = new Float32Array(F); for (let f = 0; f < F; f++) { let s = 0; for (let i = 0; i < N; i += 2) s += x[f * H + i] ** 2; en[f] = s; } const order = [...en.keys()].filter((i) => en[i] > 1e-9).sort((a, b) => en[a] - en[b]).slice(0, Math.max(4, Math.floor(F * 0.08)));
  const np = new Float32Array(N / 2 + 1), re = new Float64Array(N), im = new Float64Array(N); for (const f of order) { for (let i = 0; i < N; i++) { re[i] = x[f * H + i] * w[i]; im[i] = 0; } fft(re, im); for (let k = 0; k <= N / 2; k++) np[k] += Math.hypot(re[k], im[k]) / order.length; }
  const y = new Float32Array(n), g = new Float32Array(N / 2 + 1).fill(1), fl = 1 - amt * 0.97, ov = 1 + amt * 2.2;
  for (let f = 0; f < F; f++) { for (let i = 0; i < N; i++) { re[i] = x[f * H + i] * w[i]; im[i] = 0; } fft(re, im); for (let k = 0; k <= N / 2; k++) { const m = Math.hypot(re[k], im[k]), t = Math.max(fl, 1 - (ov * np[k]) / (m + 1e-9)); g[k] = t > g[k] ? g[k] * 0.35 + t * 0.65 : g[k] * 0.75 + t * 0.25; re[k] *= g[k]; im[k] *= g[k]; if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } } fft(re, im, true); for (let i = 0; i < N; i++) y[f * H + i] += (re[i] * w[i]) / 2; } return y;
}

const toDb = (v) => 20 * Math.log10(Math.max(v, 1) / 255);
export function autoThreshold(pk, a = 0, b = pk.rms.length) { const d = []; for (let i = a; i < b; i += 2) d.push(toDb(pk.rms[i])); d.sort((x, y) => x - y); const lo = d[Math.floor(d.length * 0.1)] ?? -60, hi = d[Math.floor(d.length * 0.9)] ?? -20; return clamp(Math.round(lo + (hi - lo) * 0.38), -55, -18); }
/** 話していない区間を返す [[開始秒,終了秒]...] */
export function silences(pk, t0, t1, { thr = -38, min = 0.4, pad = 0.12, blip = 0.12 } = {}) {
  const R = 100, a = Math.max(0, Math.floor(t0 * R)), b = Math.min(pk.rms.length, Math.ceil(t1 * R)), loud = new Uint8Array(b - a); for (let i = a; i < b; i++) { let s = 0, n = 0; for (let j = Math.max(a, i - 2); j <= Math.min(b - 1, i + 2); j++) { s += pk.rms[j] ** 2; n++; } loud[i - a] = toDb(Math.sqrt(s / n)) > thr ? 1 : 0; }
  let i = 0; while (i < loud.length) { if (loud[i]) { let j = i; while (j < loud.length && loud[j]) j++; if (j - i < blip * R) loud.fill(0, i, j); i = j; } else i++; }
  const out = []; i = 0; while (i < loud.length) { if (!loud[i]) { let j = i; while (j < loud.length && !loud[j]) j++; let s = t0 + i / R, e = t0 + j / R; if (i > 0) s += pad; if (j < loud.length) e -= pad; if (e - s >= min) out.push([s, e]); i = j; } else i++; } return out;
}
/** 拍の検出。{bpm, beats:[秒], strong:[秒]} */
export async function detectBeats(pcm, onp) {
  const sr = pcm.sr, D = Math.max(1, Math.round(sr / 11025)), fs = sr / D, N = 512, H = 128, n = Math.floor(pcm.len / D), x = new Float32Array(n), c = pcm.ch; for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++) s += c[0][i * D + k] + (c[1] ? c[1][i * D + k] : 0); x[i] = s / (D * 32768); }
  const F = Math.max(0, Math.floor((n - N) / H)), on = new Float32Array(F), low = new Float32Array(F); let pm = new Float32Array(N / 2); const re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < F; f++) { for (let i = 0; i < N; i++) { re[i] = x[f * H + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; } fft(re, im); const m = new Float32Array(N / 2); let s = 0, l = 0; for (let k = 1; k < N / 2; k++) { m[k] = Math.log1p(60 * Math.hypot(re[k], im[k])); const d = m[k] - pm[k]; if (d > 0) { s += d; if (k < 9) l += d * 4; } } on[f] = s + l; low[f] = l; pm = m; if (f % 4000 === 3999) { onp?.(f / F); await new Promise((r) => setTimeout(r)); } }
  const fr = fs / H, W = Math.round(fr * 0.4), o = new Float32Array(F); let sum = 0; for (let i = 0; i < F; i++) { sum += on[i] - (i >= W ? on[i - W] : 0); o[i] = Math.max(0, on[i] - sum / Math.min(i + 1, W)); } let mx = 0; for (const v of o) mx = Math.max(mx, v); if (!mx || F < fr * 2) return { bpm: 0, beats: [], strong: [] };
  let best = 0, bl = Math.round(fr / 2); for (let lag = Math.round((fr * 60) / 190); lag <= Math.round((fr * 60) / 62); lag++) { let s = 0; for (let i = lag * 2; i < F; i++) s += o[i] * (o[i - lag] + 0.5 * o[i - 2 * lag]); const bpm = (60 * fr) / lag; s *= Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.75) ** 2); if (s > best) { best = s; bl = lag; } }
  const sc = new Float32Array(F), bk = new Int32Array(F).fill(-1), al = mx * 6; for (let i = 0; i < F; i++) { let b = 0, bi = -1; for (let j = Math.max(0, i - bl * 2); j <= i - Math.round(bl / 2); j++) { const v = sc[j] - al * 0.12 * Math.log((i - j) / bl) ** 2 * 10; if (v > b) { b = v; bi = j; } } sc[i] = o[i] + b; bk[i] = bi; }
  let e = F - 1; for (let i = Math.max(0, F - bl * 2); i < F; i++) if (sc[i] > sc[e]) e = i; const bt = []; while (e >= 0) { bt.push(e); e = bk[e]; } bt.reverse(); const tm = (i) => Math.round(((i * H + N / 2) / fs) * 1000) / 1000, ss = bt.map((i) => Math.max(...o.slice(Math.max(0, i - 2), i + 3))), med = [...ss].sort((a, b) => a - b)[Math.floor(ss.length * 0.55)] || 0;
  let off = 0, bo = -1; for (let k = 0; k < 4; k++) { let s = 0; for (let i = k; i < bt.length; i += 4) s += low[bt[i]] + ss[i]; if (s > bo) { bo = s; off = k; } }
  return { bpm: Math.round(((60 * fr) / bl) * 10) / 10, beats: bt.map(tm), strong: bt.filter((_, i) => ss[i] >= med).map(tm), bars: bt.filter((_, i) => i % 4 === off).map(tm) };
}
export function wav(ch, sr) { const n = ch[0].length, c = ch.length, b = new ArrayBuffer(44 + n * c * 2), v = new DataView(b), s = (o, t) => [...t].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, sr, true); v.setUint32(28, sr * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * c * 2, true); const o = new Int16Array(b, 44); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) o[i * c + k] = clamp(ch[k][i], -1, 1) * 32767; return new Blob([b], { type: 'audio/wav' }); }
