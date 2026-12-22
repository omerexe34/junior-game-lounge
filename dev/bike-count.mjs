// Parça parça üçgen dökümü: node dev/bike-count.mjs [bisiklet]
import { byId, ITEMS } from '../src/data/catalog.js';
import { Mesher } from '../src/models/bike-mesh.js';
import { makeSpec } from '../src/models/bike-spec.js';
import { buildFrame, frameSweeps } from '../src/models/bike-frame.js';
import * as P from '../src/models/bike-parts.js';
import { createBike } from '../src/models/bike.js';
const C = new Proxy({}, { get: (_, k) => (k === 'tubeChrome' ? false : k.endsWith('Surf') ? 'alu' : '#888888') });
for (const id of process.argv[2] ? [process.argv[2]] : ITEMS.filter(i => i.slot === 'bike').map(i => i.id)) {
  const o = makeSpec(byId[id]), S = frameSweeps(o), kit = { tire: byId.ti_dh, rim: byId.ri_siyah, brake: byId.br_pro }, r = {}, run = (n, f) => { const b = new Mesher(); f(b); r[n] = b.tris(); };
  run('kadro', b => buildFrame(b, o, C, S)); run('çatal+kokpit', b => P.buildFork(b, o, C)); run('kollar', b => P.buildLevers(b, o, C, kit.brake)); run('ön teker', b => P.buildWheel(b, o, C, kit, true)); run('arka teker', b => P.buildWheel(b, o, C, kit, false)); run('aktarma', b => P.buildDrive(b, o, C)); run('kaliper', b => { P.buildCaliper(b, o, C, kit.brake, true); P.buildCaliper(b, o, C, kit.brake, false); });
  for (const lod of [0, 1]) { const b = createBike({ bike: id, tires: 'ti_dh', brakes: 'br_pro' }, { lod }); let t = 0, d = 0; b.group.traverse(m => { if (m.isMesh) { d++; t += m.geometry.index.count / 3 * (m.isInstancedMesh ? m.count : 1); if (lod === 0 && m.isInstancedMesh) r.zincir = t; } }); r['lod' + lod] = t + ' / ' + d + ' çağrı'; b.dispose(); }
  console.log(id, JSON.stringify(r));
}
