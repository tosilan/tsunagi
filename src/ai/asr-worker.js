// Web版の音声認識。別の処理列で動かし、データは端末の保存領域に残して次回から使い回す
import * as ort from 'onnxruntime-web';
import { features, decode } from './fbank.js';
let META, S0 = null; const ab = new AbortController();
const open = () => new Promise((r, j) => { const q = indexedDB.open('tsunagi'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); q.onupgradeneeded = () => { q.transaction.abort(); j(Error('no db')); }; });
const idb = async (mode, f) => { try { const d = await open(); try { return await new Promise((r, j) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => r(q.result); t.onerror = t.onabort = () => j(t.error); }); } finally { d.close(); } } catch { return null; } };
const T64 = new Uint8Array(256).fill(255); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => (T64[c.charCodeAt(0)] = i));
/** 文字にして縮めてある認識データを、受け取りながら元に戻す */
async function fetch64(url, size, onp) {
  const r = await fetch(url, { signal: ab.signal }); if (!r.ok) throw Error('HTTP ' + r.status); const raw = META.enc === 'raw'; let acc = 0, n = 0, o = 0; const out = new Uint8Array(size);
  const dec = new TransformStream({ transform(v, c) { const u = new Uint8Array(((v.length + n) * 3) >> 2); let k = 0; for (let i = 0; i < v.length; i++) { const q = T64[v[i]]; if (q > 63) continue; acc = ((acc << 6) | q) & 0xffffff; if (++n === 4) { u[k] = acc >> 16; u[k + 1] = acc >> 8; u[k + 2] = acc; k += 3; n = 0; } } c.enqueue(u.subarray(0, k)); }, flush(c) { if (n === 2) c.enqueue(Uint8Array.of(acc >> 4)); else if (n === 3) c.enqueue(Uint8Array.of(acc >> 10, acc >> 2)); } });
  const rd = (raw ? r.body : r.body.pipeThrough(dec)).pipeThrough(new DecompressionStream('deflate-raw')).getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; if (o + value.length > size) throw Error('大きさが合いません'); out.set(value, o); o += value.length; onp(o); } if (o !== size) throw Error('通信が途中で切れました'); return out;
}
const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
async function parts(onp) {
  META = await (await fetch('meta.json')).json(); const all = Object.values(META.files).flat(), tot = all.reduce((a, f) => a + f[1], 0); let done = 0; const out = {};
  for (const k in META.files) { out[k] = []; for (const [n, size, sha] of META.files[k]) { const key = `asr/${META.v}/${n.split('/').pop().replace(/\.bin$/, '.txt')}`; let b = await idb('readonly', (s) => s.get(key)); if (!b || b.size !== size) { let u; for (let i = 0; ; i++) { try { u = await fetch64(n, size, (v) => onp((done + v) / tot)); if (crypto.subtle && (await hex(u)) !== sha) throw Error('認識データが壊れています'); break; } catch (e) { if (i > 1 || ab.signal.aborted) throw Error('字幕の認識データを取得できませんでした。電波の良い所でもう一度お試しください（' + e.message + '）'); await new Promise((r) => setTimeout(r, 1500)); } } b = new Blob([u]); u = null; await idb('readwrite', (s) => s.put(b, key)); } out[k].push(b); done += size; onp(done / tot); } }
  return out;
}
async function load(onp) {
  const p = await parts(onp), W = new Blob(p.weights), fr = new FileReaderSync(); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = new Uint8Array(await new Blob(p.wasm).arrayBuffer());
  // 重みは使う分だけ端末から読む。全部をメモリへ写さないので、スマホでも動く
  class Lazy extends Uint8Array { get byteLength() { return W.size; } subarray(a, b) { return new Uint8Array(fr.readAsArrayBuffer(W.slice(a, b))); } }
  S0 = await ort.InferenceSession.create(new Uint8Array(await new Blob(p.graph).arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'disabled', enableMemPattern: false, enableCpuMemArena: false, externalData: [{ path: 'w.bin', data: new Lazy(8) }] });
}
const LANG = { auto: 0, zh: 3, en: 4, yue: 7, ja: 11, ko: 12 };
async function run(pcm, lang) {
  const { data, frames } = features(pcm, META.mean, META.std); if (frames < 2) return { text: '', tokens: [], timestamps: [] }; const i = (v) => new ort.Tensor('int32', [v], [1]);
  const o = await S0.run({ x: new ort.Tensor('float32', data, [1, frames, 560]), x_length: i(frames), language: i(LANG[lang] ?? 0), text_norm: i(14) }), L = o[S0.outputNames[0]], r = decode(L.data, L.dims[1], L.dims[2], META.tokens); L.dispose?.(); return r;
}
onmessage = async ({ data: m }) => { try { if (m.cmd === 'load') { await load((v) => postMessage({ p: v })); postMessage({ id: m.id, ok: 1 }); } else if (m.cmd === 'run') postMessage({ id: m.id, result: await run(m.pcm, m.lang) }); } catch (e) { postMessage({ id: m.id, error: /memory|Aborted|bad_alloc|RangeError/i.test(String(e)) ? '端末のメモリが足りません。ほかのタブやアプリを閉じてから、もう一度お試しください' : e.message || String(e) }); } };
