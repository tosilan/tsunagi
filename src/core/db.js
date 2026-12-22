// ブラウザ内データベース。使えない環境ではメモリに退避する（その時は画面に警告を出す）
// データを守るための決まり:
// - 別のタブが古い版で開いていて待たされても、すぐにはメモリへ逃げない（しばらく待つ）
// - 一覧と中身は必ず同じ読み取りの中で取り出す（途中の書き込みで組み合わせがずれないように）
// - プロジェクトと履歴の書き込みは、ディスクに書き終わるまで待つ
const STORES = ['projects', 'history', 'blobs', 'cache', 'kv', 'fonts'];
let dbp; const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));
export let persistent = true;
function open() {
  return (dbp ||= new Promise((res) => {
    let done = false; const fail = () => { if (done) return; done = true; persistent = false; res(null); }, ok = (d) => { if (done) { d.close(); return; } done = true; res(d); };
    const giveUp = setTimeout(fail, 15000); // 別のタブが閉じるのを待つ上限
    try {
      // 版を指定せずに開き、足りない置き場があれば版を1つ上げて作る。今あるデータには触れない
      const go = (v) => { const r = v ? indexedDB.open('tsunagi', v) : indexedDB.open('tsunagi');
        r.onupgradeneeded = () => STORES.forEach((s) => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s));
        r.onsuccess = () => { const d = r.result; if (STORES.every((s) => d.objectStoreNames.contains(s))) { clearTimeout(giveUp); d.onversionchange = () => { d.close(); dbp = null; }; d.onclose = () => { dbp = null; }; return ok(d); } const nv = d.version + 1; d.close(); go(nv); };
        r.onerror = () => { clearTimeout(giveUp); fail(); }; r.onblocked = () => {}; };
      go(0);
    } catch { clearTimeout(giveUp); fail(); }
  }));
}
async function tx(store, mode, fn) {
  const db = await open(); if (!db) return undefined;
  const run = (d) => new Promise((res, rej) => { const t = d.transaction(store, mode, mode === 'readwrite' && (store === 'projects' || store === 'history' || store === 'blobs' || store === 'kv') ? { durability: 'strict' } : undefined), q = fn(t.objectStore(store)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error || Error('保存領域への書き込みに失敗しました')); });
  try { return await run(db); } catch (e) { if (e?.name !== 'InvalidStateError') throw e; dbp = null; const d2 = await open(); if (!d2) return undefined; return run(d2); } // 接続が切れていたら一度だけつなぎ直す
}
export const db = {
  async get(s, k) { const d = await open(); return d ? tx(s, 'readonly', (o) => o.get(k)) : mem[s].get(k); },
  async set(s, k, v) { const d = await open(); return d ? tx(s, 'readwrite', (o) => o.put(v, k)) : void mem[s].set(k, v); },
  async del(s, k) { const d = await open(); return d ? tx(s, 'readwrite', (o) => o.delete(k)) : void mem[s].delete(k); },
  async keys(s) { const d = await open(); return d ? tx(s, 'readonly', (o) => o.getAllKeys()) : [...mem[s].keys()]; },
  async all(s) { const d = await open(); return d ? tx(s, 'readonly', (o) => o.getAll()) : [...mem[s].values()]; },
  async clear(s) { const d = await open(); return d ? tx(s, 'readwrite', (o) => o.clear()) : void mem[s].clear(); },
  /** [キー, 値] の一覧。一度の読み取りで取り出すので、組み合わせが必ず合う */
  async entries(s) { const d = await open(); if (!d) return [...mem[s].entries()]; const out = []; await tx(s, 'readonly', (o) => { const r = o.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue(); } }; return null; }); return out; },
  /** 端末の都合で消されにくくする（対応する環境だけ） */
  async persist() { try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch { return false; } },
};
