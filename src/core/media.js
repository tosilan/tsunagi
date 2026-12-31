// 素材の読み込み・サムネイル・波形・フレーム取得
import { Input, BlobSource, UrlSource, ALL_FORMATS, CanvasSink, AudioBufferSink, Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } from 'mediabunny';
import { uid, clamp, sleep } from './util.js';
import { db } from './db.js'; import { fetchBlob } from './collab.js';
import { S, bus, media } from './store.js';

export const TS = window.tsunagi || null; // Electron の橋渡し（Web版では null）
const rt = new Map(); // 実行時キャッシュ
export const forget = (id) => rt.delete(id);
export const R = (m) => { let r = rt.get(m.id); if (!r) rt.set(m.id, (r = {})); return r; };

export async function blobOf(m) {
  const r = R(m); if (r.blob) return r.blob;
  if (m.path && TS) { const res = await fetch(TS.mediaUrl(m.path)); if (!res.ok) throw Error('素材が見つかりません: ' + m.name); return (r.blob = await res.blob()); }
  const b = (await db.get('blobs', m.id)) || (SERVER ? await fetchBlob(m.id) : null); if (!b) throw Error(SERVER ? `「${m.name}」をまだ受け取っていません（追加した人の端末から送っている途中です）` : '素材が見つかりません: ' + m.name); return (r.blob = b);
}
export async function urlOf(m) { const r = R(m); return (r.url ||= m.path && TS ? TS.mediaUrl(m.path) : URL.createObjectURL(await blobOf(m))); }
export async function inputOf(m) { return new Input({ formats: ALL_FORMATS, source: m.path && TS ? new UrlSource(TS.mediaUrl(m.path)) : new BlobSource(await blobOf(m)) }); }

const IMG = /\.(png|jpe?g|webp|gif|bmp|svg|avif|heic)$/i, AUD = /\.(mp3|wav|m4a|aac|ogg|opus|flac|aiff?)$/i;
const tmo = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw Error('timeout'); })]);
async function probeEl(url, tag) {
  const e = document.createElement(tag); e.preload = 'metadata'; e.muted = true; e.src = url;
  await tmo(new Promise((r, j) => { e.onloadedmetadata = r; e.onerror = () => j(Error('この形式は読み込めません')); }), 15000);
  if (e.duration === Infinity) { e.currentTime = 1e7; await tmo(new Promise((r) => (e.ondurationchange = () => e.duration < Infinity && r())), 8000); }
  return { dur: e.duration, w: e.videoWidth || 0, h: e.videoHeight || 0 };
}
// iPhone・Mac の Safari は、選んだファイルをそのまま保存すると「元のファイルへの参照」だけが残り、後で読めなくなることがある。
// そのため Safari では中身を写し取ってから保存する（大きすぎる物はそのまま）
const SAFARI = typeof navigator !== 'undefined' && /^((?!chrome|chromium|crios|fxios|android|edg).)*safari/i.test(navigator.userAgent);
export async function storable(b, force) { if (!SAFARI || !(b instanceof File || force) || b.size > 600e6) return b; const parts = [], N = 16 << 20; for (let o = 0; o < b.size; o += N) parts.push(await b.slice(o, o + N).arrayBuffer()); return new Blob(parts, { type: b.type }); }
export async function addBlob(blob, o = {}) {
  const proj = S.proj; if (!proj) throw Error('プロジェクトが開いていません');
  const name = o.name || blob.name || '素材', m = { id: uid(), name, size: blob.size, added: Date.now(), ...(o.meta || {}) };
  const p = TS && blob instanceof File ? TS.pathFor(blob) : ''; if (p) m.path = p;
  R(m).blob = blob; const url = URL.createObjectURL(blob); R(m).url = p ? TS.mediaUrl(p) : url;
  const mime = blob.type || '';
  if (mime.startsWith('image/') || IMG.test(name)) {
    const im = new Image(); im.src = url; await im.decode().catch(() => { throw Error(name + ' は読み込めない画像形式です'); }); Object.assign(m, { kind: 'image', dur: 0, w: im.naturalWidth || 1080, h: im.naturalHeight || 1080 });
  } else {
    let ok = false;
    try {
      const inp = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) }), v = await inp.getPrimaryVideoTrack(), a = await inp.getPrimaryAudioTrack();
      const dur = await inp.computeDuration();
      if (v) { let fps = 30; try { fps = (await v.computePacketStats(60)).averagePacketRate; } catch {} Object.assign(m, { kind: 'video', dur, w: v.displayWidth, h: v.displayHeight, hasAudio: !!a, fps: Math.round(fps * 100) / 100, wc: await v.canDecode() }); ok = true; }
      else if (a) { Object.assign(m, { kind: 'audio', dur, hasAudio: true }); ok = true; }
    } catch (e) { console.warn('probe', e); }
    if (!ok) { const isA = mime.startsWith('audio/') || AUD.test(name); const i = await probeEl(url, isA ? 'audio' : 'video'); Object.assign(m, { kind: i.w ? 'video' : 'audio', ...i, hasAudio: true, fps: 30, wc: false }); }
    if (!m.dur || !isFinite(m.dur)) throw Error(name + ' の長さを読み取れませんでした');
  }
  if (!p) { try { await db.set('blobs', m.id, await storable(blob)); const chk = await db.get('blobs', m.id); if (!chk || chk.size !== blob.size) throw Error('size'); } catch (e) { m.unsaved = 1; bus.emit('toast', `「${name}」を端末に保存できませんでした（空き容量が足りない可能性があります）。プロジェクトを閉じると、この素材は使えなくなります`); } }
  if (!o.detached) { const cur = S.proj; if (!cur || cur.id !== proj.id) throw Error('プロジェクトを閉じたため、追加を中止しました'); if (!p) bus.emit('blob-added', m.id, blob); cur.media.push(m); return m; } return m;
}

// ---- 画像・サムネイル
export function imageOf(m) { const r = R(m); if (!r.img) { r.img = new Image(); urlOf(m).then((u) => { r.img.src = u; return r.img.decode(); }).then(() => bus.emit('frame')).catch(() => (r.imgErr = 1)); } return r.img.complete && r.img.naturalWidth ? r.img : null; }
export async function imageReady(m) { const i = imageOf(m); if (i) return i; for (let k = 0; k < 200; k++) { await sleep(25); const j = imageOf(m); if (j) return j; if (R(m).imgErr) break; } return null; }
const TW = 120; let thumbQ = [], thumbBusy = 0;
export function thumb(m, sec) {
  const r = R(m); r.th ||= new Map();
  if (m.kind === 'image') { const i = imageOf(m); if (!i) return null; if (!r.th.get(0)) { const c = document.createElement('canvas'), k = Math.min(1, 240 / Math.max(m.w, m.h)); c.width = Math.max(1, m.w * k); c.height = Math.max(1, m.h * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); r.th.set(0, c); } return r.th.get(0); }
  const step = r.step ||= m.dur > 1800 ? 10 : m.dur > 300 ? 4 : m.dur > 60 ? 2 : 1, k = Math.floor(clamp(sec, 0, m.dur - 0.05) / step) * step, g = r.th.get(k); if (g) return g;
  if (g === undefined) { r.th.set(k, null); thumbQ.push([m, k]); pumpThumb(); }
  for (let d = 1; d < 40; d++) { const x = r.th.get(k - d * step) || r.th.get(k + d * step); if (x) return x; } return null;
}
async function pumpThumb() {
  if (thumbBusy) return; thumbBusy = 1;
  while (thumbQ.length) {
    const m = thumbQ[thumbQ.length - 1][0], ks = thumbQ.filter((q) => q[0] === m).map((q) => q[1]).sort((a, b) => a - b).slice(0, 24); thumbQ = thumbQ.filter((q) => !(q[0] === m && ks.includes(q[1]))); const r = R(m);
    try {
      if (m.wc !== false) {
        r.tsink ||= (async () => { const v = await (await inputOf(m)).getPrimaryVideoTrack(); return new CanvasSink(v, { width: m.w >= m.h ? TW * 1.5 : TW }); })();
        const sink = await r.tsink; let i = 0, n = 0; for await (const f of sink.canvasesAtTimestamps(ks.map((k) => k + 0.04))) { if (f) r.th.set(ks[i], f.canvas); i++; if (++n % 4 === 0) bus.emit('thumbs'); }
      } else {
        const v = (r.tv ||= document.createElement('video')); if (!v.src) { v.muted = true; v.preload = 'auto'; v.src = await urlOf(m); await tmo(new Promise((s) => (v.onloadeddata = s)), 8000); }
        for (const k of ks) { v.currentTime = k + 0.04; await tmo(new Promise((s) => (v.onseeked = s)), 4000); const c = document.createElement('canvas'), q = TW / Math.min(v.videoWidth, v.videoHeight); c.width = v.videoWidth * q; c.height = v.videoHeight * q; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); r.th.set(k, c); }
      }
    } catch (e) { console.warn('thumb', e); }
    bus.emit('thumbs');
  }
  thumbBusy = 0;
}

// ---- 音声データ
export const PEAK_RATE = 100;
export function pcmOf(m, onp) {
  const r = R(m);
  return (r.pcm ||= (async () => {
    if (!m.hasAudio) return null; let out;
    const inp = await inputOf(m), tr = await inp.getPrimaryAudioTrack().catch(() => null);
    if (tr && (await tr.canDecode())) {
      const sr = tr.sampleRate, n = Math.ceil(m.dur * sr) + sr, nc = m.dur > 3600 ? 1 : Math.min(2, tr.numberOfChannels), ch = Array.from({ length: nc }, () => new Int16Array(n)); let end = 0;
      for await (const { buffer, timestamp } of new AudioBufferSink(tr).buffers()) {
        const at = Math.round(timestamp * sr);
        for (let c = 0; c < nc; c++) { const d = buffer.getChannelData(c), o = ch[c]; for (let i = Math.max(0, -at), L = Math.min(d.length, n - at); i < L; i++) o[at + i] = clamp(d[i], -1, 1) * 32767; }
        end = Math.max(end, Math.min(n, at + buffer.length)); onp?.(timestamp / m.dur);
      }
      out = { sr, ch: ch.map((c) => c.subarray(0, end)), len: end };
    } else {
      const ab = await (await blobOf(m)).arrayBuffer(), b = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(ab);
      out = { sr: b.sampleRate, len: b.length, ch: Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => Int16Array.from(b.getChannelData(c), (v) => clamp(v, -1, 1) * 32767)) };
    }
    return out;
  })().catch((e) => { console.warn('pcm', e); r.pcm = null; bus.emit('toast', m.name + ' の音声を読み取れませんでした'); return null; }));
}
/** 波形データ: 1/100秒ごとのピークと平均音量（0-255） */
export function peaksOf(m) {
  const r = R(m); if (r.pk) return r.pk; if (r.pkBusy || !m.hasAudio) return null; r.pkBusy = 1;
  (async () => {
    let pk = await db.get('cache', 'wave:' + m.id).catch(() => null);
    if (!pk) {
      const p = await pcmOf(m); if (!p) return; const n = Math.ceil((p.len / p.sr) * PEAK_RATE), w = p.sr / PEAK_RATE, max = new Uint8Array(n), rms = new Uint8Array(n);
      for (let i = 0; i < n; i++) { let mx = 0, sq = 0, k = 0; for (const c of p.ch) for (let j = Math.floor(i * w), e = Math.min(p.len, Math.floor((i + 1) * w)); j < e; j++) { const v = Math.abs(c[j]) / 32768; if (v > mx) mx = v; sq += v * v; k++; } max[i] = mx * 255; rms[i] = Math.sqrt(sq / (k || 1)) * 255; if (i % 20000 === 19999) await sleep(0); }
      pk = { max, rms }; db.set('cache', 'wave:' + m.id, pk).catch(() => {});
    }
    r.pk = pk; bus.emit('thumbs');
  })();
  return null;
}
export async function peaksReady(m) { for (let i = 0; i < 2400; i++) { const p = peaksOf(m); if (p) return p; await sleep(50); } return null; }

// ---- フレーム単位の正確な読み出し（書き出し・解析用）
export class FrameReader {
  constructor(m, o = {}) { this.m = m; this.o = o; }
  async init() {
    if (this.m.wc !== false) { this.input = await inputOf(this.m); this.track = await this.input.getPrimaryVideoTrack(); this.first = Math.max(0, await this.track.getFirstTimestamp()); this.sink = new CanvasSink(this.track, { poolSize: 4, ...this.o }); }
    else { const v = (this.v = document.createElement('video')); v.muted = true; v.preload = 'auto'; v.src = await urlOf(this.m); await tmo(new Promise((r) => (v.onloadeddata = r)), 15000); }
    return this;
  }
  async get(t) {
    t = clamp(t, this.first || 0, Math.max(0, this.m.dur - 0.001));
    if (this.v) { if (Math.abs(this.v.currentTime - t) > 1e-3) { this.v.currentTime = t; await tmo(new Promise((r) => (this.v.onseeked = r)), 8000).catch(() => {}); } return this.v; }
    if (!this.it || t < this.a.timestamp - 1e-4 || t > this.a.timestamp + 3) { await this.it?.return(); this.it = this.sink.canvases(t); this.a = (await this.it.next()).value; this.b = (await this.it.next()).value; if (!this.a) { this.it = null; return this.lastC || null; } }
    while (this.b && this.b.timestamp <= t + 1e-4) { this.a = this.b; this.b = (await this.it.next()).value; }
    return (this.lastC = this.a.canvas);
  }
  async close() { await this.it?.return(); this.v?.removeAttribute('src'); this.input?.dispose?.(); }
}

/** 逆再生用の素材を作る。一度変換しておくことで滑らかに再生する */
export async function makeReversed(m, t0, t1, onp, sig) {
  const maxS = 1920, k = Math.min(1, maxS / Math.max(m.w, m.h)), W = Math.round((m.w * k) / 2) * 2, H = Math.round((m.h * k) / 2) * 2, fps = clamp(Math.round(m.fps || 30), 10, 60), n = Math.max(1, Math.floor((t1 - t0) * fps)), B = 24;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { alpha: false });
  const mp4 = await getFirstEncodableVideoCodec(['avc'], { width: W, height: H }), codec = mp4 || (await getFirstEncodableVideoCodec(['vp9', 'vp8'], { width: W, height: H })), out = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });
  const vs = new CanvasSource(c, { codec, bitrate: QUALITY_HIGH, keyFrameInterval: 0.5 }); out.addVideoTrack(vs, { frameRate: fps });
  const pcm = m.hasAudio ? await pcmOf(m) : null; let as; if (pcm) { const ac = await getFirstEncodableAudioCodec(mp4 ? ['aac', 'opus'] : ['opus'], { numberOfChannels: pcm.ch.length, sampleRate: 48000 }); if (ac) { as = new AudioBufferSource({ codec: ac, bitrate: 192000 }); out.addAudioTrack(as); } }
  await out.start();
  const rd = await new FrameReader(m, { width: W, height: H, fit: 'fill', poolSize: 0 }).init(); let k2 = 0;
  for (let e = n; e > 0; e -= B) { const s = Math.max(0, e - B), buf = []; for (let i = s; i < e; i++) { if (sig?.aborted) { await out.cancel(); throw Error('中止しました'); } const f = await rd.get(t0 + (i + 0.5) / fps); const bm = await createImageBitmap(f); buf.push(bm); } for (let i = buf.length - 1; i >= 0; i--) { g.drawImage(buf[i], 0, 0, W, H); buf[i].close(); await vs.add(k2 / fps, 1 / fps); k2++; } onp?.(k2 / n); }
  await rd.close();
  if (as) { const a = Math.floor(t0 * pcm.sr), len = Math.floor((n / fps) * pcm.sr); const oc = new OfflineAudioContext(pcm.ch.length, Math.ceil((n / fps) * 48000), 48000), b = oc.createBuffer(pcm.ch.length, len, pcm.sr); pcm.ch.forEach((s, ci) => { const d = b.getChannelData(ci); for (let i = 0; i < len; i++) d[i] = (s[a + len - 1 - i] || 0) / 32768; }); const src = oc.createBufferSource(); src.buffer = b; src.connect(oc.destination); src.start(); await as.add(await oc.startRendering()); }
  await out.finalize();
  const blob = new Blob([out.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
  return addBlob(blob, { name: m.name + '（逆再生）', meta: { derived: 'reverse', from: m.id } });
}
export const releaseMedia = () => { rt.clear(); thumbQ = []; };
