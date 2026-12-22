import { Batch } from './batch.js';
/**
 * Dağ geometrisi seyrektir ve zirveden bütünüyle görünür: 64 m yerine geniş parçalar çizim çağrısını azaltır.
 * range verilirse parça, kameraya o mesafeden uzakken gizlenir (kaya, direk, korkuluk gibi uzakta seçilmeyen ayrıntı).
 */
export class WideBatch extends Batch {
  constructor(cell = 144, range = 0) { super(); this.cell = cell; this.range = range; this.list = []; }
  _bin(mat, x, z, noShadow) {
    const k = mat + '|' + Math.floor((x + 8) / this.cell) + '|' + Math.floor((z + 4) / this.cell) + (noShadow ? '|n' : ''); let b = this.bins.get(k);
    if (!b) this.bins.set(k, b = { mat, noShadow, p: [], n: [], u: [], c: [], i: [] }); return b;
  }
  flush(scene, mats) { const root = super.flush(scene, mats); if (this.range) for (const m of root.children) { m.geometry.computeBoundingSphere(); this.list.push(m); } return root; }
  cull(p) { for (let i = 0; i < this.list.length; i++) { const m = this.list[i], s = m.geometry.boundingSphere, r = s.radius + this.range; m.visible = s.center.distanceToSquared(p) < r * r; } }
}
