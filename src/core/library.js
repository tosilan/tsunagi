import { storable } from './media.js';
// サウンドライブラリ: 素材サイトから集めた音を、全プロジェクトで使い回す。出どころを記録してクレジットを作る
import { db } from './db.js'; import { uid } from './util.js'; import { bus } from './store.js';
export const SITES = [
  { id: 'selab', name: '効果音ラボ', url: 'https://soundeffect-lab.info/', note: 'クレジット表記は不要（入れてもよい）' },
  { id: 'otologic', name: 'OtoLogic', url: 'https://otologic.jp/', need: true, note: 'クレジット「OtoLogic」の表記が必要（CC BY 4.0）' },
  { id: 'dova', name: 'DOVA-SYNDROME', url: 'https://dova-s.jp/', note: '表記は不要。作曲者ごとの規約も確認してください' },
  { id: 'own', name: '自分で用意した音', note: '' },
  { id: 'other', name: 'その他のサイト', note: '配布元の規約に従ってください' },
];
export const siteOf = (id) => SITES.find((s) => s.id === id) || SITES[4];
let L = null; const key = (id) => 'lib/' + id;
export const lib = async () => (L ||= ((await db.get('kv', 'lib')) || []));
const save = async () => { await db.set('kv', 'lib', L); bus.emit('lib'); };
const durOf = (b) => new Promise((r) => { const a = new Audio(), u = URL.createObjectURL(b), done = (v) => { URL.revokeObjectURL(u); r(v); }; a.preload = 'metadata'; a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => done(-1); setTimeout(() => done(0), 8000); a.src = u; });
/** 音を取り込む。20秒より短い物は効果音、長い物はBGMとして分ける */
export async function addToLib(files, { site, author = '' }, onp) {
  await lib(); const out = [], bad = [];
  for (let i = 0; i < files.length; i++) { const f = files[i]; onp?.(i / files.length, f.name); if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm|mp4)$/i.test(f.name)) { bad.push(f.name); continue; } const d = await durOf(f); if (d < 0) { bad.push(f.name); continue; } const id = 'L' + uid() + uid(); await db.set('blobs', key(id), await storable(f)); const it = { id, name: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || f.name, file: f.name, kind: d && d < 20 ? 'se' : 'bgm', site, author: author.trim(), dur: d, added: Date.now() }; L.unshift(it); out.push(it); }
  await save(); return { out, bad };
}
export const libBlob = async (it) => { const b = await db.get('blobs', key(it.id)); if (!b) throw Error('音が見つかりません: ' + it.name); return b; };
export async function setLib(id, o) { await lib(); const it = L.find((x) => x.id === id); if (it) { Object.assign(it, o); await save(); } }
export async function delLib(ids) { await lib(); const s = new Set([].concat(ids)); for (const id of s) await db.del('blobs', key(id)); L = L.filter((x) => !s.has(x.id)); await save(); }
export const libKeyPrefix = 'lib/';
/** 全データの書き出し用 */
export async function libFiles() { await lib(); const r = []; for (const it of L) { const b = await db.get('blobs', key(it.id)); if (b) r.push([it, b]); } return r; }
export async function libRestore(items, get) { await lib(); const have = new Set(L.map((x) => x.id)); let n = 0; for (const it of items) { if (have.has(it.id)) continue; const b = await get(it); if (!b) continue; await db.set('blobs', key(it.id), await storable(b, true)); L.push(it); n++; } if (n) await save(); return n; }
/** そのプロジェクトで使っている素材サイトの音から、クレジット表記の文を作る */
export function credits(p) {
  const used = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.mid))), by = new Map();
  for (const m of p.media) if (m.lib && used.has(m.id)) { const k = m.lib.site || 'other'; if (!by.has(k)) by.set(k, new Map()); const a = m.lib.author || ''; by.get(k).set(a + '\u0000' + m.lib.name, [m.lib.name, a]); }
  const lines = [], need = []; for (const [k, M] of by) { const s = siteOf(k); if (k === 'own') continue; if (s.need) need.push(s.name); const au = [...new Set([...M.values()].map((x) => x[1]).filter(Boolean))]; lines.push(k === 'otologic' ? '効果音: OtoLogic（https://otologic.jp/）' : k === 'dova' ? `BGM: DOVA-SYNDROME（https://dova-s.jp/）${au.length ? ' ' + au.join('、') : ''}` : k === 'selab' ? '効果音: 効果音ラボ（https://soundeffect-lab.info/）' : `音素材: ${au.join('、') || 'その他'}`); }
  return { text: lines.join('\n'), need, n: by.size };
}
