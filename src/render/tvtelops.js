// テレビ番組風テロップ。特定の局や番組の意匠ではなく、放送でよく使われる「型」（見出し帯・速報・氏名・スコアなど）を
// つなぎの文字エンジンの設定値として一から組んだもの。配色はすべて独自
const F = (c) => ({ t: 'solid', c }), G = (ang, ...cs) => ({ t: 'grad', ang, stops: cs.map((c, i) => (Array.isArray(c) ? { p: c[1], c: c[0] } : { p: i / (cs.length - 1), c })) }), K = (w, c, o = {}) => ({ w, op: 1, soft: 0, fill: typeof c === 'string' ? F(c) : c, ...o });
const i = (id, d = 0.5, x) => ({ id, d, ...x }), lo = (id, k = 1, x) => ({ id, k, ...x });
export const TV_CATS = ['ニュース', 'バラエティ番組', '情報・ワイドショー', 'スポーツ', 'ドキュメンタリー', '音楽番組', 'ドラマ・映画', '番組パーツ', '文字エフェクト'];
let n = 0; const T = (cat, name, o, clip) => ({ id: 'tv' + ++n, name, cat, o: { font: 'Noto Sans JP', weight: 900, ...o }, ...(clip ? { clip } : {}), tv: 1 });
// 画面での置き場所と、帯ごと出入りする動き
const LOW = (x = -0.1, y = 0.33) => ({ x, y, anim: { in: i('wipeR', 0.45), out: i('fade', 0.3) } }), TOPL = { x: -0.24, y: -0.38, anim: { in: i('left', 0.5), out: i('fade', 0.3) } }, TOPR = { x: 0.3, y: -0.4, anim: { in: i('fade', 0.4), out: i('fade', 0.3) } }, MID = (y = 0) => ({ y, anim: { in: i('zoomIn', 0.35), out: i('fade', 0.25) } });
const sh = (d = 0.05, blur = 0.08, op = 0.5) => ({ c: '#000000', d, blur, op, ang: 70 });

// ---- 配色（独自）
const PAL = [
  ['紺', '#0c2a5c', '#1b4d9b', '#e9f0fb', '#f2b705'], ['深紅', '#7a0c14', '#c4161c', '#fff4f2', '#ffd24a'], ['深緑', '#0a4734', '#13805c', '#eefaf4', '#c6f05a'],
  ['墨', '#141414', '#3a3a3a', '#f4f4f4', '#e8b931'], ['群青', '#14205e', '#3a3fbf', '#eef0ff', '#5fe0ff'], ['青緑', '#05434c', '#0b8a96', '#e8fbfc', '#ffcf3f'],
];

export const TV = [];
const add = (...x) => TV.push(T(...x));

// ===== ニュース
for (const [nm, d1, d2, lt, ac] of PAL) {
  add(0, `見出し帯・${nm}`, { s: '新しい駅前広場が完成', size: 64, weight: 700, align: 'left', fill: F('#ffffff'), bg: { fill: G(90, d2, d1), op: 1, px: 0.55, py: 0.24, r: 0, per: 'block', ext: 1.2, gl: 0.35, acc: { w: 0.16, fill: F(ac) }, sh: sh() }, anim: { in: i('riseAll', 0.4) } }, LOW());
  add(0, `速報・${nm}`, { s: '大雨の情報が入りました', size: 60, weight: 700, align: 'left', fill: F('#141414'), tag: { s: '速報', fill: G(90, '#ff3b30', '#c40d0d'), c: '#ffffff', sz: 0.8, px: 0.45, gl: 0.3 }, bg: { fill: G(90, '#ffffff', lt), op: 1, px: 0.5, py: 0.22, r: 0, per: 'block', ext: 0.8, line: { fill: F(d2), gap: 0.06, w: 0.08 }, sh: sh() }, anim: { in: i('riseAll', 0.35) } }, LOW(-0.05));
  add(0, `氏名と肩書き・${nm}`, { s: '山田 花子\n街づくり研究所 所長', size: 66, weight: 700, align: 'left', lh: 1.18, lz: [1, 0.62], lf: [F('#141414'), F('#ffffff')], fill: F('#141414'), bg: { fill: F('#ffffff'), lf: [F('#ffffff'), G(0, d2, d1)], op: 1, px: 0.42, py: 0.16, r: 0, per: 'line', acc: { w: 0.12, fill: F(ac) }, sh: sh(0.04, 0.06, 0.4) } }, LOW(-0.16, 0.3));
}
add(0, '中継ラベル', { s: '東京・港区', size: 56, weight: 700, fill: F('#ffffff'), tag: { s: '中継', pos: 'r', fill: F('#e60012'), sz: 0.78 }, bg: { fill: F('#101010'), op: 0.82, px: 0.45, py: 0.18, r: 0, per: 'block' } }, TOPL);
add(0, 'LIVEラベル', { s: '渋谷駅前', size: 54, weight: 700, fill: F('#ffffff'), tag: { s: 'LIVE', font: 'Oswald', weight: 700, fill: G(90, '#ff4a3d', '#d0100a'), sz: 0.82, gl: 0.4 }, bg: { fill: G(90, '#2c2c2c', '#0b0b0b'), op: 0.92, px: 0.45, py: 0.18, r: 0, per: 'block', gl: 0.2 } }, TOPL);
add(0, '地名と日時', { s: '北海道 札幌市\n12月21日 午前7時ごろ', size: 52, weight: 700, align: 'left', lh: 1.25, lz: [1, 0.72], fill: F('#ffffff'), strokes: [K(0.08, '#0a0a0a')], shadow: { c: '#000000', op: 0.6, blur: 0.1, d: 0.04, ang: 70 } }, { x: 0.26, y: -0.36, anim: { in: i('fade', 0.4), out: i('fade', 0.3) } });
add(0, 'ニュース見出し・二段', { s: '駅前に新しい図書館\n来年春のオープンを目指す', size: 62, weight: 900, align: 'left', lh: 1.25, lz: [1, 0.7], fill: F('#ffffff'), lf: [F('#ffffff'), F('#ffe55c')], bg: { fill: G(90, '#1d3f86', '#0a1f4e'), op: 0.96, px: 0.5, py: 0.22, r: 0, per: 'block', ext: 0.8, acc: [{ w: 0.12, fill: F('#ffffff') }, { side: 't', w: 0.05, fill: F('#ffe55c') }], sh: sh() }, tag: { s: 'NEWS', pos: 't', font: 'Oswald', weight: 700, fill: F('#ffe55c'), c: '#0a1f4e', sz: 0.5 } }, LOW(-0.08, 0.3));
add(0, '横長の帯（L字風）', { s: '各地で冷え込みが強まっています。暖かくしてお過ごしください', size: 48, weight: 700, align: 'left', wrap: 0.85, fill: F('#ffffff'), bg: { fill: G(90, '#243b6b', '#132649'), op: 0.96, px: 0.6, py: 0.3, r: 0, per: 'block', ext: 3, line: { fill: F('#4fc3ff'), gap: 0, w: 0.06 } }, anim: { in: i('slideR', 0.6) } }, { y: 0.42, anim: { in: i('up', 0.4), out: i('down', 0.4) } });
add(0, '天気・晴れ', { s: '晴れ のち くもり　最高 12℃', size: 54, weight: 700, fill: F('#13325b'), bg: { fill: G(90, '#ffffff', '#d7ecff'), op: 1, px: 0.5, py: 0.22, r: 0.5, per: 'block', acc: { w: 0.14, fill: F('#ff9f1c') }, sh: sh(0.04, 0.1, 0.35) } }, LOW(0, 0.34));
add(0, '天気・雨', { s: '午後は雨　傘をお忘れなく', size: 54, weight: 700, fill: F('#ffffff'), bg: { fill: G(90, '#4a6fa5', '#27466f'), op: 1, px: 0.5, py: 0.22, r: 0.5, per: 'block', acc: { w: 0.14, fill: F('#7fd1ff') }, sh: sh(0.04, 0.1, 0.35) } }, LOW(0, 0.34));
add(0, '時刻表示', { s: '7:30', font: 'Oswald', weight: 700, size: 64, fill: F('#ffffff'), bg: { fill: G(90, '#2a2a2a', '#0e0e0e'), op: 0.9, px: 0.35, py: 0.12, r: 0.12, per: 'block', gl: 0.25 } }, TOPR);
add(0, '解説パネル', { s: 'ポイント\n・家計の負担が軽く\n・申請はスマホから', size: 56, weight: 700, align: 'left', lh: 1.35, lz: [1.15, 1, 1], lf: [F('#ffe55c'), F('#ffffff'), F('#ffffff')], fill: F('#ffffff'), bg: { fill: G(90, '#173a73', '#0b1e40'), op: 0.94, px: 0.6, py: 0.4, r: 0.18, per: 'block', bw: 0.04, bc: '#5d8fd8' } }, MID(0));
add(0, '字幕・ニュース', { s: '「地域のみんなで守っていきたい」', size: 54, weight: 700, fill: F('#ffffff'), strokes: [K(0.1, '#0a0a0a')] }, { y: 0.36 });
add(0, '取材協力', { s: '取材協力：つなぎ町商店会', size: 40, weight: 500, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.85, blur: 0.15, d: 0.03, ang: 90 } }, { x: 0.28, y: 0.42 });

// ===== バラエティ番組
const VAR = [
  ['黄色の大文字', { fill: G(90, '#fffbd0', '#ffe100', '#ffb300'), strokes: [K(0.07, '#1a1a1a'), K(0.06, '#ffffff'), K(0.03, '#1a1a1a')], anim: { in: i('slam', 0.5) } }],
  ['白黒の基本', { fill: F('#ffffff'), strokes: [K(0.1, '#111111')], shadow: { c: '#000000', op: 0.5, blur: 0.05, d: 0.06, ang: 60 }, anim: { in: i('pop', 0.35) } }],
  ['ピンクの丸文字', { font: 'M PLUS Rounded 1c', fill: F('#ffffff'), strokes: [K(0.1, '#ff4f9a'), K(0.05, '#ffffff')], anim: { in: i('jelly', 0.6) } }],
  ['水色のツッコミ', { font: 'M PLUS Rounded 1c', fill: F('#ffffff'), strokes: [K(0.08, '#1e8fff'), K(0.05, '#ffffff'), K(0.03, '#0a3d8a')], anim: { in: i('slamAll', 0.3), loop: lo('shake', 1, { amt: 0.6 }) } }],
  ['赤の驚き', { font: 'Dela Gothic One', weight: 400, fill: G(90, '#ff8a8a', '#ff1e1e', '#b50000'), strokes: [K(0.05, '#ffffff'), K(0.06, '#2a0000')], extrude: { c: '#3a0000', d: 0.07, ang: 60 }, anim: { in: i('slamAll', 0.35), loop: lo('rage', 1, { amt: 0.4 }) } }],
  ['青ざめる', { font: 'Reggae One', weight: 400, fill: G(90, '#cfe3ff', '#4a6fd8', '#1b2a7a'), strokes: [K(0.06, '#ffffff'), K(0.05, '#0b1240')], anim: { in: i('drop', 0.7), loop: lo('shake', 1, { amt: 0.4 }) } }],
  ['緑のなるほど', { font: 'M PLUS Rounded 1c', fill: G(90, '#f4ffd8', '#7ee03a'), strokes: [K(0.07, '#1f7a12'), K(0.05, '#ffffff')], anim: { in: i('rise', 0.5) } }],
  ['紫のあやしい', { font: 'Rampart One', weight: 400, fill: G(90, '#f2d8ff', '#a040ff'), strokes: [K(0.05, '#2a0050'), K(0.05, '#ffffff')], glow: { c: '#a040ff', r: 0.4, k: 0.7 }, anim: { in: i('blur', 0.6), loop: lo('float') } }],
  ['オレンジの元気', { font: 'RocknRoll One', weight: 400, fill: G(90, '#fff1c4', '#ffa31a'), strokes: [K(0.07, '#b84800'), K(0.06, '#ffffff')], anim: { in: i('drop', 0.6), loop: lo('hop') } }],
  ['金のごほうび', { font: 'Dela Gothic One', weight: 400, fill: G(90, '#fffbe0', '#ffd23c', ['#b97a00', 0.6], '#ffe680'), strokes: [K(0.04, '#5a3300'), K(0.06, '#ffffff'), K(0.03, '#5a3300')], shine: { c: '#ffffff', k: 1, gap: 2, w: 0.25 }, spark: { n: 0.5, c: '#fffbe0' }, anim: { in: i('zoomAll', 0.5) } }],
];
VAR.forEach(([nm, o]) => add(1, nm, { s: 'まさかの展開！', size: 112, ...o }, MID(0.25)));
add(1, '心の声', { s: '（え…ほんとに？）', font: 'Zen Maru Gothic', weight: 700, size: 70, fill: F('#ffffff'), strokes: [K(0.07, '#7a7a7a')], anim: { in: i('fade', 0.6), loop: lo('float', 1, { amt: 0.6 }) } }, MID(0.28));
add(1, '小さな笑い', { s: '（笑）', font: 'M PLUS Rounded 1c', size: 64, fill: F('#ffffff'), strokes: [K(0.08, '#ff7a00')], anim: { in: i('pop', 0.3) } }, { x: 0.28, y: 0.2 });
add(1, 'ナレーション補足', { s: 'このあと、まさかの結果に…', font: 'Zen Kaku Gothic New', weight: 700, size: 60, fill: F('#ffffff'), strokes: [K(0.06, '#101010')], shadow: { c: '#000000', op: 0.5, blur: 0.06, d: 0.05, ang: 70 }, anim: { in: i('type', 0.8) } }, { y: 0.36 });
add(1, '左上のサブタイトル', { s: '冬の絶品グルメ\n食べくらべ対決', size: 50, weight: 900, align: 'left', lh: 1.2, fill: F('#ffffff'), lf: [F('#ffe14d'), F('#ffffff')], strokes: [K(0.08, '#1a1a1a')], bg: { fill: G(90, '#ff5a8a', '#e0245e'), op: 0.95, px: 0.35, py: 0.18, r: 0.14, per: 'block', bw: 0.05, bc: '#ffffff', sh: sh(0.05, 0.05, 0.45) } }, TOPL);
add(1, '吹き出し・白', { s: 'それ知ってる！', font: 'M PLUS Rounded 1c', size: 64, fill: F('#222222'), bg: { fill: F('#ffffff'), op: 1, px: 0.45, py: 0.25, r: 0.5, per: 'block', shape: 'bubble', tx: 0.25, bw: 0.05, bc: '#222222' }, anim: { in: i('pop', 0.35) } }, MID(-0.1));
add(1, '吹き出し・黄', { s: 'うまっ！', font: 'Dela Gothic One', weight: 400, size: 72, fill: F('#1a1a1a'), bg: { fill: G(90, '#fff5a0', '#ffd400'), op: 1, px: 0.45, py: 0.25, r: 0.5, per: 'block', shape: 'bubble', tx: 0.65, bw: 0.05, bc: '#1a1a1a' }, anim: { in: i('slamAll', 0.3) } }, MID(-0.1));
add(1, 'ランキング・1位', { s: '第1位', font: 'Dela Gothic One', weight: 400, size: 130, fill: G(90, '#fffbe0', '#ffd23c', ['#b97a00', 0.6], '#ffe680'), strokes: [K(0.04, '#5a3300'), K(0.07, '#ffffff'), K(0.03, '#5a3300')], extrude: { c: '#3d2400', d: 0.06, ang: 70 }, shine: { c: '#ffffff', k: 1, gap: 2, w: 0.25 }, anim: { in: i('slamAll', 0.4) } }, MID(-0.05));
add(1, 'ランキング・2位', { s: '第2位', font: 'Dela Gothic One', weight: 400, size: 120, fill: G(90, '#ffffff', '#c9d1d9', ['#6b7682', 0.6], '#e9eef2'), strokes: [K(0.04, '#2a3138'), K(0.07, '#ffffff'), K(0.03, '#2a3138')], extrude: { c: '#1d2329', d: 0.06, ang: 70 }, anim: { in: i('slamAll', 0.4) } }, MID(-0.05));
add(1, 'ランキング・3位', { s: '第3位', font: 'Dela Gothic One', weight: 400, size: 112, fill: G(90, '#ffe6cf', '#e08b46', ['#8a4614', 0.6], '#f4b07a'), strokes: [K(0.04, '#3a1a04'), K(0.07, '#ffffff'), K(0.03, '#3a1a04')], extrude: { c: '#2a1204', d: 0.06, ang: 70 }, anim: { in: i('slamAll', 0.4) } }, MID(-0.05));
add(1, 'カウントダウン', { s: 'あと 3 日', font: 'Dela Gothic One', weight: 400, size: 96, fill: F('#ffffff'), strokes: [K(0.06, '#e60039'), K(0.05, '#ffffff')], anim: { in: i('pop', 0.4), loop: lo('beat', 1) } }, MID(0.2));
add(1, 'クイズ・問題', { s: 'Q. この食材は何でしょう？', size: 60, weight: 900, fill: F('#ffffff'), tag: { s: 'Q', font: 'Oswald', weight: 700, fill: G(90, '#ffcf33', '#ff9500'), c: '#3a1d00', sz: 0.95, px: 0.4 }, bg: { fill: G(90, '#2c5fe0', '#173b9e'), op: 1, px: 0.5, py: 0.25, r: 0, per: 'block', shape: 'cut', gl: 0.3, sh: sh() } }, LOW(0, 0.32));
add(1, 'クイズ・正解', { s: '正解！', font: 'Dela Gothic One', weight: 400, size: 130, fill: G(90, '#ffd2d2', '#ff2a2a'), strokes: [K(0.06, '#ffffff'), K(0.05, '#5a0000')], spark: { n: 0.8, c: '#fff6a0' }, anim: { in: i('slamAll', 0.35) } }, MID(0));
add(1, 'クイズ・不正解', { s: '残念…', font: 'Reggae One', weight: 400, size: 110, fill: G(90, '#e0e6f0', '#6f7fa0'), strokes: [K(0.06, '#ffffff'), K(0.05, '#1a2233')], anim: { in: i('drop', 0.7) } }, MID(0));
add(1, '発言者の名札', { s: 'つなぎ太郎', font: 'M PLUS Rounded 1c', size: 46, fill: F('#ffffff'), bg: { fill: G(90, '#ff7ab0', '#ff3d8b'), op: 1, px: 0.45, py: 0.15, r: 0.5, per: 'block', bw: 0.05, bc: '#ffffff' } }, { x: -0.3, y: 0.28, anim: { in: i('pop', 0.3) } });

// ===== 情報・ワイドショー
add(2, '価格テロップ', { s: '1,980円', font: 'Dela Gothic One', weight: 400, size: 110, fill: G(90, '#fff3f3', '#ff2d2d'), strokes: [K(0.06, '#ffffff'), K(0.04, '#5a0000')], tag: { s: '税込', pos: 'r', fill: F('#ffffff'), c: '#d90000', sz: 0.38, full: false, bw: 0.05, bc: '#d90000', r: 0.2 }, anim: { in: i('slamAll', 0.35) } }, MID(0.22));
add(2, '値引き', { s: '半額', font: 'Dela Gothic One', weight: 400, size: 120, fill: F('#ffee00'), strokes: [K(0.08, '#e60012'), K(0.04, '#ffffff')], tag: { s: 'なんと', pos: 't', fill: F('#e60012'), sz: 0.36 }, anim: { in: i('slamAll', 0.35), loop: lo('beat') } }, MID(0.2));
for (const [k, c1, c2] of [['1', '#ff7a1a', '#ff4d00'], ['2', '#20b26b', '#0c8a4f'], ['3', '#2f7cf6', '#1452c4']]) add(2, `ポイント${k}`, { s: '保存は冷蔵庫で3日まで', size: 58, weight: 700, align: 'left', fill: F('#222222'), tag: { s: 'POINT ' + k, font: 'Oswald', weight: 700, fill: G(90, c1, c2), sz: 0.62, px: 0.5 }, bg: { fill: F('#ffffff'), op: 1, px: 0.45, py: 0.22, r: 0, per: 'block', ext: 0.4, line: { fill: F(c2), gap: 0, w: 0.07 }, sh: sh(0.04, 0.08, 0.35) } }, LOW(0, 0.33));
add(2, '店名と住所', { s: 'カフェ つなぎ\n東京都つなぎ区1-2-3', size: 60, weight: 900, align: 'left', lh: 1.25, lz: [1, 0.6], lf: [F('#3a2412'), F('#ffffff')], fill: F('#3a2412'), bg: { fill: F('#fff7ea'), lf: [F('#fff7ea'), F('#8a5a2b')], op: 1, px: 0.42, py: 0.16, r: 0, per: 'line', sh: sh(0.04, 0.06, 0.35) } }, LOW(-0.16, 0.3));
add(2, 'ここがスゴい', { s: 'ここがスゴい！', font: 'Dela Gothic One', weight: 400, size: 70, fill: F('#ffffff'), bg: { fill: G(90, '#ff5c5c', '#e0001a'), op: 1, px: 0.45, py: 0.2, r: 0, per: 'block', shape: 'flag', gl: 0.3, sh: sh() }, anim: { in: i('slideL', 0.4) } }, TOPL);
add(2, 'NEWラベル', { s: '新メニュー登場', size: 58, weight: 900, fill: F('#ffffff'), tag: { s: 'NEW', font: 'Oswald', weight: 700, fill: G(90, '#ffe14d', '#ffb800'), c: '#4a2a00', sz: 0.72 }, bg: { fill: G(90, '#2bb5a3', '#118a7a'), op: 1, px: 0.45, py: 0.2, r: 0, per: 'block', shape: 'arrow', sh: sh() } }, LOW(0, 0.33));
add(2, '口コミ', { s: '「毎朝ここで買っています」', font: 'Zen Maru Gothic', weight: 700, size: 56, fill: F('#3a3a3a'), tag: { s: '口コミ', pos: 't', fill: F('#ff8a3d'), sz: 0.48, r: 0.3 }, bg: { fill: F('#ffffff'), op: 0.97, px: 0.45, py: 0.25, r: 0.3, per: 'block', bw: 0.04, bc: '#ff8a3d' } }, MID(0.25));
add(2, '注意書き', { s: '※個人の感想です', size: 36, weight: 500, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.85, blur: 0.15, d: 0.03, ang: 90 } }, { x: 0.3, y: 0.44 });
add(2, '日付テロップ', { s: '12月21日(月)', font: 'M PLUS 1p', weight: 900, size: 56, fill: F('#ffffff'), bg: { fill: G(90, '#ff9a3d', '#ff6a00'), op: 1, px: 0.4, py: 0.16, r: 0.5, per: 'block' } }, TOPR);
add(2, '比較・ビフォー', { s: 'BEFORE', font: 'Oswald', weight: 700, size: 70, fill: F('#ffffff'), bg: { fill: F('#5d6670'), op: 0.95, px: 0.35, py: 0.12, r: 0, per: 'block' } }, { x: -0.3, y: -0.36 });
add(2, '比較・アフター', { s: 'AFTER', font: 'Oswald', weight: 700, size: 70, fill: F('#ffffff'), bg: { fill: G(90, '#ff5a8a', '#e0245e'), op: 1, px: 0.35, py: 0.12, r: 0, per: 'block' }, anim: { in: i('pop', 0.3) } }, { x: 0.3, y: -0.36 });
add(2, 'このあとすぐ', { s: 'このあとすぐ！', font: 'Dela Gothic One', weight: 400, size: 66, fill: F('#ffffff'), strokes: [K(0.06, '#ff2d55')], anim: { in: i('slideR', 0.5), loop: lo('pulse') } }, { x: 0.22, y: 0.36 });
add(2, 'Q&Aの答え', { s: 'A. 皮ごと食べられます', size: 58, weight: 900, fill: F('#ffffff'), bg: { fill: G(90, '#ff6f61', '#e8453c'), op: 1, px: 0.5, py: 0.22, r: 0.18, per: 'block', gl: 0.25, sh: sh() } }, LOW(0, 0.33));
add(2, 'レシピの材料', { s: '材料（2人分）\n卵 2個\n牛乳 100ml', font: 'Zen Maru Gothic', size: 50, weight: 700, align: 'left', lh: 1.35, lz: [1.1, 1, 1], lf: [F('#e85d04'), F('#3a2a1a'), F('#3a2a1a')], fill: F('#3a2a1a'), bg: { fill: F('#fffaf0'), op: 0.96, px: 0.55, py: 0.35, r: 0.2, per: 'block', bw: 0.04, bc: '#f4a261', hatch: { c: '#f4a261', op: 0.08 } } }, { x: 0.26, y: 0 });

// ===== スポーツ
add(3, 'スコア表示', { s: 'ホーム  2 - 1  アウェイ', font: 'Barlow Condensed', weight: 800, size: 62, fill: F('#ffffff'), tag: { s: '後半 38:12', font: 'Barlow Condensed', weight: 800, pos: 'r', fill: F('#f5f5f5'), c: '#101820', sz: 0.7 }, bg: { fill: G(90, '#1e2a3a', '#0b121c'), op: 0.95, px: 0.45, py: 0.15, r: 0, per: 'block', gl: 0.2, acc: { side: 'b', w: 0.07, fill: F('#ff3b3b') } } }, { x: -0.18, y: -0.4, anim: { in: i('down', 0.4) } });
add(3, '選手名', { s: '山田 太郎', size: 66, align: 'left', fill: F('#ffffff'), tag: { s: '10', font: 'Barlow Condensed', weight: 800, fill: F('#ffd600'), c: '#1a1a1a', sz: 0.95, px: 0.35 }, bg: { fill: G(0, '#0d47a1', '#1565c0', '#0d47a1'), op: 1, px: 0.5, py: 0.2, r: 0, per: 'block', skew: 0.2, ext: 0.6, sh: sh() } }, LOW(-0.12, 0.33));
add(3, 'ゴール', { s: 'GOAL!!', font: 'Anton', weight: 400, size: 180, fill: G(90, '#ffffff', '#ffe14d', '#ff9500'), strokes: [K(0.04, '#111111'), K(0.05, '#ffffff')], extrude: { c: '#5a1a00', d: 0.08, ang: 60 }, spark: { n: 0.8, c: '#ffffff' }, anim: { in: i('slamAll', 0.4), loop: lo('pulse') } }, MID(0));
add(3, '新記録', { s: '大会新記録', font: 'Dela Gothic One', weight: 400, size: 110, fill: G(90, '#fffbe0', '#ffd23c', ['#b97a00', 0.6], '#ffe680'), strokes: [K(0.05, '#3d2400'), K(0.05, '#ffffff')], shine: { c: '#ffffff', k: 1, gap: 1.8, w: 0.25 }, tag: { s: 'NEW RECORD', font: 'Oswald', weight: 700, pos: 't', fill: F('#e60012'), sz: 0.34 }, anim: { in: i('zoomAll', 0.5) } }, MID(0));
add(3, '決勝', { s: 'FINAL', font: 'Bebas Neue', weight: 400, size: 150, ls: 0.12, fill: G(90, '#ffffff', '#cfd8dc'), strokes: [K(0.025, '#0b1f3a')], glow: { c: '#3d8bff', r: 0.5, k: 0.6 }, anim: { in: i('blur', 0.8) } }, MID(0));
add(3, '試合時間', { s: '45:00', font: 'Barlow Condensed', weight: 800, size: 64, fill: F('#101820'), bg: { fill: G(90, '#ffffff', '#e6e9ee'), op: 1, px: 0.35, py: 0.12, r: 0, per: 'block', acc: { side: 'l', w: 0.12, fill: F('#00b36b') } } }, TOPR);
add(3, 'ハイライト', { s: 'ハイライト', size: 56, weight: 900, fill: F('#ffffff'), tag: { s: '▶', fill: F('#ff3b3b'), sz: 0.6 }, bg: { fill: G(90, '#262626', '#0d0d0d'), op: 0.92, px: 0.45, py: 0.16, r: 0, per: 'block', skew: 0.2 } }, TOPL);
add(3, 'MVP', { s: 'MVP', font: 'Bungee', weight: 400, size: 140, fill: G(90, '#fff8d6', '#ffc93c', '#b8860b'), strokes: [K(0.04, '#2b1a00'), K(0.04, '#ffffff')], extrude: { c: '#2b1a00', d: 0.07, ang: 60 }, spark: { n: 0.6, c: '#fff6c0' }, anim: { in: i('slamAll', 0.4) } }, MID(0));
add(3, '記録ボード', { s: '100m  9.98', font: 'Barlow Condensed', weight: 800, size: 72, fill: F('#ffd600'), bg: { fill: F('#111111'), op: 0.92, px: 0.45, py: 0.18, r: 0.08, per: 'block', bw: 0.04, bc: '#ffd600' }, glow: { c: '#ffd600', r: 0.25, k: 0.5 } }, LOW(0.1, 0.33));
add(3, '応援', { s: 'がんばれ日本！', font: 'Dela Gothic One', weight: 400, size: 100, fill: F('#ffffff'), strokes: [K(0.08, '#d0021b'), K(0.05, '#ffffff')], anim: { in: i('wave', 0.8), loop: lo('wave', 1, { amt: 0.6 }) } }, MID(0.2));
add(3, 'チーム対戦カード', { s: 'つなぎFC  VS  みなとSC', font: 'Barlow Condensed', weight: 800, size: 70, fill: F('#ffffff'), bg: { fill: G(0, '#d32f2f', ['#7b1fa2', 0.5], '#1976d2'), op: 1, px: 0.5, py: 0.2, r: 0, per: 'block', skew: 0.2, gl: 0.3, sh: sh() } }, MID(0.3));

// ===== ドキュメンタリー
add(4, '場所と年', { s: '2026年 冬\n北海道・知床', font: 'Shippori Mincho', weight: 500, size: 54, lh: 1.6, lz: [0.7, 1], ls: 0.14, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.7, blur: 0.2, d: 0.02, ang: 90 }, anim: { in: i('riseAll', 1.2), out: i('riseAll', 0.8) } }, { x: -0.25, y: 0.3 });
add(4, 'インタビュー名', { s: '漁師 佐藤 一郎さん（68）', font: 'Zen Old Mincho', weight: 700, size: 48, ls: 0.06, align: 'left', fill: F('#ffffff'), bg: { fill: F('rgba(0,0,0,0)'), op: 1, px: 0.4, py: 0.12, r: 0, per: 'block', acc: { w: 0.06, fill: F('#ffffff') } }, shadow: { c: '#000000', op: 0.7, blur: 0.15, d: 0.02, ang: 90 } }, { x: -0.2, y: 0.36, anim: { in: i('fade', 0.8), out: i('fade', 0.6) } });
add(4, '章タイトル', { s: '第一章　海とともに', font: 'Shippori Mincho', weight: 800, size: 84, ls: 0.16, fill: F('#ffffff'), glow: { c: '#ffffff', r: 0.3, k: 0.25 }, anim: { in: i('blur', 1.6), out: i('blur', 0.8) } });
add(4, '縦書きの題字', { s: '海を継ぐ', font: 'Zen Antique', weight: 400, size: 150, vertical: true, ls: 0.18, fill: F('#f4efe6'), shadow: { c: '#000000', op: 0.6, blur: 0.25, d: 0.02, ang: 90 }, anim: { in: i('riseAll', 1.6) } });
add(4, '語り', { s: '「この海は、わしの先生なんだ」', font: 'Zen Old Mincho', weight: 500, size: 56, ls: 0.04, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.8, blur: 0.12, d: 0.02, ang: 90 }, anim: { in: i('fade', 0.8) } }, { y: 0.36 });
add(4, '数字で伝える', { s: '漁獲量 40年で 3分の1', font: 'Noto Serif JP', weight: 900, size: 72, fill: F('#ffffff'), parts: [{ a: 9, b: 13, fill: F('#ffcf4a'), z: 1.3 }], shadow: { c: '#000000', op: 0.7, blur: 0.15, d: 0.02, ang: 90 }, anim: { in: i('riseAll', 1) } });
add(4, '時間の経過', { s: '― 3か月後 ―', font: 'Shippori Mincho', weight: 500, size: 64, ls: 0.2, fill: F('#ffffff'), anim: { in: i('fade', 1.2), out: i('fade', 1) } });
add(4, '日付スタンプ', { s: '2026.12.21  AM 5:42', font: 'Courier Prime', weight: 700, size: 46, fill: F('#ffb347'), glow: { c: '#ff8a00', r: 0.2, k: 0.5 } }, { x: 0.25, y: 0.4 });
add(4, '白帯の見出し', { s: '失われた森を取り戻す', font: 'Zen Old Mincho', weight: 900, size: 64, ls: 0.08, fill: F('#141414'), bg: { fill: F('#f7f4ee'), op: 0.94, px: 0.7, py: 0.3, r: 0, per: 'block' }, anim: { in: i('wipe', 0.8) } });

// ===== 音楽番組
add(5, 'アーティストと曲名', { s: 'つなぎバンド\n「冬の灯り」', size: 64, weight: 900, align: 'left', lh: 1.25, lz: [1, 0.72], lf: [F('#ffffff'), F('#ffe7a8')], fill: F('#ffffff'), tag: { s: 'NEW SONG', font: 'Oswald', weight: 700, pos: 't', fill: G(0, '#ff3cac', '#784ba0'), sz: 0.36 }, shadow: { c: '#000000', op: 0.6, blur: 0.12, d: 0.03, ang: 90 }, anim: { in: i('slideL', 0.6) } }, { x: -0.18, y: 0.32, anim: { in: i('fade', 0.5), out: i('fade', 0.4) } });
add(5, '歌詞テロップ', { s: '凍える夜を 越えてゆこう', font: 'Zen Kaku Gothic New', weight: 700, size: 60, fill: F('#ffffff'), strokes: [K(0.07, '#1a1a40')], kara: { m: 'fill', c: '#7fd6ff' } }, { y: 0.38 });
add(5, 'ON AIR', { s: 'ON AIR', font: 'Righteous', weight: 400, size: 80, fill: F('#ff2d55'), strokes: [K(0.03, '#ffd1dc')], glow: { c: '#ff2d55', r: 0.5, k: 0.9, pulse: true }, bg: { fill: F('#0b0b0b'), op: 0.6, px: 0.4, py: 0.18, r: 0.2, per: 'block', bw: 0.04, bc: '#ff2d55' } }, TOPR);
add(5, 'チャート1位', { s: 'No.1', font: 'Bebas Neue', weight: 400, size: 170, fill: G(90, '#ffffff', '#ffe066'), strokes: [K(0.02, '#ff9f1c')], glow: { c: '#ffb703', r: 0.6, k: 0.9 }, spark: { n: 0.7, c: '#fff6c0' }, anim: { in: i('zoomAll', 0.5) } });
add(5, 'ランキング帯', { s: '今週のランキング', size: 60, weight: 900, fill: F('#ffffff'), tag: { s: '3', font: 'Bebas Neue', weight: 400, fill: G(90, '#ffd36b', '#ff9f1c'), c: '#2a1600', sz: 1.15, px: 0.35 }, bg: { fill: G(0, '#5b2a86', '#a4508b'), op: 1, px: 0.5, py: 0.22, r: 0, per: 'block', skew: 0.18, gl: 0.25 } }, LOW(0, 0.33));
add(5, 'ライブ会場', { s: 'LIVE at つなぎホール', font: 'Montserrat', weight: 800, size: 58, ls: 0.06, fill: F('#ffffff'), glow: { c: '#7c4dff', r: 0.45, k: 0.7 }, anim: { in: i('flick', 0.8) } }, { y: 0.36 });
add(5, '作詞作曲', { s: '作詞・作曲：つなぎ太郎', font: 'Zen Kaku Gothic New', weight: 500, size: 40, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.7, blur: 0.12, d: 0.02, ang: 90 } }, { x: -0.25, y: 0.42 });
add(5, 'ネオンの曲名', { s: 'Midnight Train', font: 'Pacifico', weight: 400, size: 110, fill: F('#fff0fb'), strokes: [K(0.02, '#ff4fd8')], glow: { c: '#ff2bd6', c2: '#ffb3f2', r: 0.8, k: 1 }, anim: { in: i('flick', 1) } });

// ===== ドラマ・映画
add(6, 'キャスト名', { s: 'つなぎ 花子', font: 'Shippori Mincho', weight: 500, size: 70, ls: 0.3, fill: F('#ffffff'), anim: { in: i('riseAll', 1.2), out: i('riseAll', 0.8) } }, { y: 0.32 });
add(6, '役名とキャスト', { s: '山本 美咲\nつなぎ 花子', font: 'Shippori Mincho', weight: 500, size: 64, lh: 1.5, ls: 0.18, lz: [0.6, 1], lf: [F('#c9b37e'), F('#ffffff')], fill: F('#ffffff'), anim: { in: i('riseAll', 1.2), out: i('riseAll', 0.8) } }, { x: 0.25, y: 0.3 });
add(6, '題名・明朝', { s: '冬の約束', font: 'Zen Old Mincho', weight: 900, size: 160, ls: 0.24, fill: G(90, '#ffffff', '#d9d4c8'), shadow: { c: '#000000', op: 0.6, blur: 0.3, d: 0, ang: 90 }, anim: { in: i('blur', 2), out: i('blur', 1) } });
add(6, '次回予告', { s: '次回予告', font: 'Dela Gothic One', weight: 400, size: 110, fill: G(90, '#ffffff', '#ffd2a1'), strokes: [K(0.03, '#5a1e00')], extrude: { c: '#3a1300', d: 0.05, ang: 70 }, anim: { in: i('zoomAll', 0.5) } });
add(6, 'つづく', { s: 'つづく', font: 'Yuji Syuku', weight: 400, size: 100, fill: F('#ffffff'), anim: { in: i('fade', 1) } }, { x: 0.3, y: 0.35 });
add(6, '翻訳字幕', { s: '"約束は守るよ"', font: 'Zen Kaku Gothic New', weight: 500, size: 54, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.9, blur: 0.12, d: 0.03, ang: 90 } }, { y: 0.38 });
add(6, '時と場所', { s: '1998年　横浜', font: 'Noto Serif JP', weight: 500, size: 50, ls: 0.3, fill: F('#ffffff'), anim: { in: i('type', 1) } }, { x: -0.25, y: 0.36 });
add(6, 'エンドロール', { s: '監督　つなぎ太郎\n脚本　山田花子\n音楽　佐藤一郎', font: 'Shippori Mincho', weight: 500, size: 46, lh: 1.9, ls: 0.12, fill: F('#ffffff') }, { anim: { loop: { id: 'kenOut', k: 1 } } });
add(6, '予告のあおり', { s: 'この冬、いちばん泣ける物語。', font: 'Kaisei Decol', weight: 700, size: 72, ls: 0.06, fill: G(90, '#ffffff', '#cfd8e6'), glow: { c: '#9fb8ff', r: 0.5, k: 0.35 }, anim: { in: i('blur', 1.4), out: i('blur', 0.8) } });
add(6, '公開日', { s: '12.25 ROADSHOW', font: 'Cinzel', weight: 700, size: 72, ls: 0.2, fill: G(90, '#fff3d6', '#c9a227'), anim: { in: i('track', 1.2) } });

// ===== 番組パーツ
add(7, 'コーナータイトル', { s: '今日のひとこと', size: 54, weight: 900, fill: F('#ffffff'), tag: { s: 'CORNER', font: 'Oswald', weight: 700, pos: 't', fill: F('#ffd600'), c: '#1a1a1a', sz: 0.4 }, bg: { fill: G(90, '#00a0e9', '#0068b7'), op: 1, px: 0.45, py: 0.18, r: 0, per: 'block', skew: 0.15, gl: 0.3, sh: sh() } }, TOPL);
add(7, 'CM明けすぐ', { s: 'CMのあと すぐ！', font: 'Dela Gothic One', weight: 400, size: 76, fill: F('#ffffff'), strokes: [K(0.07, '#e60039'), K(0.05, '#ffffff')], anim: { in: i('slamAll', 0.35), loop: lo('pulse') } }, MID(0.3));
add(7, 'まもなく', { s: 'まもなく開始', size: 60, weight: 900, fill: F('#ffffff'), bg: { fill: F('#111111'), op: 0.8, px: 0.5, py: 0.2, r: 0.5, per: 'block' }, anim: { loop: lo('pulse') } }, MID(0));
add(7, '生放送', { s: '生放送', size: 52, weight: 900, fill: F('#ffffff'), bg: { fill: G(90, '#ff4a3d', '#c8100a'), op: 1, px: 0.35, py: 0.14, r: 0.1, per: 'block', gl: 0.35 } }, TOPR);
add(7, 'イメージ表記', { s: '※写真はイメージです', size: 36, weight: 500, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.85, blur: 0.15, d: 0.03, ang: 90 } }, { x: 0.3, y: 0.44 });
add(7, '再現VTR', { s: '再現VTR', size: 48, weight: 900, fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.6, px: 0.35, py: 0.12, r: 0, per: 'block' } }, TOPR);
add(7, 'お知らせ', { s: 'お知らせ', size: 56, weight: 900, fill: F('#ffffff'), tag: { s: 'i', font: 'Righteous', weight: 400, fill: F('#ffffff'), c: '#0b74de', sz: 0.8, r: 0.5, px: 0.6 }, bg: { fill: G(90, '#3a9bff', '#0b74de'), op: 1, px: 0.45, py: 0.18, r: 0.5, per: 'block' } }, TOPL);
add(7, 'ワイプの名札', { s: 'つなぎ太郎', size: 40, weight: 700, fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.7, px: 0.4, py: 0.12, r: 0, per: 'block' } }, { x: 0.33, y: 0.16 });
add(7, 'ハッシュタグ', { s: '#つなぎで編集', size: 52, weight: 900, fill: F('#ffffff'), bg: { fill: G(0, '#ff5f6d', '#ffc371'), op: 1, px: 0.45, py: 0.16, r: 0.5, per: 'block' } }, { x: 0.22, y: 0.42 });
add(7, 'SNSアカウント', { s: '@tsunagi_edit', font: 'Montserrat', weight: 800, size: 50, fill: F('#1a1a1a'), tag: { s: 'SNS', font: 'Oswald', weight: 700, fill: F('#1a1a1a'), sz: 0.7 }, bg: { fill: F('#ffffff'), op: 0.95, px: 0.4, py: 0.16, r: 0, per: 'block' } }, { x: -0.22, y: 0.42 });
add(7, 'チャンネル登録', { s: 'チャンネル登録お願いします', size: 54, weight: 900, fill: F('#ffffff'), tag: { s: '▶', fill: F('#ff0033'), sz: 0.7, r: 0.25 }, bg: { fill: F('#202020'), op: 0.92, px: 0.45, py: 0.18, r: 0.25, per: 'block' }, anim: { in: i('pop', 0.4) } }, MID(0.3));
add(7, '番組ロゴ風', { s: 'つなぎTV', font: 'Bungee', weight: 400, size: 64, fill: G(90, '#ffffff', '#d6f1ff'), strokes: [K(0.05, '#0068b7'), K(0.04, '#ffffff')] }, { x: 0.33, y: -0.42 });
add(7, '視聴者プレゼント', { s: '視聴者プレゼント', font: 'Dela Gothic One', weight: 400, size: 76, fill: F('#ffffff'), bg: { fill: G(90, '#ff6fb1', '#e0006e'), op: 1, px: 0.5, py: 0.22, r: 0.2, per: 'block', bw: 0.05, bc: '#ffffff', gl: 0.35, sh: sh() }, spark: { n: 0.5, c: '#fff6c0' }, anim: { in: i('pop', 0.4) } }, MID(0));
add(7, 'つづきはWEBで', { s: 'つづきはWEBで', size: 52, weight: 900, fill: F('#ffffff'), bg: { fill: G(90, '#22c55e', '#15803d'), op: 1, px: 0.45, py: 0.16, r: 0, per: 'block', shape: 'arrow' } }, { x: 0.2, y: 0.4 });
add(7, '提供クレジット枠', { s: 'この番組は ご覧のスポンサーの提供でお送りします', size: 40, weight: 500, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.85, blur: 0.15, d: 0.03, ang: 90 } }, { y: -0.4 });
add(7, '緊急のお知らせ', { s: '大切なお知らせがあります', size: 58, weight: 900, fill: F('#ffffff'), tag: { s: '！', fill: F('#ffd600'), c: '#1a1a1a', sz: 0.9 }, bg: { fill: G(90, '#e00000', '#a00000'), op: 1, px: 0.5, py: 0.22, r: 0, per: 'block', hatch: { c: '#ffffff', op: 0.08 } } }, LOW(0, 0.33));

// ===== 文字エフェクト（文字そのものの表現）
const FX = [
  ['RGBズレ', { font: 'Dela Gothic One', weight: 400, fill: F('#ffffff'), rgb: { d: 0.035, jit: 1 }, anim: { in: i('glitch', 0.6) } }],
  ['グリッチ文字', { font: 'Rubik Glitch', weight: 400, fill: F('#f2f2f2'), rgb: { d: 0.05, jit: 1, a: '#ff004c', b: '#00f0ff' }, anim: { loop: lo('shake', 1, { amt: 0.4 }) } }],
  ['残像', { font: 'Anton', weight: 400, fill: F('#ffffff'), echo: { n: 5, dx: 0.06, dy: 0.03, c: '#ff4fa3', op: 0.7 } }],
  ['残像・青', { font: 'Dela Gothic One', weight: 400, fill: F('#ffffff'), strokes: [K(0.03, '#0a1a4a')], echo: { n: 4, dx: -0.05, dy: 0.05, c: '#3d7bff', op: 0.75 } }],
  ['ロングシャドウ', { font: 'Archivo Black', weight: 400, fill: F('#ffd23f'), extrude: { c: '#1a1a2e', d: 0.4, ang: 45 } }],
  ['ずらし二重', { font: 'Dela Gothic One', weight: 400, fill: F('#ffffff'), echo: { n: 1, dx: 0.05, dy: 0.05, c: '#ff3b6b', op: 1 } }],
  ['ふちだけ', { font: 'Anton', weight: 400, fill: { t: 'none' }, strokes: [K(0.03, '#ffffff')] }],
  ['ふちだけネオン', { font: 'Righteous', weight: 400, fill: { t: 'none' }, strokes: [K(0.025, '#5cf2ff')], glow: { c: '#00c8ff', r: 0.6, k: 1 }, anim: { in: i('flick', 0.8) } }],
  ['クローム', { font: 'Anton', weight: 400, fill: G(90, '#ffffff', '#c7d3df', ['#3a4654', 0.5], '#98a9ba', '#ffffff'), strokes: [K(0.02, '#1b2430'), K(0.02, '#e9eef3')], shine: { c: '#ffffff', k: 1, gap: 2.2, w: 0.25 } }],
  ['レトロ立体', { font: 'Bungee', weight: 400, fill: G(90, '#fff3b0', '#ff9f1c'), strokes: [K(0.03, '#2b1a4a')], extrude: { c: '#e4572e', d: 0.12, ang: 50 } }],
  ['ゴールド彫刻', { font: 'Cinzel', weight: 700, fill: G(90, '#fff6d6', '#e6b94f', ['#8a5a12', 0.55], '#f7d77a'), bevel: { k: 0.8, d: 0.035 }, shadow: { c: '#000000', op: 0.6, blur: 0.08, d: 0.05, ang: 70 } }],
  ['ガラス', { font: 'M PLUS Rounded 1c', fill: G(90, 'rgba(255,255,255,0.95)', 'rgba(200,230,255,0.55)'), strokes: [K(0.02, '#ffffff')], gloss: 0.6, glow: { c: '#9ad7ff', r: 0.3, k: 0.4 } }],
  ['スタンプ', { font: 'Potta One', weight: 400, fill: F('#d7263d'), bg: { fill: F('rgba(255,255,255,0)'), op: 1, px: 0.25, py: 0.15, r: 0.1, per: 'block', bw: 0.06, bc: '#d7263d' }, anim: { in: i('slamAll', 0.3) } }],
  ['ステッカー', { font: 'Mochiy Pop One', weight: 400, fill: G(90, '#ffffff', '#ffe3f1'), strokes: [K(0.05, '#ff4f9a'), K(0.09, '#ffffff')], shadow: { c: '#000000', op: 0.35, blur: 0.06, d: 0.05, ang: 70 } }],
  ['チョーク', { font: 'Yomogi', weight: 400, fill: F('#f5f5f0'), strokes: [K(0.015, '#f5f5f0', { soft: 0.4 })], anim: { in: i('wipe', 1) } }],
  ['手書きペン', { font: 'Klee One', weight: 600, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.5, blur: 0.08, d: 0.03, ang: 70 }, anim: { in: i('type', 1) } }],
  ['しずく', { font: 'Zen Maru Gothic', weight: 900, fill: G(90, '#e0fbff', '#38bdf8'), strokes: [K(0.04, '#0369a1')], gloss: 0.7, anim: { in: i('drop', 0.7) } }],
  ['炎', { font: 'Dela Gothic One', weight: 400, fill: G(90, '#fff7c2', '#ffb000', '#ff3d00'), strokes: [K(0.03, '#4a0e00')], glow: { c: '#ff5a00', c2: '#ffd000', r: 0.7, k: 1, pulse: true } }],
  ['氷', { font: 'Dela Gothic One', weight: 400, fill: G(90, '#ffffff', '#bfe9ff', '#5ab8ff'), strokes: [K(0.03, '#0b4a8a'), K(0.03, '#ffffff')], spark: { n: 0.6, c: '#e6fbff' }, glow: { c: '#7fd3ff', r: 0.4, k: 0.6 } }],
  ['ネオン二色', { font: 'Monoton', weight: 400, fill: F('#fff0ff'), glow: { c: '#ff2bd6', c2: '#36f1ff', r: 0.8, k: 1 }, anim: { in: i('flick', 1), loop: lo('flick') } }],
  ['ドット文字', { font: 'DotGothic16', weight: 400, fill: F('#7CFC00'), glow: { c: '#39ff14', r: 0.3, k: 0.7 }, anim: { in: i('type', 0.8) } }],
  ['新聞見出し', { font: 'Noto Serif JP', weight: 900, fill: F('#111111'), bg: { fill: F('#f4f0e6'), op: 1, px: 0.3, py: 0.15, r: 0, per: 'block', hatch: { c: '#000000', op: 0.05, gap: 0.12 } } }],
  ['ポップ影', { font: 'Lilita One', weight: 400, fill: F('#ffffff'), strokes: [K(0.04, '#222222')], echo: { n: 1, dx: 0.06, dy: 0.06, c: '#222222', op: 1 } }],
  ['カラフル残像', { font: 'Luckiest Guy', weight: 400, fill: F('#ffffff'), strokes: [K(0.03, '#222222')], echo: { n: 3, dx: 0.04, dy: 0.04, c: '#ffcf00', op: 0.9 }, rgb: { d: 0.02, a: '#ff4f9a', b: '#36c5ff', op: 0.8 } }],
];
const LATIN = /^(Anton|Archivo Black|Bungee|Cinzel|Righteous|Rubik Glitch|Monoton|Lilita One|Luckiest Guy)$/;
FX.forEach(([nm, o]) => add(8, nm, { s: LATIN.test(o.font) ? 'TSUNAGI' : 'つなぎ', size: 120, ...o }));
