// Bakışı parmakla çevirmek: core/look.js (parmaktan yola), camera.js gaze (yoldan görüntüye), geri alınan zıplama (physics.js takeBack)
import test from 'node:test'; import assert from 'node:assert/strict'; import { PerspectiveCamera, Vector3 } from 'three';
import { createLook, TIP, TURN, turnBy } from '../src/core/look.js'; import { createCamera } from '../src/game/camera.js'; import { wrap } from '../src/core/math.js';
import { makeWorld } from './feel-world.mjs'; import { createGame } from './feel-bots.mjs';
const W = makeWorld(), FLAT = [6, 160, -Math.PI / 2];

/** px'lik yolu ms'de çizer; ev: dokunuş olaylarının sıklığı (ms). -> kare kare dönülen toplam */
function drag(L, dx, dy, ms, fps, { ev = 10, hold = 0, up = true, id = 1, x0 = 400, y0 = 100 } = {}) {
  const dt = 1000 / fps, sum = [0, 0], steps = []; L.down(id, x0, y0); let t = 0, e = ev, x = 0; const frame = () => { const o = L.step(dt / 1000); sum[0] += o.x; sum[1] += o.y; steps.push(o.x); };
  while (t < ms) { t += dt; for (; e <= Math.min(t, ms) + 1e-6; e += ev) { x = e / ms; L.move(id, x0 + dx * x, y0 + dy * x); } frame(); } const at = sum[0]; for (let i = 0; i < hold / dt; i++) frame(); if (up) L.up(id); return { sum, steps, at, frame };
}
test('yol parmağınkidir: 30, 60 ve 120 karede aynı, ilk kareden başlar, 50 ms içinde yetişir, atlamadan akar', () => {
  for (const fps of [30, 60, 120]) {
    const L = createLook(), r = drag(L, 180, 60, 300, fps, { hold: 100 }); assert.ok(Math.abs(r.sum[0] - 180) < 0.6 && Math.abs(r.sum[1] - 60) < 0.4, `${fps}: ${r.sum}`); assert.ok(r.steps[fps > 100 ? 1 : 0] > 1.5, `${fps} ilk kare ${r.steps[0]}`);
    assert.ok(180 - r.at < 180 / 300 * 45, `${fps} parmak dururken geride ${180 - r.at} px`); const mid = r.steps.slice(4, Math.floor(0.3 * fps) - 1), m = mid.reduce((a, b) => a + b) / mid.length; for (const s of mid) assert.ok(Math.abs(s - m) < m * 0.35, `${fps} titrek ${mid.map(v => v.toFixed(1))}`);
  }
});
test('fırlatma: hızlı bırakılan kısa süre süzülür, durup kalkan yerinde kalır, yeni dokunuş durdurur; kare hızı yolu değiştirmez', () => {
  const run = (fps, hold) => { const L = createLook(), r = drag(L, 270, 0, 200, fps, { hold }); let n = 0; while (L.step(0) && n < fps * 2) { const a = r.sum[0]; r.frame(); if (Math.abs(r.sum[0] - a) < 0.05) break; n++; } return [r.sum[0] - 270, n / fps]; };
  const a = run(60, 0), b = run(30, 0), c = run(60, 160); assert.ok(a[0] > 90 && a[0] < 300 && a[1] < 1.1, `${a}`); assert.ok(Math.abs(a[0] - b[0]) < a[0] * 0.35, `${a} ${b}`); assert.ok(Math.abs(c[0]) < 3, `durup kalkan ${c}`);
  const L = createLook(), r = drag(L, 200, 0, 150, 60); r.frame(); L.down(2, 300, 90); for (let i = 0; i < 8; i++) r.frame(); const s = r.sum[0]; for (let i = 0; i < 20; i++) r.frame(); assert.ok(Math.abs(r.sum[0] - s) < 0.1, 'parmak konunca durmadı');
});
test('çift dokunuş, iki parmak: arkaya dön işareti bir kez; sürükleme ve tek dokunuş saymaz; açılan parmaklar yakınlaştırır, bakışı çevirmez', () => {
  const L = createLook(), wait = ms => { let b = 0; for (let t = 0; t < ms; t += 16) b += L.step(0.016).back ? 1 : 0; return b; }, tap = (x, y = 90) => { L.down(1, x, y); const b = wait(60); L.up(1); return b; };
  tap(300); let n = wait(120); tap(312); n += wait(600); assert.equal(n, 1); tap(300); assert.equal(wait(600), 0); tap(300); wait(60); tap(500); assert.equal(wait(600), 0, 'uzak iki dokunuş'); drag(L, 90, 0, 100, 60); assert.equal(wait(100), 0); drag(L, 90, 0, 100, 60); assert.equal(wait(1500), 0);
  L.down(1, 300, 100); L.down(2, 400, 100); let z = 1, x = 0; const see = () => { const o = L.step(0.016); z *= o.zoom; x += Math.abs(o.x); }; for (let i = 1; i <= 20; i++) { L.move(1, 300 - i * 2.5, 100); L.move(2, 400 + i * 2.5, 100); see(); } for (let i = 0; i < 12; i++) see(); assert.ok(Math.abs(z - 0.5) < 0.01 && x < 0.1, `${z} ${x}`);
  L.up(1); L.move(2, 470, 100); for (let i = 0; i < 12; i++) see(); assert.ok(Math.abs(x - 20) < 0.6, 'kalan parmak sıçramadan çevirir'); L.up(2); for (let i = 0; i < 20; i++) see(); assert.ok(x < 21, 'iki parmaktan sonra fırlamaz');
  const o = turnBy({ yaw: 0, pitch: 0 }, { x: 100, y: 1e4 }); assert.ok(Math.abs(o.yaw + 100 * TURN) < 1e-9 && o.pitch === -1.2); turnBy(o, { x: 0, y: -10 }); assert.ok(o.pitch > -1.2 + 9 * TIP, 'sınırda boşluk');
});

/* ---- Görüntü ---- */
const rig = (at = FLAT, v = 0, o = {}) => {
  const g = createGame(W, { level: 'kolay', ...o }), P = g.P, camera = new PerspectiveCamera(58, 844 / 390, 0.1, 100), input = { lookX: 0, lookY: 0, zoom: 1, looking: false, lookBack: false }, C = createCamera({ camera, ground: W.ground, input }), y = W.ground.height(at[0], at[1], at[3] ?? 60), look = new Vector3();
  g.ph.place(at[0], y, at[1], at[2], v); C.snap(P); if (g.missions.active) g.missions.abort();
  const R = { g, P, C, camera, input, step(inp = {}, dt = 1 / 60) { g.frame({ pedal: false, ...inp }, dt); C.update(dt, P); return R; }, run(sec, inp) { for (let i = 0; i < sec * 60; i++) R.step(inp); return R; },
    get yaw() { camera.getWorldDirection(look); return Math.atan2(look.x, look.z); }, get pitch() { return Math.asin(camera.getWorldDirection(look).y); }, get d() { return camera.position.distanceTo(P.pos); },
    /** Sürücü karenin neresinde (-1..1). */ get where() { camera.updateMatrixWorld(); return look.set(P.pos.x, P.pos.y + 1, P.pos.z).project(camera); } };
  for (let i = 0; i < 30; i++) R.step(); return R;
};
test('dururken: görüntü parmakla aynı karede ve onun kadar döner, 360 derece durmadan; sürücü hep ortada; bırakınca kaldığı yerde durur', () => {
  const R = rig(); let y = R.yaw, all = 0, most = 0; R.input.looking = true;
  for (let i = 0; i < 80; i++) { R.input.lookX = 14; R.step(); const e = wrap(R.yaw - y); y = R.yaw; all += e; most = Math.max(most, Math.abs(e + 14 * TURN)); assert.ok(Math.abs(R.where.x) < 0.12, `kare ${i} sürücü ${R.where.x}`); }
  assert.ok(Math.abs(all + 80 * 14 * TURN) < 0.12, `${all} beklenen ${-80 * 14 * TURN}`); assert.ok(most < 0.05, `karede sapma ${most}`); R.input.looking = false; y = R.yaw; R.run(6); assert.ok(Math.abs(wrap(R.yaw - y)) < 0.03, 'dururken geri döndü');
});
test('yukarı ve aşağı: yere yakından neredeyse tepeye; yerin altına inmez, sınırda boşluk yok', () => {
  const R = rig(), low = () => R.camera.position.y - W.ground.height(R.camera.position.x, R.camera.position.z, R.camera.position.y + 0.5); R.input.looking = true; let min = 9;
  for (let i = 0; i < 90; i++) { R.input.lookY = -12; R.step(); min = Math.min(min, low()); } assert.ok(min > 0.15 && low() < 0.75, `en alçak ${low()} en az ${min}`); for (let i = 0; i < 6; i++) { R.input.lookY = 12; R.step(); } const h = low(); assert.ok(h > 0.7, `sınırdan hemen ayrılmadı ${h}`);
  for (let i = 0; i < 90; i++) { R.input.lookY = 12; R.step(); } assert.ok(R.pitch < -1.1, `tepeden ${R.pitch}`); assert.ok(Math.abs(R.where.x) < 0.1 && Math.abs(R.where.y) < 0.6);
});
test('sürerken: parmak basılıyken dönmez, bırakınca 1,5 sn bekler, yumuşak süzülür; sürücü kareden çıkmaz; çift dokunuş hemen döner', () => {
  const go = { pedal: true }, R = rig(FLAT, 6); R.run(0.5, go); const rel = () => wrap(R.C.yaw - R.P.yaw), pan = (n, px) => { R.input.looking = true; for (let i = 0; i < n; i++) { R.input.lookX = px; R.step(go); } };
  pan(30, 10); const a = rel(); assert.ok(Math.abs(a) > 1.6, `${a}`); R.run(2, go); assert.ok(Math.abs(wrap(rel() - a)) < 0.12, 'basılıyken kaydı'); R.input.looking = false; R.run(1.3, go); assert.ok(Math.abs(wrap(rel() - a)) < 0.15, 'erken döndü'); let y = R.yaw, was = 0, jerk = 0; for (let i = 0; i < 90; i++) { R.step(go); const e = wrap(R.yaw - y); y = R.yaw; jerk = Math.max(jerk, Math.abs(e - was)); was = e; assert.ok(Math.abs(R.where.x) < 0.45, `sürücü ${R.where.x}`); }
  assert.ok(Math.abs(rel()) < 0.2, `dönmedi ${rel()}`); assert.ok(jerk < 0.03, `dönüş sarsak ${jerk}`); pan(20, 12); R.input.looking = false; R.input.lookBack = true; R.run(0.7, go); assert.ok(Math.abs(rel()) < 0.2, 'çift dokunuş');
});
test('kalkış ve merdiven bakışı beklemeden yola çevirir ama parmak basılıyken dokunmaz', () => {
  for (const held of [true, false]) { const R = rig(FLAT, 6); R.run(0.4, { pedal: true }); R.input.looking = true; for (let i = 0; i < 24; i++) { R.input.lookX = 12; R.step({ pedal: true }); } const a = Math.abs(wrap(R.C.yaw - R.P.yaw)); R.input.looking = held; R.P.vel.y = 7; R.P.pos.y += 0.3; R.run(0.75, {}); const b = Math.abs(wrap(R.C.yaw - R.P.yaw)); assert.ok(a > 1.5); assert.ok(held ? b > a - 0.25 : b < 0.35, `${held} ${a} -> ${b}`); }
});
test('duvar dibinde: kamera duvarın önünde kayar, içine girmez; geri çekilirken yumuşar', () => {
  let tried = 0; for (const [x, z] of [[6, 160], [-84, 32], [-54, 156], [-20, 160], [-100, 156], [40, 160]]) for (const yaw of [0, 1.57]) {
    const R = rig([x, z, yaw]); R.input.looking = true; const p = new Vector3(), dir = new Vector3(); let near = 9, away = 0, last = R.d; tried++;
    for (let i = 0; i < 130; i++) { R.input.lookX = 9; R.input.lookY = i % 40 < 20 ? 4 : -4; R.step(); const c = R.camera.position; assert.ok(!W.ground.inside?.(c.x, c.y, c.z), `${x},${z} içeride ${i}`); p.set(R.P.pos.x, R.P.pos.y + 1.15, R.P.pos.z); dir.copy(c).sub(p); const d = dir.length(); dir.multiplyScalar(1 / d); const free = W.ground.ray(p.x, p.y, p.z, dir.x, dir.y, dir.z, d + 0.1, 0.02); assert.ok(free > d - 0.06, `${x},${z} kare ${i}: duvar ${free}, kamera ${d}`); near = Math.min(near, d); away = Math.max(away, R.d - last); last = R.d; }
    assert.ok(away < 0.3, `${x},${z} geri sıçradı ${away}`);
  } assert.ok(tried);
});
test('iki parmak uzaklığı: 2,6 ile 9 m arası, sınırda boşluk yok, saklanır; yayan bakış kaldığı yerde durur', () => {
  const R = rig(); let kept = 0; R.C.onZoom = z => { kept = z; }; for (let i = 0; i < 40; i++) { R.input.zoom = 1.06; R.step(); } R.run(2); assert.ok(R.C.zoom > 2.5 && R.C.zoom < 2.8, `${R.C.zoom}`); assert.equal(kept, R.C.zoom); assert.ok(R.d > 6 && R.d < 10, `${R.d}`); R.input.zoom = 0.9; R.step(); assert.ok(R.C.zoom < 2.5, 'sınırda takıldı'); for (let i = 0; i < 60; i++) { R.input.zoom = 0.94; R.step(); } R.run(2); assert.ok(R.d > 2.2 && R.d < 3.6, `${R.d}`);
  R.input.zoom = 1; assert.ok(R.g.ph.dismount()); R.run(0.5); R.input.lookX = 200; R.step(); const y = R.C.yaw; R.run(4, { moveY: 1 }); assert.ok(Math.abs(wrap(R.C.yaw - y)) < 0.02, 'yayan bakış kaydı'); R.input.lookBack = true; R.run(1); assert.ok(Math.abs(wrap(R.C.yaw - R.P.yaw)) < 0.1, 'yayan çift dokunuş');
});

test('geri alınan zıplama: bir karış kalkmadan yere değer, düşürmez, kurulan boşa gider; hesaplı uçuşa dokunmaz', () => {
  for (const level of ['kolay', 'normal']) { const g = createGame(W, { level }), P = g.P; g.ph.place(FLAT[0], W.ground.height(FLAT[0], FLAT[1], 60), FLAT[1], FLAT[2], 6); g.missions.active && g.missions.abort(); let crash = 0, top = 0, jumps = 0; g.bus.on('crash', () => crash++); for (let i = 0; i < 40; i++) g.frame({}); const y0 = P.pos.y; g.bus.on('jump', () => jumps++);
    for (let i = 0; i < 70; i++) { g.frame({ jump: level === 'kolay' ? i < 2 : i < 6, hold: i < 6, undo: i === 6 || i === 7 }); top = Math.max(top, P.pos.y - y0); } assert.ok(top < 0.24, `${level} ${top}`); assert.ok(!crash && !P.airborne && P.charge === 0); assert.equal(jumps, level === 'kolay' ? 1 : 0); }
});
