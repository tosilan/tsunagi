// 音声認識の窓口。デスクトップ版は本体の機能、Web版はブラウザの中で動かす
import { TS } from '../core/media.js'; import { db } from '../core/db.js';
export const canTranscribe = () => !!TS?.transcribe || (WEB && typeof WebAssembly !== 'undefined' && !!window.Worker);
let w = null, n = 0, ready = null, onp = null, idle; const wait = new Map();
export function stopAsr() { clearTimeout(idle); w?.terminate(); w = ready = null; for (const [, j] of wait.values()) j(Error('中止しました')); wait.clear(); }
const call = (cmd, o, tr) => new Promise((r, j) => { const id = ++n; wait.set(id, [r, j]); w.postMessage({ id, cmd, ...o }, tr || []); });
function start() { w = new Worker('asr/worker.js', { type: 'module' }); w.onmessage = ({ data: m }) => { if (m.p != null) return onp?.(m.p); const q = wait.get(m.id); wait.delete(m.id); m.error ? q?.[1](Error(m.error)) : q?.[0](m.result); }; w.onerror = (e) => { e.preventDefault?.(); const L = [...wait.values()]; wait.clear(); w = ready = null; L.forEach(([, j]) => j(Error('字幕の機能を始められませんでした。ページを開き直してお試しください'))); }; }
/** 認識の準備。初回だけデータを取得する */
export async function prepare(p, sig) { if (TS?.transcribe) return; onp = p; sig?.addEventListener('abort', stopAsr, { once: true }); if (!w) start(); ready ||= call('load').catch((e) => { stopAsr(); throw e; }); await ready; }
export async function recognize(pcm, lang) { if (TS?.transcribe) return TS.transcribe(pcm, lang); clearTimeout(idle); return call('run', { pcm, lang }, [pcm.buffer]); }
/** 使い終わったら、しばらくしてメモリを返す */
export const release = () => { clearTimeout(idle); if (w) idle = setTimeout(stopAsr, 45000); };
export const modelInfo = async () => { if (TS) return TS.modelInfo?.(); if (!WEB) return null; let size = 0; for (const k of await db.keys('kv')) if (String(k).startsWith('asr/')) size += (await db.get('kv', k))?.size || 0; return { size }; };
export const modelDelete = async () => { if (TS) return TS.modelDelete(); stopAsr(); for (const k of await db.keys('kv')) if (String(k).startsWith('asr/')) await db.del('kv', k); };
