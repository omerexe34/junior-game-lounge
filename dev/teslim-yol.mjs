/**
 * Simitçiyle teslimat kapıları arasındaki sürüş yolunu yol ağından ölçer (metre, satırdan sütuna) ve src/game/teslim-yol.js dosyasına yazar.
 * Çalıştır: node --import ./tools/node-assets.mjs dev/teslim-yol.mjs   (dünya değişince; tests/missions-ride.test.mjs eskimiş tabloyu yakalar)
 */
import { writeFileSync } from 'node:fs';
import { makeWorld } from '../tests/feel-world.mjs';
import { createNet } from '../src/game/guide-net.js';

/** Tepedeki simitçi ve kapılar. */
export const places = w => [w.places.simitci, ...w.deliveries];
/** Bütün çiftlerin yolu; ulaşılamıyorsa 0. */
export function routes({ ground, world }) {
  const net = createNet({ ground, world }), P = places(world), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); while (!net.build(1e6)); const M = P.map(() => P.map(() => 0));
  P.forEach((to, j) => {
    net.goal(to.x, to.y, to.z, null, false); while (!net.step(1e6));
    P.forEach((from, i) => {
      if (i === j) return; net.around(from.x, from.y, from.z, 34, true); if (!net.nNear) return; let v = net.near[0], d = flat(from, net.nodes[v]), n = 0;
      for (let h = net.hop(v); h >= 0 && n++ < 900; h = net.hop(v)) { d += flat(net.nodes[v], net.nodes[h]); v = h; } M[i][j] = Math.round(d + flat(net.nodes[v], to));
    });
  }); return M;
}
if (process.argv[1]?.endsWith('teslim-yol.mjs')) {
  const W = makeWorld(), M = routes(W), P = places(W.world), ids = P.map(d => d.id);
  writeFileSync('src/game/teslim-yol.js', `/** Teslimat noktaları arasındaki sürüş yolu (m), satırdan sütuna. dev/teslim-yol.mjs yol ağından ölçüp yazar; elle değiştirme. */\nexport const STOPS = ${JSON.stringify(ids).replaceAll('"', "'").replaceAll(',', ', ')};\nexport const WAYS = [\n${M.map(r => '  [' + r.join(', ') + '],').join('\n')}\n];\n`);
  P.forEach((d, i) => console.log(d.name.padEnd(18), M[i].map(v => String(v).padStart(5)).join('')));
}
