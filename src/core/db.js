// ブラウザ内データベース（使えない環境ではメモリに退避）
const STORES = ['projects', 'history', 'blobs', 'cache', 'kv', 'fonts'];
let dbp; const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));
export let persistent = true;
function open() {
  return (dbp ||= new Promise((res) => {
    const fail = () => { persistent = false; res(null); };
    try {
      const r = indexedDB.open('tsunagi', 1);
      r.onupgradeneeded = () => STORES.forEach((s) => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s));
      r.onsuccess = () => res(r.result); r.onerror = fail; r.onblocked = fail;
    } catch { fail(); }
  }));
}
async function tx(store, mode, fn) {
  const db = await open(); if (!db) return undefined;
  return new Promise((res, rej) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); });
}
export const db = {
  async get(s, k) { const d = await open(); return d ? tx(s, 'readonly', (o) => o.get(k)) : mem[s].get(k); },
  async set(s, k, v) { const d = await open(); return d ? tx(s, 'readwrite', (o) => o.put(v, k)) : void mem[s].set(k, v); },
  async del(s, k) { const d = await open(); return d ? tx(s, 'readwrite', (o) => o.delete(k)) : void mem[s].delete(k); },
  async keys(s) { const d = await open(); return d ? tx(s, 'readonly', (o) => o.getAllKeys()) : [...mem[s].keys()]; },
  async all(s) { const d = await open(); return d ? tx(s, 'readonly', (o) => o.getAll()) : [...mem[s].values()]; },
  async clear(s) { const d = await open(); return d ? tx(s, 'readwrite', (o) => o.clear()) : void mem[s].clear(); },
  async entries(s) { const [k, v] = [await this.keys(s), await this.all(s)]; return k.map((x, i) => [x, v[i]]); },
};
