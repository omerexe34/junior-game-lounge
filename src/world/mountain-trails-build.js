import { finishMesh, isRoad } from './mountain-mesh.js';
import { buildDeck, buildFace } from './mountain-wood.js';
import { LINES } from './mountain-lines.js';
import { PARK } from './mountain-park-plan.js';
import { arrows, gates, quarryDress, rims, rootTrees, roots, shores, stones, tape } from './mountain-rough.js';
/** Bütün hatların şeritleri, ahşap bölümleri, dudak yüzleri ve kökleri. */
export function buildTrails(ctx, W, field) {
  const { batch, ground } = ctx, terr = (x, z) => ground.terrainY(x, z);
  for (const m of field.meshes) for (const g of finishMesh(m, terr, field.trails, ctx.mats)) { for (const q of g.skins || [g]) batch.surface(q.positions, q.indices, q.uvs, q.mat, '#fff', q.colors, q.far, q.soft); ground.addSurface(g.solid, g.indices, g.phys, m.T.id); }
  const near = {}, trees = rootTrees(field.trails), detail = { batch: W.b, ground }, road = LINES.road, onRoad = (x, z) => { const q = road.index.nearest(x, z, near); return q && Math.abs(q.u) < 3.9; };
  for (const T of field.trails) {
    for (const p of T.parts) { if (p.deck && p.kind !== 'none') { p.deck.over = onRoad; buildDeck(W, T, p, terr); } if (p.kind === 'root') roots(detail, T, p, trees); if (p.kind === 'rock') stones(detail, T, p); }
    if (isRoad(T)) continue;
    for (const j of T.jumps) {
      const d = T.decks.find(q => q.s1 >= j.sL - 0.01 && q.s0 < j.sL), o = T.path.at(j.sL + 0.3), e = 1e-3;
      if (j.type === 'drop') { const h = j.lipY - j.y0; if (!d || (h < 1.6 && d.kind !== 'roof')) buildFace(W, T, j.sL - e, j.lipY, j.y0, 1, d ? 'plank' : j.face || 'log'); }
      if (j.type === 'gap' || j.type === 'road') {
        const bot = j.type === 'road' ? terr(o.x, o.z) - 0.1 : Math.min(j.lipY, j.yk) - j.floorY; buildFace(W, T, j.sL - e, j.lipY, bot, 1, d ? 'plank' : j.face || 'log');
        const q = T.path.at(j.sK - 0.3); buildFace(W, T, j.sK + e, j.yk, j.type === 'road' ? terr(q.x, q.z) - 0.1 : bot, -1, j.type === 'road' ? 'rock' : j.face || 'log');
      }
    }
  }
  const { cam, sarikiz, kaz } = LINES, all = field.trails;
  rims(W, cam, { skip: i => i % 2 === 1 }); rims(W, kaz, { plank: true, skip: i => i % 2 === 0 });
  tape(W, ground, sarikiz, all); arrows(W, ground, cam, '#1f6fb5'); arrows(W, ground, kaz, '#c8302a'); arrows(W, ground, sarikiz, '#1d1f21');
  gates(W, ground, PARK.kucuk, '#d8261c'); gates(W, ground, PARK.kucuk2, '#1f6fb5'); quarryDress(ctx, W, PARK.kucuk, PARK.kucuk2, all);
  tape(W, ground, PARK.kucuk, all, { from: 7, to: PARK.kucuk.length - 6, sides: [-1], colors: ['#f4f1e8', '#d8261c'] }); tape(W, ground, PARK.kucuk2, all, { from: 7, to: PARK.kucuk2.length - 6, sides: [1], colors: ['#f4f1e8', '#1f6fb5'] });
  shores(detail, cam, all, { tint: [0.95, 0.88, 0.78] }); shores(detail, sarikiz, all, { chance: 0.75, tint: [0.8, 0.8, 0.8] }); shores(detail, kaz, all, { tint: [1.05, 0.98, 0.84] });
}
