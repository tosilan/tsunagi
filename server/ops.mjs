// 共同編集の「変更の単位」。アプリ（ブラウザ）とサーバーの両方で同じものを使う。
// プロジェクトを次の単位に分けて、変わった単位だけを送る。同じ単位を同時に変えた時は、サーバーに後から届いた方が残る。
//   p:<名前>   プロジェクト全体の設定（名前・画面の大きさ・背景・しるし など）
//   t:<段のid> 段（トラック）の設定（クリップ以外）
//   c:<クリップのid> クリップ1つ（どの段にあるかも含む）
//   m:<素材のid> 素材1つ
//   o          段の並び順
const SKIP = new Set(['tracks', 'media', 'id']);
const J = (v) => JSON.stringify(v);

/** 2つの状態の差を、変更の一覧にする */
export function diff(a, b) {
  const ops = [];
  for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) if (!SKIP.has(k) && J(a?.[k]) !== J(b?.[k])) ops.push({ k: 'p:' + k, v: b?.[k] === undefined ? null : b[k] });
  const tm = (p) => new Map((p?.tracks || []).map((t) => { const { clips, ...rest } = t; return [t.id, rest]; }));
  const cm = (p) => { const m = new Map(); for (const t of p?.tracks || []) for (const c of t.clips) m.set(c.id, { tr: t.id, c }); return m; };
  const mm = (p) => new Map((p?.media || []).map((x) => [x.id, x]));
  const ta = tm(a), tb = tm(b);
  for (const [id, v] of tb) if (J(ta.get(id)) !== J(v)) ops.unshift({ k: 't:' + id, v }); // 段は先に作る
  for (const id of ta.keys()) if (!tb.has(id)) ops.push({ k: 't:' + id, v: null });
  const ca = cm(a), cb = cm(b);
  for (const [id, x] of cb) { const y = ca.get(id); if (!y || y.tr !== x.tr || J(y.c) !== J(x.c)) ops.push({ k: 'c:' + id, v: x }); }
  for (const id of ca.keys()) if (!cb.has(id)) ops.push({ k: 'c:' + id, v: null });
  const ma = mm(a), mb = mm(b);
  for (const [id, v] of mb) if (J(ma.get(id)) !== J(v)) ops.push({ k: 'm:' + id, v });
  for (const id of ma.keys()) if (!mb.has(id)) ops.push({ k: 'm:' + id, v: null });
  const oa = (a?.tracks || []).map((t) => t.id).join(','), ob = (b?.tracks || []).map((t) => t.id).join(',');
  if (oa !== ob) ops.push({ k: 'o', v: (b?.tracks || []).map((t) => t.id) });
  return ops;
}

/** 変更の一覧を状態に当てはめる（その場で書き換える） */
export function apply(p, ops) {
  if (!p.tracks) p.tracks = []; if (!p.media) p.media = [];
  const touched = new Set();
  for (const { k, v } of ops) {
    const i = k.indexOf(':'), kind = i < 0 ? k : k.slice(0, i), id = i < 0 ? '' : k.slice(i + 1);
    if (kind === 'p') { if (SKIP.has(id)) continue; if (v === null) delete p[id]; else p[id] = v; }
    else if (kind === 't') { const t = p.tracks.find((x) => x.id === id); if (v === null) { if (t && !t.clips.length) p.tracks.splice(p.tracks.indexOf(t), 1); else if (t) t.gone = 1; } else if (t) { for (const key of Object.keys(t)) if (key !== 'clips' && key !== 'id' && !(key in v)) delete t[key]; Object.assign(t, v, { id, clips: t.clips }); delete t.gone; } else p.tracks.push({ ...v, id, clips: [] }); }
    else if (kind === 'c') { for (const t of p.tracks) { const j = t.clips.findIndex((c) => c.id === id); if (j >= 0) { t.clips.splice(j, 1); touched.add(t); } } if (v) { let t = p.tracks.find((x) => x.id === v.tr); if (!t) { t = { id: v.tr, type: v.c.type === 'audio' ? 'au' : v.c.type === 'text' ? 'tx' : 'ov', clips: [] }; p.tracks.push(t); } t.clips.push(v.c); touched.add(t); } }
    else if (kind === 'm') { const j = p.media.findIndex((x) => x.id === id); if (v === null) { if (j >= 0) p.media.splice(j, 1); } else if (j >= 0) p.media[j] = v; else p.media.push(v); }
    else if (kind === 'o') { const pos = new Map(v.map((x, n) => [x, n])); p.tracks.sort((a, b) => (pos.has(a.id) ? pos.get(a.id) : 1e9) - (pos.has(b.id) ? pos.get(b.id) : 1e9)); }
  }
  for (const t of touched) t.clips.sort((a, b) => a.start - b.start);
  p.tracks = p.tracks.filter((t) => !(t.gone && !t.clips.length)); for (const t of p.tracks) delete t.gone;
  if (!p.tracks.some((t) => t.type === 'main')) p.tracks.unshift({ id: 'main', type: 'main', clips: [] });
  return p;
}
export const keysOf = (ops) => new Set(ops.map((o) => o.k));
