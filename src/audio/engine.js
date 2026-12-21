// 再生と書き出しで共通の音声エンジン。音声の時計が映像の時計になる
import { clamp, sleep } from '../core/util.js';
import { pv, srcTime, srcLen, localTime } from '../core/time.js';
import { S, media, bus, find } from '../core/store.js';
import { pcmOf, peaksOf, R } from '../core/media.js';
import { stretch, resample, pitchShift, denoise } from './dsp.js';

export const VOICES = [['none', 'なし'], ['high', '高い声'], ['low', '低い声'], ['chip', 'リス'], ['giant', '巨人'], ['robot', 'ロボット'], ['radio', 'ラジオ'], ['phone', '電話'], ['echo', 'やまびこ'], ['hall', 'ホール'], ['bath', 'お風呂'], ['mega', '拡声器'], ['water', '水中'], ['tremolo', 'ふるえ声']];
export const EQS = [['none', 'なし'], ['voice', '声をはっきり'], ['bass', '低音を強く'], ['treble', '高音を強く'], ['warm', 'あたたかく'], ['bright', '明るく'], ['cut', '低音ノイズ除去']];
const SEMI = { high: 4, low: -4, chip: 9, giant: -8 };
const cache = new Map(); const put = (k, v, max = 24) => { cache.set(k, v); while (cache.size > max) cache.delete(cache.keys().next().value); return v; };

/** クリップの音声を加工済みPCMで返す。加工不要なら元データを直接参照 */
async function source(c) {
  const m = media(c.mid); if (!m?.hasAudio || c.freeze != null) return null; const p = await pcmOf(m); if (!p) return null;
  const sp = c.speed || 1, semi = (SEMI[c.voice] || 0) + (c.semi || 0); if (sp === 1 && !c.curve && !semi && !c.denoise) return { sr: p.sr, ch: p.ch, off: Math.round((c.in || 0) * p.sr), i16: true };
  const key = ['p', c.mid, c.in, c.dur, sp, JSON.stringify(c.curve?.pts || 0), c.pitch !== false, semi, c.denoise || 0].join('|'); if (cache.has(key)) return cache.get(key);
  const a = Math.max(0, Math.floor((c.in || 0) * p.sr)), n = Math.min(p.len - a, Math.ceil(srcLen(c) * p.sr) + p.sr / 10); if (n <= 0) return null; let ch = p.ch.map((x) => { const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = x[a + i] / 32768; return y; });
  await sleep(0); if (c.denoise) ch = ch.map((x) => denoise(x, c.denoise)); if (sp !== 1 || c.curve) { const L = Math.ceil(c.dur * p.sr), z = { ...c, in: 0 }; ch = c.pitch !== false ? stretch(ch, p.sr, L, (t) => srcTime(z, t)) : resample(ch, L, (i) => srcTime(z, i / p.sr) * p.sr); } if (semi) ch = pitchShift(ch, p.sr, semi);
  return put(key, { sr: p.sr, ch, off: 0 });
}
const CH = 30;
async function buffer(ctx, c, k) {
  const s = await source(c); if (!s) return null; const a = s.off + Math.round(k * CH * s.sr), n = Math.min(Math.round(Math.min(CH, c.dur - k * CH) * s.sr), s.ch[0].length - a); if (n <= 0) return null;
  const b = ctx.createBuffer(s.ch.length, n, s.sr), g = s.i16 ? 1 / 32768 : 1; s.ch.forEach((x, ci) => { const d = b.getChannelData(ci); if (g === 1) d.set(x.subarray(a, a + n)); else for (let i = 0; i < n; i++) d[i] = x[a + i] * g; }); return b;
}
const irCache = new WeakMap();
function ir(ctx, sec, decay) { let m = irCache.get(ctx); if (!m) irCache.set(ctx, (m = {})); const k = sec + '_' + decay; if (m[k]) return m[k]; const n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay; } return (m[k] = b); }
/** 声・イコライザの処理回路 */
function chain(ctx, c, out) {
  const inp = ctx.createGain(); let t = inp; const live = []; const to = (n) => { t.connect(n); t = n; return n; }, bq = (type, f, g = 0, q = 0.8) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = g; b.Q.value = q; return to(b); };
  ({ voice: () => { bq('highpass', 90); bq('peaking', 250, -3); bq('peaking', 3000, 5); bq('highshelf', 8000, 2); }, bass: () => bq('lowshelf', 140, 9), treble: () => bq('highshelf', 5000, 8), warm: () => { bq('lowshelf', 250, 4); bq('highshelf', 6000, -4); }, bright: () => { bq('peaking', 4500, 4); bq('highshelf', 9000, 5); }, cut: () => { bq('highpass', 130, 0, 0.7); bq('highpass', 110, 0, 0.7); } })[c.eq]?.();
  const wet = (node, w, dry = 1) => { const s = ctx.createGain(), g = ctx.createGain(), d = ctx.createGain(); g.gain.value = w; d.gain.value = dry; t.connect(node); node.connect(g); g.connect(s); t.connect(d); d.connect(s); t = s; }, osc = (f, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); live.push(o); return o; }, shape = (k) => { const w = ctx.createWaveShaper(), a = new Float32Array(512); for (let i = 0; i < 512; i++) a[i] = Math.tanh((i / 256 - 1) * k); w.curve = a; return to(w); };
  ({ robot: () => { const g = ctx.createGain(); g.gain.value = 0; osc(55, 'sawtooth').connect(g.gain); wet(g, 1.2, 0.35); bq('highpass', 160); }, radio: () => { bq('highpass', 500); bq('lowpass', 3200); shape(2.5); }, phone: () => { bq('highpass', 420, 0, 1.2); bq('lowpass', 2600, 0, 1.2); bq('peaking', 1500, 6); }, mega: () => { bq('highpass', 600); bq('peaking', 1800, 10, 1.5); shape(6); bq('lowpass', 4200); }, water: () => { bq('lowpass', 420, 0, 4); const l = ctx.createGain(); l.gain.value = 140; osc(2.2).connect(l); l.connect(t.frequency); }, echo: () => { const d = ctx.createDelay(2), f = ctx.createGain(); d.delayTime.value = 0.28; f.gain.value = 0.42; d.connect(f); f.connect(d); wet(d, 0.5); }, hall: () => { const v = ctx.createConvolver(); v.buffer = ir(ctx, 2.6, 2.4); wet(v, 0.5, 0.85); }, bath: () => { const v = ctx.createConvolver(); v.buffer = ir(ctx, 0.9, 1.6); wet(v, 0.55, 0.8); }, tremolo: () => { const g = ctx.createGain(); g.gain.value = 0.6; const l = ctx.createGain(); l.gain.value = 0.4; osc(7).connect(l); l.connect(g.gain); to(g); } })[c.voice]?.();
  // くわしい音の加工: 3バンドEQ・コンプレッサー・リバーブ・ディレイ
  const x = c.ax; if (x) {
    if (x.lo) bq('lowshelf', 180, x.lo); if (x.mid) bq('peaking', 1400, x.mid, 0.9); if (x.hi) bq('highshelf', 5500, x.hi);
    if (x.comp > 0) { const k = ctx.createDynamicsCompressor(); k.threshold.value = -8 - x.comp * 32; k.ratio.value = 1.5 + x.comp * 8; k.knee.value = 8; k.attack.value = 0.006; k.release.value = 0.18; to(k); const m = ctx.createGain(); m.gain.value = 1 + x.comp * 1.1; to(m); }
  }
  const gain = ctx.createGain(); t.connect(gain); t = gain;
  // 響きは音量の後に付け、クリップが終わっても余韻が残るようにする
  if (x) {
    if (x.rev > 0) { const v = ctx.createConvolver(); v.buffer = ir(ctx, 0.5 + (x.size ?? 0.4) * 3.2, 1.6 + (1 - (x.size ?? 0.4)) * 3); wet(v, x.rev * 0.9, 1 - x.rev * 0.35); }
    if (x.del > 0) { const d = ctx.createDelay(2), fb = ctx.createGain(), tone = ctx.createBiquadFilter(); d.delayTime.value = x.dt ?? 0.3; fb.gain.value = x.fb ?? 0.35; tone.type = 'lowpass'; tone.frequency.value = 4500; d.connect(tone); tone.connect(fb); fb.connect(d); wet(d, x.del, 1); }
  }
  if (c.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = c.pan; t.connect(p); p.connect(out); } else t.connect(out); return { inp, gain, live };
}
export const audible = (p) => p.tracks.flatMap((t) => (t.muted ? [] : t.clips.filter((c) => (c.type === 'video' || c.type === 'audio') && !c.hidden && c.freeze == null && media(c.mid)?.hasAudio && (c.vol > 0 || c.kf?.vol))));
export const fadeGain = (c, lt) => { let g = 1; if (c.fadeIn > 0 && lt < c.fadeIn) g *= Math.sin((clamp(lt / c.fadeIn, 0, 1) * Math.PI) / 2); if (c.fadeOut > 0 && lt > c.dur - c.fadeOut) g *= Math.sin((clamp((c.dur - lt) / c.fadeOut, 0, 1) * Math.PI) / 2); return g; };
function duckEnv(p, cs) { // 声が出ている間だけBGMを下げるための包絡線(20Hz)
  if (!cs.some((c) => c.duck)) return null; const d = Math.max(...cs.map((c) => c.start + c.dur)), n = Math.ceil(d * 20) + 2, e = new Float32Array(n); for (const c of cs) { if (c.duck) continue; const pk = peaksOf(media(c.mid)); if (!pk) continue; for (let i = Math.floor(c.start * 20); i < (c.start + c.dur) * 20 && i < n; i++) { const k = Math.floor(srcTime(c, i / 20 - c.start) * 100); if ((pk.rms[k] || 0) * c.vol > 9) e[i] = 1; } }
  let v = 0; for (let i = 0; i < n; i++) { const a = e[i] || e[i + 1] || e[i + 2] || 0; v += (a - v) * (a > v ? 0.45 : 0.09); e[i] = v; } return e;
}
const gainAt = (c, lt, env) => pv(c, 'vol', lt, 1) * fadeGain(c, lt) * (c.duck && env ? 1 - 0.82 * (env[Math.round((c.start + lt) * 20)] || 0) : 1);
function play(ctx, nd, c, b, k, at, from, to, env) { // クリップ内 from..to を ctx時刻 at から鳴らす
  const s = ctx.createBufferSource(); s.buffer = b; const g = nd.gain.gain, n = Math.max(2, Math.ceil((to - from) * 30)); g.setValueAtTime(from <= 0.001 ? 0 : gainAt(c, from, env), at); for (let i = 0; i <= n; i++) { const l = from + ((to - from) * i) / n; g.linearRampToValueAtTime(i === n && to >= c.dur - 0.001 ? 0 : gainAt(c, l, env), at + Math.max(l - from, 0.004)); } s.connect(nd.inp); s.start(at, Math.max(0, from - k * CH), to - from); return s;
}

class Engine {
  init() { if (this.ctx) return this.ctx; const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; this.ctx = new A({ latencyHint: 'interactive' }); this.out = this.ctx.createGain(); this.lim = this.ctx.createDynamicsCompressor(); Object.entries({ threshold: -3, knee: 2, ratio: 14, attack: 0.002, release: 0.12 }).forEach(([k, v]) => (this.lim[k].value = v)); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; this.out.connect(this.lim); this.lim.connect(this.an); this.an.connect(this.ctx.destination); return this.ctx; }
  get playing() { return !!this.sess; }
  time() { const s = this.sess; if (!s) return S.t; return s.ctx ? s.t0 + Math.max(0, s.ctx.currentTime - s.at - (s.ctx.outputLatency || 0) * 0.5) : s.t0 + (performance.now() - s.at) / 1000; }
  async play(t0) {
    this.stop(); const s = (this.sess = { t0, nodes: new Map(), srcs: [], done: new Set(), ctx: null, at: performance.now(), wait: true }); let ctx = this.init(); if (ctx) { await Promise.race([ctx.resume().catch(() => {}), sleep(400)]); if (ctx.state !== 'running') ctx = null; } if (this.sess !== s) return;
    const p = S.proj; s.cs = audible(p); s.env = duckEnv(p, s.cs); if (ctx) { this.out.gain.value = p.master?.vol ?? 1; const need = s.cs.filter((c) => t0 < c.start + c.dur && t0 + 0.3 > c.start); await Promise.race([Promise.all(need.map((c) => buffer(ctx, c, Math.floor(Math.max(0, t0 - c.start) / CH)).then((b) => put('b' + this.key(c, Math.floor(Math.max(0, t0 - c.start) / CH)), b, 24)))), sleep(6000)]); } if (this.sess !== s) return;
    s.ctx = ctx; s.at = ctx ? ctx.currentTime + 0.04 : performance.now(); s.wait = false; if (ctx) { this.pump(); s.tm = setInterval(() => this.pump(), 250); }
  }
  key(c, k) { return JSON.stringify([c.mid, c.in, c.dur, c.speed, c.curve?.pts, c.pitch, c.voice, c.semi, c.denoise, k]); }
  async pump() {
    const s = this.sess; if (!s?.ctx) return; const ctx = s.ctx, now = this.time(), ahead = now + 6;
    for (const c of s.cs) { if (c.start > ahead || c.start + c.dur <= now) continue; const l0 = Math.max(0, now - c.start); for (let k = Math.floor(l0 / CH); k * CH < Math.min(c.dur, ahead - c.start); k++) { const id = c.id + ':' + k; if (s.done.has(id)) continue; s.done.add(id); const bk = 'b' + this.key(c, k), b = cache.get(bk) || put(bk, await buffer(ctx, c, k), 24); if (this.sess !== s) return; if (!b) continue; let nd = s.nodes.get(c.id); if (!nd) s.nodes.set(c.id, (nd = chain(ctx, c, this.out))); const n2 = this.time() - 0.0, from = Math.max(k * CH, n2 + 0.03 - c.start, s.t0 - c.start, 0), to = Math.min((k + 1) * CH, c.dur, k * CH + b.duration); if (to - from < 0.01) continue; s.srcs.push(play(ctx, nd, c, b, k, s.at + (c.start + from - s.t0), from, to, s.env)); } }
  }
  stop() { const s = this.sess; this.sess = null; if (!s) return; clearInterval(s.tm); s.srcs.forEach((x) => { try { x.stop(); x.disconnect(); } catch {} }); s.nodes.forEach((n) => { n.live.forEach((o) => o.stop()); n.gain.disconnect(); }); }
  level() { if (!this.an || !this.sess) return 0; const d = (this.buf ||= new Float32Array(1024)); this.an.getFloatTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m; }
  async preview(blob) { const ctx = this.init(); if (!ctx) return; this.pv?.stop(); await ctx.resume(); const b = await ctx.decodeAudioData(await blob.arrayBuffer()), s = ctx.createBufferSource(); s.buffer = b; s.connect(this.an); s.start(); this.pv = s; return s; }
  /** 書き出し用に [t0,t1] を合成 */
  async mix(p, t0, t1, sr = 48000) {
    const cs = audible(p), ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil((t1 - t0) * sr)), sr), out = ctx.createGain(), lim = ctx.createDynamicsCompressor(); out.gain.value = p.master?.vol ?? 1; Object.entries({ threshold: -3, knee: 2, ratio: 14, attack: 0.002, release: 0.12 }).forEach(([k, v]) => (lim[k].value = v)); out.connect(lim); lim.connect(ctx.destination); const env = duckEnv(p, cs);
    for (const c of cs) { const a = Math.max(0, t0 - c.start), z = Math.min(c.dur, t1 - c.start); if (z - a < 0.005) continue; const nd = chain(ctx, c, out); for (let k = Math.floor(a / CH); k * CH < z; k++) { const b = await buffer(ctx, c, k); if (!b) continue; const from = Math.max(a, k * CH), to = Math.min(z, (k + 1) * CH, k * CH + b.duration); if (to - from > 0.005) play(ctx, nd, c, b, k, c.start + from - t0, from, to, env); } }
    return ctx.startRendering();
  }
}
export const audio = new Engine();
/** プロジェクト時刻の拍マーク一覧 */
export function beatTimes(p = S.proj) { const r = [...(p.marks || []).map((m) => m.t)]; for (const t of p.tracks) for (const c of t.clips) if (c.beats?.length && (c.type === 'audio' || c.type === 'video')) for (const b of c.beats) { const l = localTime(c, b); if (l >= 0 && l <= c.dur) r.push(c.start + l); } return r.sort((a, b) => a - b); }
