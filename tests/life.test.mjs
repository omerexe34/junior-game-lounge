import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { buildHeadless } from '../dev/town-headless.mjs';
const ctx2d = new Proxy({}, { get: (_, k) => (k === 'measureText' ? t => ({ width: t.length * 24 }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
const { createLife, createFloor } = await import('../src/world/life.js'), { lineCount, LINES } = await import('../src/world/life-talk.js');
const { ground, town } = buildHeadless(), world = { ...town }, scene = new THREE.Scene(), ears = {}, life = createLife({ scene, world, ground, quality: { level: 'high' }, bus: { on: (k, f) => { ears[k] = f; } } });
const cam = new THREE.PerspectiveCamera(), P = { mode: 'ride', pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, speed: 0, airborne: false, height: 0, spin: 0, flip: 0, airTime: 0 }, view = { camera: cam, player: P, time: 0 };
const step = dt => { cam.position.set(P.pos.x - Math.sin(P.yaw) * 5, P.pos.y + 2, P.pos.z - Math.cos(P.yaw) * 5); cam.lookAt(P.pos); cam.updateMatrixWorld(); view.time += dt; view.cues && (view.cues.n = 0); life.update(dt, view); };
console.log(JSON.stringify(life.stats), 'yol', world.walkPaths.length, 'replik', lineCount());

test('kadro ve replik sayısı', () => { assert.ok(life.stats.people >= 14); assert.ok(life.stats.cars >= 3); assert.ok(lineCount() >= 25); for (const g in LINES) for (const v in LINES[g]) for (const s of LINES[g][v]) assert.ok(s.length <= 34, s); });
test('duvardan geçilmez, düşülmez; 90 sn kendi hâlinde', () => {
  P.pos.set(10, 27, 18); const c = {}; let worst = 0, moved = 0; const x0 = life.walkers.list.map(w => [w.x, w.z]);
  for (let i = 0; i < 90 * 30; i++) { step(1 / 30); if (i % 6) continue; for (const w of life.walkers.list) { assert.ok(Number.isFinite(w.x + w.y + w.z + w.yaw)); ground.collide(w.x, w.z, 0.2, w.y + 0.5, w.y + 1.5, c); if (c.hit) worst = Math.max(worst, c.depth); assert.ok(Math.abs(ground.height(w.x, w.z, w.y + 0.7) - w.y) < 0.75, `yaya zeminden kopuk ${w.x} ${w.y} ${w.z}`); } }
  life.walkers.list.forEach((w, i) => { if (Math.hypot(w.x - x0[i][0], w.z - x0[i][1]) > 3) moved++; }); assert.ok(worst < 0.1, 'duvara girme ' + worst); assert.ok(moved > 12, 'hareket eden ' + moved);
});
test('bisiklet yayaya çarpamaz: üstlerine 300 dalış', () => {
  let min = 9, hops = 0, close = 0; const W = life.walkers.list; let seed = 5; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 300; n++) { const w = W[n % W.length], a = R() * 6.283, v = 4 + R() * 9; P.yaw = a; P.vel.set(Math.sin(a) * v, 0, Math.cos(a) * v); P.speed = v; P.pos.set(w.x - Math.sin(a) * v * 1.6, w.y, w.z - Math.cos(a) * v * 1.6);
    for (let i = 0; i < 150; i++) { P.pos.addScaledVector(P.vel, 1 / 60); step(1 / 60); for (const q of W) { if (Math.abs(q.y - P.pos.y) > 1.4) continue; const fx = Math.sin(a), fz = Math.cos(a), k = Math.max(-0.6, Math.min(0.6, (q.x - P.pos.x) * fx + (q.z - P.pos.z) * fz)), d = Math.hypot(q.x - P.pos.x - fx * k, q.z - P.pos.z - fz * k); if (d < min) min = d; if (d < 0.6) close++; } if (w.mode === 'hop') hops = Math.max(hops, 1); } }
  console.log('en yakın geçiş', min.toFixed(2), 'm; 0.6 m altı kare', close); assert.ok(close < 60, 'çok yakın kare ' + close); assert.ok(hops);
});
test('zil çalınca, büyük harekette ve düşünce yayalar karşılık verir', () => {
  const W = life.walkers.list, w = W.find(q => q.mode === 'walk' && !q.gone), at = u => { P.yaw = w.yaw; P.pos.set(w.x - Math.sin(w.yaw) * u, w.y, w.z - Math.cos(w.yaw) * u); }; P.vel.set(0, 0, 0); P.speed = 0; at(6); step(1 / 60); w.act = 0; at(6); ears.bell(); step(1 / 60); assert.ok(w.mode === 'hop' || w.act > 0, 'zili duymadı');
  for (const q of W) q.cheer = 0; P.airborne = true; P.spin = 6; P.flip = 6; P.airTime = 1.4; at(6); step(1 / 60); P.airborne = false; step(1 / 60); P.spin = P.flip = P.airTime = 0; assert.ok(W.some(q => q.cheer > 0), 'alkışlamadı'); P.mode = 'crash'; at(6); step(1 / 60); P.mode = 'ride'; assert.ok(W.some(q => q.act > 0 && q.actK === 'fear'), 'üzülmedi');
});
test('araç oyuncunun önünde durur ve katıdır', () => {
  let s = 0; P.vel.set(0, 0, 0); P.speed = 0; P.pos.set(0, 60, -20); for (let i = 0; i < 60; i++) step(1 / 30);
  const K = life.traffic.cars, bos = q => Math.min(99, ...K.filter(o => o !== q && o.p === q.p).map(o => (o.s - q.s + q.p.L) % q.p.L)), c = K.filter(q => q.v > 1).sort((a, b) => bos(b) - bos(a))[0]; // önü boş araç: oyuncu başka aracın üstüne konmaz
  const k = Math.round((c.s + 16) / c.p.L * c.p.N) % c.p.N; P.pos.set(c.p.X[k], c.p.Y[k], c.p.Z[k]); const v0 = c.v; for (let i = 0; i < 300; i++) { step(1 / 30); if (c.v === 0) s++; }
  const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); console.log('araç', v0.toFixed(1), 'm/s iken durdu, merkez mesafesi', d.toFixed(1), 'korna sayacı', c.honk.toFixed(1)); assert.ok(v0 > 1 && s > 100, `durmadı v=${c.v}`); assert.ok(d > c.d.L / 2 + 0.8 && d < 8);
  const o = {}; life.collide(c.x, c.z + 0, 0.3, c.y + 0.3, c.y + 1, o); assert.ok(o.hit && o.solid === c); const p = life.collide(c.x + Math.cos(c.yaw) * (c.d.W / 2 + 0.2), c.z - Math.sin(c.yaw) * (c.d.W / 2 + 0.2), 0.3, c.y + 0.3, c.y + 1, {}); assert.ok(p.hit && Math.abs(p.depth - 0.1) < 0.02);
});
test('yük değişince göz önündeki kimse ansızın kaybolmaz, belirmez', () => {
  const W = life.walkers.list, C = life.cats.cats, seen = q => q.lod && Math.hypot(q.x - cam.position.x, q.z - cam.position.z) < 18; let gelen = 0; P.vel.set(0, 0, 0); P.speed = 0;
  for (const q of [W[W.length - 1], C[C.length - 1]]) {
    P.yaw = 0; P.pos.set(q.x, q.y, q.z - 3); life.setDetail(2); for (let i = 0; i < 40; i++) step(1 / 30); P.pos.set(q.x, q.y, q.z - 3); step(1 / 30); assert.ok(seen(q), 'göz önünde değil'); life.setDetail(0); step(1 / 30); step(1 / 30); assert.ok(q.lod, 'göz önündeyken kayboldu');
    P.yaw = Math.PI; for (let i = 0; i < 40; i++) { P.pos.set(q.x, q.y, q.z - 40); step(1 / 30); } assert.equal(q.lod, 0, 'gözden uzakken çekilmedi'); P.yaw = 0; for (let i = 0; i < 20; i++) { P.pos.set(q.x, q.y, q.z - 3); step(1 / 30); } assert.equal(q.lod, 0);
    life.setDetail(2); for (let i = 0; i < 40; i++) step(1 / 30); if (q.lod) gelen++; P.yaw = Math.PI; for (let i = 0; i < 40; i++) { P.pos.set(q.x, q.y, q.z - 40); step(1 / 30); } P.yaw = 0; for (let i = 0; i < 6; i++) { P.pos.set(q.x, q.y, q.z - 3); step(1 / 30); } assert.ok(q.lod, 'geri gelmedi');
  }
  assert.equal(gelen, 0, 'göz önünde belirdi');
});
test('kare maliyeti', () => { const t = performance.now(); for (let i = 0; i < 600; i++) step(1 / 60); const ms = (performance.now() - t) / 600; console.log('update', ms.toFixed(3), 'ms/kare'); assert.ok(ms < 3); });
test('sohbet edenlerden biri kaçınca öteki boşluğa konuşmaz, yürümeye döner', () => {
  let n = 0; P.vel.set(0, 0, 0); P.speed = 0; for (let i = 0; i < 600 * 30 && n < 2; i++) { step(1 / 30); const w = life.walkers.list.find(q => q.mode === 'chat' && q.mate?.mate === q && !q.gone); if (!w) continue; const m = w.mate; w.mate = null; w.mode = 'hop'; w.hopT = 0; w.hopD = 0.42; w.vx = w.vz = 1; w.scared = true; let yurudu = false; for (let k = 0; k < 30; k++) { step(1 / 30); yurudu ||= m.mode === 'walk'; } if (m.mode === 'chat') assert.ok(m.mate !== w && m.mate?.mate === m, 'eşi olmadan konuşuyor'); else { assert.ok(yurudu, 'yürümeye dönmedi: ' + m.mode); assert.equal(m.mate, null); n++; } } // yoldan geçen biriyle yeni sohbete başlamış, ya da yürüyüp yolun ucunda durmuş olabilir
  assert.ok(n, 'sohbet eden çıkmadı');
});
test('sürücüden ayrılan bisikletin altında kendi lekesi, sürücünün altında kendininki olur', () => {
  const at = shadows => { // lekelerin yeri: oyuncununkiler listenin son dördüdür
    const sc = new THREE.Scene(), L = createLife({ scene: sc, world, ground, quality: { level: 'low', lean: !shadows, shadows }, bus: null }), D = sc.getObjectByName('temas').instanceMatrix.array, n = D.length / 16;
    return { L, spots: () => [4, 3, 2, 1].map(k => D.subarray((n - k) * 16, (n - k + 1) * 16)).filter(m => m[15]).map(m => [m[12], m[14]]) };
  };
  const pose = (mode, body, bike) => ({ camera: cam, time: 0, fallen: new THREE.Vector3(body, 2, 168), player: { ...P, mode, pos: new THREE.Vector3(mode === 'walk' ? body : bike, 2, 168), bikePos: new THREE.Vector3(bike, 2, 168), bikeYaw: 1 } });
  const seen = (S, v) => { S.L.update(1 / 60, v); return S.spots().map(q => +q[0].toFixed(1)); }, off = at(false), on = at(true); cam.position.set(-10, 5, 160); cam.updateMatrixWorld();
  for (const yaw of [0, 1.2]) { const v = pose('ride', -10, -10); v.player.yaw = yaw; assert.equal(seen(off, v).length, 4); const [w, f, r] = off.spots(); // binerken: yumuşak gölge güneşin tersinde, iki koyu leke tekerlerin altında, bir yumuşak leke de bisikletin altında
    assert.ok(Math.hypot(w[0] + 10, w[1] - 168) < 1.3 && Math.abs(f[0] - r[0] - 1.15 * Math.sin(yaw)) < 0.01 && Math.abs(f[1] - r[1] - 1.15 * Math.cos(yaw)) < 0.01, 'koyu lekeler tekerlerin altında değil'); }
  assert.deepEqual(seen(on, pose('ride', -10, -10)), [-10, -10, -10], 'gölgeli ayarda da bisiklet yere oturur: duvarın gölgesinde kendi gölgesi yoktur');
  { const x = seen(off, pose('walk', -10, -14)); assert.ok(x[1] === -10 && x[3] === -14 && Math.abs(x[0] + 10) < 1.4 && Math.abs(x[2] + 14) < 1.4, `yürürken ${x}`); } assert.deepEqual(seen(on, pose('walk', -10, -14)), [-14, -14], 'gölgeli ayarda yalnız uzakta kalan bisiklet');
  { const x = seen(off, pose('crash', -10, -14)); assert.ok(x[1] === -10 && x[3] === -14 && Math.abs(x[0] + 10) < 1.4 && Math.abs(x[2] + 14) < 1.4, `düşünce ${x}`); } assert.deepEqual(seen(on, pose('crash', -10, -14)), [-14, -14]); assert.deepEqual(seen(on, pose('walk', -10, -11)), [], 'yan yanayken ikisi de gölge penceresinde');
  for (const lean of [1.24, -1.24]) { const v = pose('crash', -10, -14); v.player.yaw = 0; v.player.lean = lean; const x = seen(off, v)[2] + 14; assert.ok(x * Math.sign(lean) > 0.3 && Math.abs(x) < 0.6, `devrilen bisikletin lekesi yattığı yanda değil: ${x}`); }
});
test('kasabalılar iç içe girmez, bir adım aralıkla konuşur, ayakları kaymaz', () => {
  const W = life.walkers.list, sure = new Map(); let sohbet = 0, kayma = 0, adim = 0; P.vel.set(0, 0, 0); P.speed = 0;
  for (const [ad, x, z] of [['çarşı', -10, 121], ['üst mahalle', -30, -60], ['meydan', 26, 94]]) {
    let icice = 0; P.pos.set(x, ground.height(x, z, 60), z); for (let i = 0; i < 90; i++) step(1 / 30);
    for (let i = 0; i < 3600; i++) {
      const once = W.map(w => [w.x, w.z, w.mode]); let dip = 0; P.yaw = i * 0.01; step(1 / 30);
      W.forEach((p, a) => {
        if (p.gone || !p.lod) return; const [x0, z0, m0] = once[a], v = p.v / 30, s = Math.hypot(p.x - x0 - Math.sin(p.yaw) * v, p.z - z0 - Math.cos(p.yaw) * v); if (p.mode === 'walk' && m0 === 'walk' && p.beat < 0.02 && s < 0.3) { adim++; kayma += s * 30; }
        for (let b = a + 1; b < W.length; b++) {
          const q = W[b], k = a * 100 + b, d = Math.hypot(p.x - q.x, p.z - q.z); if (q.gone || !q.lod || Math.abs(p.y - q.y) > 1) continue; if (d < 0.42) dip = 1; if (p.mode !== 'chat' || p.mate !== q) { sure.delete(k); continue; }
          const t = sure.get(k) || 0; sure.set(k, t + 1); if (!t) { sohbet++; assert.ok(d > 0.7 && d < 1.75, 'sohbet başlangıcı ' + d); } else if (t > 45) assert.ok(d > 0.75 && d < 1.2, 'sohbet aralığı ' + d);
        }
      }); icice += dip;
    } assert.ok(icice / 3600 < 0.02, `${ad}: sürenin %${(icice / 36).toFixed(1)}'inde iç içe duran var`);
  } console.log('sohbet', sohbet, 'ayak kayması', (kayma / adim).toFixed(3), 'm/s'); assert.ok(sohbet > 20, 'sohbet azaldı ' + sohbet); assert.ok(kayma / adim < 0.08, 'ayak kayıyor ' + kayma / adim);
});
test('araç eğimli yola dört tekeriyle basar; lekesi yolun altında kalmaz, havada da durmaz', () => {
  const yol = createFloor(ground), D = scene.getObjectByName('temas').instanceMatrix.array, m = new THREE.Matrix4(), v = new THREE.Vector3(); P.vel.set(0, 0, 0); P.speed = P.yaw = 0;
  for (const c of life.traffic.cars) {
    let n = 0, alt = 0, boy = 0, teker = 0; for (let i = 0; i < 7200; i++) {
      P.pos.set(c.x, c.y + 30, c.z + 5); step(1 / 60); if (i < 60 || i % 12) continue; let k = 0; while (Math.abs(D[k * 16 + 12] - c.x) + Math.abs(D[k * 16 + 14] - c.z) > 0.01) k++; m.fromArray(D, k * 16); n++;
      for (let j = 0; j < 25; j++) { v.set((j % 5 - 2) * 0.35, 0, (Math.floor(j / 5) - 2) * 0.35).applyMatrix4(m); const h = v.y - yol.height(v.x, v.z, v.y + 0.3); if (h < -0.004) alt++; boy += h; }
      for (const [u, w] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const a = u * c.d.W * 0.42, b = w * c.d.axle / 2, y = c.y + Math.tan(c.bank) * a - Math.tan(c.pitch) * b; teker += Math.abs(y - yol.height(c.x + a * c.c + b * c.sn, c.z - a * c.sn + b * c.c, y + 0.3)); }
    } console.log(c.d.kind, `gömülü %${(alt / n * 4).toFixed(1)}, yerden ${(boy / n * 4).toFixed(1)} cm, teker sapması ${(teker / n * 25).toFixed(1)} cm`); assert.ok(alt / n / 25 < 0.01, 'leke yolun altında'); assert.ok(boy / n / 25 < 0.04, 'leke havada'); assert.ok(teker / n / 4 < 0.01, 'teker yere basmıyor');
  }
});
test('bisikletinin üstünde duran oyuncuya gelen kasabalı yerinde saymaz: dolaşır ya da döner', () => {
  const L = createLife({ scene: new THREE.Scene(), world, ground, quality: { level: 'mid' }, bus: null }), W = L.walkers.list, keep = P.pos.clone(), yaw0 = P.yaw; let worst = 0, past = 0, n = 0; P.vel.set(0, 0, 0); P.speed = 0; P.mode = 'ride';
  for (let i = 0; i < W.length; i++) for (const turn of [0, Math.PI / 2]) {
    const w = W[i]; if (w.gone) continue; P.pos.set(w.x + 40, w.y, w.z + 40); for (let k = 0; k < 30; k++) { cam.position.set(w.x, w.y + 30, w.z - 30); cam.lookAt(w.x, w.y, w.z); cam.updateMatrixWorld(); L.update(1 / 30, { camera: cam, player: P, time: 0 }); } if (w.mode !== 'walk') continue;
    const x = w.x + Math.sin(w.yaw) * 5, z = w.z + Math.cos(w.yaw) * 5, y = ground.height(x, z, w.y + 1); if (Math.abs(y - w.y) > 0.6 || ground.inside(x, y + 1, z)) continue; P.pos.set(x, y, z); P.yaw = w.yaw + turn; n++; let still = 0, last = [w.x, w.z], t0 = 0;
    for (let k = 0; k < 30 * 20; k++) { L.update(1 / 30, { camera: cam, player: P, time: k / 30 }); if (w.mode !== 'walk' || w.act > 0 || w.cheer > 0) { last = [w.x, w.z]; t0 = k; continue; } if (Math.hypot(w.x - last[0], w.z - last[1]) > 0.35) { last = [w.x, w.z]; t0 = k; } still = Math.max(still, (k - t0) / 30); } worst = Math.max(worst, still);
  }
  P.pos.copy(keep); P.yaw = yaw0; assert.ok(n > 8, `${n} deneme`); assert.ok(worst < 2.4, `en uzun yerinde sayma ${worst.toFixed(1)} sn`);
});
test('yan yana iki kişi aynı anda konuşunca balonlar üst üste binmez', async () => {
  const { createTalk } = await import('../src/world/life-talk.js'), sc = new THREE.Scene(), T = createTalk({ scene: sc, n: 3 }), eye = { x: 0, y: 2, z: 0 };
  for (const [a, b] of [[{ x: 0, y: 0, z: 8 }, { x: 0.7, y: 0, z: 8.4 }], [{ x: 0, y: 0, z: 14 }, { x: 0.3, y: 0, z: 7 }], [{ x: -2, y: 0, z: 6 }, { x: 6, y: 0, z: 9 }]]) {
    for (const s of T.slots) { s.t = 0; s.who = null; } T.say('selam', 'teyze', a); for (let i = 0; i < 20; i++) T.update(1 / 60, eye); T.say('selam', 'amca', b); let sprites = [];
    for (let i = 0; i < 40; i++) { T.update(1 / 60, eye); sprites = T.slots.filter(s => s.t > 0); assert.equal(sprites.length, 2); if (i < 6) continue; const box = q => { const p = q.s.position, d = Math.hypot(p.x, p.z), k = q.s.scale; return { x: Math.atan2(p.x, p.z), w: k.x * q.w / d / 2, lo: (p.y - 2) / d, hi: (p.y - 2 + k.y) / d }; }, [m, n] = sprites.map(box); assert.ok(Math.abs(m.x - n.x) > m.w + n.w - 0.03 || m.lo > n.hi - 0.02 || n.lo > m.hi - 0.02, 'balonlar çakışıyor'); }
    if (b.x === 6) assert.ok(sprites.every(s => Math.abs(s.lift) < 1e-3), 'uzak duranların balonu yerinde kalır');
  }
});
test('güvercinler: bisiklet hızla gelince hep birden havalanır, başka bir meydana düz konar', () => {
  const F = life.flock, B = F.birds, said = () => view.cues.list.slice(0, view.cues.n).map(q => q.name), hava = new THREE.Vector3(), c = {}; assert.ok(F.spots.length > 20 && B.length >= 7); let kalkis = 0, konus = 0, ters = 0;
  for (let n = 0; n < 14; n++) {
    const at = [B[0].x - B[0].ox, B[0].y, B[0].z - B[0].oz], a = n * 1.1, v = 6 + n % 4 * 2, go = i => { P.pos.set(at[0] - Math.sin(a) * (16 - v * i / 60), at[1], at[2] - Math.cos(a) * (16 - v * i / 60)); }; P.yaw = a; P.speed = v; P.vel.set(Math.sin(a) * v, 0, Math.cos(a) * v); go(0); step(1 / 60); if (F.up) continue; // sürü bu sıçramada zaten taşınmış
    let ses = 0, i = 0; for (; i < 1200 / v; i++) { go(i); step(1 / 60); if (said().includes('suru')) ses++; } if (!F.up) continue; kalkis++; assert.equal(ses, 1, 'kanat sesi bir kez'); assert.ok(B.filter(b => b.air && b.y > at[1] + 1.2).length > B.length * 0.8, 'yerde kalan var');
    for (const b of B) if ((b.x - at[0]) * Math.sin(a) + (b.z - at[2]) * Math.cos(a) < 0) ters++;
    P.vel.set(0, 0, 0); P.speed = 0; for (i = 0; i < 25 * 30 && F.up; i++) step(1 / 30); assert.ok(!F.up, 'konmadı'); konus++; assert.ok(Math.hypot(B[0].x - at[0], B[0].z - at[2]) > 8, 'aynı yere döndü');
    for (const b of B) { assert.ok(Math.abs(ground.height(b.x, b.z, b.y + 0.5) - b.y) < 0.15, 'havada ya da gömülü'); ground.collide(b.x, b.z, 0.12, b.y + 0.2, b.y + 0.6, c); assert.ok(!c.hit, 'duvarın içinde'); hava.set(b.x, b.y, b.z); assert.ok(Number.isFinite(hava.length())); }
  } P.speed = 0; P.vel.set(0, 0, 0); console.log('kalkış', kalkis, 'konuş', konus, 'arkaya kaçan', ters); assert.ok(kalkis > 6 && konus === kalkis); assert.ok(ters < kalkis * B.length * 0.1, 'kuşlar bisikletin üstüne uçuyor');
});
test('uçan sürücüye dönüp kollarını kaldırırlar, büyük inişte bağırırlar; kedi yana sıçrar', () => {
  const W = life.walkers.list, w = W.find(q => q.mode === 'walk' && !q.gone), said = new Set(), hear = () => { for (let i = 0; i < view.cues.n; i++) said.add(view.cues.list[i].name); }, near = () => W.filter(q => !q.gone && q.mode !== 'hop' && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < 26); P.vel.set(0, 0, 0); P.speed = 0; P.airborne = false; P.yaw = w.yaw + 2; for (let i = 0; i < 100; i++) { P.pos.set(w.x + 7, w.y, w.z); step(1 / 30); }
  const y0 = P.pos.y; P.airborne = true; for (let i = 1; i <= 42; i++) { P.airTime = i / 60; P.flip = i * 0.15; P.pos.y = y0 + 3 * Math.sin(i / 42 * Math.PI); step(1 / 60); hear(); } assert.ok(said.has('hey'), 'kimse seslenmedi'); const N = near(); assert.ok(N.length); assert.ok(N.some(q => q.joy > 0.5 || q.point > 0.5), 'kol kalkmadı');
  assert.ok(N.filter(q => q.act > 0).every(q => Math.abs(Math.atan2(Math.sin(Math.atan2(P.pos.x - q.x, P.pos.z - q.z) - q.yaw), Math.cos(Math.atan2(P.pos.x - q.x, P.pos.z - q.z) - q.yaw))) < 0.7), 'sürücüye dönmedi');
  P.airborne = false; P.flip = P.airTime = 0; step(1 / 60); hear(); assert.ok(said.has('sevinc'), 'sevinç sesi yok'); for (let i = 0; i < 90; i++) step(1 / 30);
  const k = life.cats.cats.find(q => q.mode !== 'run' && !q.gone), x = k.x, z = k.z; let top = 0; P.yaw = 0.4; P.vel.set(Math.sin(0.4) * 8, 0, Math.cos(0.4) * 8); P.speed = 8; const D = life.meshes[0].boneData, o = k.d.base * 16; for (let i = 0; i < 70; i++) { P.pos.set(x - Math.sin(0.4) * (6 - i * 0.13), k.y, z - Math.cos(0.4) * (6 - i * 0.13)); step(1 / 60); if (k.leap < 1) top = Math.max(top, D[o + 13] - k.y); }
  assert.ok(top > 0.35, `sıçrama ${top.toFixed(2)} m`); assert.ok(Math.hypot(k.x - x, k.z - z) > 1.5, 'kaçmadı'); P.vel.set(0, 0, 0); P.speed = 0;
});
test('bankta oturanın yanına yakındaki kedi gelir, kalkınca evine döner', () => {
  P.vel.set(0, 0, 0); P.speed = 0; let n = 0; for (const c of life.cats.cats) { if (c.gone || n > 2) continue; const x0 = c.hx, z0 = c.hz; let at = null; for (let a = 0; a < 6.2 && !at; a += 0.4) { const x = c.hx + Math.sin(a) * 4, z = c.hz + Math.cos(a) * 4; P.pos.set(x + Math.sin(a) * 5, c.hy, z + Math.cos(a) * 5); for (let i = 0; i < 4; i++) step(1 / 30); if ((c.mode === 'sit' || c.mode === 'sleep') && life.cats.visit(x, c.hy, z) === c) at = [x, z]; else life.cats.leave(); }
    if (!at) continue; n++; const far = Math.hypot(c.x - at[0], c.z - at[1]); for (let i = 0; i < 30 * (far / 0.7 + 4); i++) step(1 / 30); /* 13 m öteden de gelir, saniyede 0,7 m yürür */ assert.ok(Math.hypot(c.x - at[0], c.z - at[1]) < 0.8, `gelmedi ${Math.hypot(c.x - at[0], c.z - at[1]).toFixed(1)}`); life.cats.leave(); assert.ok(Math.hypot(c.hx - x0, c.hz - z0) < 1e-9); } console.log('çağrılan kedi', n); assert.ok(n > 0);
});
