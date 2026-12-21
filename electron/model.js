// 音声認識データの取得（最初に自動字幕を使う時だけ）
const { app } = require('electron'), fs = require('node:fs'), fsp = fs.promises, path = require('node:path'), crypto = require('node:crypto'), { pipeline } = require('node:stream/promises'), { Readable, Transform } = require('node:stream');
const NAME = 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17', URL0 = `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${NAME}.tar.bz2`, WANT = { 'model.int8.onnx': 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51', 'tokens.txt': 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc' };
const dir = () => path.join(app.getPath('userData'), 'models', 'sense-voice'); const ready = () => Object.keys(WANT).every((f) => fs.existsSync(path.join(dir(), f))); let busy = null;
exports.info = async () => { let size = 0; for (const f of Object.keys(WANT)) { try { size += (await fsp.stat(path.join(dir(), f))).size; } catch {} } return { size }; }; exports.remove = () => fsp.rm(dir(), { recursive: true, force: true });
exports.ensure = (onp) => (ready() ? Promise.resolve(dir()) : (busy ||= get(onp).finally(() => (busy = null))));
async function get(onp) {
  const tmp = dir() + '.tmp'; await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp, { recursive: true });
  try {
    const src = process.env.TSUNAGI_MODEL ? { body: fs.createReadStream(process.env.TSUNAGI_MODEL), n: fs.statSync(process.env.TSUNAGI_MODEL).size } : await (async () => { const { net } = require('electron'), r = await net.fetch(URL0); if (!r.ok) throw Error('HTTP ' + r.status); return { body: Readable.fromWeb(r.body), n: +r.headers.get('content-length') || 163002883 }; })(); let got = 0, last = 0; const count = new Transform({ transform(c, _, cb) { got += c.length; const v = got / src.n; if (v - last > 0.01) { last = v; onp(v); } cb(null, c); } }), ex = require('tar-stream').extract();
    ex.on('entry', (h, s, next) => { const f = path.basename(h.name); if (h.type !== 'file' || !(f in WANT) || h.name.includes('test_wavs')) { s.resume(); s.on('end', next); return; } const hs = crypto.createHash('sha256'); s.on('data', (d) => hs.update(d)); pipeline(s, fs.createWriteStream(path.join(tmp, f))).then(() => (hs.digest('hex') === WANT[f] ? next() : next(Error('認識データが壊れています')))).catch(next); });
    await pipeline(src.body, count, require('unbzip2-stream')(), ex); for (const f of Object.keys(WANT)) await fsp.access(path.join(tmp, f)); await fsp.rm(dir(), { recursive: true, force: true }); await fsp.rename(tmp, dir()); onp(1); return dir();
  } catch (e) { await fsp.rm(tmp, { recursive: true, force: true }); throw Error('字幕の認識データを取得できませんでした。ネットにつながっているか確認して、もう一度お試しください（' + e.message + '）'); }
}
