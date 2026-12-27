/**
 * Bellek. Telefonda sayfa 600 MB tutuyordu; dörtte biri, ekran kartına çoktan yüklenmiş verinin ana bellekte kalan kopyasıydı.
 * Buradaki işlevler böyle veriyi yüklendiği anda, çöp toplayıcıyı beklemeden geri verir. Bedeli: Android ekran kartı bağlamını geri alırsa
 * dünya yerinde yeniden yüklenemez; oyun sayfayı yeniler ve sürüşe kaldığı yerden döner (game/donus.js).
 */
/** Dizinin belleğini hemen bırakır: tampon boşalır, dizi 0 boyda kalır. Tamponu başka dizilerle paylaşan diziye dokunulmaz. */
export function drop(a) {
  const b = a?.buffer; if (!b?.byteLength || b.byteLength !== a.byteLength) return;
  if (b.transfer) b.transfer(0); else globalThis.structuredClone?.(b, { transfer: [b] }); // eski Chrome'da ikisi de yoktur: bellek çöp toplayıcıyı bekler
}
const STATIC = 35044; // three StaticDrawUsage (işçi paketine three girmesin diye sayıyla)
/** Verisi bırakılmış nesne yeniden yüklenmek istenirse three hata verir ya da siyah doku yükler, oyun durur: istek yutulur, geliştirici uyarılır. */
const spent = o => Object.defineProperty(o, 'needsUpdate', { configurable: true, set(v) { if (v) console.warn('[bellek] yüklenip bırakılan veri yeniden istendi:', o.name || o.type || 'köşe'); } });
/** Karta yüklenip bir daha değişmeyen geometri: three her karede, her görünen ağın bütün özniteliklerini "değişti mi" diye tek tek dolaşır (for in). Adları saymaya kapatmak o dolaşmayı bitirir, adıyla okuyan (çizim) yine bulur. Silinirken three'den önce geri açılır ki kart belleği bırakılsın. */
function quiet(g, on = true) { const A = g.attributes; for (const k of Object.getOwnPropertyNames(A)) Object.defineProperty(A, k, { enumerable: !on, configurable: true, writable: true, value: A[k] }); }
function emptied() { const a = this.array; this.array = new a.constructor(0); drop(a); spent(this); }
/**
 * Geometrinin öznitelikleri karta yüklenince ana bellekten silinir. Köşelerini sonradan okuyan ya da değiştiren hiçbir şeye verilmez; çizimin
 * istediği sınır küresi bu yüzden burada, veri dururken hesaplanır (three onu elenmeyen ağda da, çizim sırası için ister). Sık değişen (DynamicDrawUsage) öznitelikler olduğu gibi kalır.
 */
export function once(g) {
  if (!g.boundingSphere) g.computeBoundingSphere();
  const all = Object.values(g.attributes), still = a => !a.isInterleavedBufferAttribute && a.usage === STATIC; let left = all.length; if (g.userData.quiet) return g;
  if (left && g.addEventListener && all.every(still)) { g.userData.quiet = true; const done = function () { emptied.call(this); if (!--left) queueMicrotask(() => quiet(g)); }; g.addEventListener('dispose', () => quiet(g, false)); for (const a of all) a.onUpload(done); if (g.index && still(g.index)) g.index.onUpload(emptied); return g; }
  for (const a of [g.index, ...all]) if (a && still(a)) a.onUpload(emptied); return g;
}
/** Aynısı doku için: veri dizisi, çözülmüş resim (ImageBitmap) ya da tuval, yüklenince bırakılır; yalnız ölçüsü kalır. İşlemciden okunan ya da yeniden boyanan dokuya verilmez. */
export function onceTexture(t) {
  t.onUpdate = () => {
    const i = t.image; t.onUpdate = null; t.image = { data: null, width: i.width, height: i.height, depth: i.depth }; spent(t);
    if (i.data) drop(i.data); else if (i.close) i.close(); else if (i.getContext) i.width = i.height = 0;
  }; return t;
}
/** Köklerin altındaki bütün durağan ağlar. */
export const onceAll = roots => { for (const r of roots) r.traverse(o => { if (o.geometry) once(o.geometry); }); };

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
