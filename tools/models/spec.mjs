// Bisiklet eklem noktalarını (bike-spec.js + katalog) Python'un okuyacağı JSON'a döker: node tools/models/spec.mjs [çıktı]
import { writeFileSync, mkdirSync } from 'node:fs'; import { dirname } from 'node:path';
import { ITEMS } from '../../src/data/catalog.js';
const { makeSpec, makeLinkState, solveLink } = await import('../../src/models/bike-spec.js');
const out = process.argv[2] || '.preview/models/spec.json', J = {}, items = new Map(ITEMS.filter(i => i.slot === 'bike').map(i => [i.id, i]));
for (const it of items.values()) {
  const o = makeSpec(it), j = J[it.id] = JSON.parse(JSON.stringify(o)); delete j.link; if (it.colors) j.colors = it.colors;
  if (o.fs) j.sweep = [0, 0.25, 0.5, 0.75, 1].map(c => { const r = solveLink(o, c, makeLinkState()); if (!r.ok) console.log('UYARI: bağlantı çözülmedi', it.id, c); return JSON.parse(JSON.stringify(r)); });
  if (o.fs) console.log(it.id.padEnd(8), 'amortisör', (j.sweep[0].len * 1e3).toFixed(0), '->', (j.sweep[4].len * 1e3).toFixed(0), 'mm, dingil', ((j.sweep[4].axle[0] - o.axleR[0]) * 1e3).toFixed(0), 'mm yukarı');
}
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(J, null, 1)); console.log(out, Object.keys(J).join(' '));
