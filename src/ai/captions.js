// 自動キャプション・SRT・台本の割り当て
import { uid, clamp, sleep } from '../core/util.js';
import { S, newClip, commit, place, projDur, media, allClips } from '../core/store.js';
import { canTranscribe, prepare, recognize, release } from './asr.js'; export { canTranscribe };
import { audio } from '../audio/engine.js';
import { silences, autoThreshold } from '../audio/dsp.js';
import { mkText, TPM } from '../render/text.js';

const wseg = Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null, words = (s) => (wseg ? [...wseg.segment(s)].map((x) => x.segment) : [...s]);
/** 話している区間を調べて16kHzの音声と一緒に返す */
export async function speech(t0 = 0, t1 = projDur()) {
  const p = { ...S.proj, tracks: S.proj.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => !c.duck && !c.bgm) })) }, b = await audio.mix(p, t0, t1, 16000), x = b.getChannelData(0), y = b.numberOfChannels > 1 ? b.getChannelData(1) : x, m = new Float32Array(x.length); for (let i = 0; i < m.length; i++) m[i] = (x[i] + y[i]) / 2;
  const n = Math.floor(m.length / 160), rms = new Uint8Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < 160; j++) s += m[i * 160 + j] ** 2; rms[i] = Math.min(255, Math.sqrt(s / 160) * 255); } const pk = { rms }, sil = silences(pk, 0, n / 100, { thr: autoThreshold(pk) - 3, min: 0.28, pad: 0.1 }), segs = []; let a = 0; for (const [s, e] of [...sil, [n / 100, n / 100]]) { if (s - a > 0.15) segs.push([a, s]); a = e; }
  const out = []; for (const [s, e] of segs) { let z = s; while (e - z > 14) { let best = z + 12, v = 1e9; for (let i = Math.floor((z + 7) * 100); i < (z + 14) * 100; i++) if (rms[i] < v) { v = rms[i]; best = i / 100; } out.push([z, best]); z = best; } out.push([z, e]); } return { pcm: m, segs: out, t0 };
}
/** 認識結果 [{a,b,s}]（単語）を読みやすい長さの字幕へまとめる */
export function chunk(ws, { max = 14, gap = 0.45, keepPunc = false } = {}) { const out = []; let c = null; const len = (s) => [...s].reduce((n, x) => n + (/[ -~]/.test(x) ? 0.55 : 1), 0); const flush = () => { if (c) { if (!keepPunc) { c.w.forEach((w) => (w.s = w.s.replace(/[、。,.]+$/g, ''))); c.w = c.w.filter((w) => w.s); } if (c.w.length) out.push(c); } c = null; }; for (const w of ws) { if (c && (w.a - c.w.at(-1).b > gap || len(c.w.map((q) => q.s).join('') + w.s) > (/^[ぁ-ん、。！？!?ー]{1,4}$/.test(w.s) ? max * 1.35 : max))) flush(); (c ||= { w: [] }).w.push({ ...w }); if (/[。！？!?]$/.test(w.s)) flush(); } flush(); return out.map((x) => ({ a: x.w[0].a, b: x.w.at(-1).b, s: x.w.map((w) => w.s).join('').trim(), w: x.w })); }
export async function transcribe({ lang = 'ja', onp, sig, ...o }) {
  onp?.(0, '音声を解析しています'); const { pcm, segs, t0 } = await speech(); if (!segs.length) throw Error('話し声が見つかりませんでした'); const ws = []; let i = 0; await prepare((v) => onp?.(v, '認識データを準備しています（初回のみ・約170MB）'), sig); try { onp?.(0, '文字に起こしています');
  for (const [a, b] of segs) { if (sig?.aborted) throw Error('中止しました'); const s0 = Math.max(0, a - 0.1), r = await recognize(pcm.slice(Math.floor(s0 * 16000), Math.floor((b + 0.15) * 16000)), lang); onp?.(++i / segs.length, '文字に起こしています'); if (!r?.text) continue; const tk = r.tokens || [], ts = r.timestamps || []; const full = tk.join('').replace(/▁/g, ' '); if (!full.trim()) continue; const pos = []; let k = 0; tk.forEach((x, j) => { for (const _ of x) pos[k++] = ts[j] ?? 0; }); k = 0; for (const w of words(full)) { const st = pos[k] ?? 0, n = w.length; k += n; const en = pos[k] ?? b - s0; if (!w.trim()) { if (ws.length && /[a-z]$/i.test(ws.at(-1).s)) ws.at(-1).s += ' '; continue; } if (/^[、。！？,.!?]+$/.test(w) && ws.length) { ws.at(-1).s += w; continue; } ws.push({ a: t0 + s0 + st, b: t0 + s0 + Math.max(en, st + 0.08), s: w }); } const l = ws.at(-1); if (l) l.b = Math.min(l.b, t0 + b + 0.1); } } finally { release(); }
  if (!ws.length) throw Error('言葉を認識できませんでした'); return chunk(ws, o);
}
export function addCaptions(list, tpl, { replace = true } = {}) {
  const T = tpl?.o ? { o: tpl.o, clip: tpl.clip } : TPM.sub1; commit((p) => { if (replace) for (const t of p.tracks) t.clips = t.clips.filter((c) => !c.cap); list.forEach((x, i) => { const nx = list[i + 1], e = Math.max(x.a + 0.3, Math.min(nx ? nx.a : 1e9, x.b + 0.25)), c = newClip('text', { start: x.a, dur: e - x.a, cap: true, text: mkText({ ...T.o, s: x.s }), y: p.h > p.w ? 0.24 : 0.36, ...(T.clip || {}) }); if (x.w) c.words = x.w.map((w) => ({ a: w.a - x.a, b: w.b - x.a, s: w.s })); place(p, c, 'tx'); }); });
}
export const captions = () => allClips().filter((c) => c.type === 'text' && c.cap).sort((a, b) => a.start - b.start);
const ts = (s, c = ',') => { const p = (n, l = 2) => String(Math.floor(n)).padStart(l, '0'); return `${p(s / 3600)}:${p((s / 60) % 60)}:${p(s % 60)}${c}${p((s % 1) * 1000, 3)}`; };
export const toSRT = (cs = captions()) => cs.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.start + c.dur)}\n${c.text.s}\n`).join('\n');
export function parseSRT(s) { const out = [], T = (x) => { const m = x.match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0').slice(0, 3) / 1000 : 0; }; for (const b of s.replace(/\r/g, '').split(/\n\n+/)) { const l = b.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue; const [a, e] = l[i].split('-->'); const tx = l.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim(); if (tx) out.push({ a: T(a), b: T(e), s: tx }); } return out; }
/** 貼り付けた台本を、話している区間へ長さに応じて割り当てる */
export function alignScript(text, segs, max = 14) { const ph = text.replace(/([。！？!?])/g, '$1\n').split(/\n+/).map((s) => s.trim()).filter(Boolean), tot = ph.reduce((a, s) => a + s.length, 0), dur = segs.reduce((a, [s, e]) => a + e - s, 0), at = (v) => { for (const [s, e] of segs) { if (v <= e - s) return s + v; v -= e - s; } return segs.at(-1)[1]; }; let k = 0; const ws = []; for (const s of ph) { for (const w of words(s)) { if (!w.trim()) continue; const a = at((k / tot) * dur + 1e-3); k += w.length; ws.push({ a, b: at((k / tot) * dur), s: w }); } } return chunk(ws, { max, gap: 0.2 }); }
export const blankCaps = (segs) => segs.flatMap(([a, b]) => { const n = Math.max(1, Math.round((b - a) / 3.5)), d = (b - a) / n; return Array.from({ length: n }, (_, i) => ({ a: a + i * d, b: a + (i + 1) * d, s: 'ここに入力' })); });
