// Oyuncunun bulduğu hata: Maçka'nın başında soldaki eski merdivene girince ekran gidip bir daha gelmiyordu. Basamağı teker çapından uzun olan merdivende süspansiyonun yüksekliği
// sayı olmaktan çıkıyor, bisiklet çizilemiyor, her kare aynı hatayla kesiliyordu. Her uzunlukta basamakta çizilen teker sayı olmalı ve basamağın içine girmemeli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground } from '../src/core/ground.js';
import { DEFAULT_LOADOUT, byId, withBike } from '../src/data/catalog.js';
import { createWheels } from '../src/game/wheels.js';
import { BOUNDS } from '../src/world/layout.js';
import { rider } from './feel-world.mjs';

const { x0, x1, z0, z1 } = BOUNDS, cell = 4, nx = Math.floor((x1 - x0) / cell) + 1, nz = Math.floor((z1 - z0) / cell) + 1;
/** Düzlükte tek merdiven: +z yönünde iner, tepesi z = 0, inişi 3,9 m. */
function flight(run, rise = 0.15) {
  const ground = new Ground(), steps = 26, d = steps * run, top = 10 + steps * rise; ground.setHeightmap({ x0, z0, cell, nx, nz, data: new Float32Array(nx * nz).fill(10) }, () => 'asphalt');
  ground.addBox({ x: 0, z: -6, w: 8, d: 12, y0: 9, y1: top, yaw: 0, mat: 'stone' }); ground.addStairs({ x: 0, z: d / 2, w: 8, d, y0: 9, yLow: 10, yHigh: top, steps, yaw: Math.PI, mat: 'stone' }); return { ground, d, top };
}
const FIELDS = ['compF', 'compR', 'heave', 'shake', 'fastH', 'fastS', 'roll', 'bar', 'hit', 'accel', 'pitch'];

test('basamak ne kadar uzun olursa olsun bisiklet çizilebilir: süspansiyonun her sayısı sonlu ve ölçülü', () => {
  for (const run of [0.3, 0.45, 0.6, 0.69, 0.71, 0.92, 1.3, 2.2]) for (const v of [2, 6, 11]) for (const bike of ['marti', 'kartal']) {
    const { ground, d, top } = flight(run), lo = withBike(DEFAULT_LOADOUT, bike), r = rider(ground, lo), W = createWheels({ ground, player: r.p }), geo = byId[bike].geo; r.ph.place(0, top, -3, 0, v); let n = 0, high = 0;
    r.run(14, p => { const w = W.update(1 / 60, geo, Math.abs(p.speed), 0); for (const k of FIELDS) assert.ok(Number.isFinite(w[k]), `basamak ${run} m, hız ${v}, ${bike}: ${k} = ${w[k]}`); if (p.onStairs && !p.airborne) { n++; high = Math.max(high, Math.abs(w.heave)); } return p.pos.z < d + 2 && { pedal: true }; });
    assert.ok(n > 10, `basamak ${run} m, hız ${v}: merdivende sürüldü (${n})`); assert.ok(high < 0.3, `basamak ${run} m, hız ${v}: kadro ${high.toFixed(2)} m oynadı`);
  }
});
test('bir an bozulan ölçü kalıcı olmaz: süspansiyon kendini toparlar', () => {
  const { ground, top } = flight(0.4), r = rider(ground, DEFAULT_LOADOUT), W = createWheels({ ground, player: r.p }), geo = byId.marti.geo; r.ph.place(0, top, -8, 0, 5); let k = 0;
  r.run(1, p => { const y = p.vel.y; if (++k === 10) p.vel.y = NaN; const w = W.update(1 / 60, geo, 5, 0); p.vel.y = y; for (const f of FIELDS) assert.ok(Number.isFinite(w[f]), `${k}. kare: ${f} = ${w[f]}`); return {}; });
});
test('süresi sıfır olan kare merdivende hiçbir şeyi bozmaz', () => {
  const { ground, top } = flight(0.4), r = rider(ground, DEFAULT_LOADOUT); r.ph.place(0, top, -2, 0, 6); let on = 0;
  r.run(3, p => { r.ph.step(0, { pedal: true }); assert.ok(Number.isFinite(p.stair.rate + p.stair.step + p.pos.y + p.pitch), JSON.stringify(p.stair)); on += p.stair.on; return { pedal: true }; }); assert.ok(on > 10);
});
