// 書き出し: 1フレームずつ正確に描いてMP4/WebMにする
import { Output, Mp4OutputFormat, WebMOutputFormat, MovOutputFormat, BufferTarget, StreamTarget, VideoSample, VideoSampleSource, AudioBufferSource, canEncodeVideo, canEncodeAudio } from 'mediabunny';
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import { S, projDur, media } from './store.js';
import { srcTime } from './time.js';
import { FrameReader, imageReady, TS } from './media.js';
import { nextFrame } from './util.js';
import { Compositor, visible } from '../render/compositor.js';
import { needFont } from '../render/text.js';
import { segment } from '../ai/segment.js';
import { audio, beatTimes } from '../audio/engine.js';
import { wav } from '../audio/dsp.js';

let aacReg = false; // OSのAAC変換が無い環境では内蔵のものを使う
export const beatFn = (bt) => (t) => { if (!bt.length) return -1; let lo = 0, hi = bt.length - 1, b = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bt[m] <= t + 1e-3) { b = bt[m]; lo = m + 1; } else hi = m - 1; } return b < 0 ? 0 : Math.exp(-(t - b) * 7); };
/** その時刻の拍の情報 {i:何拍目, p:拍の中の進み, k:余韻} */
export const beatAtFn = (bt) => (t) => { if (!bt.length) return null; let lo = 0, hi = bt.length - 1, b = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bt[m] <= t + 1e-3) { b = m; lo = m + 1; } else hi = m - 1; } if (b < 0) return { i: -1, p: 0, k: 0 }; const d = t - bt[b], g = bt[b + 1] ? bt[b + 1] - bt[b] : 0.5; return { i: b, p: Math.min(1, Math.max(0, d / Math.max(0.05, g))), k: Math.exp(-d * 7) }; };
export async function codecs(w, h) { const r = []; for (const [id, n] of [['avc', 'H.264（どこでも再生できる）'], ['hevc', 'HEVC（高画質・小さめ）'], ['vp9', 'VP9'], ['av1', 'AV1（最小サイズ）']]) if (await canEncodeVideo(id, { width: w, height: h }).catch(() => false)) r.push([id, n]); return r; }
export const bitrateFor = (w, h, fps, q, codec) => Math.round(w * h * fps * { low: 0.06, mid: 0.11, high: 0.18, max: 0.32 }[q] * (codec === 'avc' ? 1 : codec === 'av1' ? 0.55 : 0.68));
/** 描いた絵をエンコーダーへ渡す方法を、その端末で速い方に自動で決める */
const route = {}; async function pickRoute(comp, w, h) {
  const k = w + 'x' + h; if (route[k]) return route[k]; const gl = comp.gl, buf = new Uint8Array(w * h * 4), t = {}; const cfg = { codec: 'avc1.640033', width: w, height: h, bitrate: 4e6, framerate: 30 }; try { if (!(await VideoEncoder.isConfigSupported(cfg)).supported) return (route[k] = 'gpu'); } catch { return (route[k] = 'gpu'); }
  for (const m of ['gpu', 'cpu']) { let bad = false; const e = new VideoEncoder({ output() {}, error() { bad = true; } }); try { e.configure(cfg); const run = async (n, o) => { for (let i = 0; i < n; i++) { comp.target(null, false); gl.clearColor(i / 9, 0.3, 0.2, 1); gl.clear(gl.COLOR_BUFFER_BIT); let f; if (m === 'cpu') { gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf); f = new VideoFrame(buf, { format: 'RGBX', codedWidth: w, codedHeight: h, timestamp: (o + i) * 33333 }); } else f = new VideoFrame(comp.cv, { timestamp: (o + i) * 33333 }); e.encode(f); f.close(); } await e.flush(); }; await run(2, 0); const s = performance.now(); await run(5, 2); t[m] = bad ? 1e9 : performance.now() - s; } catch { t[m] = 1e9; } finally { try { e.close(); } catch {} } }
  return (route[k] = t.cpu < t.gpu * 0.8 ? 'cpu' : 'gpu');
}
export async function exportVideo({ w, h, fps, q = 'high', codec = 'avc', fmt = 'mp4', t0 = 0, t1, sound = true, onp, sig, file }) {
  const proj = JSON.parse(JSON.stringify({ ...S.proj, fps })); t1 ??= projDur(proj); const n = Math.max(1, Math.round((t1 - t0) * fps)), cv = document.createElement('canvas'), comp = new Compositor(cv); comp.resize(w, h);
  for (const tk of proj.tracks) for (const c of tk.clips) if (c.text) await needFont(c.text.font, c.text.weight, c.text.s);
  let fh = null, target; if (file && TS) { fh = await TS.openWrite(file); target = new StreamTarget(new WritableStream({ write: (c) => TS.write(fh, c.data, c.position) }), { chunked: true, chunkSize: 4 << 20 }); } else target = new BufferTarget();
  const F = { mp4: Mp4OutputFormat, mov: MovOutputFormat, webm: WebMOutputFormat }[fmt], out = new Output({ format: new F(fmt === 'webm' ? {} : { fastStart: fh ? false : 'in-memory' }), target }); const rt = await pickRoute(comp, w, h), px = rt === 'cpu' ? new Uint8Array(w * h * 4) : null; comp.topDown = !!px; const vs = new VideoSampleSource({ codec, bitrate: bitrateFor(w, h, fps, q, codec), keyFrameInterval: 2 }); out.addVideoTrack(vs, { frameRate: fps });
  let as = null, ac = null; if (sound) { if (fmt !== 'webm' && !aacReg && !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }).catch(() => false))) { registerAacEncoder(); } aacReg = true; for (const c of fmt === 'webm' ? ['opus'] : ['aac', 'opus']) if (await canEncodeAudio(c, { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }).catch(() => false)) { ac = c; break; } if (ac) { as = new AudioBufferSource({ codec: ac, bitrate: 192000 }); out.addAudioTrack(as); } }
  await out.start(); const rd = new Map(), imgs = new Map(), masks = new Map(), bl = beatTimes(proj), bt = beatFn(bl), st = performance.now(); let aT = t0; const SEG = 20; if (proj.bg.mid) imgs.set(proj.bg.mid, await imageReady(media(proj.bg.mid))); let cur = new Map();
  const prov = { hq: true, segWait: true, beat: bt, beatAt: beatAtFn(bl), frame: (c) => cur.get(c.id) || null, seg: (c) => masks.get(c.id) || null, bg: (id) => { const e = imgs.get(id); return e && { el: e, w: e.naturalWidth, h: e.naturalHeight }; } };
  try {
    for (let i = 0; i < n; i++) {
      if (sig?.aborted) throw Error('中止しました'); const t = t0 + i / fps;
      if (as && t >= aT - 2 && aT < t1) { const e = Math.min(t1, aT + SEG); await as.add(await audio.mix(proj, aT, e)); aT = e; }
      cur = new Map(); const need = visible(proj, t).flatMap((v) => (v.tr ? [v.a, v.b] : [v.clip])), ids = new Set(need.map((c) => c.id)); for (const [id, r] of rd) if (!ids.has(id)) { r.close(); rd.delete(id); }
      for (const c of need) { const m = c.mid && media(c.mid); if (!m || c.type === 'text') continue; if (c.type === 'image') { if (!imgs.has(m.id)) imgs.set(m.id, await imageReady(m)); const e = imgs.get(m.id); if (e) cur.set(c.id, { el: e, w: m.w, h: m.h, ver: 1 }); } else if (c.type === 'video') { let r = rd.get(c.id); if (!r) { const big = Math.max(m.w, m.h), lim = Math.max(w, h) * Math.max(1, c.scale || 1) * 1.15, o = big > lim * 1.3 ? { width: Math.round((m.w * lim) / big / 2) * 2 } : {}; r = new FrameReader(m, o); rd.set(c.id, r); await r.init(); } const f = await r.get(srcTime(c, t - c.start)); if (f) cur.set(c.id, { el: f, w: m.w, h: m.h, ver: i + 1 }); } const f = cur.get(c.id); if (c.seg?.on && f && !(c.type === 'image' && masks.has(c.id))) { const k = document.createElement('canvas'); if (await segment(f.el, k)) masks.set(c.id, { el: k, ver: i + 1 }); } }
      comp.render(proj, t, prov); let smp; if (px) { comp.gl.bindFramebuffer(comp.gl.FRAMEBUFFER, null); comp.gl.readPixels(0, 0, w, h, comp.gl.RGBA, comp.gl.UNSIGNED_BYTE, px); smp = new VideoSample(px, { format: 'RGBX', codedWidth: w, codedHeight: h, timestamp: i / fps, duration: 1 / fps }); } else smp = new VideoSample(cv, { timestamp: i / fps, duration: 1 / fps }); try { await vs.add(smp); } finally { smp.close(); } if (i % 5 === 0) { onp?.(i / n, (performance.now() - st) / 1000, cv, !!px); await nextFrame(); }
    }
    while (as && aT < t1) { const e = Math.min(t1, aT + SEG); await as.add(await audio.mix(proj, aT, e)); aT = e; }
    await out.finalize(); if (fh) { await TS.closeWrite(fh); return { file }; } return { blob: new Blob([target.buffer], { type: fmt === 'webm' ? 'video/webm' : 'video/mp4' }), audio: ac };
  } catch (e) { await out.cancel().catch(() => {}); if (fh) await TS.closeWrite(fh, true); throw e; } finally { for (const r of rd.values()) r.close(); comp.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
export async function exportAudio(onp) { const d = projDur(), L = [], SEG = 60; for (let t = 0; t < d; t += SEG) { const b = await audio.mix(S.proj, t, Math.min(d, t + SEG)); L.push([b.getChannelData(0), b.getChannelData(1)]); onp?.(t / d); } const n = L.reduce((a, x) => a + x[0].length, 0), o = [new Float32Array(n), new Float32Array(n)]; let k = 0; for (const x of L) { o[0].set(x[0], k); o[1].set(x[1], k); k += x[0].length; } return wav(o, 48000); }
/** 音声だけを圧縮して書き出す（m4a） */
export async function exportM4a(onp) { const d = projDur(), target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }); if (!aacReg && !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }).catch(() => false))) registerAacEncoder(); aacReg = true; const as = new AudioBufferSource({ codec: 'aac', bitrate: 192000 }); out.addAudioTrack(as); await out.start(); for (let t = 0; t < d; t += 20) { await as.add(await audio.mix(S.proj, t, Math.min(d, t + 20))); onp?.(Math.min(1, (t + 20) / d)); await nextFrame(); } await out.finalize(); return new Blob([target.buffer], { type: 'audio/mp4' }); }
