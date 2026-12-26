// Sürücünün beden dili gerçek dünyada, gerçek fizikle: eller elcikte, ayaklar pedalda kalır, beden sıçramaz; merdivende kalça geride, inişte gövde çöker, tekerler takırdar baş sakin durur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { createAvatar } from '../src/game/avatar.js';
import { createCamera } from '../src/game/camera.js';
import { BEAT, beatEvery, beatFirst, stepRate } from '../src/game/stair-beat.js';
import { Ragdoll } from '../src/models/rider-ragdoll.js';
import { L } from '../src/models/rider-rig.js';
import { DEFAULT_LOADOUT, ITEMS } from '../src/data/catalog.js';
import { rng } from '../src/core/math.js';
import { DT, createGame, novice, roamer } from './feel-bots.mjs';
import { makeWorld } from './feel-world.mjs';

const W = makeWorld(), bikes = ITEMS.filter(i => i.slot === 'bike').map(i => i.id), liman = W.world.transfers.find(t => t.id === 'c2');
/** Kare süreleri: 60, 30 ve takılan telefon (arada 100 ms'lik kareler). */
const RATE = { 60: () => () => 1 / 60, 30: () => () => 1 / 30, takılan: () => { const q = rng(3); return () => (q() < 0.06 ? 0.1 : q() < 0.3 ? 1 / 30 : 1 / 60); } };
/** Sahneler: [yer, girdi(P, t), süre] */
const SCENE = {
  merdiven: [[4.4, 59.8, -44, 0, 7], () => ({}), 3],
  uçuş: [[liman.from.x - Math.sin(liman.from.yaw) * 4, liman.from.y, liman.from.z - Math.cos(liman.from.yaw) * 4, liman.from.yaw, liman.minSpeed * 1.12], P => ({ pedal: P.grounded && P.speed < liman.minSpeed * 1.12 && !P.landInfo }), 2.8],
  zıpla: [[10, 46.15, 4, 1.57, 7.5], (P, t) => ({ jump: t > 0.3 && t < 0.72 }), 2],
  viraj: [[-80, 2.62, 158, 1.57, 8], (P, t) => ({ steer: t < 0.9 ? 1 : -1 }), 1.8],
  manual: [[10, 46.15, 4, 1.57, 7], () => ({ manual: true, pedal: true }), 1.2],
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
      for (let s = 0; s < 2; s++) {
        const hand = J.W[s].distanceTo(s ? B.gripR : B.gripL), foot = J.A[s].distanceTo(s ? B.pedalR : B.pedalL), arm = J.S[s].distanceTo(J.E[s]) + J.E[s].distanceTo(J.W[s]), leg = J.H[s].distanceTo(J.K[s]) + J.K[s].distanceTo(J.A[s]);
        assert.ok(hand < 0.125 && foot < 0.145, `${at} yan ${s}: el tutamaçtan ${hand.toFixed(3)}, ayak pedaldan ${foot.toFixed(3)} m`); assert.ok(arm < L.upper + L.fore + 0.012 && leg < L.thigh + L.shin + 0.012, `${at} yan ${s}: kol ${arm.toFixed(3)}, bacak ${leg.toFixed(3)} m uzadı`); assert.ok(Math.abs(J.K[s].x - B.bb.x) > 0.1, `${at} diz ${s} ${J.K[s].x.toFixed(3)}`);
      }
      A.vf.updateMatrixWorld(true); for (let i = 0; i < 6; i++) { v.copy(rig.pos[i]).applyMatrix4(A.vf.matrixWorld).sub(P.pos); if (last[i]) { const d = v.distanceTo(last[i]) / Math.max(1, dt * 60); assert.ok(d < 0.17, `${at} kemik ${i} bir karede ${d.toFixed(2)} m`); last[i].copy(v); } else last[i] = v.clone(); } // gövde ve baş, dünyada: altındaki bisiklet şahlanırken kol ve bacaklar onunla gider
      v.copy(pose.pel).sub(B.bb).applyQuaternion(q.copy(B.quat).invert()); assert.ok(v.y > Math.max(v.z > pose.F.sz - 0.26 ? pose.F.sy : -1, pose.onTyre(v.z, 0) - 0.048) + 0.02, `${at} kalça ${v.y.toFixed(3)}`); // selenin ardına geçen kalça seleden alçak olabilir
    });
  }
});
test('merdivende kalça göbeğin arkasında, gövde alçak, baş ön dingilin gerisinde; düzde ayaktadır', () => {
  let flat = null, n = 0; play('merdiven', 'marti', 60, ({ A, P, rig, t }) => {
    if (t > 0.2 && t < 0.35) flat = rel(A, P, rig.pos[0]);
    if (!(P.stair.k > 0.98)) return; n++; const hip = rel(A, P, rig.pos[0]), head = rel(A, P, A.rider.headPos), axle = rel(A, P, A.bike.points.axleF), neck = rel(A, P, rig.pos[3]), lean = Math.atan2(neck.z - hip.z, neck.y - hip.y);
    assert.ok(hip.z < -0.1 && head.z < axle.z - 0.05 && lean > 1.1 && lean < 1.7, `kalça ${hip.z.toFixed(2)} baş ${(head.z - axle.z).toFixed(2)} gövde ${lean.toFixed(2)}`);
  }); assert.ok(n > 40 && flat.z < -0.12 && flat.y > 0.66, JSON.stringify(flat));
});
test('atlayışta önce çömelir, kenarda uzanır, inmeden yeri arar, inince çöker', () => {
  const y = { dip: 9, top: 0, reach: 0, land: 9 }; let off = 0, down = 0; play('uçuş', 'marti', 60, ({ A, P, rig, t }) => {
    const h = rel(A, P, rig.pos[0]).y; if (P.airborne && !off && t > 0.3) off = t; if (off && !down && !P.airborne) down = t; if (!off) y.dip = Math.min(y.dip, h); else if (t < off + 0.15) y.top = Math.max(y.top, h); else if (!down && P.landing?.t < 0.15) y.reach = Math.max(y.reach, h); else if (down && t < down + 0.25) y.land = Math.min(y.land, h);
  }); assert.ok(off > 0 && down > off + 0.5, 'uçmadı'); assert.ok(y.top - y.dip > 0.12, `kalkış ${y.dip.toFixed(2)} → ${y.top.toFixed(2)}`); assert.ok(y.reach - y.land > 0.1, `iniş ${y.reach.toFixed(2)} → ${y.land.toFixed(2)}`);
});
test('uzun düz yolda kenar yokken çömelmez, sıçramaz', () => {
  const g = createGame(W, { level: 'kolay', auto: false }), P = g.P, flat = { height: () => 0, normal: (x, z, y, n) => n.set(0, 1, 0), cover: () => 0, collide() {} }, A = createAvatar({ scene: new Scene(), ground: flat, quality: { level: 'low' }, player: P, loadout: DEFAULT_LOADOUT, cam: { yaw: 0 }, fx: {}, isDemo: () => false }), hip = [];
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 7); P.speed = 7; P.grounded = true; for (let t = 0; t < 20; t += DT) { P.pos.z += 7 * DT; A.pose(DT); if (t > 1.5) hip.push(A.rider.rig.pos[0].y); } const low = Math.min(...hip), high = Math.max(...hip); assert.ok(high - low < 0.03, `kalça ${low.toFixed(3)}..${high.toFixed(3)}`);
});
test('merdivende bisiklet sürücünün altında takırdar, baş sakindir; vuruş gözün ve ekranın seçebileceği sıklıktadır', () => {
  for (const [rate, most] of [[60, BEAT + 0.1], [30, 8.2]]) for (const bike of ['marti', 'firtina']) {
    const bar = [], head = [], T = []; play('merdiven', bike, rate, ({ A, P, t }) => { if (P.stair.k < 0.98) return; const r = p => { A.vf.updateMatrixWorld(true); return v.copy(p).applyMatrix4(A.vf.matrixWorld).y; }; bar.push(r(o.copy(A.bike.points.gripL).add(A.bike.points.gripR).multiplyScalar(0.5))); head.push(r(A.rider.headPos)); T.push(t); });
    const w = Math.round(rate * 0.06), high = L => L.slice(w, -w).map((h, i) => { let m = 0; for (let k = -w; k <= w; k++) m += L[i + w + k]; return h - m / (2 * w + 1); }), rms = L => Math.sqrt(L.reduce((s, a) => s + a * a, 0) / L.length), end = -Math.round(rate * 0.2), a = high(bar).slice(0, end), b = high(head).slice(0, end); let beats = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) beats++; // son 0,2 saniye dipteki çöküştür, takırtı değil
    const hz = beats / (T[a.length - 1 + w] - T[w]); assert.ok(rms(a) > 0.006 && rms(b) < rms(a) * 0.5, `${bike} ${rate}: gidon ${(rms(a) * 1000).toFixed(1)} mm baş ${(rms(b) * 1000).toFixed(1)} mm`); assert.ok(hz > 3 && hz < most, `${bike} ${rate}: ${hz.toFixed(1)} vuruş/sn`);
  }
});
test('merdivende görünen vuruş sesin vuruşudur: ses "tac" derken gidon en alttadır', () => {
  for (const bike of ['marti', 'firtina']) {
    const y = [], beat = []; let every = 1, next = -1; play('merdiven', bike, 60, ({ A, P }) => {
      const S = P.stair; A.vf.updateMatrixWorld(true); y.push(v.copy(A.bike.points.gripL).add(A.bike.points.gripR).multiplyScalar(0.5).applyMatrix4(A.vf.matrixWorld).y - P.pos.y); if (!S.on) return; every = beatEvery(S, stepRate(S, Math.abs(P.speed)), every); if (next < 0) next = beatFirst(S, every); if (S.step >= next) { next += every; if (S.k > 0.98) beat.push(y.length - 1); }
    });
    const low = y.map((h, i) => i > 1 && i < y.length - 2 && h <= y[i - 1] && h < y[i + 1] && h < Math.max(y[i - 2], y[i + 2]) - 0.004 ? i : -1).filter(i => i >= 0); assert.ok(beat.length > 8, `${beat.length} vuruş`);
    const met = beat.slice(1, -1).filter(b => low.some(i => Math.abs(b - i) <= 1.01)).length; assert.ok(met >= (beat.length - 2) * 0.85, `${bike}: ${beat.length - 2} vuruşun ${met} tanesi görünüyor (ses ${beat.join()}, dip ${low.join()})`);
  }
});
test('pedal çevrilmezken kollar yere paraleldir, yatarken dıştaki ayak aşağıdadır', () => {
  play('viraj', 'marti', 60, ({ A, P, t }) => { const B = A.bike.points; if (t > 0.6 && t < 0.9) assert.ok(P.lean > 0.35 && B.pedalR.y < B.pedalL.y - 0.2, `sola ${P.lean.toFixed(2)}`); if (t > 1.6) assert.ok(P.lean < -0.35 && B.pedalL.y < B.pedalR.y - 0.2, `sağa ${P.lean.toFixed(2)}`); });
  play('merdiven', 'marti', 60, ({ A, P }) => { const B = A.bike.points; if (P.stair.k > 0.98) assert.ok(Math.abs(B.pedalL.y - B.pedalR.y) < 0.06); });
});
test('hareket donuk bir duruş değildir: gövde önce toplanır, açılırken taşar, tutarken açılmayı sürdürür, bitince bisikleti yakalar', () => {
  const run = trick => { const L = []; SCENE.hareket = [SCENE.uçuş[0], P => ({ ...SCENE.uçuş[1](P), trick: P.airborne && P.airTime > 0.1 && P.airTime < 0.85 ? trick : null }), 2]; play('hareket', 'marti', 60, ({ P, rig, J }) => { if (P.airborne) L.push({ at: P.airTime, k: P.trick?.k ?? 0, hip: rig.pos[0].y, open: J.W[0].x - J.W[1].x }); }); delete SCENE.hareket; return L; };
  const calm = run(null), show = run('nohander'), at = (L, t, k) => L.find(q => q.at >= t)[k], top = show.findIndex(q => q.k >= 1), early = show.filter(q => q.at > 0.1 && q.at < 0.26), peak = Math.max(...show.slice(top, top + 16).map(q => q.open)), after = at(show, show[top].at + 0.3, 'open'), end = Math.max(...show.filter(q => q.k >= 1).slice(-8).map(q => q.open));
  assert.ok(early.some(q => q.hip < at(calm, q.at, 'hip') - 0.02), 'toplanmıyor'); assert.ok(peak > 1.1 && peak > after + 0.01, `taşma ${peak.toFixed(3)} sonra ${after.toFixed(3)}`); assert.ok(end > after + 0.005, `tutarken ${after.toFixed(3)} → ${end.toFixed(3)}`);
});
test('kaza: sürücü gidonun üstünden takla atar, kayar, bisikletten ayrı düşer; toplanan gövde havada kendiliğinden hızlanmaz', () => {
  const one = new Vector3(1, 1, 1), ride = (place, sec, input) => { const g = createGame(W, { level: 'kolay', auto: false }), P = g.P, A = createAvatar({ scene: new Scene(), ground: W.ground, quality: { level: 'low' }, player: P, loadout: DEFAULT_LOADOUT, cam: { yaw: 0 }, fx: { scrape() {} }, isDemo: () => false }); g.bus.on('crash', () => A.startCrash(m => m.compose(A.vf.position, A.vf.quaternion, one))); g.ph.place(...place); for (let t = 0; t < sec; t += DT) { g.frame(input); A.pose(DT); } return { g, P, A, J: A.rider.rig.J }; };
  for (const [place, wait, slide] of [[[10, 46.15, 4, 1.57, 8], 0.5, 4], [[10, 46.15, 4, 1.57, 5], 0.5, 1.8], [[4.4, 59.8, -44, 0, 8], 1.4, 5]]) for (const dt of [1 / 60, 1 / 30]) {
    const { g, P, A, J } = ride(place, wait, {}), from = P.pos.clone(), sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), id = `${place[4]} m/sn, ${place[2] > 0 ? 'merdiven' : 'düz'}, ${Math.round(1 / dt)} kare`; let last = null, roll = 0, turned = 0, apart = 0, t = 0; g.ph.crash('deneme', 8);
    for (; t < 3 && !A.settled; t += dt) { g.ph.step(dt, { steer: 0 }, P.yaw); A.pose(dt); const up = v.copy(J.S[0]).add(J.S[1]).sub(J.H[0]).sub(J.H[1]), a = Math.atan2(up.x * sn + up.z * cs, up.y); if (last !== null) roll += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; if (t < 0.9) { turned = Math.max(turned, roll); apart = J.H[0].distanceTo(P.pos); } assert.ok(J.H[0].y > W.ground.height(J.H[0].x, J.H[0].z, J.H[0].y + 0.6) - 0.02, `${id}: yerin altında`); }
    assert.ok(turned > 2.6, `${id}: ${(turned * 57.3).toFixed(0)}° döndü`); assert.ok(apart > 1, `${id}: bisiklet ${apart.toFixed(1)} m`); assert.ok(t < 2.7, `${id}: durmadı`); const d = Math.hypot(J.H[0].x - from.x, J.H[0].z - from.z); assert.ok(d > slide && d < slide * 3, `${id}: ${d.toFixed(1)} m kaydı`);
  }
  const air = { height: () => -99, normal: (x, z, y, n) => n.set(0, 1, 0), collide: (x, z, r, a, b, c) => { c.hit = false; } }, mid = d => d.p.reduce((s, p) => s + p.z, 0) / d.p.length;
  for (let sec = 0.3; sec < 1.3; sec += 0.09) { const { A } = ride([10, 46.15, 4, 1.57, 8], sec, { pedal: true }), d = new Ragdoll(A.rider.rig, { matrix: new Matrix4(), vel: new Vector3(0, 1.7, 8), spin: new Vector3(6, 0, -1) }), z = mid(d); for (let t = 0; t < 0.4; t += DT) d.step(DT, air); assert.ok(Math.abs(mid(d) - z - 2.9) < 0.35, `pedal ${sec.toFixed(2)} sn: ${(mid(d) - z).toFixed(2)} m gitti`); }
});
test('kamera kalkışta, inişte ve merdivende kesilmez: karede eğim en çok bir buçuk derece, sürücüye göre yükseklik en çok 20 cm değişir', () => {
  const dir = new Vector3(), camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), k = DT * 60; let lands = 0, n = 0;
  [[27.9, -50], [14, 24], [-84, -6], [-86, 102], [72, -82], [64, 66]].forEach(([x, z], i) => {
    const g = createGame(W, { level: 'kolay' }), P = g.P, C = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0 } }), drive = novice(g, roamer(g, i + 1), { seed: i + 1 }); let pit = null, y = 0; const snap = () => { C.snap(P); pit = null; }; g.ph.place(x, W.ground.height(x, z, 99), z, 0, 6); snap(); g.bus.on('respawn', snap); g.bus.on('land', () => lands++);
    for (let t = 0; t < 17; t += DT) { g.frame(drive()); C.update(DT, P, null); camera.getWorldDirection(dir); const p = Math.asin(dir.y) * 57.3, h = camera.position.y - P.pos.y; if (P.mode !== 'ride') { pit = null; continue; } if (pit !== null) { n++; assert.ok(Math.abs(p - pit) < 1.5 * k && Math.abs(h - y) < 0.2 * k, `yer ${i} ${t.toFixed(2)}: eğim ${(p - pit).toFixed(2)}°, yükseklik ${(h - y).toFixed(2)} m`); } pit = p; y = h; }
  });
  assert.ok(lands > 12 && n * DT > 80, `iniş ${lands}, ${(n * DT).toFixed(0)} sn`);
});
test('iniş darbesi görüntüyü önce aşağı çöktürür, gücüyle orantılıdır, yarım saniyede söner; kare hızı değişince sıçramaz', () => {
  const dip = (v, dt) => { const camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), g = createGame(W, { level: 'kolay', auto: false }), P = g.P, C = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0 } }), look = () => Math.asin(camera.getWorldDirection(new Vector3()).y) * 57.3, L = []; g.ph.place(10, 46.15, 4, 1.57, 0); C.snap(P); for (let i = 0; i < 30; i++) C.update(dt, P, null); const base = look(); C.kick(v); for (let t = 0; t < 0.8; t += dt) { C.update(dt, P, null); L.push(look() - base); } return L; };
  const soft = dip(0.12, 1 / 60), hard = dip(0.5, 1 / 60), low = L => Math.min(...L); assert.ok(hard[0] < -0.1 && hard[1] < -0.2, `ilk kareler ${hard[0].toFixed(2)} ${hard[1].toFixed(2)}`); assert.ok(low(hard) < -0.35 && low(soft) > low(hard) / 2 && low(soft) < -0.05, `${low(soft).toFixed(2)} / ${low(hard).toFixed(2)}`); assert.ok(hard.slice(33).every(a => Math.abs(a) < 0.06), 'sönmedi'); for (const a of dip(0.5, 1 / 30)) assert.ok(Math.abs(a) < 0.9);
});
test('kamera hiçbir merdivende duvara, babaya sokulmaz: kenardan girilince geniş yana açılır', () => {
  const camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), lines = createGame(W).assist.lines.lines.filter(l => l.kind === 'stairs'); let n = 0, close = 0, wide = 0, jumps = 0, runs = 0;
  for (const l of lines) for (const off of [-0.8, 0.8]) {
    const g = createGame(W, { level: 'kolay' }), P = g.P, C = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0 } }); l.at(-4, o); g.ph.place(o.x + o.tz * off, l.y(-4) + 0.1, o.z - o.tx * off, Math.atan2(o.tx, o.tz) + 0.12 * off, 7); C.snap(P); let last = 0; runs++;
    for (let t = 0; t < 4; t += DT) { g.frame({}); C.update(DT, P, null); if (!P.stair.on) { last = 0; continue; } const d = Math.hypot(camera.position.x - P.pos.x, camera.position.y - P.pos.y - 1, camera.position.z - P.pos.z); n++; close += d < 2.2; wide += Math.abs(C.side) > 0.25; if (last && Math.abs(d - last) > 0.4) jumps++; last = d; assert.ok(!W.ground.inside(camera.position.x, camera.position.y, camera.position.z), `${l.id} kamera duvarın içinde`); }
  }
  assert.ok(runs > 80 && close / n < 0.02 && wide / n > 0.7 && jumps < runs * 0.06, `yakın ${(100 * close / n).toFixed(1)}% yandan ${(100 * wide / n).toFixed(0)}% sıçrama ${jumps}/${runs}`);
});
test('yayanın bacakları set altındaki çatının arkasında kalmaz: kamera kenarın üstünden bakar', () => {
  const camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), g = createGame(W, { level: 'kolay', auto: false }), P = g.P, C = createCamera({ camera, ground: W.ground, input: { lookX: 0, lookY: 0 } }), c = camera.position; let hidden = 0, n = 0;
  g.ph.place(10, 46.15, 4, 1.57, 0); for (let i = 0; i < 20; i++) g.ph.step(DT, { steer: 0, moveY: 0 }, 0); assert.ok(g.ph.dismount()); C.snap(P);
  for (let i = 0; i < 130; i++) { g.ph.step(DT, { steer: 0, moveY: i > 60 ? 1 : 0 }, C.yaw); C.update(DT, P, null); if (i < 45) continue; v.set(P.pos.x - c.x, P.pos.y + 0.45 - c.y, P.pos.z - c.z); const l = v.length(); v.multiplyScalar(1 / l); n++; if (W.ground.ray(c.x, c.y, c.z, v.x, v.y, v.z, l, 0.05) < l - 0.2) hidden++; }
  assert.ok(hidden < n * 0.1, `${hidden}/${n} karede bacaklar örtülü`);
});
