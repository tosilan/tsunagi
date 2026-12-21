// 保存した状態を、タイムラインの上で確かめながら戻す
import { h, clone } from '../core/util.js';
import { S, bus, points, migrate, commit, select, find, allClips, projDur, place, addToMain, saveNow } from '../core/store.js';
import { btn, ib, ic, toast } from './widgets.js'; import { pause } from './preview.js'; import { showMain } from './timeline.js';
let el, L = [], at = -1, head, list, acts, nowTh, warnAt = 0;
const when = (t) => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'たった今' : m < 60 ? m + '分前' : m < 1440 ? Math.round(m / 60) + '時間前' : Math.round(m / 1440) + '日前'; };
const show = (p) => { S.proj = p; for (const i of [...S.sel]) if (!find(i)) S.sel.delete(i); if (S.t > projDur()) S.t = projDur(); bus.emit('change', { undo: true }); bus.emit('select', { keepPanel: true }); };
function peek(i) {
  pause(); at = i; const o = S.peek?.orig || S.proj; if (i < 0) { if (S.peek) { S.peek = null; show(o); } draw(); return; } const p = { ...clone(o), ...migrate(JSON.parse(L[i].data)) }; for (const m of o.media) if (!p.media.find((x) => x.id === m.id)) p.media.push(m);
  const now = new Set(allClips(o).map((c) => c.id)); S.sel = new Set(); S.peek = { orig: o, lost: new Set(allClips(p).filter((c) => !now.has(c.id)).map((c) => c.id)) }; show(p); draw();
}
export const restoring = () => !!el;
export async function openRestore() { if (el) return closeRestore(); const pid = S.proj?.id; if (!pid) return; await saveNow(); L = await points(pid); if (S.proj?.id !== pid || el) return; at = -1; bus.emit('open-panel', null); head = h('div.rh'); list = h('div.rl'); acts = h('div.ra'); el = h('section.rst', { 'aria-label': '保存した状態から復元' }, head, list, acts); document.getElementById('tl').append(el); document.body.classList.add('resto'); showMain(); draw(); }
export function closeRestore() { if (S.peek) { const o = S.peek.orig; S.peek = null; show(o); } el?.remove(); el = null; document.body.classList.remove('resto'); }
function draw() {
  const now = S.peek?.orig || S.proj, x = L[at], n0 = allClips(now).length; head.replaceChildren(h('b', x ? when(x.at) + 'の状態を表示中' : '保存した状態から復元'), h('small', x ? `${ago(x.at)}・クリップ${allClips().length}個（今は${n0}個）` : L.length ? '画像を押すと、その時のタイムラインを確かめられます' : 'まだ保存された状態がありません'), h('span.sp'), ib('x', '閉じる', closeRestore, '', 18));
  const card = (i, th, t, s) => h('button', { type: 'button', class: i === at ? 'on' : '', onclick: () => peek(i) }, th ? h('img', { src: th, alt: '' }) : h('i', ic('history', 20)), h('b', t), h('small', s)); const sc = list.scrollLeft; list.replaceChildren(card(-1, S.peek ? nowTh : (nowTh = S.thumbFn?.()), '今の編集', n0 + '個'), ...L.map((p, i) => card(i, p.thumb, when(p.at), `${p.reason === '自動' ? '' : p.reason + '・'}${p.n ?? '?'}個`))); list.scrollLeft = sc; foot();
}
function foot() {
  if (!el) return; if (!S.peek) return acts.replaceChildren(btn('今の状態を保存しておく', 'bookmark-plus', async () => { await saveNow('手動'); L = await points(); draw(); toast('復元できる状態として保存しました'); }, 'sm')); const n = S.sel.size, lost = S.peek.lost.size;
  acts.replaceChildren(btn('この状態に戻す', 'rotate-ccw', all, 'pri sm'), btn(n ? `選んだクリップだけ戻す（${n}個）` : '選んだクリップだけ戻す', 'between-horizontal-start', some, 'sm'), lost ? btn(`今は無いクリップを選ぶ（${lost}個）`, 'list-checks', () => { select([...S.peek.lost]); foot(); }, 'sm') : h('small', '今の編集から消えたクリップはありません')); acts.children[1].disabled = !n;
}
async function all() { const p = S.proj, o = S.peek.orig, t = L[at].at; S.peek = null; S.proj = o; commit((q) => { for (const k of Object.keys(q)) if (!['id', 'name', 'created'].includes(k)) delete q[k]; const c = clone(p); for (const k of Object.keys(c)) if (!['id', 'name', 'created'].includes(k)) q[k] = c[k]; }, { raw: true }); bus.emit('select', {}); closeRestore(); bus.emit('rerender'); toast(when(t) + 'の状態に戻しました', ['元に戻す', () => bus.emit('act', 'undo')]); }
function some() {
  const ids = [...S.sel], src = S.proj, from = ids.map((i) => { const f = find(i, src); return f && { c: clone(f.clip), type: f.track.type }; }).filter(Boolean); if (!from.length) return; const o = S.peek.orig; S.peek = null; S.proj = o; S.sel = new Set(); let rep = 0;
  commit((p) => { for (const { c, type } of from) { const f = find(c.id, p); delete c.tr; if (f) { rep++; const i = f.track.clips.indexOf(f.clip); c.start = f.clip.start; f.track.clips[i] = c; } else if (type === 'main') addToMain(p, c, c.start); else place(p, c, type); } }); closeRestore(); select(from.map((x) => x.c.id)); toast(`${from.length}個のクリップを戻しました${rep ? `（${rep}個は今ある物と入れ替え）` : ''}`, ['元に戻す', () => bus.emit('act', 'undo')]);
}
bus.on('select', () => el && S.peek && foot()); bus.on('peek-edit', () => { if (performance.now() - warnAt > 4000) { warnAt = performance.now(); toast('以前の状態を確認中です。「この状態に戻す」か × を押すと編集できます'); } });
bus.on('open', () => { if (el) { el.remove(); el = null; document.body.classList.remove('resto'); } }); bus.on('restore', openRestore); bus.on('peek-end', () => el && closeRestore());
