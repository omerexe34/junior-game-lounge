// Sürüş hissi: hız doğadan gelir (merdiven çeker, düzlük yer), tekerler basamağa değer, beden, ses ve kamera olanı büyüklüğüyle anlatır. Çizimsiz, gerçek fizikle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { createAvatar } from '../src/game/avatar.js';
import { createCamera } from '../src/game/camera.js';
import { heft } from '../src/game/impact.js';
import { Ground } from '../src/core/ground.js';
import { BOUNDS } from '../src/world/layout.js';
import { DEFAULT_LOADOUT } from '../src/data/catalog.js';
import { wrap } from '../src/core/math.js';
import { DT, createGame, novice } from './feel-bots.mjs';
import { nextMark } from './feel-lab.mjs';
import { makeWorld } from './feel-world.mjs';

const W = makeWorld(), DEG = 180 / Math.PI, CESME = [4.4, 59.8, -44, 0], R = 0.35;
/** Uçsuz bucaksız düzlük; step: x = 0'dan sonra zemin bu kadar alçalır (m). */
function plain(mat = 'asphalt', step = 0) {
  const ground = new Ground(), cell = 4, { x0, x1, z0, z1 } = BOUNDS, nx = Math.floor((x1 - x0) / cell) + 1, nz = Math.floor((z1 - z0) / cell) + 1; ground.setHeightmap({ x0, z0, cell, nx, nz, data: new Float32Array(nx * nz).fill(60) }, () => mat);
  if (step) ground.addBox({ x: -20, z: 0, w: 40, d: 12, y0: 59, y1: 60 + step, mat }); return { ground, world: { ...W.world, transfers: [], races: [], scoreZones: [], deliveries: [], simit: [], walkPaths: [], shuttleStops: [] } };
}
/** Oyunu görüntüsüyle kurar: fizik, görünen bisiklet ve sürücü, kamera (main.js'teki bağlantılarla). each({ P, A, camera, t }) her karede. */
function show(w, place, input, sec, each = () => {}, { bike = 'marti', dt = DT, auto = true, level = 'kolay' } = {}) {
  const lo = { ...DEFAULT_LOADOUT, bike }, g = createGame(w, { level, auto, lo }), P = g.P, camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), C = createCamera({ camera, ground: w.ground, input: { lookX: 0, lookY: 0 } });
  const A = createAvatar({ scene: new Scene(), ground: w.ground, quality: { level: 'low' }, player: P, loadout: lo, cam: C, fx: { scrape() {} }, isDemo: () => false });
  g.bus.on('land', d => { if (d.quality !== 'crash') C.kick(Math.min(1, d.impact / 11) * 0.6); }); g.bus.on('stairs', d => { if (d.phase === 'floor') C.kick(0.22 + d.v * 0.05); }); g.bus.on('crash', () => A.startCrash(g.ph.matrix));
  g.ph.place(...place); C.snap(P); for (let t = 0; t < sec; t += dt) { if (g.frame(input(P, t, g) || {}, dt) === false) break; A.pose(dt); C.update(dt, P.mode === 'crash' ? A.crashView : P, null); A.vf.updateMatrixWorld(true); if (each({ g, P, A, camera, t, dt }) === false) break; } return g;
}
const at = new Vector3(), up = new Vector3(), sd = a => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
/** Yüksekten iniş: `h` metre serbest düşüş kadar bir duvardan yuvarlanır. */
const drop = (h, each, o) => show(plain('stone', h), [-6, 60 + h, 0, Math.PI / 2, 6], () => ({}), 1.1 + Math.sqrt(h / 6) + 1.2, each, { auto: false, ...o });

test('merdiven bisikleti çeker: pedalsız ve frensiz inişte hız basamak basamak artar; düzlük onu yavaş yavaş geri alır', () => {
  for (const v0 of [5, 7]) {
    const v = []; let brake = 0; show(W, [...CESME, v0], () => ({}), 3.6, ({ P }) => { if (P.pos.y < 52.2) return false; if (P.stair.on && P.pitch < -0.25) { v.push(P.speed); brake += P.brake > 0.05; } }); // ilk merdiven: arkasındaki sokak hızı geri alır
    assert.ok(v.length > 60 && v.at(-1) - v[0] > 2.8, `${v0} m/s: ${v[0]?.toFixed(1)} → ${v.at(-1)?.toFixed(1)}`); assert.ok(brake < v.length * 0.1, 'yardım merdivende fren yaptı'); for (let i = 40; i < v.length; i += 20) assert.ok(v[i] > v[i - 20], `${v0} m/s: ${i}. karede yavaşladı`);
  }
  const g = show(plain(), [0, 60, 0, 0, 10], () => ({ auto: false }), 4, undefined, { auto: false }); assert.ok(g.P.speed < 9 && g.P.speed > 5.5, `düzlükte 4 sn'de 10 → ${g.P.speed.toFixed(1)} m/s`);
});
test('ayak ve parmak insan gibi çalışır: pedal aralıklı ve vuruş vuruş, fren seyrek ve kararlı', () => {
  let ped = 0, starts = 0, brakes = 0, held = 0, n = 0; for (const id of ['tepedenLimana', 'gecitler']) for (const k of [1, 2]) {
    const g = createGame(W, { auto: true, level: 'kolay', guide: true, stay: true }), P = g.P, M = g.guide.marks, out = { x: 0, z: 0 }; while (!g.guide.net.ready) g.guide.net.build(9999); g.lift(id); let p = false, b = false;
    const drive = novice(g, s => { const i = nextMark(M, s); if (i >= 0) { out.x = M.x[i]; out.z = M.z[i]; return out; } const H = g.missions.hud(); return H?.x != null ? H : null; }, { seed: k * 17 + 3, wobble: 18 });
    while (g.t < 60 && !g.card) { g.frame(drive()); n++; ped += P.pedaling; starts += P.pedaling && !p; p = P.pedaling; const f = P.brake > 0.1; held += f; brakes += f && !b; b = f; } assert.equal(g.count.crash || 0, 0, `${id} ${k}: kaza`);
  }
  const min = n * DT / 60; assert.ok(ped / n > 0.12 && ped / n < 0.42 && starts / min < 48, `pedal %${(100 * ped / n).toFixed(0)}, dakikada ${(starts / min).toFixed(0)} başlama`); assert.ok(brakes / min < 30 && held * DT / brakes > 0.28, `dakikada ${(brakes / min).toFixed(0)} fren, her biri ${(held * DT / brakes).toFixed(2)} sn`);
  // kalkış: hız her pedal vuruşunda bir artar
  const a = []; let was = 0; show(plain(), [0, 60, 0, 0, 2], () => ({ pedal: true }), 2.4, ({ P, t }) => { if (t > 0.3) a.push((P.speed - was) / DT); was = P.speed; }, { auto: false }); let peaks = 0; for (let i = 3; i < a.length - 3; i++) if (a[i] >= Math.max(...a.slice(i - 3, i + 4)) && a[i] > 1) peaks++; assert.ok(Math.max(...a) > 2 * Math.max(0.1, Math.min(...a)) && peaks >= 3, `vuruş sayısı ${peaks}, ivme ${Math.min(...a).toFixed(1)}..${Math.max(...a).toFixed(1)}`);
});
/** Lastiğin en alçak noktasının çizilen basamağa uzaklığı (m, eksi: gömülü). Basamağın kendisi ölçülür, yuvarlanan teker izi değil. */
function gap(A, P, axle, r) {
  at.copy(axle).applyMatrix4(A.vf.matrixWorld); const hit = {}, s = Math.sin(P.yaw), c = Math.cos(P.yaw); let best = 9, px = 0, py = 0;
  for (let i = 0; i <= 76; i++) { const u = -0.38 + i * 0.01, x = at.x + s * u, z = at.z + c * u; let h = W.ground.height(x, z, at.y + 0.1, hit); const q = hit.solid; if (q?.kind === 2) { const w = (x - q.x) * q.s + (z - q.z) * q.c + q.hd; h = q.yLow + (Math.min(Math.floor(Math.min(Math.max(w, 0), 2 * q.hd) / q.run), q.steps - 1) + 1) * q.rise; } if (i) { const dy = h - py, ey = at.y - py, k = Math.min(1, Math.max(0, (-px * 0.01 + ey * dy) / (1e-4 + dy * dy))); best = Math.min(best, Math.hypot(-px - 0.01 * k, ey - dy * k)); } px = u; py = h; }
  return best - r;
}
test('merdivende iki teker de basamakların burnuna değer: taşa gömülmez, havada durmaz', () => {
  for (const bike of ['marti', 'firtina']) for (const v0 of [4, 8]) {
    const F = [], B = []; show(W, [...CESME, v0], () => ({}), 3, ({ A, P }) => { if (P.stair.k > 0.98 && P.grounded) { F.push(gap(A, P, A.bike.points.axleF, A.bike.spec.R)); B.push(gap(A, P, A.bike.points.axleR, A.bike.spec.Rr)); } }, { bike });
    for (const [n, a] of [['ön', F], ['arka', B]]) { a.sort((x, y) => x - y); const q = k => a[Math.floor(a.length * k)] * 1000; assert.ok(a.length > 50 && q(0.05) > -16 && q(0.95) < 45 && Math.abs(q(0.5)) < 18, `${bike} ${v0} m/s ${n}: ${q(0.05).toFixed(0)} / ${q(0.5).toFixed(0)} / ${q(0.95).toFixed(0)} mm`); }
  }
});
test('ışınlanan bisikletin yayları durur, eski kenarı unutulur', () => {
  const g = show(W, [...CESME, 8], () => ({}), 1.6, ({ A }) => { show.A = A; }), A = show.A; g.ph.place(10, 46.15, 4, 1.57, 0); for (let i = 0; i < 3; i++) { g.frame({}); A.pose(DT); } const w = A.wheels; assert.ok(Math.abs(w.shake) < 0.03 && Math.abs(w.heave) < 0.05 && Math.abs(w.roll) < 0.02 && w.compF < 0.5, JSON.stringify(w));
});
test('merdivende beden yaşar: baş varmadan basamaklara iner, biterken kalkar; iki an birbirinin aynısı değildir', () => {
  const look = new Vector3(), q = new Quaternion(), G = [], T = [], E = [], H = []; let before = null, flat = null;
  show(W, [...CESME, 7], () => ({}), 4.2, ({ A, P, t }) => {
    const rig = A.rider.rig, J = rig.J; look.set(0, 0, 1).applyQuaternion(q.copy(A.vf.quaternion).multiply(A.rider.pose.qh)); const gaze = Math.asin(look.y) * DEG; if (t < 0.12) flat = gaze; if (!P.stair.on && !G.length) before = gaze; if (P.stair.k < 0.98) return;
    G.push(gaze); at.copy(rig.pos[3]).sub(rig.pos[0]).applyQuaternion(A.vf.quaternion); T.push(Math.atan2(Math.hypot(at.x, at.z), at.y) * DEG); const u = J.S[0].distanceTo(J.W[0]); E.push(u); H.push(rig.pos[0].z);
  });
  assert.ok(before < flat - 4, `baş basamaktan önce inmedi: ${flat.toFixed(0)}° → ${before.toFixed(0)}°`); assert.ok(Math.max(...G) - Math.min(...G) > 6, `bakış donuk: ${Math.min(...G).toFixed(0)}..${Math.max(...G).toFixed(0)}°`); assert.ok(sd(T) > 1.2 && sd(E) > 0.006 && sd(H) > 0.004, `gövde ±${sd(T).toFixed(1)}°, kol ±${(sd(E) * 1000).toFixed(0)} mm, kalça ±${(sd(H) * 1000).toFixed(0)} mm`);
});
test('üç metrelik iniş seksen santimlikten kat kat ağırdır: gövde, çatal, kamera ve sarsıntı enerjiyle büyür', () => {
  assert.ok(heft(8.5) > 2.8 * heft(4.4) && heft(3.1) < 0.2); const m = {}; for (const h of [0.8, 3]) {
    const o = m[h] = { fork: 0, hips: [], arm: 9, dip: 0, jolt: 0 }; let down = false, y0 = 0, last = null, off = 0; drop(h, ({ A, P, camera, t }) => {
      if (P.airborne) { off ||= t; y0 = camera.position.y - P.pos.y; } if (off && !P.airborne && t > off + 0.2) down = true; if (!down) { last = null; return; } if (o.hips.push(A.rider.rig.pos[0].y) > 54) return false; const J = A.rider.rig.J;
      if (o.hips.length > 40) return; o.fork = Math.max(o.fork, A.wheels.compF); o.arm = Math.min(o.arm, J.S[0].distanceTo(J.W[0])); o.dip = Math.max(o.dip, y0 - (camera.position.y - P.pos.y)); const p = Math.asin(camera.getWorldDirection(at).y) * DEG; if (last !== null) o.jolt = Math.max(o.jolt, Math.abs(p - last)); last = p;
    }); const rest = o.hips.at(-1); o.low = o.hips.filter(y => y < rest - 0.08).length * DT; o.deep = rest - Math.min(...o.hips);
  }
  const a = m[0.8], b = m[3], s = k => `${k} ${a[k].toFixed(2)} → ${b[k].toFixed(2)}`; assert.ok(b.fork > 0.95 && a.fork < 0.9 && a.fork > 0.35, s('fork')); assert.ok(b.low > a.low * 1.5 && b.low > a.low + 0.1 && b.deep > a.deep + 0.02, `${s('low')}, ${s('deep')}`); assert.ok(b.arm < a.arm - 0.015, s('arm')); assert.ok(b.dip > a.dip * 1.8, s('dip')); assert.ok(b.jolt > a.jolt * 2 && b.jolt < 1.5, s('jolt'));
});
test('zıplama: dokununca beden hemen çöker, önce ön teker kalkar, inmeden yere paralel olur', () => {
  let dip = 0, first = 0, rear = 0, top = 0, last = 0, off = 0, land = null; const y0 = []; show(plain(), [0, 60, 0, 0, 7.5], (P, t) => ({ jump: t > 0.5 && t < 0.62 }), 1.7, ({ A, P, t }) => {
    const hip = A.rider.rig.pos[0].y, B = A.bike.points, lift = p => at.copy(p).applyMatrix4(A.vf.matrixWorld).y - 60 - R; if (t < 0.5) { y0.push(hip); return; } const h0 = y0.at(-1), f = lift(B.axleF), r = lift(B.axleR); if (!dip && hip < h0 - 0.008) dip = t - 0.5; if (!first && f > 0.06) first = t - 0.5; if (!rear && r > 0.06) rear = t - 0.5;
    top = Math.max(top, P.pitch * DEG); if (P.airborne) { off ||= t; last = P.pitch * DEG; } else if (off && land === null) land = last;
  });
  assert.ok(dip > 0 && dip < 0.06, `beden ${(dip * 1000).toFixed(0)} ms sonra çöktü`); assert.ok(first > 0 && first < 0.16 && rear - first > 0.02, `ön ${(first * 1000).toFixed(0)} ms, arka ${(rear * 1000).toFixed(0)} ms`); assert.ok(top > 8 && Math.abs(land) < 7, `en dik ${top.toFixed(0)}°, inerken ${land?.toFixed(0)}°`);
});
test('fren hissedilir: çatal dalar, kalça geriye gider, bisiklet kısa yolda durur', () => {
  let c0 = 0, z0 = 0, c = 0, z = 0; const g = show(plain(), [0, 60, 0, 0, 9], (P, t) => ({ brake: t > 0.6 ? 1 : 0 }), 1.5, ({ A, t }) => { const hz = A.rider.rig.pos[0].z; if (t < 0.6) { c0 = A.wheels.compF; z0 = hz; } else { c = Math.max(c, A.wheels.compF); z = Math.max(z, z0 - hz); } }, { auto: false }); assert.ok(c - c0 > 0.12 && z > 0.07, `çatal ${c0.toFixed(2)} → ${c.toFixed(2)}, kalça ${(z * 100).toFixed(0)} cm`); assert.ok(g.P.speed < 4);
});
test('gevşek zeminde sonuna dek kıran arkayı biraz kaydırır, asfaltta kaydırmaz; gidilen yol değişmez', () => {
  const turn = mat => { const w = plain(mat), g = createGame(w, { level: 'kolay', auto: false }), P = g.P; let slip = 0, n = 0; g.bus.on('skid', () => n++); g.ph.place(0, 60, 0, 0, 9); for (let t = 0; t < 1.6; t += DT) { g.frame({ steer: 1, pedal: true }); slip = Math.max(slip, Math.abs(P.slip)); } return { slip: slip * DEG, n, path: wrap(Math.atan2(P.vel.x, P.vel.z) - P.yaw) * DEG }; };
  const a = turn('asphalt'), b = turn('gravel'), c = turn('dirt'); assert.ok(a.slip < 0.5 && a.n === 0, JSON.stringify(a)); for (const q of [b, c]) assert.ok(q.slip > 2 && q.slip < 14 && q.n >= 1 && q.n <= 3 && Math.abs(q.path) < 15, JSON.stringify(q));
});
test('viraj: bisiklet bedenden çok yatar, dıştaki ayak aşağıdadır', () => {
  let bike = 0, body = 0, foot = 0; show(plain(), [0, 60, 0, 0, 8.5], (P, t) => ({ steer: t > 0.2 ? 0.9 : 0 }), 1.6, ({ A, P, t }) => { if (t < 1.4) return; const rig = A.rider.rig, B = A.bike.points; up.set(0, 1, 0).applyQuaternion(A.vf.quaternion); bike = Math.acos(up.y) * DEG; at.copy(rig.pos[3]).sub(rig.pos[0]).applyQuaternion(A.vf.quaternion); const side = at.x * Math.cos(P.yaw) - at.z * Math.sin(P.yaw); body = Math.atan2(Math.abs(side), Math.hypot(at.y, at.x * Math.sin(P.yaw) + at.z * Math.cos(P.yaw))) * DEG; foot = B.pedalR.y - B.pedalL.y; }, { auto: false }); assert.ok(bike > 24 && body < bike - 5, `bisiklet ${bike.toFixed(0)}°, gövde ${body.toFixed(0)}°`); assert.ok(foot < -0.2, 'sola dönerken sağ ayak aşağıda değil');
});
test('uzun uçuşta bisiklet sürücünün altında yana açılır, inmeden toplanır', () => {
  let most = 0, end = 0; drop(5, ({ A, P }) => { if (!P.airborne) return; up.set(1, 0, 0).applyQuaternion(A.vf.quaternion); const roll = Math.abs(Math.asin(up.y) * DEG); most = Math.max(most, roll); if (P.landing?.t < 0.06) end = roll; }); assert.ok(most > 4 && end < 3, `en çok ${most.toFixed(1)}°, inerken ${end.toFixed(1)}°`);
});
test('devrilen bisiklet kayarken döner, bir kez seker, durur', () => {
  let yaw = 0, was = 0, max = 0, lie = 0, still = 0; show(plain(), [0, 60, 0, 0, 9], () => ({ auto: false }), 2.6, ({ g, P, t }) => { if (P.mode !== 'crash') { if (lie) return false; if (t > 0.2) g.ph.crash('deneme', 9); was = P.yaw; return; } yaw += Math.abs(wrap(P.yaw - was)); still = Math.abs(wrap(P.yaw - was)); was = P.yaw; max = Math.max(max, Math.abs(P.lean)); lie = Math.abs(P.lean); }, { auto: false }); assert.ok(yaw * DEG > 20 && still < 1e-3, `${(yaw * DEG).toFixed(0)}° döndü`); assert.ok(lie > 1 && max < 1.75, `yatış ${lie.toFixed(2)}, en çok ${max.toFixed(2)}`);
});
test('kamera kesilmez: merdivende, atlayışta ve kasabada bir karede en çok bir buçuk derece döner', () => {
  const q = new Quaternion(), d = new Quaternion(); let n = 0; const T = W.world.transfers.find(t => t.id === 'c2'), S = [[[...CESME, 9], () => ({}), 4], [[T.from.x - Math.sin(T.from.yaw) * 4, T.from.y, T.from.z - Math.cos(T.from.yaw) * 4, T.from.yaw, T.minSpeed * 1.12], () => ({}), 3], [[10, 46.15, 4, 1.57, 8], (P, t) => ({ steer: Math.sin(t * 1.4), jump: t % 1.7 < 0.3 }), 7]];
  for (const [place, input, sec] of S) { let ok = false; show(W, place, input, sec, ({ P, camera, t }) => { if (P.mode !== 'ride') return false; d.copy(q); q.copy(camera.quaternion); if (ok && t > 0.1) { n++; const a = 2 * Math.acos(Math.min(1, Math.abs(d.dot(q)))) * DEG; assert.ok(a < 1.5, `${place[0]} ${t.toFixed(2)} sn: ${a.toFixed(2)}°`); } ok = true; }); } assert.ok(n > 500);
});
test('toprak tepeciğin dik yüzü duvardır: yanından giren bisiklet toprağın içinde kaybolmaz', () => {
  const { ground } = W, face = [], hit = {}, T = ground.tris.length / ground.sheetOf.length, Q = ground.tris;
  for (let i = 0; i < ground.nt && face.length < 60; i += 3) { // üstü düz, yanı dik biten toprak: kenarından beş metre dışarıda, ona dönük başlanır
    const o = i * T, x = Q[o] + (Q[o + 3] + Q[o + 6]) / 3, y = Q[o + 1] + (Q[o + 4] + Q[o + 7]) / 3, z = Q[o + 2] + (Q[o + 5] + Q[o + 8]) / 3; for (let a = 0; a < 8; a++) { const dx = Math.sin(a * 0.7854), dz = Math.cos(a * 0.7854), h = u => ground.height(x + dx * u, z + dz * u, y + 0.3), low = h(0.8); if (y - low < 0.85 || y - low > 1.4 || [1.6, 3, 5].some(u => Math.abs(h(u) - low) > 0.5) || ground.inside(x + dx * 3, low + 0.6, z + dz * 3)) continue; if (face.every(f => Math.hypot(f[0] - x, f[1] - z) > 6)) face.push([x + dx * 5, z + dz * 5, Math.atan2(-dx, -dz), h(5)]); break; }
  }
  assert.ok(face.length > 3, `${face.length} yüz bulundu`); let n = 0; for (const [x, z, yaw, y] of face) { const g = createGame(W, { level: 'kolay', auto: false }), P = g.P, y0 = ground.height(x, z, y + 1.5); if (Math.abs(y0 - y) > 1) continue; n++; g.ph.place(x, y0, z, yaw, 7); for (let t = 0; t < 1.2 && P.mode === 'ride'; t += DT) { g.frame({}); const deep = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([a, b]) => ground.height(P.pos.x + a, P.pos.z + b, P.pos.y + 1.4, hit) - P.pos.y > 0.7 && hit.solid?.kind === 4); assert.ok(!deep, `(${x.toFixed(0)}, ${z.toFixed(0)}) ${t.toFixed(2)} sn: bisiklet toprağın içinde`); } } assert.ok(n > 2, `${n} deneme`);
});
