// Sürücünün beden dili gerçek dünyada, gerçek fizikle: eller elcikte, ayaklar pedalda kalır, beden sıçramaz; merdivende kalça geride, inişte gövde çöker, tekerler takırdar baş sakin durur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { createAvatar } from '../src/game/avatar.js';
import { createCamera } from '../src/game/camera.js';
import { DEFAULT_LOADOUT, ITEMS } from '../src/data/catalog.js';
import { rng } from '../src/core/math.js';
import { createGame } from './feel-bots.mjs';
import { makeWorld } from './feel-world.mjs';

const W = makeWorld(), bikes = ITEMS.filter(i => i.slot === 'bike').map(i => i.id), liman = W.world.transfers.find(t => t.id === 'liman');
/** Kare süreleri: 60, 30 ve takılan telefon (arada 100 ms'lik kareler). */
const RATE = { 60: () => () => 1 / 60, 30: () => () => 1 / 30, takılan: () => { const q = rng(3); return () => (q() < 0.06 ? 0.1 : q() < 0.3 ? 1 / 30 : 1 / 60); } };
/** Sahneler: [yer, girdi(P, t), süre] */
const SCENE = {
  merdiven: [[14, 28.6, 22, 0, 7], () => ({}), 3],
  uçuş: [[liman.from.x - Math.sin(liman.from.yaw) * 4, liman.from.y, liman.from.z - Math.cos(liman.from.yaw) * 4, liman.from.yaw, liman.minSpeed * 1.12], P => ({ pedal: P.grounded && P.speed < liman.minSpeed * 1.12 && !P.landInfo }), 2.8],
  zıpla: [[10, 35.1, -12, 1.57, 7.5], (P, t) => ({ jump: t > 0.3 && t < 0.72 }), 2],
  viraj: [[10, 35.1, -12, 1.57, 8], (P, t) => ({ steer: t < 0.9 ? 1 : -1 }), 1.8],
  manual: [[10, 35.1, -12, 1.57, 7], () => ({ manual: true, pedal: true }), 1.2],
};
/** Sahneyi oynatır; her karede each({ P, A, pose, J, t, dt, cam }) çağrılır. */
function play(name, bike, rate, each) {
  const [place, input, sec] = SCENE[name], lo = { ...DEFAULT_LOADOUT, bike }, g = createGame(W, { level: 'kolay', auto: false, lo }), P = g.P, cam = createCamera({ camera: new PerspectiveCamera(58, 844 / 390, 0.1, 100), ground: W.ground, input: { lookX: 0, lookY: 0 } });
  const A = createAvatar({ scene: new Scene(), ground: W.ground, quality: { level: 'low' }, player: P, loadout: lo, cam, fx: { scrape() {} }, isDemo: () => false }), next = RATE[rate](); g.ph.place(...place); cam.snap(P);
  for (let t = 0; t < sec;) { const dt = next(); g.frame(input(P, t), dt); A.pose(dt); cam.update(dt, P, null); t += dt; assert.equal(P.mode, 'ride', `${bike} ${name} kaza yaptı`); each({ P, A, pose: A.rider.pose, rig: A.rider.rig, J: A.rider.rig.J, t, dt, cam }); }
}
/** Sürüş yönünde ve düşeyde göbeğe göre yer (dünya yatayı). */
const v = new Vector3(), o = new Vector3(), q = new Quaternion();
const rel = (A, P, p) => { A.vf.updateMatrixWorld(true); o.copy(A.bike.points.bb).applyMatrix4(A.vf.matrixWorld); v.copy(p).applyMatrix4(A.vf.matrixWorld).sub(o); return { z: v.x * Math.sin(P.yaw) + v.z * Math.cos(P.yaw), y: v.y }; };

test('bütün bisikletlerde, 60, 30 ve takılan karede: el elcikte, ayak pedalda, beden sıçramaz, diz kadroya, kalça seleye girmez', () => {
  for (const bike of bikes) for (const name in SCENE) for (const rate in RATE) {
    const last = []; play(name, bike, rate, ({ A, P, pose, rig, J, t, dt }) => {
      const at = `${bike} ${name} ${rate} ${t.toFixed(2)}`, B = A.bike.points; assert.ok(rig.skeleton.boneMatrices.every(Number.isFinite), at);
      for (let s = 0; s < 2; s++) { assert.ok(J.W[s].distanceTo(pose.gw[s]) < 0.004, `${at} el ${s} ${J.W[s].distanceTo(pose.gw[s]).toFixed(3)}`); assert.ok(J.A[s].distanceTo(pose.pa[s]) < 0.004, `${at} ayak ${s}`); assert.ok(Math.abs(J.K[s].x - B.bb.x) > 0.1, `${at} diz ${s} ${J.K[s].x.toFixed(3)}`); }
      rig.pos.forEach((p, i) => { if (last[i]) { const d = p.distanceTo(last[i]) / Math.max(1, dt * 60); assert.ok(d < 0.17, `${at} kemik ${i} bir karede ${d.toFixed(2)} m`); last[i].copy(p); } else last[i] = p.clone(); });
      v.copy(pose.pel).sub(B.bb).applyQuaternion(q.copy(B.quat).invert()); assert.ok(v.y > Math.max(pose.F.sy, pose.onTyre(v.z, 0) - 0.048) + 0.02, `${at} kalça ${v.y.toFixed(3)}`);
    });
  }
});
test('merdivende kalça göbeğin arkasında, gövde alçak, baş ön dingilin gerisinde; düzde ayaktadır', () => {
  let flat = null, n = 0; play('merdiven', 'marti', 60, ({ A, P, rig, t }) => {
    if (t > 0.8 && t < 1) flat = rel(A, P, rig.pos[0]); if (!(P.stair.k > 0.98)) return; n++; const hip = rel(A, P, rig.pos[0]), head = rel(A, P, A.rider.headPos), axle = rel(A, P, A.bike.points.axleF), neck = rel(A, P, rig.pos[3]), lean = Math.atan2(neck.z - hip.z, neck.y - hip.y);
    assert.ok(hip.z < -0.1 && head.z < axle.z - 0.05 && lean > 1.2 && lean < 1.7, `kalça ${hip.z.toFixed(2)} baş ${(head.z - axle.z).toFixed(2)} gövde ${lean.toFixed(2)}`);
  }); assert.ok(n > 40 && flat.z < -0.15 && flat.y > 0.68, JSON.stringify(flat));
});
test('atlayışta önce çömelir, kenarda uzanır, inmeden yeri arar, inince çöker', () => {
  const y = { dip: 9, top: 0, reach: 0, land: 9 }; let off = 0, down = 0; play('uçuş', 'marti', 60, ({ A, P, rig, t }) => {
    const h = rel(A, P, rig.pos[0]).y; if (P.airborne && !off && t > 0.3) off = t; if (off && !down && !P.airborne) down = t; if (!off) y.dip = Math.min(y.dip, h); else if (t < off + 0.15) y.top = Math.max(y.top, h); else if (!down && P.landing?.t < 0.15) y.reach = Math.max(y.reach, h); else if (down && t < down + 0.25) y.land = Math.min(y.land, h);
  }); assert.ok(off > 0 && down > off + 0.5, 'uçmadı'); assert.ok(y.top - y.dip > 0.12, `kalkış ${y.dip.toFixed(2)} → ${y.top.toFixed(2)}`); assert.ok(y.reach - y.land > 0.12, `iniş ${y.reach.toFixed(2)} → ${y.land.toFixed(2)}`);
});
test('merdivende teker takırdar, baş sakindir; vuruş gözün ve ekranın seçebileceği sıklıktadır', () => {
  for (const [rate, most] of [[60, 11.6], [30, 7.6]]) for (const bike of ['marti', 'firtina']) {
    const wheel = [], head = [], T = []; play('merdiven', bike, rate, ({ A, P, t }) => { if (P.stair.k < 0.98) return; const r = p => { A.vf.updateMatrixWorld(true); return v.copy(p).applyMatrix4(A.vf.matrixWorld).y; }, base = P.pos.y; wheel.push(r(A.bike.points.axleR) - base); head.push(r(A.rider.headPos) - base); T.push(t); });
    const w = Math.round(rate * 0.12), high = L => L.slice(w, -w).map((h, i) => { let m = 0; for (let k = -w; k <= w; k++) m += L[i + w + k]; return h - m / (2 * w + 1); }), rms = L => Math.sqrt(L.reduce((s, a) => s + a * a, 0) / L.length), a = high(wheel), b = high(head); let beats = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) beats++;
    const hz = beats / (T[T.length - 1 - w] - T[w]); assert.ok(rms(a) > 0.008 && rms(b) < rms(a) * 0.45, `${bike} ${rate}: teker ${(rms(a) * 1000).toFixed(1)} mm baş ${(rms(b) * 1000).toFixed(1)} mm`); assert.ok(hz > 3 && hz < most, `${bike} ${rate}: ${hz.toFixed(1)} vuruş/sn`);
  }
});
test('pedal çevrilmezken kollar yere paraleldir, yatarken dıştaki ayak aşağıdadır', () => {
  play('viraj', 'marti', 60, ({ A, P, t }) => { const B = A.bike.points; if (t > 0.6 && t < 0.9) assert.ok(P.lean > 0.35 && B.pedalR.y < B.pedalL.y - 0.2, `sola ${P.lean.toFixed(2)}`); if (t > 1.6) assert.ok(P.lean < -0.35 && B.pedalL.y < B.pedalR.y - 0.2, `sağa ${P.lean.toFixed(2)}`); });
  play('merdiven', 'marti', 60, ({ A, P }) => { const B = A.bike.points; if (P.stair.k > 0.98) assert.ok(Math.abs(B.pedalL.y - B.pedalR.y) < 0.06); });
});
