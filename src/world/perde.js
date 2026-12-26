/**
 * Perde: ağaçlı bir vadinin içindeki göze görünmeyen uzak şeyler hiç çizilmez. İki tür örtü vardır; ikisi de saf hesap, bellek istemez:
 *   sıra: vadinin iki yanındaki sık yeşil. x0 ile x1 çizgisinde, zeminin `boy` metre üstüne kadar arkası görünmez; ağız: yan yolların girdiği, arası açık yerler.
 *   dudak: merdivenin üst kenarı ve sokağın duvarı [z, y]: aşağıdan bakanın önünü zeminin kendisi keser.
 * Kutunun gözden en yüksek görünen köşesi örtünün altında kalıyorsa kutu gizlidir. Karolar (lod-tiles.js) ve eşya sürüleri (swarm.js) sorar.
 */
export const PERDE = { p: null, acik: false }; // p: macka.js perde(); acik: o anda göz vadinin içindedir

/** Göz yer değiştirince: perde yalnız vadinin içinden bakana iner. */
export function perdeden(x, y, z) { const p = PERDE.p; return PERDE.acik = !!p && x > p.ic[0] && x < p.ic[1] && z > p.z0 && z < p.z1 && y < p.yer(z) + 9; }

/** [x0..x1, z0..z1] tabanlı, tepesi y olan kutu (ex, ey, ez) gözünden örtülü mü? pay: gözün ve listenin oynama payı (m). */
export function ortulu(ex, ey, ez, x0, x1, y, z0, z1, pay = 0) {
  const p = PERDE.p, w = x1 < p.x0 ? p.x0 : x0 > p.x1 ? p.x1 : 0;
  if (w) {
    const a = (ex - w) / (ex - (w === p.x0 ? x1 : x0)), b = (ex - w) / (ex - (w === p.x0 ? x0 : x1)); // a: yakın yüz, b: uzak yüz
    const za = Math.min(ez + (z0 - ez) * a, ez + (z0 - ez) * b), zb = Math.max(ez + (z1 - ez) * a, ez + (z1 - ez) * b), h = ey + (y - ey) * (y > ey ? a : b) + pay;
    if (za > p.sira[0] && zb < p.sira[1] && h < p.yer(zb) + p.boy && !(w === p.x0 && p.agiz.some(g => za < g[1] && zb > g[0] && h > p.yer(zb)))) return true;
  }
  for (let i = 0; i < p.dudak.length; i++) {
    const [q, t] = p.dudak[i]; if (z1 > q - 1 || ez < q + 1) continue; const a = (ez - q) / (ez - z1), b = (ez - q) / (ez - z0), h = ey + (y - ey) * (y > ey ? a : b) + pay; if (h > t) continue;
    const xa = Math.min(ex + (x0 - ex) * a, ex + (x0 - ex) * b), xb = Math.max(ex + (x1 - ex) * a, ex + (x1 - ex) * b); if (xa > p.dx[0] && xb < p.dx[1]) return true;
  }
  return false;
}
