// 少し古いブラウザ（iOS 15 など）でも起動できるようにする小さな補い
const def = (o, k, f) => { if (!o[k]) Object.defineProperty(o, k, { value: f, writable: true, configurable: true }); };
for (const P of [Array.prototype, String.prototype, ...['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array'].map((n) => globalThis[n]?.prototype).filter(Boolean)])
  def(P, 'at', function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return i < 0 || i >= this.length ? undefined : this[i]; });
def(Array.prototype, 'findLast', function (f, t) { for (let i = this.length - 1; i >= 0; i--) if (f.call(t, this[i], i, this)) return this[i]; });
def(Array.prototype, 'findLastIndex', function (f, t) { for (let i = this.length - 1; i >= 0; i--) if (f.call(t, this[i], i, this)) return i; return -1; });
def(Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k));
def(String.prototype, 'replaceAll', function (a, b) { return typeof a === 'string' ? this.split(a).join(b) : this.replace(a, b); });
if (!globalThis.structuredClone) globalThis.structuredClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
