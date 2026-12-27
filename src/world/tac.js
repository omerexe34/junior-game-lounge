/**
 * Ağaçların tacı kaba dilimlerle: [alt, üst, yarıçap] (ölçek 1, gövde ekseninden). Taç çarpışmaz ama gözün önünü keser: oturanın kamerası içine girmez, izlenen sürücü arkasında kalmaz (game/gorus.js).
 * Sayılar yaprak üçgenlerinden ölçülür (iki çeşidin büyüğü, yaprakların % 96'sı); kit-plants.js'te bir ağacın biçimi değişir ya da yenisi eklenirse tests/oturma.test.mjs söyler.
 */
export const TAC = {
  olive: [[1.2, 2.6, 1.9], [2.6, 3.9, 1.6]], pine: [[3.4, 6.5, 2.4], [6.5, 8.2, 1.4]], cypress: [[0.2, 5, 0.9], [5, 8, 0.6]], plane: [[2.4, 6, 4], [6, 8.2, 3.2]], fig: [[0.9, 2.8, 1.7], [2.8, 3.6, 1.1]],
  guz: [[4.5, 7, 2.3], [7, 11, 3.1]], dokuk: [[5.3, 8, 2.4], [8, 11.3, 2.8]], ulu: [[4.9, 9, 3.8], [9, 13.2, 5]], kubbe: [[3.6, 7, 4], [7, 9.1, 3.1]], mazi: [[0, 3.8, 1.5], [3.8, 6.2, 1.1]], manolya: [[0, 4, 2.9], [4, 6.4, 1.9]],
  lemon: [[1.1, 2.9, 1.1]], palm: [[3, 5.9, 2.2]],
};
/** Begonvilin sütunları: duvara tırmanan w x h alan altta dar, yukarıda geniştir. Dönen: [yana, alt, üst]. */
export function vineColumns(w, h) { const n = Math.max(1, Math.round(w / 0.6)), L = []; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.6, t = Math.max(0, (2 * Math.max(0, Math.abs(u) - 0.45) / w - 0.22) / 0.78 / 1.5); L.push([u, Math.max(0, 0.25 + t * (h - 0.3) - 0.45), h + 0.35]); } return L; }
export const VINE_R = 0.42, VINE_Z = 0.14;
