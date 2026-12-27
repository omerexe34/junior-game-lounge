/**
 * Zıplayışın boyu ve havada kalma süresi: bütün bisikletler, üç düzey, kısa ve uzun basış, düz yolda.
 * node --import ./tools/node-assets.mjs dev/zipla-olcum.mjs [--v 6] [--beceri 5] [--kisa]
 * boy: tekerlerin yerden en çok yükselişi (m), süre: iki tekerin de yerden kesik kaldığı süre (sn), g: ikisinden bulunan yer çekimi (8·boy/süre²; oyunda 12 olmalı: daha azı süzülmedir)
 */
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { createPhysics, RULES } from '../src/game/physics.js';
import { deriveStats, DEFAULT_LOADOUT, ITEMS, byId } from '../src/data/catalog.js';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : +a[i + 1]; }, V = opt('v', 6), S = opt('beceri', 0), dt = 1 / 60;
const N = 201, ground = new Ground(); ground.setHeightmap({ x0: -200, z0: -200, cell: 2, nx: N, nz: N, data: new Float32Array(N * N).fill(10) }, () => 'asphalt');
const IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };
export function hop(bike, level, hold) {
  const lo = { ...DEFAULT_LOADOUT, bike }, ph = createPhysics({ ground, bus: createBus(), stats: () => deriveStats(lo), geo: () => byId[bike].geo }), P = ph.player, wb = byId[bike].geo.wheelbase / 2; Object.assign(P.rules, RULES[level], { pop: level === 'kolay' }); P.rules.skill = { hop: S };
  ph.place(0, 10, -100, 0, V); for (let t = 0; t < 0.5; t += dt) ph.step(dt, IN); let top = 0, off = -1, air = 0, first = -1, comp = 0, best = -1;
  for (let t = 0; t < 2.6; t += dt) { const jump = t < hold; ph.step(dt, { ...IN, jump, hold: jump }); const lo = P.pos.y - Math.abs(Math.sin(P.pitch)) * wb - 10; top = Math.max(top, P.pos.y - 10); comp = Math.max(comp, P.crouch); if (first < 0 && P.pos.y > 10.03) first = t; if (off < 0 && P.airborne) off = t; if (off >= 0 && P.airborne) air = t - off; else if (off >= 0) break; best = Math.max(best, lo); }
  return { top, air: air + 0.06, first, g: 8 * top / (air + 0.06) ** 2 };
}
const f = r => `${r.top.toFixed(2)} m ${r.air.toFixed(2)} sn`;
console.log('bisiklet'.padEnd(10), 'kolay kısa'.padEnd(16), 'kolay uzun'.padEnd(16), 'g'.padEnd(5), 'normal kısa'.padEnd(16), 'normal uzun'.padEnd(16), 'pro kısa'.padEnd(16), 'pro uzun');
for (const b of ITEMS.filter(i => i.slot === 'bike')) { const k = hop(b.id, 'kolay', 0.05), u = hop(b.id, 'kolay', 1), n = hop(b.id, 'normal', 0.05), m = hop(b.id, 'normal', 0.6), p = hop(b.id, 'pro', 0.05), q = hop(b.id, 'pro', 0.6); console.log(b.id.padEnd(10), ...[k, u].map(r => f(r).padEnd(16)), u.g.toFixed(1).padEnd(5), ...[n, m, p, q].map(r => f(r).padEnd(16))); }
