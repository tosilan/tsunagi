// 使い方: node build.mjs [desktop|web]   出力: dist/desktop, dist/web
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
const mode = process.argv[2] || 'desktop', out = `dist/${mode}`, nm = 'node_modules/'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
// 1. アイコン: 使っている物だけを抜き出す
const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && !p.endsWith('gen.js') && files.push(p); } })('src');
const dir = nm + 'lucide-static/icons/', all = new Set(fs.readdirSync(dir).map((f) => f.slice(0, -4))), src = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n'), icons = {}; for (const m of src.matchAll(/['"]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['"]/g)) if (all.has(m[1])) icons[m[1]] ??= fs.readFileSync(dir + m[1] + '.svg', 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/[\s\S]*?<svg[\s\S]*?>/, '').replace('</svg>', '').replace(/\s+/g, ' ').trim();
fs.writeFileSync('src/ui/icons.gen.js', 'export const ICONS = ' + JSON.stringify(icons) + ';\n');
for (const m of src.matchAll(/\b(?:ic|ib)\('([\w-]+)'|btn\([^,]+, '([\w-]+)'/g)) { const n = m[1] || m[2]; if (!icons[n]) console.warn('アイコンなし:', n); }
// 2. 本体
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', outfile: out + '/app.js', legalComments: 'none', define: { WEB: String(mode === 'web') }, sourcemap: process.env.MAP ? 'inline' : false });
// 3. 書体（表示する時に1書体ずつ読み込む。Web版はGoogle Fontsから）
const { FONTS, slug } = await import('./src/render/fonts.mjs'); const head = '<link rel="stylesheet" href="app.css">' + (mode === 'web' ? '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' : ''), css = fs.readFileSync('src/styles.css', 'utf8');
if (mode === 'desktop') { fs.mkdirSync(out + '/fonts', { recursive: true }); for (const [f, , ws] of FONTS) { const pk = nm + '@fontsource/' + slug(f); let fc = ''; for (const w of ws) fc += fs.readFileSync(`${pk}/${w}.css`, 'utf8').replace(/url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\)(, url\([^)]+\) format\('woff'\))?/g, (_, n) => { fs.copyFileSync(`${pk}/files/${n}`, `${out}/fonts/${n}`); return `url(${n}) format('woff2')`; }); fs.writeFileSync(`${out}/fonts/${slug(f)}.css`, fc); } }
fs.writeFileSync(out + '/app.css', css);
fs.writeFileSync(out + '/index.html', fs.readFileSync('src/index.html', 'utf8').replace('<!--HEAD-->', head).replace('<!--SCRIPT-->', mode === 'web' ? '<script src="assets.js"></script>\n<script src="app.js"></script>' : '<script src="app.js"></script>'));
// 4. 背景削除モデル
const mp = nm + '@mediapipe/selfie_segmentation/', mf = ['selfie_segmentation.js', 'selfie_segmentation.binarypb', 'selfie_segmentation.tflite', 'selfie_segmentation_landscape.tflite', 'selfie_segmentation_solution_simd_wasm_bin.js', 'selfie_segmentation_solution_simd_wasm_bin.wasm', 'selfie_segmentation_solution_wasm_bin.js', 'selfie_segmentation_solution_wasm_bin.wasm']; fs.mkdirSync(out + '/mp', { recursive: true });
if (mode === 'desktop') for (const f of mf) fs.copyFileSync(mp + f, `${out}/mp/${f}`);
else { // WASM SIMDは対応ブラウザすべてで使えるので、Web版には入れ直しの版を含めない
  // 埋め込みページは特殊な拡張子を配れないので、必要になった時だけ読むJSに包む
  const ty = (f) => (f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'); for (const f of mf) fs.writeFileSync(`${out}/mp/${f.replace(/\W/g, '_')}.js`, `(window.TS_DATA||={})["mp/${f}"]=["${ty(f)}","${fs.readFileSync(mp + f).toString('base64')}"];`);
  fs.writeFileSync(out + '/assets.js', `window.TS_ASSET=(()=>{const c={};return n=>c[n]||=new Promise((r,j)=>{const s=document.createElement('script');s.src='mp/'+n.slice(3).replace(/\\W/g,'_')+'.js';s.onerror=()=>j(Error('モデルを読み込めません'));s.onload=()=>{const[t,b]=window.TS_DATA[n];delete window.TS_DATA[n];const d=atob(b),u=new Uint8Array(d.length);for(let i=0;i<d.length;i++)u[i]=d.charCodeAt(i);r(URL.createObjectURL(new Blob([u],{type:t})))};document.head.append(s)})})();`); }
// 5. Web版の音声認識（models/web は scripts/webmodel.py で作る）
if (mode === 'web') {
  fs.mkdirSync(out + '/asr', { recursive: true }); await build({ entryPoints: ['src/ai/asr-worker.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: out + '/asr/worker.js', legalComments: 'none', alias: { 'onnxruntime-web': path.resolve(nm + 'onnxruntime-web/dist/ort.wasm.bundle.min.mjs') } });
  const N = 32e6, files = [['wasm', nm + 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'], ['graph', 'models/web/g.onnx'], ['weights', 'models/web/w.bin']], list = {};
  for (const [k, f] of files) { const b = fs.readFileSync(f); list[k] = []; for (let o = 0, i = 0; o < b.length; o += N, i++) { const c = b.subarray(o, o + N), n = `${k}_${i}.txt`; fs.writeFileSync(`${out}/asr/${n}`, zlib.deflateRawSync(c, { level: 9 }).toString('base64')); list[k].push([n, c.length, crypto.createHash('sha256').update(c).digest('hex').slice(0, 16)]); } }
  fs.writeFileSync(out + '/asr/meta.json', JSON.stringify({ v: 'sensevoice-2024-07-17-w2', files: list, ...JSON.parse(fs.readFileSync('models/web/cmvn.json', 'utf8')), tokens: fs.readFileSync('models/web/tokens.txt', 'utf8').trim().split('\n').map((l) => l.slice(0, l.lastIndexOf(' '))) }));
}
console.log(mode, 'ok', Object.keys(icons).length, 'icons', (fs.statSync(out + '/app.js').size / 1024 | 0) + 'KB');
