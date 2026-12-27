/**
 * Hareketin film şeridi: gerçek fizik ve gerçek modelle bir atlayış; üstte yandan, altta çaprazdan, uçuş boyunca eşit aralıklı kareler. Tarayıcı istemez.
 * node --import ./tools/node-assets.mjs dev/serit.mjs <hareket|zipla|duz> [--v 10] [--lip 1.3] [--bike firtina] [--n 10] [--out x.png] [--level kolay] [--tut 9] [--yan 1] [--sayi]
 */
import { Scene, Vector3 } from 'three'; import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { createPhysics, RULES } from '../src/game/physics.js'; import { createAvatar } from '../src/game/avatar.js';
import { deriveStats, PRO_LOADOUT, byId } from '../src/data/catalog.js'; import { Kare, bikeMesh, floorMesh, riderMesh } from './serit-ciz.mjs';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; }, id = a[0], V = +opt('v', 10), LIP = +opt('lip', 1.3), N = +opt('n', 10), bike = opt('bike', 'firtina'), level = opt('level', 'kolay'), HOLD = +opt('tut', 9), STEER = +opt('yon', 0), out = opt('out', ''), S = +opt('beceri', 0);
const ground = new Ground(), M = 201; ground.setHeightmap({ x0: -200, z0: -200, cell: 2, nx: M, nz: M, data: new Float32Array(M * M).fill(10) }, () => 'asphalt');
if (LIP > 0) { ground.addProfile({ x: 0, z: 0, w: 4, d: 3.2, y0: 9, ys: Array.from({ length: 17 }, (_, i) => 10 + LIP * (i / 16) ** 1.8) }); const far = +opt('bosluk', V * 0.55); ground.addProfile({ x: 0, z: 1.6 + far + 5, w: 5, d: 10, y0: 9, ys: Array.from({ length: 17 }, (_, i) => 10 + LIP * (1 - i / 16)) }); }
const bus = createBus(), lo = { ...PRO_LOADOUT, bike, helmet: opt('kask', 'he_yarim_kor') }, ph = createPhysics({ ground, bus, stats: () => deriveStats(lo), geo: () => byId[bike].geo }), P = ph.player; Object.assign(P.rules, RULES[level], { pop: level === 'kolay', skill: { tricks: S, landing: S, hop: S } });
const A = createAvatar({ scene: new Scene(), ground, quality: { level: 'low' }, player: P, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {} }, isDemo: () => false }), dt = 1 / 120, IN = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };
const film = [], names = ['leğen', 'bel', 'göğüs', 'boyun', 'baş']; ph.place(0, 10, LIP > 0 ? -1.6 - V * 0.6 : -10, 0, V); let t = 0, off = 0, down = 0, last = null, vmax = [0, 0, 0], gripMax = 0, footMax = 0, crash = ''; bus.on('crash', e => { crash = e.reason; });
let done = 0; const tricks = new Set(['zipla', 'duz']);
for (; t < 4 && (!down || t < down + 0.5); t += dt) {
  const near = LIP > 0 ? P.pos.z + V * 0.17 > 1.5 - 0.6 : t > 0.4, jump = near && !off && id !== 'duz', trick = off && t - off > 0.03 && t - off < HOLD && !tricks.has(id) ? id : null; ph.step(dt, { ...IN, jump, hold: jump, trick, steer: off ? STEER : 0 }); if (P.done) { done = P.done; P.done = null; } P.landInfo = null; A.pose(dt); A.vf.updateMatrixWorld(true);
  if (P.airborne && !off) off = t; if (off && !down && !P.airborne) { if (t - off < 0.2) off = 0; else down = t; } const R = A.rider.rig, J = R.J, B = A.bike.points, c = A.rider.pose.c; const cur = [0, 1, 2, 3, 4].map(i => R.pos[i].clone()).concat(J.W.map(q => q.clone()), J.A.map(q => q.clone()), J.E.map(q => q.clone()), J.K.map(q => q.clone()));
  if (last && off) cur.forEach((q, i) => { const v = q.distanceTo(last[i]) / dt, k = i < 5 ? 0 : i < 9 ? 1 : 2; if (v > vmax[k]) { vmax[k] = v; vmax[k + 3] = `${i < 5 ? names[i] : ['el', 'el', 'ayak', 'ayak', 'dirsek', 'dirsek', 'diz', 'diz'][i - 5]}@${(t - off).toFixed(2)}`; } }); last = cur;
  const K = A.rider.pose.att || [1, 1, 1, 1]; for (let s = 0; s < 2; s++) { if (K[s] > 0.98) gripMax = Math.max(gripMax, Math.abs(J.W[s].distanceTo(A.rider.pose.gw[s]))); if (K[s + 2] > 0.98) footMax = Math.max(footMax, J.A[s].distanceTo(A.rider.pose.pa[s])); }
  film.push({ t, air: off ? t - off : -1, m: A.vf.matrixWorld.clone(), bike: null, pos: P.pos.clone(), P: { k: P.trick?.k || 0, table: P.table, h: P.height } }); film.at(-1).draw = null; if (out) film.at(-1).snap = () => 0;
}
const T = down - off; console.log(id, bike, `hız ${V}`, `hava ${T.toFixed(2)} sn`, `yükseklik ${Math.max(...film.map(f => f.P.h)).toFixed(2)}`, crash ? 'KAZA ' + crash : '', done ? `tamam: ${done.id} tur ${done.turns} tutuş ${done.hold.toFixed(2)}` : 'yarım', '| gövde', vmax[0].toFixed(1), 'm/s', vmax[3], '| el/ayak', vmax[1].toFixed(1), vmax[4], '| dirsek/diz', vmax[2].toFixed(1), vmax[5], '| el kaçağı', (gripMax * 1000).toFixed(0), 'mm ayak', (footMax * 1000).toFixed(0), 'mm');
if (!out) process.exit();
// ikinci geçiş: aynı atlayış, istenen anlarda çizilir
const w = +opt('w', 190), h = +opt('h', 230), rows = +opt('sira', 2), F = new Kare(w * N, h * rows), when = Array.from({ length: N }, (_, i) => off - 0.1 + (T + 0.26) * i / (N - 1)); let i = 0;
const bus2 = createBus(), ph2 = createPhysics({ ground, bus: bus2, stats: () => deriveStats(lo), geo: () => byId[bike].geo }), Q = ph2.player; Object.assign(Q.rules, P.rules); const A2 = createAvatar({ scene: new Scene(), ground, quality: { level: 'low' }, player: Q, loadout: lo, cam: { yaw: 0 }, fx: { scrape() {} }, isDemo: () => false }); ph2.place(0, 10, LIP > 0 ? -1.6 - V * 0.6 : -10, 0, V); let off2 = 0;
const views = [[5.4, 0.45, 0.25], [3.1, 1.3, 4.6], [0.2, 0.7, -5.6]].map(q => new Vector3(...q));
for (t = 0; i < N && t < 4; t += dt) {
  const near = LIP > 0 ? Q.pos.z + V * 0.17 > 1.5 - 0.6 : t > 0.4, jump = near && !off2 && id !== 'duz', trick = off2 && t - off2 > 0.03 && t - off2 < HOLD && !tricks.has(id) ? id : null; ph2.step(dt, { ...IN, jump, hold: jump, trick, steer: off2 ? STEER : 0 }); Q.landInfo = Q.done = null; A2.pose(dt); if (Q.airborne && !off2) off2 = t; if (off2 && !Q.airborne && t - off2 < 0.2) off2 = 0; if (t < when[i]) continue;
  A2.vf.updateMatrixWorld(true); const m = A2.vf.matrixWorld, b = bikeMesh(A2.bike, m), r = [...riderMesh(A2.rider, A2.rider.group.matrixWorld)], fl = floorMesh((x, z) => ground.height(x, z, 40), Q.pos.x, Q.pos.z, 3.5, 28); const at = new Vector3(0, 0.95, 0).add(Q.pos);
  for (let k = 0; k < rows; k++) { F.look([w * i, h * k, w, h], views[k].clone().multiplyScalar(+opt('uzak', 1)).add(at), at, 26); F.mesh(...fl); F.mesh(...b); for (const q of r) F.mesh(...q); } i++;
}
F.save(out);
