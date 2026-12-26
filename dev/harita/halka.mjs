// Merdivenden merdivene zincir ne kadar uzuyor? node --import ./tools/node-assets.mjs dev/harita/halka.mjs <usta|tek|acemi> [düzey] [tohum sayısı]
// usta: iyi sürücü hatları frensiz iner. tek: her transfer kendi başına (önce üst merdiven) halka sayılıyor mu. acemi: Oyna'dan başlayan yeni oyuncunun ilk inişleri.
import { makeWorld } from '../../tests/feel-world.mjs';
import { createLab, CHAINS } from '../../tests/feel-lab.mjs';
import { createGame, follower, novice, DT } from '../../tests/feel-bots.mjs';
import { TRANSFERS } from '../../src/world/town-data.js';
const [what = 'usta', level = 'kolay', n = 6] = process.argv.slice(2), W = makeWorld(), lab = createLab(W);
if (what === 'usta') for (const k in CHAINS) { const r = lab.master(CHAINS[k], level); console.log(k.padEnd(12), `halka ${r.links.length} en uzun ${Math.max(0, ...r.runs)} | transfer ${r.done}/${CHAINS[k].length} ${r.crash} | ${r.links.map((l, i) => `${l.stair}:${i ? (l.t - r.links[i - 1].t).toFixed(1) : ''}`).join(' ')}`); }
if (what === 'tek') { let yes = 0; const no = []; for (const { id } of TRANSFERS) { const r = lab.master([id], level); if (r.links.length) yes++; else no.push(id + (r.crash ? '!' : '')); } console.log('halka', yes, '/', TRANSFERS.length, '| değil:', no.join(' ')); }
if (what === 'acemi') for (const r of W.world.races.slice(0, 3)) { const best = [], T = r.points.map(p => [p.x, p.z]); for (let k = 0; k < +n; k++) { const g = createGame(W, { level, guide: false }); g.lift(r.id); const f = follower(T, 6), drive = novice(g, f, { seed: 500 + k * 17 }); let t = 0; for (; t < 150 && !g.card; t += DT) g.frame(drive()); best.push(g.store.data.stats.stairRun || 0); } console.log(r.name.padEnd(16), level, best.sort((a, b) => a - b).join(' ')); }
