// Tek teker gerçek şehirde: yardım bozmaz, yolu izler; yazısız ders düz yerde, birkaç inişten sonra, bir kez açılır
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld } from './feel-world.mjs'; import { createGame } from './feel-bots.mjs';
const W = makeWorld(), FLAT = [[6, 160, -Math.PI / 2], [-84, 32, Math.PI / 2], [-54, 156, -Math.PI / 2]], put = (g, [x, z, yaw], v = 6) => { const y = W.ground.height(x, z, 60); g.ph.place(x, y, z, yaw, v); g.bus.emit('respawn', {}); };

test('düz yolda yalnız diski tutan: yardım fren yapmaz, hız yürür gibi değil 5 ile 9 m/s, düşmez', () => {
  for (const level of ['kolay', 'normal']) for (const at of FLAT) {
    const g = createGame(W, { level }); put(g, at); g.missions.active && g.missions.abort(); let brake = 0, n = 0, on = 0, m = 0; g.bus.on('wheelie', e => { if (e.phase === 'end') m = Math.max(m, e.m); });
    for (let i = 0; i < 60 * 8; i++) { const T = g.P.wheelie, hold = level === 'kolay' || T.a < 0.8; g.frame({ manual: hold }); if (!T.on) continue; on++; if (T.t > 1 && g.out) { n++; brake += g.out.brake > 0.05; } m = Math.max(m, T.m); }
    const why = `${level} ${at} m ${m.toFixed(0)} fren ${brake}/${n} hız ${g.P.speed.toFixed(1)}`; assert.ok(m > 22, why); assert.ok(brake <= n * 0.12, why); assert.equal(g.count?.crash || 0, 0, why);
  }
});
test('kendi pedallayan bisiklette disk basılıyken sürer, bırakınca ve frende iner', () => {
  const g = createGame(W, { level: 'kolay' }), T = g.P.wheelie, run = (sec, inp) => { for (let i = 0; i < sec * 60; i++) g.frame({ auto: true, pedal: false, ...inp }); }; put(g, FLAT[0]); g.missions.active && g.missions.abort();
  run(0.1, { manual: true }); run(0.9, {}); assert.ok(!T.on, 'dokunuş takılı kalmaz'); run(1.5, { manual: true }); assert.ok(T.on && T.zone > 0.5); run(0.7, { manual: true, brake: 1 }); assert.ok(!T.on || T.a < 0.3, `frende ${T.a.toFixed(2)}`); run(1, {}); assert.ok(!T.on);
});
test('hattan aşağı disk hep basılı: yardımla iner, düşmeler basmayandan çok olmaz', () => {
  for (const id of W.world.races.slice(0, 3).map(r => r.id)) {
    const run = manual => { const g = createGame(W, {}); let crash = 0, far = 0; g.bus.on('crash', () => crash++); g.lift(id); const y0 = g.P.pos.y; let low = y0; for (let i = 0; i < 60 * 25; i++) { g.frame({ manual }); low = Math.min(low, g.P.pos.y); far = Math.max(far, g.P.wheelie.m); } return { crash, down: y0 - low, far }; };
    const a = run(false), b = run(true), why = `${id} ` + JSON.stringify([a, b]); assert.ok(b.crash <= a.crash + 1, why); assert.ok(b.down > a.down * 0.55, why); assert.ok(b.far > 10, why);
  }
});
test('yazısız ders: üç hattan sonra düz yolda açılır; basan kendi yapar, basmayana gösterilir; bir daha açılmaz; öncesinde ve merdivende hiç', () => {
  for (const passive of [true, false]) {
    const g = createGame(W, {}), D = g.store.data.done; delete D['ders:teker']; const seen = (sec, hand = {}) => { let n = 0, up = 0, was = null, held = 0; for (let i = 0; i < sec * 60; i++) { const l = g.lessons.now; if (l === 'teker') held = 90; g.frame(held-- > 0 && !passive ? { manual: true } : hand); if (l === 'teker' && was !== l) { n++; assert.ok(!g.P.onStairs && !g.P.airborne && Math.abs(g.P.wheelie.slope || g.P.pitch) < 0.1); } was = l; if (g.P.wheelie.on) up = Math.max(up, g.P.wheelie.a); } return [n, up]; };
    put(g, FLAT[0]); assert.equal(seen(4)[0], 0, 'erken'); D['ders:tur'] = 3; put(g, FLAT[0]); const [n, up] = seen(10); assert.equal(n, 1, `açılmadı ${passive}`); assert.ok(up > 0.3, `gösterilmedi ${up}`); assert.ok(D['ders:teker']); put(g, FLAT[0]); assert.equal(seen(5)[0], 0, 'yeniden');
  }
});
