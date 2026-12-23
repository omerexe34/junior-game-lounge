/**
 * Bellek. Telefonda sayfa 600 MB tutuyordu; dörtte biri, ekran kartına çoktan yüklenmiş verinin ana bellekte kalan kopyasıydı.
 * Buradaki işlevler böyle veriyi yüklendiği anda, çöp toplayıcıyı beklemeden geri verir. Bedeli: Android ekran kartı bağlamını geri alırsa
 * dünya yerinde yeniden yüklenemez; oyun sayfayı yeniler ve sürüşe kaldığı yerden döner (game/donus.js, main.js).
 */
/** Dizinin belleğini hemen bırakır: tampon boşalır, dizi 0 boyda kalır. Tamponu başka dizilerle paylaşan diziye dokunulmaz. */
export function drop(a) {
  const b = a?.buffer; if (!b?.byteLength || b.byteLength !== a.byteLength) return;
  if (b.transfer) b.transfer(0); else if (typeof structuredClone === 'function') structuredClone(b, { transfer: [b] });
}
const STATIC = 35044; // three StaticDrawUsage (işçi paketine three girmesin diye sayıyla)
function emptied() { const a = this.array; this.array = new a.constructor(0); drop(a); }
/**
 * Geometrinin öznitelikleri karta yüklenince ana bellekten silinir. Köşelerini sonradan okuyan (ışın, kutu hesabı) ya da değiştiren hiçbir şeye verilmez;
 * sınır kutuları bu yüzden burada, veri dururken hesaplanır. Sık değişen (DynamicDrawUsage) öznitelikler olduğu gibi kalır.
 */
export function once(g) {
  if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere();
  for (const a of [g.index, ...Object.values(g.attributes)]) if (a && !a.isInterleavedBufferAttribute && a.usage === STATIC) a.onUpload(emptied); return g;
}
/** Aynısı veri dokusu (DataTexture, DataArrayTexture) için. Boyu durur, verisi gider: sonradan yeniden yüklenmeyecek ve işlemciden okunmayacak dokular. */
export function onceTexture(t) { t.onUpdate = () => { const d = t.image.data; t.image.data = null; t.onUpdate = null; drop(d); }; return t; }

/**
 * Büyüyen sayı kutusu: dünya kurulurken köşeler burada birikir. Düz dizi olsa sayı başına 8 bayt tutar, her büyüyüşte eskisini çöpe atardı.
 * a: dizi (sonu boş olabilir), n: dolu sayı. add(k): k sayılık yer açar, ilkinin sırasını verir.
 */
export class Pile {
  constructor(T) { this.T = T; this.a = new T(64); this.n = 0; }
  add(k) {
    const o = this.n, need = o + k; if (need > this.a.length) { const was = this.a, a = this.a = new this.T(Math.max(need, was.length * (was.length < 4096 ? 4 : 2))); a.set(was); drop(was); }
    this.n = need; return o;
  }
  put(list) { const o = this.add(list.length); this.a.set(list, o); }
  /** Dolu kısım; dizinin kendisini gösterir. */
  get all() { return this.a.subarray(0, this.n); }
  /** Dolu kısmı tam boyunda bir dizi olarak verir, kutuyu boşaltır. */
  take() { const a = this.n === this.a.length ? this.a : this.a.slice(0, this.n); if (a !== this.a) drop(this.a); this.a = null; this.n = 0; return a; }
  free() { drop(this.a); this.a = null; this.n = 0; }
}
