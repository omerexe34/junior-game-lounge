// Tam dünya ve bezleri. Bezler dünyanın pişirme kaydından okunur (world/pismis.js keep): paketlere giren liste budur. Kayıt, pismis.js yüklenmeden açılmalıdır, bu yüzden ayrı dosyadadır.
const kayit = globalThis.__pisir = {}, { W } = await import('../dev/harita/macka.mjs'); delete globalThis.__pisir;
export const ground = W.ground, world = { ...W.world, bezler: ['veri-kasaba', 'veri-dag', 'veri-macka'].flatMap(k => kayit[k].bezler) };
