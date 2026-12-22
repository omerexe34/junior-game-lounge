import test from 'node:test'; import assert from 'node:assert/strict';
import { buildHeadless } from '../dev/town-headless.mjs'; import { createKit } from '../src/world/kit.js'; import { LINES } from '../src/world/town-plan.js';
import { createBus } from '../src/core/events.js'; import { createPhysics } from '../src/game/physics.js'; import { deriveStats, DEFAULT_LOADOUT, PRO_LOADOUT, byId } from '../src/data/catalog.js';
/** Oyunun kendi bisiklet fiziğiyle uçtan uca sürüş: iniş hatları ve bütün transferler. */
const { ground, town } = buildHeadless(createKit), IN = o => ({ steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, ...o });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sat = v => Math.max(-1, Math.min(1, v));
function rig(loadout) { const bus = createBus(), st = deriveStats(loadout), out = { crash: null }; bus.on('crash', d => { out.crash ||= d.reason; }); out.ph = createPhysics({ ground, bus, stats: () => st, geo: () => byId[loadout.bike].geo }); out.p = out.ph.player; return out; }

/** Ara noktaları izleyen, köşeye yavaş giren basit sürücü; bitirdiği süreyi ya da takıldığı yeri döndürür. */
function descend(line, loadout, cruise) {
  const r = rig(loadout), { ph, p } = r, P = line.pts; let i = 1; ph.place(P[0][0], ground.height(P[0][0], P[0][1], 52), P[0][1], Math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1]));
  for (let t = 0; t < 120; t += 1 / 60) {
    const dx = P[i][0] - p.pos.x, dz = P[i][1] - p.pos.z, d = Math.hypot(dx, dz); if (d < 1.8) { if (++i === P.length) return { t, y: p.pos.y }; continue; }
    const e = wrap(Math.atan2(dx, dz) - p.yaw), n = P[i + 1], turn = n ? Math.abs(wrap(Math.atan2(n[0] - P[i][0], n[1] - P[i][1]) - Math.atan2(dx, dz))) : 0, want = Math.abs(e) > 0.5 ? 3 : d < 8 ? (turn > 1 ? 2.8 : 4) : cruise;
    ph.step(1 / 60, IN({ steer: sat(e * 2.5), pedal: p.speed < want, brake: p.speed > want + 0.8 ? 0.9 : 0, press: true }));
    if (r.crash) return { fail: `${line.id}: ${r.crash} @${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}` };
  }
  return { fail: `${line.id}: takıldı @${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}` };
}
/** Kalkıştan 2.6 m geriden v hızla girer; hop istenirse dudakta zıplar. İlk iniş kutuda ve kazasız mı? */
function transfer(t, loadout, v, hop) {
  const r = rig(loadout), { ph, p } = r, s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw), x = t.from.x - s * 2.6, z = t.from.z - c * 2.6; ph.place(x, ground.height(x, z, t.from.y + 1.5), z, t.from.yaw, v);
  for (let q = 0; q < 210; q++) {
    const d = (p.pos.x - t.from.x) * s + (p.pos.z - t.from.z) * c; ph.step(1 / 60, IN({ pedal: p.speed < v, jump: hop && d < 0.1 })); if (r.crash) return r.crash;
    if (p.landInfo) { p.landInfo = null; if (d < 1.2) continue; const dx = p.pos.x - t.to.x, dz = p.pos.z - t.to.z, C = Math.cos(t.to.yaw), S = Math.sin(t.to.yaw); return Math.abs(dx * C - dz * S) < t.to.w / 2 + 0.3 && Math.abs(dx * S + dz * C) < t.to.d / 2 + 0.6 ? null : 'kutu dışı'; }
  }
  return 'inmedi';
}
test('dört hat iyi donanımla akıcı, başlangıç bisikletiyle sakin inilir', () => {
  for (const [lo, cruise, lines] of [[PRO_LOADOUT, 7, 'ABCD'], [DEFAULT_LOADOUT, 5, 'ABCD']]) for (const l of LINES) { if (!lines.includes(l.id)) continue; const r = descend(l, lo, cruise); assert.ok(!r.fail, r.fail); assert.ok(r.y < 3.3); }
});
test('her transfer oyun fiziğiyle temiz iner', () => {
  const bad = []; for (const t of town.transfers) for (const [name, lo] of t.difficulty < 4 ? [['başlangıç', DEFAULT_LOADOUT], ['pro', PRO_LOADOUT]] : [['pro', PRO_LOADOUT]]) for (const k of [1.03, 1.18]) { const a = transfer(t, lo, t.minSpeed * k, false), b = a && transfer(t, lo, t.minSpeed * k, true); if (a && b) bad.push(`${t.id} ${name} x${k}: düz ${a}, zıplayarak ${b}`); }
  assert.deepEqual(bad, []);
});
