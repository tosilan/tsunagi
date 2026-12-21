// 音声 → 認識モデルの入力（80次元の対数メル、7枚まとめ・6枚送り）と、認識結果の読み取り
const N = 512, WIN = 400, HOP = 160, MEL = 80, mel = (f) => 1127 * Math.log(1 + f / 700);
let T0; function tables() {
  if (T0) return T0; const win = new Float64Array(WIN); for (let i = 0; i < WIN; i++) win[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WIN - 1));
  const lo = mel(20), d = (mel(8000) - lo) / (MEL + 1), banks = []; for (let b = 0; b < MEL; b++) { const l = lo + b * d, c = l + d, r = c + d, w = []; let s = -1; for (let i = 0; i < N / 2; i++) { const m = mel((i * 16000) / N); if (m > l && m < r) { if (s < 0) s = i; w.push(m <= c ? (m - l) / (c - l) : (r - m) / (r - c)); } } banks.push([s, Float64Array.from(w)]); }
  const cs = new Float64Array(N / 2), sn = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos((2 * Math.PI * i) / N); sn[i] = -Math.sin((2 * Math.PI * i) / N); } const rev = new Uint16Array(N); for (let i = 0, j = 0; i < N; i++) { rev[i] = j; let k = N >> 1; while (j & k) { j ^= k; k >>= 1; } j |= k; } return (T0 = { win, banks, cs, sn, rev });
}
export function features(x, mean, std) {
  const { win, banks, cs, sn, rev } = tables(), F = x.length < WIN ? 0 : 1 + Math.floor((x.length - WIN) / HOP), M = new Float32Array(F * MEL), re = new Float64Array(N), im = new Float64Array(N), b = new Float64Array(N);
  for (let f = 0; f < F; f++) {
    let dc = 0; for (let i = 0; i < WIN; i++) dc += x[f * HOP + i]; dc /= WIN; b.fill(0); for (let i = 0; i < WIN; i++) b[i] = (x[f * HOP + i] - dc) * 32768; for (let i = WIN - 1; i > 0; i--) b[i] -= 0.97 * b[i - 1]; b[0] -= 0.97 * b[0]; for (let i = 0; i < WIN; i++) b[i] *= win[i];
    for (let i = 0; i < N; i++) { re[i] = b[rev[i]]; im[i] = 0; } for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, st = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const c = cs[k * st], q = sn[k * st], a = i + k, z = a + h, r = re[z] * c - im[z] * q, m = re[z] * q + im[z] * c; re[z] = re[a] - r; im[z] = im[a] - m; re[a] += r; im[a] += m; } }
    for (let k = 0; k < MEL; k++) { const [s, w] = banks[k]; let e = 0; for (let i = 0; i < w.length; i++) e += w[i] * (re[s + i] ** 2 + im[s + i] ** 2); M[f * MEL + k] = Math.log(Math.max(e, 1.1920929e-7)); }
  }
  const T = F < 7 ? 0 : 1 + Math.floor((F - 7) / 6), o = new Float32Array(T * 560); for (let t = 0; t < T; t++) for (let i = 0; i < 560; i++) o[t * 560 + i] = (M[t * 6 * MEL + i] + mean[i]) * std[i]; return { data: o, frames: T };
}
/** 一番確からしい文字を時刻つきで取り出す（先頭4枠は言語などの印なので読み飛ばす） */
export function decode(logits, T, V, tokens) { const tk = [], ts = []; let last = -1; for (let t = 4; t < T; t++) { let b = 0, v = -Infinity; const o = t * V; for (let i = 0; i < V; i++) if (logits[o + i] > v) { v = logits[o + i]; b = i; } if (b && b !== last && !/^<\|.*\|>$|^<(s|\/s|unk|blank)>$/.test(tokens[b])) { tk.push(tokens[b].replace(/▁/g, ' ')); ts.push(Math.round((t - 4) * 60) / 1000); } last = b; } return { text: tk.join('').trim(), tokens: tk, timestamps: ts }; }
