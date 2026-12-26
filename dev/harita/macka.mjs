// Maçka'nın atlayışları gerçek fizikle: node --import ./tools/node-assets.mjs dev/harita/macka.mjs [uc|in]
// uc: her rampadan 7..12 m/s ile yardımsız uçar, nereye (merdivenin başından m) ve ne sertlikte iner. in: üç düzeyde sürücü sokaktan meydana iner; transferler, zincir, süre.
import { makeWorld, rider, DEFAULT_LOADOUT, PRO_LOADOUT } from '../../tests/feel-world.mjs';
import { createGame, follower, novice, DT } from '../../tests/feel-bots.mjs';
import { AXIS, FOOT_Z } from '../../src/world/macka-plan.js';
import { MACKA_TRANSFERS } from '../../src/world/macka-data.js';
const what = process.argv[2] || 'uc', W = makeWorld();
if (what === 'uc') for (const t of MACKA_TRANSFERS) for (const [name, lo] of [['başlangıç', DEFAULT_LOADOUT], ['usta', PRO_LOADOUT]]) {
  const out = []; for (const v of [6, 7, 8, 9, 10, 11, 12]) {
    const r = rider(W.ground, lo), z = t.at[1] - t.kicker.d - 0.9; r.ph.place(t.at[0], W.ground.height(t.at[0], z, t.y + 1) + 0.02, z, 0, v); let up = false, hit = null;
    r.run(4, (p, s) => { if (p.airborne && p.pos.z > t.at[1]) up = true; const e = r.ev.find(e => e.k === 'land' && e.airTime > 0.3); if (up && e) hit = e; return !(hit || r.crash()) || s < 0.1; });
    const c = r.crash(), e = hit || c; out.push(`${v}:${e?.pos ? (e.pos.z - t.at[1]).toFixed(1) : '?'}${c ? 'KAZA' : ''}${hit?.impact ? '/' + (+hit.impact).toFixed(1) : ''}`);
  } console.log(t.id.padEnd(8), name.padEnd(9), out.join('  '));
}
if (what === 'in') for (const [name, level, lo] of [['acemi', 'kolay', DEFAULT_LOADOUT], ['orta', 'orta', DEFAULT_LOADOUT], ['usta', 'kolay', PRO_LOADOUT], ['usta', 'usta', PRO_LOADOUT]]) for (const dx of [0, -3.1, 3]) {
  const rows = []; for (let k = 0; k < (name === 'acemi' ? 4 : 1); k++) {
    const g = createGame(W, { level, lo }), P = g.P, f = follower([[AXIS + dx, 59], [AXIS + dx, FOOT_Z + 6]], 6), bot = name === 'acemi' ? novice(g, f, { seed: 40 + k * 17 }) : null; g.ph.place(AXIS + dx, 17.9, 57, 0, 6); let t = 0, top = 0;
    for (; t < 40 && P.pos.z < FOOT_Z - 4; t += DT) { g.frame(bot ? bot() : { pedal: true, moveY: 1, steer: Math.max(-1, Math.min(1, (AXIS + dx - P.pos.x) * 0.5 - Math.sin(P.yaw) * 2.5)) }); top = Math.max(top, Math.abs(P.speed)); }
    rows.push(`${t.toFixed(1)}s v${top.toFixed(1)} [${g.log.filter(e => e.k === 'transfer').map(e => (e.id || '').replace('macka', '')).join(' ')}] zincir ${Math.max(0, ...g.log.filter(e => e.k === 'chain' && e.phase === 'link').map(e => e.n))} kaza ${g.log.filter(e => e.k === 'crash').length}`);
  } console.log(name, level, 'x' + dx, rows.join(' | '));
}
