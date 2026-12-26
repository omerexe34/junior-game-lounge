// Maçka'nın atlayışları gerçek fizikle: node --import ./tools/node-assets.mjs dev/harita/macka.mjs [uc|in]
// uc: çıplak kenardan 6..12 m/s ile kendi zıplayışıyla uçar (usta kuralları, yardımsız), nereye (merdivenin başından m) ve ne sertlikte iner.
// in: üç düzeyde sürücü sokaktan meydana iner; transferler, dudaktaki hızlar, zincir, süre. Z=1: zıpla düğmesine dudakta kendisi basar.
import { makeWorld, rider, DEFAULT_LOADOUT, PRO_LOADOUT } from '../../tests/feel-world.mjs';
import { createGame, follower, novice, DT } from '../../tests/feel-bots.mjs';
import { AXIS, FOOT_Z, MACKA_STAIRS } from '../../src/world/macka-plan.js';
import { MACKA_TRANSFERS } from '../../src/world/macka-data.js';
const what = process.argv[2] || 'uc', W = makeWorld(), KEN = MACKA_STAIRS.map(s => s.z);
/** Dudaktan 0.5 sn önce basılı tutulur, kenarda bırakılır. */
export const zipla = (z, v) => KEN.some(k => z > k - v * 0.52 && z < k - Math.max(0.25, v * 0.035));
if (what === 'uc') for (const t of MACKA_TRANSFERS) for (const [name, lo] of [['başlangıç', DEFAULT_LOADOUT], ['usta', PRO_LOADOUT]]) {
  const out = []; for (const v of [6, 7, 8, 9, 10, 11, 12]) {
    const r = rider(W.ground, lo), z = t.at[1] - v * 0.6; r.ph.place(t.at[0], W.ground.height(t.at[0], z, t.y + 1) + 0.02, z, 0, v); let hit = null;
    r.run(4, (p, s) => { hit ||= r.ev.find(e => e.k === 'land' && e.airTime > 0.3); return !(hit || r.crash()) || s < 0.1 ? { jump: zipla(p.pos.z, v) } : false; });
    const c = r.crash(), e = hit || c; out.push(`${v}:${e?.pos ? (e.pos.z - t.at[1]).toFixed(1) : '?'}${c ? 'KAZA' : ''}${hit?.impact ? '/' + (+hit.impact).toFixed(1) : ''}`);
  } console.log(t.id.padEnd(8), name.padEnd(9), out.join('  '));
}
if (what === 'in') for (const [name, level, lo] of [['acemi', 'kolay', DEFAULT_LOADOUT], ['kolay', 'kolay', DEFAULT_LOADOUT], ['normal', 'normal', DEFAULT_LOADOUT], ['usta', 'pro', DEFAULT_LOADOUT], ['usta+', 'pro', PRO_LOADOUT]]) for (const dx of [0, -3.1, 3]) {
  const rows = []; for (let k = 0; k < (name === 'acemi' ? 4 : 1); k++) {
    const g = createGame(W, { level, lo }), P = g.P, f = follower([[AXIS + dx * 0.4, 49], [AXIS + dx * 0.4, 62], [AXIS + dx, 76], [AXIS + dx, FOOT_Z + 6]], 6), bot = name === 'acemi' ? novice(g, f, { seed: 40 + k * 17 }) : null; g.ph.place(AXIS + dx * 0.4, 18.3, 47, 0, 6); let t = 0; const top = [0, 0, 0];
    for (; t < 40 && P.pos.z < FOOT_Z - 4; t += DT) { KEN.forEach((k, i) => { if (!top[i] && P.pos.z > k - 0.8) top[i] = P.speed; }); g.frame(bot ? bot() : { pedal: true, moveY: 1, jump: !!process.env.Z && zipla(P.pos.z, P.speed), steer: Math.max(-1, Math.min(1, (AXIS + dx * (P.pos.z < 63 ? 0.4 : 1) - P.pos.x) * 0.5 - Math.sin(P.yaw) * 2.5)) }); }
    const J = g.log.filter(e => e.k === 'land' && e.airTime > 0.3).map(e => `${Math.round(e.pos.z)}/${(+e.impact).toFixed(0)}`).join(' ');
    rows.push(`${t.toFixed(1)}s v${top.map(v => v.toFixed(1)).join(',')} [${g.log.filter(e => e.k === 'transfer').map(e => (e.id || '').replace('macka', '')).join(' ')}] ${J} z${Math.max(0, ...g.log.filter(e => e.k === 'chain' && e.phase === 'link').map(e => e.n))} kaza ${g.log.filter(e => e.k === 'crash').map(e => Math.round(e.pos?.z ?? P.pos.z))}`);
  } console.log(name, 'x' + dx, rows.join(' | '));
}
