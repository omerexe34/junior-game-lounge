import { clamp, noise2, rng } from '../core/math.js';
import { finishMesh, isRoad } from './mountain-mesh.js';
import { buildDeck, buildFace } from './mountain-wood.js';
import { LINES } from './mountain-lines.js';
/** Bütün hatların şeritleri, ahşap bölümleri, dudak yüzleri ve kökleri. */
export function buildTrails(ctx, W, field) {
  const { batch, ground } = ctx, terr = (x, z) => ground.terrainY(x, z);
  for (const m of field.meshes) for (const g of finishMesh(m, terr, field.trails)) { batch.surface(g.positions, g.indices, g.uvs, g.mat, '#fff', g.colors, g.far, g.soft); ground.addSurface(g.positions, g.indices, g.phys, m.T.id); }
  const near = {}, road = LINES.road, onRoad = (x, z) => { const q = road.index.nearest(x, z, near); return q && Math.abs(q.u) < 3.9; };
  for (const T of field.trails) {
    for (const p of T.parts) { if (p.deck && p.kind !== 'none') { p.deck.over = onRoad; buildDeck(W, T, p, terr); } if (p.kind === 'root') roots(ctx, T, p); }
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
}
/** Patikayı kesen çam kökleri: alçak, iki yüzlü sırtlar; çizim ve çarpışma aynı ağ. */
function roots({ batch, ground }, T, p) {
  const R = rng(Math.floor(p.s0) + 77);
  for (let s = p.s0 + 0.6; s < p.s1 - 0.6; s += R.range(0.55, 1.5)) {
    const hw = T.half(s) + 0.25, sk = R.range(-0.9, 0.9), r = R.range(0.05, 0.11), P = [], I = [], U = [], n = 8, o = {};
    for (let i = 0; i <= n; i++) {
      const u = -hw + 2 * hw * i / n, sv = s + sk * (i / n - 0.5) + (noise2(i * 0.9 + s, 4) - 0.5) * 0.5, fade = Math.sin(Math.PI * clamp(i / n, 0.04, 0.96)) ** 0.4, w = r * (1.1 + noise2(i, s) * 0.7);
      for (const [ds, dy] of [[-w * 1.5, -0.04], [0, r * fade], [w * 1.5, -0.04]]) { T.path.at(sv + ds, o); const y = T.surf(sv + ds, u); P.push(o.x + o.tz * u, y + dy, o.z - o.tx * u); U.push(u, ds * 3 + s); }
      if (i) { const a = (i - 1) * 3, b = i * 3; for (let k = 0; k < 2; k++) I.push(a + k, a + k + 1, b + k + 1, a + k, b + k + 1, b + k); }
    }
    batch.surface(P, I, U, 'bark', '#c9ab8c'); ground.addSurface(P, I, 'wood');
  }
}
