// 共有サーバー版の画面: 接続の状態・いっしょに編集している人・合言葉・名前
import { h } from '../core/util.js';
import { S, bus } from '../core/store.js';
import { ON, me, setMe, peers, link, stat, info, login } from '../core/collab.js';
import { forget } from '../core/media.js';
import { ic, btn, dialog, toast } from './widgets.js';
import { redraw } from './timeline.js';

const COLORS = ['#ff6b5a', '#ffb23e', '#3ccf8e', '#33b7ff', '#a88bff', '#ff73c6', '#2ee6d6', '#c8e04a'];
const initial = (n) => (n || '?').trim().slice(0, 1).toUpperCase();
const av = (p, big) => h('span.av' + (big ? '.big' : ''), { style: { '--c': p.color }, title: p.name + (p.dev ? `（${p.dev}）` : '') }, initial(p.name));

/** 編集画面の上の帯: 接続の状態と、いっしょに編集している人 */
export function linkChip() {
  const el = h('button#link.link', { type: 'button', onclick: () => people() });
  const draw = () => {
    const st = link.state, ps = [...peers.values()];
    const label = st === 'on' ? (ps.length ? `${ps.length + 1}人で編集中` : '共有中') : st === 'connecting' ? 'つないでいます' : st === 'lost' ? 'つながっていません' : 'この端末だけ';
    el.className = 'link ' + st; el.setAttribute('aria-label', label + '。参加している人を見る');
    el.replaceChildren(h('i.dot', { 'aria-hidden': 'true' }), ps.length ? h('span.avs', ps.slice(0, 4).map((p) => av(p)), ps.length > 4 ? h('span.av.more', '+' + (ps.length - 4)) : '') : '', h('span.lt', stat.up ? `素材を送信中 ${stat.upDone}/${stat.up}` : label));
  };
  draw(); bus.on('link peers upload', draw); return el;
}
/** 参加している人と、自分の表示名・色 */
function people() {
  const name = h('input.txt', { value: me.name || '', placeholder: '名前', maxlength: 24, 'aria-label': 'あなたの表示名' });
  const cols = h('div.cols', COLORS.map((c) => h('button.col', { type: 'button', style: { background: c }, 'aria-label': '色', 'aria-pressed': String(me.color === c), onclick: () => { setMe({ color: c }); d.close(); people(); } })));
  const st = link.state === 'on' ? 'サーバーにつながっています。変更はすぐに他の人へ届きます。' : link.state === 'lost' ? 'サーバーにつながっていません。編集はこの端末に保存され、つながった時にまとめて送ります。' : 'つないでいます…';
  const url = location.origin;
  const d = dialog('いっしょに編集', [
    h('p.mut', st),
    h('ul.ppl', h('li', av(me, true), h('b', (me.name || '名前なし') + '（あなた）')), [...peers.values()].map((p) => h('li', av(p, true), h('b', p.name), h('small.mut', p.dev || '')))),
    h('label.fl', 'あなたの表示名', name), h('div.fl', h('span', 'あなたの色'), cols),
    h('p.mut', '同じネットワークの PC やスマホで、次のアドレスを開くと参加できます'),
    h('div.row.gap', h('code.url', url), btn('コピー', 'copy', () => navigator.clipboard?.writeText(url).then(() => toast('コピーしました'), () => toast('コピーできませんでした')))),
    h('div.row.end', btn('閉じる', null, () => d.close(), 'pri')),
  ], { onclose: () => { const v = name.value.trim(); if (v && v !== me.name) { setMe({ name: v }); toast('表示名を変えました。次に開いた時から他の人に表示されます'); } } });
}
/** ホームの上に出す、サーバーの状態 */
export function srvChip(ok) { return h('span.srv' + (ok ? '.on' : '.off'), ic(ok ? 'server' : 'cloud-off', 16), ok ? '共有サーバー' : 'サーバーにつながりません（この端末の内容を表示中）'); }

let asking = null;
async function askLogin() {
  if (asking) return asking;
  asking = new Promise((done) => {
    const i = h('input.txt', { type: 'password', autocomplete: 'current-password', placeholder: '合言葉', 'aria-label': '合言葉', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) go(); } }), err = h('p.err', { role: 'alert' });
    const go = async () => { err.textContent = ''; try { await login(i.value); await info(); d.close(); toast('つながりました'); done(true); bus.emit('logged-in'); } catch (e) { err.textContent = e.message; i.select(); } };
    const d = dialog('合言葉を入力', [h('p.mut', 'このサーバーには合言葉が設定されています。サーバーを用意した人に聞いてください。'), i, err, h('div.row.end', btn('あとで', null, () => d.close()), btn('入る', null, go, 'pri'))], { onclose: () => done(false) });
  }).finally(() => { asking = null; });
  return asking;
}
let named = false;
function askName() {
  if (named || me.name) return; named = true;
  const i = h('input.txt', { placeholder: '例: たなか', maxlength: 24, autofocus: true, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) go(); } });
  const go = () => { const v = i.value.trim(); if (v) { setMe({ name: v }); d.close(); } };
  const d = dialog('あなたの名前', [h('p.mut', 'いっしょに編集する人の画面に表示されます。あとから変えられます。'), i, h('div.row.end', btn('あとで', null, () => d.close()), btn('決める', null, go, 'pri'))]);
}
/** 起動時: サーバーを確かめ、合言葉が必要なら聞く */
export async function bootServer() {
  if (!ON) return;
  bus.on('need-login', askLogin); bus.on('need-name', askName);
  bus.on('peers', redraw);
  bus.on('blob-ready', (id) => { forget(id); bus.emit('thumbs'); bus.emit('rerender'); bus.emit('frame'); });
  const i = await info();
  if (!i) return toast('サーバーにつながりません。この端末に保存しながら編集できます');
  if (i.auth && !i.ok) await askLogin();
}
