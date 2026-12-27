// Ön tekerin üstünde gerçek şehirde: yardım karışmaz, bisiklet kendi pedallasa da olur; ders tek tekerinkinden sonra, düz yerde, bir kez
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld } from './feel-world.mjs'; import { createGame } from './feel-bots.mjs';
const W = makeWorld(), FLAT = [[6, 160, -Math.PI / 2], [-84, 32, Math.PI / 2], [-54, 156, -Math.PI / 2]], put = (g, [x, z, yaw], v = 6) => { const y = W.ground.height(x, z, 60); g.ph.place(x, y, z, yaw, v); g.bus.emit('respawn', {}); };

test('düz yolda her düzeyde kalkar, yana iten yarım tur döner ve geri sürer; hiç düşmez', () => {
  for (const level of ['kolay', 'normal', 'pro']) for (const auto of [false, true]) for (const at of FLAT) {
    const g = createGame(W, { level }), run = (sec, inp, stop) => { for (let i = 0; i < sec * 60 && !stop?.(); i++) g.frame({ auto, pedal: false, ...inp }); }, log = []; g.bus.on('stoppie', e => log.push({ ...e })); g.bus.on('crash', e => log.push({ phase: 'crash', ...e })); put(g, at); g.missions.active && g.missions.abort(); run(0.6, { pedal: true }); const yaw = g.P.yaw;
    run(0.8, { nose: 0.62, brake: 1 }); const why = `${level} ${auto} ${at}`; assert.ok(g.P.stoppie.a > 0.4, why); run(3, { nose: 0.62, brake: 1, steer: 1 }, () => !g.P.stoppie.on); const e = log.at(-1); assert.ok(e.phase === 'end' && e.how === 'down' && e.turn > 150, `${why} ${JSON.stringify(e)}`); assert.ok(Math.cos(g.P.yaw - yaw) < -0.8, why); run(1.5, { pedal: true }); assert.ok(g.P.speed > 2, why + ' ' + g.P.speed); assert.ok(!log.some(q => q.phase === 'crash'), why);
  }
});
test('hattan aşağı arada bir çifte çekiş: kenarda ve merdivende arka kalkmaz, düşmeler artmaz', () => {
  for (const id of W.world.races.slice(0, 4).map(r => r.id)) { const run = every => { const g = createGame(W, {}); let crash = 0, bad = 0, n = 0; g.bus.on('crash', () => crash++); g.bus.on('stoppie', e => { n += e.phase === 'start'; }); g.lift(id); for (let i = 0; i < 60 * 30; i++) { const k = every && i % every > every - 50; g.frame({ nose: k ? 0.8 : 0, brake: k ? 1 : 0 }); if (g.P.stoppie.on && g.P.onStairs && g.P.stoppie.a > 0.45) bad++; } assert.ok(Number.isFinite(g.P.pos.x + g.P.pitch)); return { crash, bad, n }; }, a = run(0), b = run(170), why = `${id} ${JSON.stringify([a, b])}`; assert.ok(b.crash <= a.crash + 1 && b.bad < 6, why); }
});
test('ders: tek teker dersinden sonra bir süre sürülünce düz yolda bir kez açılır; yapan geçer, yapmayana da bir daha gösterilmez', () => {
  for (const passive of [true, false]) {
    const g = createGame(W, {}), D = g.store.data.done, seen = sec => { let n = 0, was = null; for (let i = 0; i < sec * 60; i++) { const l = g.lessons.now; g.frame(l === 'stoppie' && !passive ? { nose: 0.62, brake: 1 } : {}); if (l === 'stoppie' && was !== l) { n++; assert.ok(!g.P.onStairs && !g.P.airborne); } was = l; } return n; };
    delete D['ders:stoppie']; for (const k of ['pedal', 'steer', 'hop', 'trick', 'teker']) D['ders:' + k] = 1; let n = 0; put(g, FLAT[0]); assert.equal(seen(6), 0, 'erken'); for (let i = 0; i < 20 && !D['ders:stoppie']; i++) { put(g, FLAT[i % 3]); n += seen(8); } assert.ok(D['ders:stoppie'], 'açılmadı'); assert.ok(n >= 1 && n <= 2, `${n} kez`); put(g, FLAT[0]); assert.equal(seen(10), 0, 'yeniden');
  }
});
