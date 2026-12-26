// Pedal oyuncunundur: itmeyen gitmez, itince gider, bırakınca süzülür. Kolayda yardım yalnız fren parmağını tutar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, DT } from './feel-bots.mjs';
import { makeWorld } from './feel-world.mjs';

const W = makeWorld(), sp = W.world.spawn;
// Limanın düz rıhtımı
const game = o => { const g = createGame(W, o); g.ph.place(72, 2.6, 166, -1.57); return g; }, run = (g, sec, inp) => { for (let t = 0; t < sec; t += DT) g.frame(typeof inp === 'function' ? inp() : inp); return g.P; };

test('itmeyince durur, itince gider, bırakınca süzülür, fren durdurur ve orada bekletir', () => {
  for (const level of ['kolay', 'normal', 'pro']) {
    const g = game({ level }); let P = run(g, 1.5, { pedal: false }); assert.ok(Math.abs(P.speed) < 0.3, `${level}: dokunmadan ${P.speed.toFixed(1)} m/s`); P = run(g, 1.6, { pedal: true }); const v = P.speed; assert.ok(v > 3.5 && P.pedaling !== undefined, `${level}: 1,6 sn pedalda ${v.toFixed(1)} m/s`);
    run(g, 0.5, { pedal: false }); assert.ok(!g.P.pedaling && g.P.speed < v && g.P.speed > 1.5, `${level}: bırakınca ${g.P.speed.toFixed(1)} m/s`); run(g, 1.6, { pedal: false, brake: 1 }); assert.ok(g.P.speed < 0.5, `${level}: frende ${g.P.speed.toFixed(1)}`);
  }
  const g = game({}); run(g, 1.2, { pedal: true }); for (let i = 0; i < 200 && g.P.speed > 0.2; i++) g.frame({ pedal: false, brake: 1 }); const x = g.P.pos.x, z = g.P.pos.z; run(g, 4, { pedal: false }); assert.ok(Math.hypot(g.P.pos.x - x, g.P.pos.z - z) < 0.5, 'frenle duran bisiklet beklemedi'); run(g, 1.2, { pedal: true }); assert.ok(g.P.speed > 2.5, 'yeniden itince kalkmadı');
});
test('geri sayımda kapı kapalıdır: iten sürücü de beklenir, süre dolunca kalkar', () => {
  for (const level of ['kolay', 'pro']) {
    const g = createGame(W, { level }), it = g.missions.list.find(m => m.kind === 'race'); g.missions.start(it.id); const P0 = g.missions.hud(); assert.ok(P0?.x != null, 'yarışın kapısı yok');
    g.ph.place(P0.x, P0.y + 0.1, P0.z, sp.yaw); let n = 0, top = 0, went = 0; for (let t = 0; t < 9; t += DT) { const say = g.missions.active?.phase; g.frame({ pedal: true }); if (say === 'count') { n++; if (n > 30) top = Math.max(top, Math.abs(g.P.speed)); } else if (n) went = Math.max(went, g.P.speed); }
    if (n) { assert.ok(top < 1.2, `${level}: geri sayımda ${top.toFixed(1)} m/s`); assert.ok(went > 2.5, `${level}: başla deyince ${went.toFixed(1)} m/s`); } else assert.fail(`${level}: geri sayım başlamadı`);
  }
});
