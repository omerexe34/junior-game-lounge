import { fieldPlan, mountainField } from './mountain-field.js';
import { WideBatch } from './mountain-batch.js';
import { Wood } from './mountain-wood.js';
import { buildTrails } from './mountain-trails-build.js';
import { buildSummit, SUMMIT_KEEP } from './mountain-summit.js';
import { buildPark, PARK_KEEP } from './mountain-park.js';
import { buildCrowd } from './mountain-crowd.js';
import { buildOlives, OLIVE_KEEP } from './mountain-olives.js';
import { mountainData } from './mountain-data.js';
import { createNature } from './nature.js';
import { LAWN } from './contact-bake.js';
import { keep } from './pismis.js';
import { bolge, pankartlar } from './reklam-plan.js';
import { LINES } from './mountain-lines.js';
import { PARK } from './mountain-park-plan.js';
import { hattaBos } from './mountain-crowd.js';
/** Dağ, taş ocağı bike park ve zeytinlik. Sözleşme: docs/MIMARI.md "Dünya modülleri". */
export const plan = () => fieldPlan();
/** hot: pişmiş dünya (pismis.js); verilirse geometri, çarpışma ve oyun verisi hazırdır, yalnız çizim nesneleri kurulur. */
export function build(shared, hot = null) {
  const batch = new WideBatch({ low: 160, mid: 128 }[shared.quality?.level]), detail = new WideBatch(80, { low: 110, mid: 140 }[shared.quality?.level] || 170), ctx = { ...shared, batch }, { ground } = ctx, f = mountainField(), W = new Wood({ batch: detail, ground: shared.ground }), terr = (x, z) => ground.terrainY(x, z);
  let seyirci = [], pankart = { bezler: [], yerler: [] }; if (!hot) {
  buildTrails(ctx, W, f);
  for (const c of f.cliffs) { // teras duvarları ve ocak basamakları
    const q = c.kind === 'quarry', o = { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, w: c.x1 - c.x0, d: c.z1 - c.z0, y0: c.lo - 1, y1: c.hi + 0.04 }; batch.box({ ...o, mat: q ? 'rock' : 'stoneWall', top: q ? 'rock' : 'grass', color: q ? '#ffeab8' : '#fff', topColor: q ? '#ffe6b0' : '#ffffff' }); ground.addBox({ ...o, mat: 'stone', tag: q ? null : LAWN }); // üstündeki çim: lite-grass.js
  }
  buildSummit(ctx, W, terr); buildPark(ctx, W, terr); buildOlives(ctx, W, terr); seyirci = buildCrowd(ctx, f.trails);
  pankart = pankartlar({ ground, sec: bolge('dag'), hatlar: { ...LINES, ...PARK }, uygun: (x, z) => hattaBos(f.trails, ground, x, z) && !seyirci.some(p => Math.hypot(p.x - x, p.z - z) < 1.2) });
  }
  const nature = createNature({ ...ctx, batch: detail, keep: [...SUMMIT_KEEP, ...PARK_KEEP, ...OLIVE_KEEP, ...pankart.yerler.map(p => ({ x: p.x, z: p.z, r: p.L / 2 + 1.5 }))], hot });
  const roots = typeof document === 'undefined' ? [] : [[batch, 'statik-dag'], [detail, 'ayrinti-dag']].map(([b, name]) => b.flush(ctx.scene, ctx.mats, ctx.quality, name, hot));
  return { ...(hot?.['veri-dag'] || keep('veri-dag', { ...mountainData(ground), seyirci, bezler: pankart.bezler })), nature, ready: Promise.all(roots.map(r => r.ready)), update(dt, view) { nature.update(dt, view); if (view?.camera) { batch.lod.update(view.camera.position); detail.lod.update(view.camera.position); } } };
}
