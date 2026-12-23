/**
 * Durağan ağların ayrıntı kademeleri. Üçgenler, ait oldukları parçanın genişliğine göre kalından inceye dizilir;
 * uzaktaki ağda dizinin yalnız başı çizilir (drawRange): ekranda bir pikselin altında kalacak pervaz, tırabzan,
 * harpuşta kenarı hiç işlenmez. Köşe tamponu ortaktır, geçiş için yeni bellek ya da çizim çağrısı gerekmez.
 */
import { LOD } from './lod-tiles.js';
import { STEPS } from './lod-sort.js';
export { STEPS, pixelOf, triWidths, sortByWidth } from './lod-sort.js';

/** Gölge kamerası uzak kademeninkiyse userData.uzak = true (environment.js). */
function beforeShadow(r, o, cam, sc) { const L = o.userData.lod, g = o.geometry.drawRange, s = sc.userData.uzak ? L.farShadow : L.shadow, k = s < 0 ? -1 : Math.max(L.level, s); g.start = k < 0 ? 0 : L.ranges[k][0]; g.count = k < 0 ? 0 : L.ranges[k][1]; }
function afterShadow(r, o) { const L = o.userData.lod, g = o.geometry.drawRange; g.start = L.ranges[L.level][0]; g.count = L.ranges[L.level][1]; }

/** Ağları izler; update(kamera konumu) her karede ucuzca kademeyi seçer. Uzaklıklar LOD.k ile çarpılır (world.setDetail). */
export class LodSet {
  constructor() { this.list = []; }
  /**
   * ranges: kademe başına [başlangıç, adet]. steps: kademe başlangıç uzaklıkları. shadow / farShadow: gölge haritalarında kullanılacak
   * en ayrıntılı kademe (-1: gölge atmaz). range: bu uzaklıktan sonra ağ gizlenir.
   */
  add(mesh, ranges, { steps = STEPS, shadow = 0, farShadow = ranges.length - 1, range = Infinity } = {}) {
    const g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); mesh.updateMatrixWorld(true); const b = g.boundingBox.clone().applyMatrix4(mesh.matrixWorld), last = ranges.length - 1, L = { ranges, steps, shadow: Math.min(shadow, last), farShadow: Math.min(farShadow, last), range: range * range, level: 0, b };
    mesh.userData.lod = L; mesh.onBeforeShadow = beforeShadow; mesh.onAfterShadow = afterShadow; g.setDrawRange(ranges[0][0], ranges[0][1]); this.list.push(mesh); return mesh;
  }
  update(p) {
    const k2 = LOD.k * LOD.k; for (let i = 0; i < this.list.length; i++) {
      const m = this.list[i], L = m.userData.lod, b = L.b, dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d2 = (dx * dx + dy * dy + dz * dz) * k2;
      m.visible = d2 < L.range; if (!m.visible) continue; let k = L.level; const S = L.steps, up = S[k + 1]; // geri dönüşte %6 pay: sınırda gidip gelmesin
      if (up !== undefined && d2 >= up * up) { while (k + 1 < S.length && d2 >= S[k + 1] ** 2) k++; } else while (k > 0 && d2 < (S[k] * 0.94) ** 2) k--;
      if (k !== L.level) { L.level = k; const g = m.geometry.drawRange; g.start = L.ranges[k][0]; g.count = L.ranges[k][1]; }
    }
  }
}
/** Bütün ağları en ayrıntılı hâline getirir (kuşbakışı harita çizimi için). Dönen işlev eski kademelere döner. */
export function fullDetail(scene) {
  const back = []; LOD.full = true; scene.traverse(m => { const L = m.userData.lod; if (!L) return; const g = m.geometry.drawRange; back.push([m, m.visible, g.start, g.count]); m.visible = true; g.start = L.ranges[0][0]; g.count = L.ranges[0][1]; });
  return () => { LOD.full = false; for (const [m, v, s, n] of back) { m.visible = v; m.geometry.drawRange.start = s; m.geometry.drawRange.count = n; } };
}
