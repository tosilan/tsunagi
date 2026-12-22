// テレビ番組風テロップ。放送でよく見る「型」（見出し・人名・速報・ナレーション・価格など）を、
// 特定の局や番組の意匠を使わずに、つなぎの文字エンジンの設定値として組んだもの。
// 方針: 帯は平らな単色、つやや派手なグラデーションは使わない。色違いの量産はせず、用途ごとに一つずつ。見本の文は実際の番組で使う言い回しに。
const F = (c) => ({ t: 'solid', c }), V = (a, b) => ({ t: 'grad', ang: 90, stops: [{ p: 0, c: a }, { p: 1, c: b }] }), K = (w, c, o = {}) => ({ w, op: 1, soft: 0, fill: F(c), ...o });
const i = (id, d = 0.4) => ({ id, d }), lo = (id, k = 1, x) => ({ id, k, ...x });
export const TV_CATS = ['ニュース', 'バラエティ番組', '情報・ワイドショー', 'スポーツ', 'ドキュメンタリー', '音楽番組', 'ドラマ・映画', '番組パーツ', '文字エフェクト', '冒険バラエティ風'];
let n = 0; const T = (cat, name, o, clip) => ({ id: 'tv' + ++n, name, cat, o: { font: 'Noto Sans JP', weight: 900, ...o }, ...(clip ? { clip } : {}), tv: 1 });
// 置き場所と、帯ごとの出入り
const LOW = (x = -0.08, y = 0.34) => ({ x, y, anim: { in: i('wipeR', 0.35), out: i('fade', 0.25) } }), TL = { x: -0.25, y: -0.39, anim: { in: i('fade', 0.3), out: i('fade', 0.25) } }, TR = { x: 0.3, y: -0.4, anim: { in: i('fade', 0.3), out: i('fade', 0.25) } }, BOT = { y: 0.36 }, MID = (y = 0) => ({ y, anim: { in: i('pop', 0.25), out: i('fade', 0.2) } });
// よく使う縁取り（太い縁＋その外の細い縁）と、読みやすくする影
const SH = { c: '#000000', op: 0.45, blur: 0.06, d: 0.05, ang: 65 }, SOFT = { c: '#000000', op: 0.75, blur: 0.14, d: 0.02, ang: 90 };
const edge = (c1, c2 = '#ffffff', w1 = 0.09, w2 = 0.05) => [K(w1, c1), K(w2, c2)];

export const TV = [];
const add = (...x) => TV.push(T(...x));

// ===== ニュース（落ち着いた平らな帯）
add(0, 'ニュースの見出し', { s: '駅前の再開発 来月から工事', size: 60, weight: 700, align: 'left', fill: F('#ffffff'), bg: { fill: F('#14316b'), op: 0.95, px: 0.55, py: 0.24, r: 0, per: 'block', ext: 1, acc: { w: 0.14, fill: F('#e9b200') } } }, LOW());
add(0, 'ニュースの見出し・白', { s: '最低気温 各地で今季いちばん', size: 60, weight: 700, align: 'left', fill: F('#1c2433'), bg: { fill: F('#ffffff'), op: 0.96, px: 0.55, py: 0.24, r: 0, per: 'block', ext: 1, acc: { w: 0.14, fill: F('#c8102e') }, line: { fill: F('#c8102e'), gap: 0, w: 0.05 } } }, LOW());
add(0, 'ニュースの見出し・二段', { s: '来年度予算案\n子育て支援を拡充へ', size: 62, weight: 700, align: 'left', lh: 1.2, lz: [0.62, 1], lf: [F('#ffd84d'), F('#ffffff')], fill: F('#ffffff'), bg: { fill: F('#0f2350'), op: 0.95, px: 0.55, py: 0.24, r: 0, per: 'block', ext: 0.8 } }, LOW(-0.08, 0.32));
add(0, '速報', { s: '各地で大雨 交通に乱れ', size: 58, weight: 700, align: 'left', fill: F('#111111'), tag: { s: '速報', fill: F('#d0021b'), c: '#ffffff', sz: 0.82, px: 0.5 }, bg: { fill: F('#ffffff'), op: 0.97, px: 0.5, py: 0.22, r: 0, per: 'block', ext: 0.6 } }, LOW(-0.04));
add(0, 'ニュース速報（画面上）', { s: 'ニュース速報　気象庁が会見を予定', size: 44, weight: 700, align: 'left', fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.72, px: 0.6, py: 0.3, r: 0, per: 'block', ext: 2 } }, { x: -0.05, y: -0.44, anim: { in: i('down', 0.3) } });
add(0, '人名・白帯', { s: '佐藤 健一さん\n商店街の理事長', size: 64, weight: 700, align: 'left', lh: 1.14, lz: [1, 0.6], lf: [F('#111111'), F('#ffffff')], fill: F('#111111'), bg: { fill: F('#ffffff'), lf: [F('#ffffff'), F('#2b2b2b')], op: 0.96, px: 0.4, py: 0.14, r: 0, per: 'line' } }, LOW(-0.18, 0.3));
add(0, '人名・紺帯', { s: '高橋 美咲\n経済部 記者', size: 64, weight: 700, align: 'left', lh: 1.14, lz: [1, 0.6], lf: [F('#ffffff'), F('#14316b')], fill: F('#ffffff'), bg: { fill: F('#14316b'), lf: [F('#14316b'), F('#ffffff')], op: 0.96, px: 0.4, py: 0.14, r: 0, per: 'line' } }, LOW(-0.18, 0.3));
add(0, '人名・帯なし', { s: '田中 由紀さん（34）\n会社員', size: 58, weight: 700, align: 'left', lh: 1.25, lz: [1, 0.72], fill: F('#ffffff'), strokes: [K(0.07, '#000000')], shadow: SOFT }, { x: -0.2, y: 0.32 });
add(0, '肩書き付きの人名', { s: '山口 大輔', size: 66, weight: 700, align: 'left', fill: F('#ffffff'), tag: { s: '気象予報士', pos: 't', fill: F('#e9b200'), c: '#111111', sz: 0.48, px: 0.5 }, bg: { fill: F('#111111'), op: 0.85, px: 0.45, py: 0.16, r: 0, per: 'block' } }, LOW(-0.2, 0.32));
add(0, '中継', { s: '東京・渋谷駅前', size: 50, weight: 700, fill: F('#ffffff'), tag: { s: '中継', pos: 'r', fill: F('#d0021b'), sz: 0.82 }, bg: { fill: F('#000000'), op: 0.65, px: 0.4, py: 0.16, r: 0, per: 'block' } }, TL);
add(0, 'LIVE', { s: '国会議事堂前', size: 50, weight: 700, fill: F('#ffffff'), tag: { s: 'LIVE', font: 'Oswald', weight: 700, fill: F('#d0021b'), sz: 0.85 }, bg: { fill: F('#000000'), op: 0.65, px: 0.4, py: 0.16, r: 0, per: 'block' } }, TL);
add(0, '場所と時刻', { s: '大阪・北区\nきょう午前8時ごろ', size: 48, weight: 700, align: 'right', lh: 1.3, lz: [1, 0.8], fill: F('#ffffff'), shadow: SOFT }, { x: 0.27, y: -0.38 });
add(0, '提供映像', { s: '視聴者提供', size: 38, weight: 500, fill: F('#ffffff'), shadow: SOFT }, { x: 0.32, y: -0.42 });
add(0, '発言の字幕', { s: '「まさかここまで\n水が来るとは…」', size: 58, weight: 700, lh: 1.3, fill: F('#ffffff'), strokes: [K(0.08, '#000000')] }, BOT);
add(0, '解説の図', { s: '3つのポイント\n① 手続きはスマホで\n② 締め切りは3月末\n③ 世帯ごとに1回', size: 50, weight: 700, align: 'left', lh: 1.45, lz: [1.12, 1, 1, 1], lf: [F('#14316b'), F('#1c2433'), F('#1c2433'), F('#1c2433')], fill: F('#1c2433'), bg: { fill: F('#ffffff'), op: 0.97, px: 0.6, py: 0.4, r: 0.08, per: 'block', acc: { side: 't', w: 0.12, fill: F('#14316b') } } }, MID(0));
add(0, '下を流れる帯', { s: 'JR線は一部区間で運転を見合わせています。最新の運行情報をご確認ください', size: 44, weight: 700, align: 'left', wrap: 0.9, fill: F('#ffffff'), bg: { fill: F('#0f2350'), op: 0.95, px: 0.6, py: 0.3, r: 0, per: 'block', ext: 3, acc: { side: 't', w: 0.05, fill: F('#e9b200') } } }, { y: 0.43, anim: { in: i('up', 0.3), out: i('down', 0.3) } });
add(0, '天気', { s: '晴れ時々くもり　12℃', size: 54, weight: 700, fill: F('#0f2350'), bg: { fill: F('#eaf4ff'), op: 0.97, px: 0.5, py: 0.2, r: 0.2, per: 'block', acc: { w: 0.14, fill: F('#f39800') } } }, LOW(0, 0.34));
add(0, '時刻', { s: '7:42', font: 'Oswald', weight: 600, size: 58, fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.55, px: 0.3, py: 0.08, r: 0.08, per: 'block' } }, TR);

// ===== バラエティ番組（太い縁取りが主役）
add(1, '黄色の強調', { s: 'まさかの展開！', font: 'M PLUS 1p', size: 112, fill: V('#fff45c', '#ffc400'), strokes: edge('#000000', '#ffffff', 0.1, 0.05), shadow: SH, anim: { in: i('slam', 0.4) } }, MID(0.28));
add(1, '白に黒縁', { s: 'ここから本番です', font: 'M PLUS 1p', size: 100, fill: F('#ffffff'), strokes: [K(0.11, '#000000')], shadow: SH, anim: { in: i('pop', 0.3) } }, MID(0.3));
add(1, '白に赤縁', { s: 'これは予想外', font: 'M PLUS 1p', size: 104, fill: F('#ffffff'), strokes: edge('#e60033'), shadow: SH, anim: { in: i('pop', 0.3) } }, MID(0.3));
add(1, '白に青縁', { s: 'そういうことか', font: 'M PLUS 1p', size: 104, fill: F('#ffffff'), strokes: edge('#1f5fd6'), shadow: SH, anim: { in: i('pop', 0.3) } }, MID(0.3));
add(1, '白にピンク縁', { s: 'かわいすぎる…', font: 'M PLUS Rounded 1c', size: 100, fill: F('#ffffff'), strokes: edge('#ff4f9a'), shadow: SH, anim: { in: i('jelly', 0.5) } }, MID(0.3));
add(1, '白に緑縁', { s: 'ちょうどいい', font: 'M PLUS Rounded 1c', size: 100, fill: F('#ffffff'), strokes: edge('#21a142'), shadow: SH, anim: { in: i('pop', 0.3) } }, MID(0.3));
add(1, '白に紫縁', { s: 'なんだか怪しい', font: 'M PLUS 1p', size: 100, fill: F('#ffffff'), strokes: edge('#7a2fd0'), shadow: SH, anim: { in: i('fade', 0.4) } }, MID(0.3));
add(1, '白に橙縁', { s: 'お腹すいてきた', font: 'M PLUS Rounded 1c', size: 100, fill: F('#ffffff'), strokes: edge('#f08300'), shadow: SH, anim: { in: i('pop', 0.3) } }, MID(0.3));
add(1, 'ツッコミ', { s: 'いや、なんでやねん', font: 'M PLUS 1p', size: 96, fill: F('#ffffff'), strokes: edge('#0068b7', '#ffffff', 0.1, 0.05), shadow: SH, anim: { in: i('slamAll', 0.25), loop: lo('shake', 1, { amt: 0.4 }) } }, MID(0.3));
add(1, '驚き', { s: 'えっ!?', font: 'Dela Gothic One', weight: 400, size: 150, fill: F('#ff2a2a'), strokes: edge('#ffffff', '#000000', 0.09, 0.04), anim: { in: i('slamAll', 0.25) } }, MID(-0.05));
add(1, '心の声', { s: '（そこ触れる…？）', font: 'Zen Maru Gothic', weight: 700, size: 76, fill: F('#ffffff'), strokes: [K(0.07, '#6b6b6b')], anim: { in: i('fade', 0.4) } }, MID(0.3));
add(1, '小さな声', { s: 'ボソッ', font: 'Zen Maru Gothic', weight: 700, size: 54, fill: F('#ffffff'), strokes: [K(0.07, '#555555')] }, { x: 0.28, y: 0.18 });
add(1, '笑い', { s: '（笑）', font: 'M PLUS Rounded 1c', size: 70, fill: F('#ffffff'), strokes: [K(0.09, '#f08300')], anim: { in: i('pop', 0.25) } }, { x: 0.3, y: 0.22 });
add(1, 'ナレーション', { s: 'この後、さらに驚きの事実が明らかに', size: 60, weight: 700, fill: F('#ffffff'), strokes: [K(0.07, '#000000')], shadow: SOFT }, BOT);
add(1, '効果音・ドーン', { s: 'ドーン', font: 'Dela Gothic One', weight: 400, size: 150, fill: V('#ffffff', '#ffe15a'), strokes: edge('#000000', '#ffffff', 0.07, 0.04), extrude: { c: '#000000', d: 0.05, ang: 65 }, anim: { in: i('slamAll', 0.25) } }, MID(0));
add(1, '効果音・シーン', { s: 'シーン…', font: 'Zen Kaku Gothic New', weight: 700, size: 90, fill: F('#ffffff'), strokes: [K(0.06, '#4a4a4a')], anim: { in: i('fade', 0.8) } }, MID(-0.2));
add(1, '効果音・ザワザワ', { s: 'ザワザワ', font: 'Reggae One', weight: 400, size: 80, fill: F('#ffffff'), strokes: [K(0.07, '#333333')], anim: { loop: lo('shake', 1, { amt: 0.3 }) } }, { x: 0.25, y: -0.3 });
add(1, '左上の企画名', { s: '冬の鍋\n本気で食べくらべ', size: 48, weight: 900, align: 'left', lh: 1.15, lz: [0.7, 1], lf: [F('#ffd400'), F('#ffffff')], fill: F('#ffffff'), strokes: [K(0.09, '#000000')] }, { x: -0.24, y: -0.38 });
add(1, '吹き出し', { s: 'それ知ってる！', font: 'M PLUS Rounded 1c', size: 64, fill: F('#222222'), bg: { fill: F('#ffffff'), op: 1, px: 0.45, py: 0.25, r: 0.5, per: 'block', shape: 'bubble', tx: 0.25, bw: 0.05, bc: '#222222' }, anim: { in: i('pop', 0.25) } }, MID(-0.1));
add(1, '第1位', { s: '第1位', font: 'Dela Gothic One', weight: 400, size: 130, fill: V('#fff6c8', '#f2b705'), strokes: edge('#4a2a00', '#ffffff', 0.06, 0.06), anim: { in: i('slamAll', 0.3) } }, MID(-0.05));
add(1, '順位と名前', { s: '第3位　厚切りカツサンド', size: 70, weight: 900, align: 'left', fill: F('#ffffff'), parts: [{ a: 0, b: 3, fill: F('#ffd400'), z: 1.25 }], strokes: [K(0.09, '#000000')] }, { x: -0.08, y: 0.34 });
add(1, 'クイズの問題', { s: 'Q. この写真は何県？', size: 62, weight: 900, fill: F('#ffffff'), tag: { s: 'Q', font: 'Oswald', weight: 700, fill: F('#ffd400'), c: '#111111', sz: 0.95, px: 0.45 }, bg: { fill: F('#1a3fa8'), op: 0.97, px: 0.5, py: 0.24, r: 0, per: 'block' } }, LOW(0, 0.33));
add(1, '正解', { s: '正解', font: 'Dela Gothic One', weight: 400, size: 150, fill: F('#ff2a2a'), strokes: edge('#ffffff', '#000000', 0.08, 0.04), anim: { in: i('slamAll', 0.25) } }, MID(0));
add(1, '不正解', { s: '残念…', font: 'Zen Kaku Gothic New', weight: 900, size: 120, fill: F('#3a6fd8'), strokes: edge('#ffffff', '#000000', 0.08, 0.04), anim: { in: i('drop', 0.6) } }, MID(0));
add(1, 'ワイプの名前', { s: '中村', size: 40, weight: 900, fill: F('#ffffff'), strokes: [K(0.1, '#000000')] }, { x: 0.33, y: 0.2 });
add(1, '注目の矢印', { s: 'ここに注目', font: 'M PLUS 1p', size: 60, fill: F('#ffffff'), bg: { fill: F('#e60033'), op: 1, px: 0.4, py: 0.16, r: 0, per: 'block', shape: 'arrow' }, anim: { in: i('slideL', 0.3) } }, { x: -0.15, y: 0.1 });

// ===== 情報・ワイドショー
add(2, '価格', { s: '980円', font: 'Dela Gothic One', weight: 400, size: 120, fill: F('#e60012'), strokes: edge('#ffffff', '#3a0000', 0.08, 0.03), tag: { s: '税込', pos: 'r', fill: F('#e60012'), c: '#ffffff', sz: 0.3, full: false, r: 0.1 }, anim: { in: i('slamAll', 0.25) } }, MID(0.25));
add(2, '値下げ', { s: '1,280円 → 980円', size: 80, weight: 900, fill: F('#ffffff'), parts: [{ a: 0, b: 6, fill: F('#cccccc'), z: 0.7 }, { a: 9, b: 13, fill: F('#ffe600'), z: 1.25 }], strokes: [K(0.09, '#000000')] }, MID(0.3));
add(2, 'ポイント', { s: '冷蔵庫で3日もつ', size: 58, weight: 700, align: 'left', fill: F('#1a1a1a'), tag: { s: 'POINT', font: 'Oswald', weight: 700, fill: F('#f08300'), sz: 0.62, px: 0.5 }, bg: { fill: F('#ffffff'), op: 0.97, px: 0.45, py: 0.22, r: 0, per: 'block', ext: 0.4 } }, LOW(0, 0.33));
add(2, '番号付きの説明', { s: '強火で2分焼く', size: 58, weight: 700, align: 'left', fill: F('#1a1a1a'), tag: { s: '1', font: 'Oswald', weight: 700, fill: F('#1f8a5b'), sz: 0.9, px: 0.55 }, bg: { fill: F('#ffffff'), op: 0.97, px: 0.45, py: 0.22, r: 0, per: 'block', ext: 0.4 } }, LOW(0, 0.33));
add(2, '店名と住所', { s: '洋食 こばやし\n東京都台東区', size: 60, weight: 900, align: 'left', lh: 1.15, lz: [1, 0.6], lf: [F('#2b1a0e'), F('#ffffff')], fill: F('#2b1a0e'), bg: { fill: F('#fffaf2'), lf: [F('#fffaf2'), F('#7a4a22')], op: 0.97, px: 0.4, py: 0.14, r: 0, per: 'line' } }, LOW(-0.18, 0.3));
add(2, '話題の見出し', { s: 'いま行列ができるパン屋', size: 62, weight: 900, fill: F('#ffffff'), bg: { fill: F('#e60033'), op: 1, px: 0.5, py: 0.2, r: 0, per: 'block', skew: 0.12 } }, TL);
add(2, '口コミ', { s: '「毎朝ここで買っています」', font: 'Zen Maru Gothic', weight: 700, size: 56, fill: F('#333333'), bg: { fill: F('#ffffff'), op: 0.96, px: 0.45, py: 0.25, r: 0.3, per: 'block' } }, MID(0.28));
add(2, '注意書き', { s: '※個人の感想です', size: 34, weight: 500, fill: F('#ffffff'), shadow: SOFT }, { x: 0.32, y: 0.44 });
add(2, '価格の注意書き', { s: '※価格は取材時のものです', size: 34, weight: 500, fill: F('#ffffff'), shadow: SOFT }, { x: 0.28, y: 0.44 });
add(2, '日付', { s: '12月22日（火）', size: 50, weight: 700, fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.55, px: 0.35, py: 0.12, r: 0.1, per: 'block' } }, TR);
add(2, 'ビフォー', { s: 'BEFORE', font: 'Oswald', weight: 700, size: 66, fill: F('#ffffff'), bg: { fill: F('#555555'), op: 0.92, px: 0.35, py: 0.1, r: 0, per: 'block' } }, { x: -0.3, y: -0.38 });
add(2, 'アフター', { s: 'AFTER', font: 'Oswald', weight: 700, size: 66, fill: F('#ffffff'), bg: { fill: F('#e60033'), op: 0.95, px: 0.35, py: 0.1, r: 0, per: 'block' } }, { x: 0.3, y: -0.38 });
add(2, 'Q&Aの答え', { s: 'A. 皮ごと食べられます', size: 58, weight: 900, fill: F('#ffffff'), tag: { s: 'A', font: 'Oswald', weight: 700, fill: F('#ffffff'), c: '#e85a1b', sz: 0.95, px: 0.45 }, bg: { fill: F('#e85a1b'), op: 1, px: 0.5, py: 0.22, r: 0, per: 'block' } }, LOW(0, 0.33));
add(2, 'レシピの材料', { s: '材料（2人分）\n卵　2個\n牛乳　100ml\n砂糖　大さじ1', size: 48, weight: 700, align: 'left', lh: 1.45, lz: [1.1, 1, 1, 1], lf: [F('#c2410c'), F('#2b2118'), F('#2b2118'), F('#2b2118')], fill: F('#2b2118'), bg: { fill: F('#fffaf0'), op: 0.96, px: 0.55, py: 0.35, r: 0.06, per: 'block' } }, { x: 0.24, y: 0 });
add(2, 'このあとすぐ', { s: 'このあとすぐ', size: 62, weight: 900, fill: F('#ffffff'), strokes: [K(0.1, '#e60033')], anim: { in: i('slideR', 0.35) } }, { x: 0.25, y: 0.38 });

// ===== スポーツ
add(3, 'スコア', { s: 'ホーム　2 - 1　アウェイ', font: 'Barlow Condensed', weight: 800, size: 58, fill: F('#ffffff'), tag: { s: '後半 38:12', font: 'Barlow Condensed', weight: 800, pos: 'r', fill: F('#ffffff'), c: '#111111', sz: 0.7 }, bg: { fill: F('#111111'), op: 0.88, px: 0.4, py: 0.12, r: 0, per: 'block' } }, { x: -0.15, y: -0.41 });
add(3, '選手名', { s: '佐々木 翔', size: 64, weight: 700, align: 'left', fill: F('#ffffff'), tag: { s: '10', font: 'Barlow Condensed', weight: 800, fill: F('#ffffff'), c: '#0b3d91', sz: 0.95, px: 0.4 }, bg: { fill: F('#0b3d91'), op: 0.97, px: 0.45, py: 0.18, r: 0, per: 'block', skew: 0.15, ext: 0.5 } }, LOW(-0.12, 0.33));
add(3, '選手のデータ', { s: '今季 23得点　チーム最多', size: 50, weight: 700, align: 'left', fill: F('#111111'), bg: { fill: F('#ffffff'), op: 0.96, px: 0.45, py: 0.16, r: 0, per: 'block', skew: 0.15, acc: { w: 0.12, fill: F('#0b3d91') } } }, LOW(-0.1, 0.4));
add(3, 'ゴール', { s: 'GOAL', font: 'Anton', weight: 400, size: 200, ls: 0.04, fill: F('#ffffff'), strokes: [K(0.03, '#000000')], extrude: { c: '#0b3d91', d: 0.07, ang: 60 }, anim: { in: i('slamAll', 0.3) } }, MID(0));
add(3, '新記録', { s: '大会新記録', size: 110, weight: 900, fill: V('#fff6c8', '#f2b705'), strokes: edge('#3a2400', '#ffffff', 0.06, 0.05), anim: { in: i('zoomAll', 0.4) } }, MID(0));
add(3, '決勝', { s: 'FINAL', font: 'Bebas Neue', weight: 400, size: 160, ls: 0.14, fill: F('#ffffff'), anim: { in: i('track', 0.8) } }, MID(0));
add(3, '試合時間', { s: '45:00', font: 'Barlow Condensed', weight: 800, size: 60, fill: F('#ffffff'), bg: { fill: F('#111111'), op: 0.85, px: 0.3, py: 0.08, r: 0, per: 'block', acc: { side: 'l', w: 0.1, fill: F('#00a651') } } }, TR);
add(3, 'リプレイ', { s: 'REPLAY', font: 'Barlow Condensed', weight: 800, size: 56, ls: 0.1, fill: F('#ffffff'), bg: { fill: F('#d0021b'), op: 0.95, px: 0.35, py: 0.1, r: 0, per: 'block', skew: 0.2 } }, TL);
add(3, '対戦カード', { s: '東京 vs 大阪', font: 'Barlow Condensed', weight: 800, size: 80, fill: F('#ffffff'), parts: [{ a: 3, b: 5, fill: F('#ffd400'), z: 0.7 }], bg: { fill: F('#111111'), op: 0.85, px: 0.5, py: 0.18, r: 0, per: 'block', skew: 0.15 } }, MID(0.3));
add(3, '記録', { s: '100m　9秒98', size: 70, weight: 900, fill: F('#ffffff'), parts: [{ a: 5, b: 10, fill: F('#ffd400'), z: 1.2 }], strokes: [K(0.08, '#000000')] }, LOW(0.1, 0.34));
add(3, '応援', { s: 'がんばれ！', font: 'Dela Gothic One', weight: 400, size: 110, fill: F('#ffffff'), strokes: edge('#d0021b', '#ffffff', 0.09, 0.05), anim: { in: i('pop', 0.3) } }, MID(0.25));

// ===== ドキュメンタリー（静かで細い）
add(4, '年と場所', { s: '2026年 冬\n北海道・知床', font: 'Shippori Mincho', weight: 500, size: 54, lh: 1.6, lz: [0.7, 1], ls: 0.14, fill: F('#ffffff'), shadow: SOFT, anim: { in: i('fade', 1), out: i('fade', 0.8) } }, { x: -0.25, y: 0.3 });
add(4, 'インタビューの名前', { s: '漁師　佐藤 一郎さん（68）', font: 'Zen Old Mincho', weight: 700, size: 46, ls: 0.06, align: 'left', fill: F('#ffffff'), shadow: SOFT, anim: { in: i('fade', 0.8), out: i('fade', 0.6) } }, { x: -0.2, y: 0.37 });
add(4, '章の題', { s: '第一章　海とともに', font: 'Shippori Mincho', weight: 800, size: 80, ls: 0.16, fill: F('#ffffff'), anim: { in: i('fade', 1.4), out: i('fade', 0.8) } });
add(4, '縦書きの題字', { s: '海を継ぐ', font: 'Zen Antique', weight: 400, size: 150, vertical: true, ls: 0.18, fill: F('#f4efe6'), shadow: SOFT, anim: { in: i('fade', 1.6) } });
add(4, '語り', { s: '「この海は、わしの先生なんだ」', font: 'Zen Old Mincho', weight: 500, size: 54, ls: 0.04, fill: F('#ffffff'), shadow: SOFT, anim: { in: i('fade', 0.6) } }, BOT);
add(4, '数字で伝える', { s: '漁獲量は40年で 3分の1に', font: 'Noto Serif JP', weight: 700, size: 66, fill: F('#ffffff'), parts: [{ a: 9, b: 13, fill: F('#ffffff'), z: 1.4 }], shadow: SOFT, anim: { in: i('fade', 1) } });
add(4, '時間の経過', { s: '― 3か月後 ―', font: 'Shippori Mincho', weight: 500, size: 62, ls: 0.2, fill: F('#ffffff'), anim: { in: i('fade', 1.2), out: i('fade', 1) } });
add(4, '白地の見出し', { s: '失われた森を取り戻す', font: 'Zen Old Mincho', weight: 900, size: 62, ls: 0.08, fill: F('#141414'), bg: { fill: F('#f5f2ea'), op: 0.95, px: 0.7, py: 0.3, r: 0, per: 'block' }, anim: { in: i('fade', 0.8) } });
add(4, '撮影日時', { s: '2026.12.22　AM 5:42', font: 'Courier Prime', weight: 700, size: 44, fill: F('#ffffff'), shadow: SOFT }, { x: 0.25, y: 0.42 });

// ===== 音楽番組
add(5, 'アーティストと曲名', { s: 'ミナモ\n「冬の灯り」', size: 66, weight: 900, align: 'left', lh: 1.2, lz: [1, 0.68], fill: F('#ffffff'), shadow: SOFT, anim: { in: i('slideL', 0.5) } }, { x: -0.2, y: 0.32, anim: { in: i('fade', 0.4), out: i('fade', 0.4) } });
add(5, '歌詞', { s: '凍える夜を 越えてゆこう', font: 'Zen Kaku Gothic New', weight: 700, size: 58, fill: F('#ffffff'), strokes: [K(0.06, '#202040')], kara: { m: 'fill', c: '#8fd8ff' } }, BOT);
add(5, '歌詞・縦', { s: 'まだ 言えないまま', font: 'Shippori Mincho', weight: 700, size: 64, vertical: true, ls: 0.1, fill: F('#ffffff'), shadow: SOFT }, { x: 0.36, y: -0.05 });
add(5, '初披露', { s: 'テレビ初披露', size: 52, weight: 900, fill: F('#111111'), bg: { fill: F('#ffffff'), op: 0.95, px: 0.4, py: 0.12, r: 0, per: 'block' } }, TL);
add(5, 'ランキングの順位', { s: '1', font: 'Bebas Neue', weight: 400, size: 220, fill: F('#ffffff'), tag: { s: 'WEEKLY', font: 'Oswald', weight: 700, pos: 't', fill: F('#ffffff'), c: '#111111', sz: 0.18 }, anim: { in: i('zoomAll', 0.4) } }, { x: -0.3, y: 0.15 });
add(5, 'ライブ会場', { s: 'LIVE at 日本武道館', font: 'Montserrat', weight: 700, size: 52, ls: 0.06, fill: F('#ffffff'), shadow: SOFT, anim: { in: i('fade', 0.8) } }, BOT);
add(5, '作詞作曲', { s: '作詞・作曲：ミナモ', font: 'Zen Kaku Gothic New', weight: 500, size: 38, fill: F('#ffffff'), shadow: SOFT }, { x: -0.25, y: 0.42 });
add(5, 'ネオンの曲名', { s: 'Midnight Train', font: 'Pacifico', weight: 400, size: 104, fill: F('#fff0fb'), strokes: [K(0.02, '#ff4fd8')], glow: { c: '#ff2bd6', r: 0.6, k: 0.8 }, anim: { in: i('flick', 0.8) } });

// ===== ドラマ・映画
add(6, 'キャスト名', { s: '高橋 美咲', font: 'Shippori Mincho', weight: 500, size: 68, ls: 0.3, fill: F('#ffffff'), anim: { in: i('fade', 1), out: i('fade', 0.8) } }, { y: 0.32 });
add(6, '役名とキャスト', { s: '山本 葵\n高橋 美咲', font: 'Shippori Mincho', weight: 500, size: 62, lh: 1.5, ls: 0.18, lz: [0.6, 1], lf: [F('#cfc2a0'), F('#ffffff')], fill: F('#ffffff'), anim: { in: i('fade', 1), out: i('fade', 0.8) } }, { x: 0.25, y: 0.3 });
add(6, '題名', { s: '冬の約束', font: 'Zen Old Mincho', weight: 900, size: 160, ls: 0.24, fill: F('#ffffff'), anim: { in: i('fade', 1.6), out: i('fade', 1) } });
add(6, '次回予告', { s: '次回予告', font: 'Zen Kaku Gothic New', weight: 900, size: 90, ls: 0.3, fill: F('#ffffff'), anim: { in: i('fade', 0.6) } }, { x: -0.25, y: -0.38 });
add(6, 'つづく', { s: 'つづく', font: 'Yuji Syuku', weight: 400, size: 96, fill: F('#ffffff'), anim: { in: i('fade', 1) } }, { x: 0.3, y: 0.36 });
add(6, '字幕（翻訳）', { s: '約束は守るよ', font: 'Zen Kaku Gothic New', weight: 500, size: 54, fill: F('#ffffff'), shadow: { c: '#000000', op: 0.95, blur: 0.1, d: 0.03, ang: 90 } }, { y: 0.39 });
add(6, '時と場所', { s: '1998年　横浜', font: 'Noto Serif JP', weight: 500, size: 48, ls: 0.3, fill: F('#ffffff'), anim: { in: i('type', 0.9) } }, { x: -0.25, y: 0.36 });
add(6, 'エンドロール', { s: '出演\n高橋 美咲\n中村 蓮\n\n監督\n小林 直人', font: 'Shippori Mincho', weight: 500, size: 44, lh: 1.8, ls: 0.12, lz: [0.7, 1, 1, 1, 0.7, 1], fill: F('#ffffff') });
add(6, '予告のあおり', { s: 'この冬、いちばん泣ける物語。', font: 'Zen Old Mincho', weight: 700, size: 68, ls: 0.06, fill: F('#ffffff'), anim: { in: i('fade', 1.2), out: i('fade', 0.8) } });
add(6, '公開日', { s: '12.25 ROADSHOW', font: 'Cinzel', weight: 700, size: 68, ls: 0.2, fill: F('#ffffff'), anim: { in: i('track', 1.2) } });

// ===== 番組パーツ
add(7, 'コーナー名', { s: '今日のひとこと', size: 52, weight: 900, fill: F('#ffffff'), bg: { fill: F('#0068b7'), op: 0.97, px: 0.45, py: 0.16, r: 0, per: 'block', acc: { w: 0.12, fill: F('#ffd400') } } }, TL);
add(7, 'CMのあと', { s: 'CMのあと すぐ！', size: 76, weight: 900, fill: F('#ffd400'), strokes: edge('#000000', '#ffffff', 0.1, 0.05), anim: { in: i('pop', 0.3) } }, MID(0.3));
add(7, 'まもなく', { s: 'まもなく スタート', size: 58, weight: 900, fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.7, px: 0.5, py: 0.2, r: 0.5, per: 'block' } }, MID(0));
add(7, '生放送', { s: '生放送', size: 48, weight: 900, fill: F('#ffffff'), bg: { fill: F('#d0021b'), op: 1, px: 0.3, py: 0.1, r: 0.06, per: 'block' } }, TR);
add(7, 'イメージ表記', { s: '※写真はイメージです', size: 34, weight: 500, fill: F('#ffffff'), shadow: SOFT }, { x: 0.3, y: 0.44 });
add(7, '再現映像', { s: '再現映像', size: 44, weight: 900, fill: F('#ffffff'), bg: { fill: F('#000000'), op: 0.55, px: 0.3, py: 0.1, r: 0, per: 'block' } }, TR);
add(7, 'お知らせ', { s: '番組からのお知らせ', size: 54, weight: 900, fill: F('#ffffff'), bg: { fill: F('#0068b7'), op: 0.97, px: 0.45, py: 0.18, r: 0.12, per: 'block' } }, LOW(0, 0.34));
add(7, 'ハッシュタグ', { s: '#週末どこ行く', size: 52, weight: 900, fill: F('#ffffff'), bg: { fill: F('#111111'), op: 0.8, px: 0.4, py: 0.14, r: 0.5, per: 'block' } }, { x: 0.24, y: 0.42 });
add(7, 'アカウント名', { s: '@weekend_trip', font: 'Montserrat', weight: 700, size: 46, fill: F('#ffffff'), shadow: SOFT }, { x: -0.24, y: 0.43 });
add(7, 'チャンネル登録', { s: 'チャンネル登録お願いします', size: 52, weight: 900, fill: F('#ffffff'), tag: { s: '▶', fill: F('#ff0033'), sz: 0.7, r: 0.2 }, bg: { fill: F('#202020'), op: 0.92, px: 0.45, py: 0.18, r: 0.2, per: 'block' }, anim: { in: i('pop', 0.3) } }, MID(0.3));
add(7, 'プレゼント', { s: '視聴者プレゼント', size: 72, weight: 900, fill: F('#ffffff'), strokes: edge('#e4007f', '#ffffff', 0.1, 0.05), anim: { in: i('pop', 0.3) } }, MID(0));
add(7, 'くわしくはWEBで', { s: 'くわしくは番組ホームページへ', size: 48, weight: 900, fill: F('#ffffff'), bg: { fill: F('#008c45'), op: 0.97, px: 0.45, py: 0.15, r: 0, per: 'block', shape: 'arrow' } }, { x: 0.12, y: 0.42 });
add(7, '提供の画面', { s: 'この番組は ご覧のスポンサーの提供でお送りしました', size: 38, weight: 500, fill: F('#ffffff'), shadow: SOFT }, { y: -0.42 });
add(7, '大切なお知らせ', { s: '大切なお知らせ', size: 58, weight: 900, fill: F('#ffffff'), tag: { s: '！', fill: F('#ffd400'), c: '#111111', sz: 0.9 }, bg: { fill: F('#b00020'), op: 1, px: 0.5, py: 0.2, r: 0, per: 'block' } }, LOW(0, 0.33));

// ===== 文字エフェクト（文字そのものの表現）
const LATIN = /^(Anton|Archivo Black|Bungee|Cinzel|Righteous|Rubik Glitch|Monoton|Lilita One|Luckiest Guy|Bebas Neue)$/;
const FX = [
  ['色ずれ', { font: 'Dela Gothic One', weight: 400, fill: F('#ffffff'), rgb: { d: 0.03, jit: 1 } }],
  ['グリッチ', { font: 'Rubik Glitch', weight: 400, fill: F('#f2f2f2'), rgb: { d: 0.05, jit: 1, a: '#ff004c', b: '#00f0ff' }, anim: { loop: lo('shake', 1, { amt: 0.3 }) } }],
  ['残像', { font: 'Anton', weight: 400, fill: F('#ffffff'), echo: { n: 4, dx: 0.05, dy: 0.02, c: '#ff4fa3', op: 0.6 } }],
  ['影をずらす', { font: 'Dela Gothic One', weight: 400, fill: F('#ffffff'), echo: { n: 1, dx: 0.05, dy: 0.05, c: '#ff3b6b', op: 1 } }],
  ['長い影', { font: 'Archivo Black', weight: 400, fill: F('#ffd23f'), extrude: { c: '#1a1a2e', d: 0.35, ang: 45 } }],
  ['縁だけ', { font: 'Anton', weight: 400, fill: { t: 'none' }, strokes: [K(0.03, '#ffffff')] }],
  ['縁だけ・ネオン', { font: 'Righteous', weight: 400, fill: { t: 'none' }, strokes: [K(0.025, '#5cf2ff')], glow: { c: '#00c8ff', r: 0.5, k: 0.9 }, anim: { in: i('flick', 0.7) } }],
  ['銀', { font: 'Anton', weight: 400, fill: { t: 'grad', ang: 90, stops: [{ p: 0, c: '#ffffff' }, { p: 0.5, c: '#9aa6b2' }, { p: 0.52, c: '#5b6672' }, { p: 1, c: '#d5dbe1' }] }, strokes: [K(0.02, '#1b2430')] }],
  ['金', { font: 'Cinzel', weight: 700, fill: { t: 'grad', ang: 90, stops: [{ p: 0, c: '#fff4c8' }, { p: 0.5, c: '#d9a83a' }, { p: 0.52, c: '#9a6a12' }, { p: 1, c: '#f2cf6a' }] }, bevel: { k: 0.6, d: 0.03 }, shadow: SH }],
  ['レトロ', { font: 'Bungee', weight: 400, fill: F('#ffe9a8'), strokes: [K(0.03, '#2b1a4a')], extrude: { c: '#e4572e', d: 0.1, ang: 50 } }],
  ['ハンコ', { font: 'Potta One', weight: 400, fill: F('#c8102e'), bg: { fill: F('rgba(255,255,255,0)'), op: 1, px: 0.25, py: 0.15, r: 0.08, per: 'block', bw: 0.06, bc: '#c8102e' }, anim: { in: i('slamAll', 0.25) } }],
  ['シール', { font: 'Mochiy Pop One', weight: 400, fill: F('#ff4f9a'), strokes: [K(0.12, '#ffffff')], shadow: SH }],
  ['黒板', { font: 'Yomogi', weight: 400, fill: F('#f4f4ee'), anim: { in: i('wipe', 0.9) } }],
  ['手書き', { font: 'Klee One', weight: 600, fill: F('#ffffff'), shadow: SOFT, anim: { in: i('type', 0.9) } }],
  ['炎', { font: 'Dela Gothic One', weight: 400, fill: V('#fff3b0', '#ff4d00'), strokes: [K(0.03, '#3a0a00')], glow: { c: '#ff5a00', r: 0.5, k: 0.8, pulse: true } }],
  ['氷', { font: 'Dela Gothic One', weight: 400, fill: V('#ffffff', '#7cc8ff'), strokes: [K(0.03, '#0b3d6b')], glow: { c: '#9adfff', r: 0.3, k: 0.5 } }],
  ['ネオン', { font: 'Monoton', weight: 400, fill: F('#fff0ff'), glow: { c: '#ff2bd6', c2: '#36f1ff', r: 0.7, k: 0.9 }, anim: { in: i('flick', 0.9) } }],
  ['ドット', { font: 'DotGothic16', weight: 400, fill: F('#7CFC00'), glow: { c: '#39ff14', r: 0.2, k: 0.5 }, anim: { in: i('type', 0.7) } }],
  ['新聞', { font: 'Noto Serif JP', weight: 900, fill: F('#111111'), bg: { fill: F('#f1ece0'), op: 1, px: 0.3, py: 0.15, r: 0, per: 'block' } }],
  ['ポップな影', { font: 'Lilita One', weight: 400, fill: F('#ffffff'), strokes: [K(0.04, '#222222')], echo: { n: 1, dx: 0.06, dy: 0.06, c: '#222222', op: 1 } }],
];
FX.forEach(([nm, o]) => add(8, nm, { s: LATIN.test(o.font) ? 'HELLO' : 'こんにちは', size: 120, ...o }));

// ===== 冒険バラエティ風（海外ロケの体当たり番組でよく見る、丸くて太い文字＋色の縁＋白い外縁＋影）
const R = 'M PLUS Rounded 1c', POP = (x = 0, y = 0.3) => ({ x, y, anim: { in: i('pop', 0.3), out: i('fade', 0.2) } }), adv = (fill, c1, o = {}) => ({ font: R, weight: 900, fill: typeof fill === 'string' ? F(fill) : fill, strokes: [K(0.12, c1), K(0.07, '#ffffff')], shadow: { c: '#000000', op: 0.4, blur: 0.05, d: 0.06, ang: 70 }, ...o });
const rainbow = (s, cs) => [...s].map((_, k) => ({ a: k, b: k + 1, fill: F(cs[k % cs.length]) }));
add(9, '冒険・基本', { s: 'ついに現地に到着！', size: 96, ...adv('#ffffff', '#1b2a8c') }, POP());
add(9, '冒険・叫び', { s: 'デカすぎる！', size: 120, ...adv(V('#fff36b', '#ffb000'), '#d40000', { anim: { in: i('slamAll', 0.3) } }) }, POP(0, 0.25));
add(9, '冒険・うれしい', { s: 'やったー！', size: 112, ...adv('#ff6fae', '#8a0045', { anim: { in: i('jelly', 0.5) } }) }, POP());
add(9, '冒険・ツッコミ', { s: 'いや、無理でしょ', size: 96, ...adv('#6fd8ff', '#003a8c', { anim: { in: i('slamAll', 0.25), loop: lo('shake', 1, { amt: 0.3 }) } }) }, POP());
add(9, '冒険・発見', { s: 'いた！あそこ！', size: 104, ...adv('#8fe85a', '#0b5e0b', { anim: { in: i('pop', 0.3) } }) }, POP(0.1, 0.2));
add(9, '冒険・実況', { s: 'さあ、いよいよ挑戦です', size: 92, ...adv('#ffa23a', '#6b2a00') }, POP());
add(9, '冒険・ナレーション', { s: 'しかし、この後まさかの事態に…', font: 'Zen Maru Gothic', weight: 900, size: 64, fill: F('#ffffff'), strokes: [K(0.08, '#0b2f7a')], shadow: SOFT }, BOT);
add(9, '冒険・心の声', { s: '（帰りたい…）', size: 80, ...adv('#cfe9ff', '#26437a', { anim: { in: i('fade', 0.4), loop: lo('float', 1, { amt: 0.5 }) } }) }, POP(0.15, 0.22));
add(9, '冒険・企画タイトル', { s: '幻の巨大魚を釣れ！', size: 120, ...adv('#ffffff', '#14206e', { parts: rainbow('幻の巨大魚を釣れ！', ['#ffe14a', '#ff7eb6', '#62d4ff', '#9ae65c']), extrude: { c: '#14206e', d: 0.05, ang: 70 }, anim: { in: i('drop', 0.6) } }) }, MID(-0.05));
add(9, '冒険・地名', { s: '〜 アフリカ ケニア 〜', size: 70, ...adv('#ffffff', '#00708a', { anim: { in: i('fade', 0.5) } }) }, { x: 0, y: -0.36 });
add(9, '冒険・挑戦', { s: '挑戦！', size: 140, ...adv('#ff2a2a', '#ffe14a', { strokes: [K(0.1, '#ffe14a'), K(0.06, '#7a0000')], anim: { in: i('slamAll', 0.3) } }) }, MID(0));
add(9, '冒険・悲鳴', { s: 'ギャーッ！', size: 120, ...adv('#c48cff', '#3a0a6b', { anim: { in: i('slamAll', 0.2), loop: lo('rage', 1, { amt: 0.5 }) } }) }, POP(0, 0.2));
add(9, '冒険・成功', { s: '大成功！', size: 130, ...adv(V('#fffbe0', '#ffc81e'), '#8a4b00', { spark: { n: 0.7, c: '#fff6b0' }, anim: { in: i('zoomAll', 0.4) } }) }, MID(0));
add(9, '冒険・失敗', { s: '失敗…', size: 120, ...adv('#9fb0c8', '#2b3a55', { anim: { in: i('drop', 0.7) } }) }, MID(0));
add(9, '冒険・数字の強調', { s: '気温 45℃', size: 96, ...adv('#ffffff', '#1b2a8c', { parts: [{ a: 3, b: 6, fill: F('#ff3b3b'), z: 1.35 }] }) }, POP());
add(9, '冒険・現地の人の声', { s: 'こっちだよ！', size: 72, font: R, weight: 900, fill: F('#1b2a8c'), bg: { fill: F('#ffffff'), op: 1, px: 0.45, py: 0.25, r: 0.5, per: 'block', shape: 'bubble', tx: 0.7, bw: 0.06, bc: '#1b2a8c' }, anim: { in: i('pop', 0.3) } }, POP(0.15, -0.15));
add(9, '冒険・小さな補足', { s: '※このあとスタッフが救出', size: 44, ...adv('#ffffff', '#333333', { strokes: [K(0.1, '#333333'), K(0.05, '#ffffff')] }) }, { x: 0.22, y: 0.42 });
add(9, '冒険・つづく', { s: 'つづく!!', size: 110, ...adv(V('#ffffff', '#ffe14a'), '#d40000', { extrude: { c: '#7a0000', d: 0.05, ang: 70 }, anim: { in: i('pop', 0.35) } }) }, { x: 0.22, y: 0.35, anim: { in: i('pop', 0.3) } });
