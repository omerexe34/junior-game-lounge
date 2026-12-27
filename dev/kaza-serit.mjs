/**
 * Düşüşün film şeridi: gerçek fizik, gerçek beden; bisikletin çarptığı andan doğruluncaya dek. Tarayıcı istemez.
 * node --import ./tools/node-assets.mjs dev/kaza-serit.mjs <sert|burun|yan|duvar|basamak> [--v 9] [--n 12] [--sure 2.4] [--duzey normal] [--out x.png]
 */
import { Scene, Vector3 } from 'three'; import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { createPhysics, RULES } from '../src/game/physics.js'; import { createAvatar } from '../src/game/avatar.js';
import { deriveStats, PRO_LOADOUT, byId } from '../src/data/catalog.js'; import { Kare, bikeMesh, floorMesh, riderMesh } from './serit-ciz.mjs';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; }, id = a[0] || 'sert', V = +opt('v', 9), N = +opt('n', 12), SEC = +opt('sure', 2.4), out = opt('out', ''), dt = 1 / 120;
const ground = new Ground(), M = 201; ground.setHeightmap({ x0: -200, z0: -200, cell: 2, nx: M, nz: M, data: new Float32Array(M * M).fill(10) }, () => 'asphalt');
if (id === 'duvar') ground.addBox({ x: 0, z: 4, w: 12, d: 0.6, y0: 9, y1: 13 }); if (id === 'basamak') ground.addProfile({ x: 0, z: 9, w: 6, d: 16, y0: 2, ys: Array.from({ length: 65 }, (_, i) => 10 + 0.16 * Math.floor((64 - i) / 64 * 26)) });
const bus = createBus(), lo = { ...PRO_LOADOUT, bike: opt('bike', 'firtina'), helmet: 'he_yarim_kor' }, ph = createPhysics({ ground, bus, stats: () => deriveStats(lo), geo: () => byId[lo.bike].geo }), P = ph.player; Object.assign(P.rules, RULES[opt('duzey', 'normal')], { pop: true });
const A = createAvatar({ scene: new Scene(), ground, quality: { level: 'low' }, player: P, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {} }, isDemo: () => false }), IN = { pedal: false, brake: 0, steer: 0, pitch: 0, jump: false, trick: null };
let why = ''; bus.on('crash', e => { why = e.reason; A.startCrash(ph.matrix); }); const y0 = id === 'basamak' ? 14 : 10; ph.place(0, y0, id === 'basamak' ? 2 : -3, 0, V); let t = 0, t0 = 0, shot = 0;
for (let i = 0; i < 6; i++) { ph.step(dt, IN); A.pose(dt); } const drop = () => { if (id === 'sert') { P.vel.y = -9; ph.crash('sert', 9); } else if (id === 'burun') { P.pos.y += 0.25; P.pitch = -0.9; P.vel.y = -3; ph.crash('burun', 6); } else if (id === 'yan') { P.lean = 0.6; ph.crash('yan', 5); } else if (id === 'basamak') { P.pos.y += 0.3; P.vel.y = -4; ph.crash('basamak', 7); } }; // duvar kendisi çarpar
const w = +opt('w', 200), h = +opt('h', 170), rows = 2, F = new Kare(w * N, h * rows), views = [[5.2, 1, 0.6], [3.2, 1.6, 4.6]].map(q => new Vector3(...q)), at = new Vector3(), low = []; let top = -9, hitAt = 0, rebound = 0, dip = 9, end = null, still = 0, stand = 0;
for (; t < 6 && shot < N; t += dt) {
  if (t > 0.15 && P.mode === 'ride' && !t0) { drop(); } ph.step(dt, IN); P.landInfo = null; A.pose(dt); if (P.mode !== 'crash') { if (t > 3) { console.log(id, 'kaza olmadı'); break; } if (!t0) continue; } if (!t0) { t0 = t; end = P.pos.clone(); } A.vf.updateMatrixWorld(true); A.rider.group.updateMatrixWorld(true);
  const c = P.mode === 'crash' ? A.crashView.pos : P.pos, g = ground.height(c.x, c.z, c.y + 0.5), hy = c.y - g; if (hy < 0.45 && !hitAt) hitAt = t - t0; if (hitAt && !A.risen) { dip = Math.min(dip, hy); rebound = Math.max(rebound, hy - dip); } if (A.risen > 0 && !still) still = t - t0; if (A.risen >= 1 && !stand) stand = t - t0; if (P.mode === 'crash') end = c.clone();
  if (t - t0 < SEC * shot / (N - 1) || !out) { if (!out && t - t0 > SEC) break; continue; }
  at.copy(c).setY(Math.max(g + 0.5, c.y * 0.5 + (g + 0.5) * 0.5)); const b = bikeMesh(A.bike, A.vf.matrixWorld), r = [...riderMesh(A.rider, A.rider.group.matrixWorld)], fl = floorMesh((x, z) => ground.height(x, z, 40), at.x, at.z, 4.5, 36);
  for (let k = 0; k < rows; k++) { F.look([w * shot, h * k, w, h], views[k].clone().add(at), at, 26); F.mesh(...fl); F.mesh(...b); for (const q of r) F.mesh(...q); } shot++;
}
console.log(id, `hız ${V}`, why, `| kalça yere ${hitAt.toFixed(2)} sn'de, sonra en çok ${rebound.toFixed(2)} m yükseldi | kayma ${end ? Math.hypot(end.x, end.z + 3).toFixed(1) : '-'} m | kalkmaya ${still.toFixed(2)}, ayakta ${stand.toFixed(2)} sn`); if (out) F.save(out);
