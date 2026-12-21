// 追加されたフォントファイルから、書かれている利用条件を読み取る
const FREE = /SIL OPEN FONT|OPEN FONT LICEN[SC]E|\bOFL\b|APACHE LICENSE|CREATIVE COMMONS ZERO|\bCC0\b|PUBLIC DOMAIN|M\+ FONTS|IPA[_ ]FONT[_ ]LICENSE|OPENFONTLICENSE|SCRIPTS\.SIL\.ORG\/OFL|MIT LICENSE|商用(利用)?(可|フリー|でも?(無料|自由))/i, NG = /PERSONAL USE|NON.?COMMERCIAL|NOT FOR COMMERCIAL|個人利用(のみ|に限)|商用(利用)?(不可|禁止)/i;
export async function fontInfo(blob) {
  try {
    const v = new DataView(await blob.slice(0, 4096).arrayBuffer()), m = v.getUint32(0); if (m !== 0x00010000 && m !== 0x4f54544f && m !== 0x74727565) return { st: 'unknown', lic: '' }; const n = v.getUint16(4), T = {}; for (let i = 0; i < n; i++) { const o = 12 + i * 16; T[String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))] = [v.getUint32(o + 8), v.getUint32(o + 12)]; }
    const g = {}; if (T.name) { const b = await blob.slice(T.name[0], T.name[0] + T.name[1]).arrayBuffer(), d = new DataView(b), c = d.getUint16(2), so = d.getUint16(4); for (let i = 0; i < c; i++) { const o = 6 + i * 12, pl = d.getUint16(o), id = d.getUint16(o + 6), len = d.getUint16(o + 8), off = so + d.getUint16(o + 10); if (![0, 13, 14].includes(id) || off + len > b.byteLength) continue; const u = new Uint8Array(b, off, len), s = pl === 1 ? new TextDecoder('latin1').decode(u) : new TextDecoder('utf-16be').decode(u); (g[id] ||= []).push(s); } }
    const all = [...(g[13] || []), ...(g[14] || []), ...(g[0] || [])].join(' '), lic = ((g[13] || g[14] || g[0] || [''])[0] || '').replace(/\s+/g, ' ').slice(0, 160); return { st: NG.test(all) ? 'ng' : FREE.test(all) ? 'ok' : 'unknown', lic };
  } catch { return { st: 'unknown', lic: '' }; }
}
