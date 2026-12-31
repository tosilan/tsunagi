// 合成した音の仕上げ。そのままの合成音は「機械っぽく」聞こえるので、録音した音に近づける処理をまとめて行う
//  - 低い雑音（直流）を除く / 高すぎる成分をなだらかに落とす（デジタル特有の硬さを消す）
//  - 軽い飽和（アナログ機材を通したような丸み）
//  - 左右の広がり（位相をずらした成分を混ぜる）と、動き（左右に流れる）
//  - 部屋の響き（短い反射＋残響。くし形フィルターとオールパスによる一般的な人工残響を独自に実装）
const SR = 44100;
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }

/** 人工残響。戻り値は [左, 右] の響きだけ（元の音は含まない） */
export function reverb(L, R, { size = 0.5, damp = 0.4, pre = 0.012, low = 120 } = {}) {
  const n = L.length, CB = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], AP = [556, 441, 341, 225], SP = 23, k = SR / 44100;
  const fb = 0.7 + size * 0.26, d1 = damp * 0.6 + 0.05, pd = Math.round(pre * SR), oL = new Float32Array(n), oR = new Float32Array(n);
  const hpA = Math.exp((-2 * Math.PI * low) / SR);
  for (const [out, off] of [[oL, 0], [oR, SP]]) {
    // くし形8本・オールパス4本の遅延を1本の配列にまとめて持つ（速さのため）
    const cl = CB.map((x) => Math.round((x + off) * k)), al = AP.map((x) => Math.round((x + off) * k)), cb = new Float32Array(cl.reduce((a, b) => a + b, 0)), ab = new Float32Array(al.reduce((a, b) => a + b, 0)), co = [], ao = []; let q = 0; for (const x of cl) { co.push(q); q += x; } q = 0; for (const x of al) { ao.push(q); q += x; }
    const ci = new Int32Array(8), ai = new Int32Array(4), cf = new Float64Array(8); let hx = 0, hy = 0;
    for (let i = 0; i < n; i++) {
      const j = i - pd, xin = j >= 0 ? (L[j] + R[j]) * 0.5 : 0; hy = hpA * (hy + xin - hx); hx = xin; const x = hy * 0.015; let s = 0;
      for (let c = 0; c < 8; c++) { const p = co[c] + ci[c], y = cb[p]; cf[c] = y * (1 - d1) + cf[c] * d1; cb[p] = x + cf[c] * fb; if (++ci[c] >= cl[c]) ci[c] = 0; s += y; }
      for (let a = 0; a < 4; a++) { const p = ao[a] + ai[a], y = ab[p]; ab[p] = s + y * 0.5; s = y - s; if (++ai[a] >= al[a]) ai[a] = 0; }
      out[i] = s * 3;
    }
  }
  return [oL, oR];
}
const onePoleLP = (x, fc) => { const a = 1 - Math.exp((-2 * Math.PI * fc) / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * a; x[i] = y; } };
const onePoleHP = (x, fc) => { const a = Math.exp((-2 * Math.PI * fc) / SR); let px = 0, y = 0; for (let i = 0; i < x.length; i++) { y = a * (y + x[i] - px); px = x[i]; x[i] = y; } };
function allpass(x, d, g) { const b = new Float32Array(d), y = new Float32Array(x.length); let i0 = 0; for (let i = 0; i < x.length; i++) { const z = b[i0]; const v = x[i] + z * g; y[i] = z - v * g; b[i0] = v; if (++i0 >= d) i0 = 0; } return y; }

/** 1本の音を仕上げて、左右2本にして返す */
export function finish(x0, o = {}) {
  const { room = 0.12, size = 0.5, damp = 0.45, width = 0.3, pan = null, drive = 1, hp = 28, lp = 15500, tail = room > 0 ? 0.25 + size * 0.9 : 0, gain = 0.89 } = o;
  const n0 = x0.length, n = n0 + Math.floor(tail * SR), x = new Float32Array(n); x.set(x0);
  onePoleHP(x, hp); if (drive > 1) { const k = Math.tanh(drive); for (let i = 0; i < n0; i++) x[i] = Math.tanh(x[i] * drive) / k; } onePoleLP(x, lp);
  let L = x, R = x;
  if (width > 0) { const d = allpass(allpass(x, 137, 0.55), 311, 0.5), w = width * 0.5; L = new Float32Array(n); R = new Float32Array(n); for (let i = 0; i < n; i++) { const s = (d[i] - x[i]) * w; L[i] = x[i] + s; R[i] = x[i] - s; } }
  if (pan) { if (L === R) R = new Float32Array(L); for (let i = 0; i < n; i++) { const p = Math.max(-1, Math.min(1, pan(Math.min(i, n0) / SR))), a = ((p + 1) * Math.PI) / 4; L[i] *= Math.cos(a) * 1.414; R[i] *= Math.sin(a) * 1.414; } }
  if (room > 0) { const [wl, wr] = reverb(L, R, { size, damp }); if (L === R) R = new Float32Array(L); for (let i = 0; i < n; i++) { L[i] += wl[i] * room; R[i] += wr[i] * room; } }
  let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); const g = gain / (m || 1), fo = Math.min(n, Math.floor(SR * 0.02));
  if (L === R) R = new Float32Array(L);
  for (let i = 0; i < n; i++) { const f = Math.min(1, (n - i) / fo); L[i] *= g * f; R[i] *= g * f; }
  // 響きの最後の無音は切る
  let e = n; while (e > n0 && Math.abs(L[e - 1]) < 1e-4 && Math.abs(R[e - 1]) < 1e-4) e--; return [L.subarray(0, e), R.subarray(0, e)];
}

/** 曲全体の仕上げ: 響き・まとまり（ゆるいコンプレッサー）・やわらかい天井 */
export function master(L, R, { room = 0.1, size = 0.55 } = {}) {
  const n = L.length; let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); const g0 = 1 / (m || 1); for (let i = 0; i < n; i++) { L[i] *= g0; R[i] *= g0; }
  if (room > 0) { const [wl, wr] = reverb(L, R, { size, damp: 0.5, low: 220 }); for (let i = 0; i < n; i++) { L[i] += wl[i] * room; R[i] += wr[i] * room; } }
  const at = Math.exp(-1 / (0.008 * SR)), rl = Math.exp(-1 / (0.18 * SR)), th = 0.42, ratio = 2.4; let env = 0;
  for (let i = 0; i < n; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); env = v > env ? at * env + (1 - at) * v : rl * env + (1 - rl) * v; const gr = env > th ? (th + (env - th) / ratio) / env : 1; L[i] *= gr; R[i] *= gr; }
  m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); const k = Math.tanh(1.15), g = 1.1 / (m || 1);
  for (let i = 0; i < n; i++) { L[i] = (Math.tanh(L[i] * g) / k) * 0.86; R[i] = (Math.tanh(R[i] * g) / k) * 0.86; }
}
