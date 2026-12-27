// Takılan parça sürerken duyulur: küçük ama gerçek farklar. Çizimsiz, gerçek fizikle; sayılar garajdaki çubukların söylediğiyle aynı yönde olmalı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground } from '../src/core/ground.js';
import { DEFAULT_LOADOUT, FACTORY, ITEMS, byId, choices, deriveStats, withBike } from '../src/data/catalog.js';
import { createWheels } from '../src/game/wheels.js';
import { createHaptics } from '../src/ui/haptics.js';
import { countBeats } from '../src/game/stair-beat.js';
import { BOUNDS } from '../src/world/layout.js';
import { makeWorld, rider } from './feel-world.mjs';

const { x0, x1, z0, z1 } = BOUNDS, cell = 4, nx = Math.floor((x1 - x0) / cell) + 1, nz = Math.floor((z1 - z0) / cell) + 1, flat = new Ground(); flat.setHeightmap({ x0, z0, cell, nx, nz, data: new Float32Array(nx * nz).fill(10) }, () => 'asphalt');
const on = (bike, build = {}) => withBike(DEFAULT_LOADOUT, bike, build), show = process.env.SHOW ? console.log : () => {};
/** Düzde v0 hızıyla başlar. */
const start = (lo, v0) => { const r = rider(flat, lo); r.ph.place(0, 10, 0, 0, v0); return r; };

test('büyük fren kısa durur', () => {
  const stop = b => { const r = start(on('firtina', { brakes: b }), 12); r.run(6, (p, t) => (t < 0.1 || p.speed > 0.2) && { brake: 1 }); return r.p.pos.z; }, m = ['br_h2', 'br_orj', 'br_cipher', 'br_magma', 'br_pro'].map(stop); show('duruş (m)', m.map(v => v.toFixed(2)));
  for (let i = 1; i < m.length; i++) assert.ok(m[i] < m[i - 1], m.join()); assert.ok(m[0] - m[4] > 1, 'iki pistonlu ile yarış freni arasında bir metreden çok');
});
test('havalı amortisör yaylıdan yükseğe zıplatır', () => {
  const top = s => { const r = start(on('kartal', { shock: s }), 6); let h = 0; r.run(1.6, (p, t) => { h = Math.max(h, p.pos.y - 10); return { jump: t < 0.4 }; }); return h; }, [own, coil, air] = ['am_orj', 'am_typhoon', 'am_rox_hava'].map(top); show('zıplama (m)', own, coil, air);
  assert.ok(air > coil * 1.05 && air > own * 1.05, `${air.toFixed(2)} / ${coil.toFixed(2)}`);
});
test('yumuşak lastik virajı daha dar döner', () => {
  const wide = t => { const r = start(on('firtina', { tires: t }), 9); let a = 0; r.run(1.5, p => { a = Math.max(a, Math.abs(p.yaw)); return { steer: 1, pedal: true }; }); return a; }, [slick, molly] = ['ti_kaldirim', 'ti_molly'].map(wide); show('dönüş (rad)', slick, molly); assert.ok(molly > slick * 1.04, `${molly} ${slick}`);
});
test('karbon jant ve geniş pedal çabuk hızlandırır', () => {
  const go = b => { const r = start(on('poyraz', b), 1); r.run(1, { pedal: true }); return r.p.speed; }, a = go({}), b = go({ rims: 'ri_synth', pedals: 'pe_damga_siyah' }); show('1 sn sonra (m/s)', a, b); /* kalkışta ölçülür: güçlü bisiklet 2,5 saniyede tepe hızına yaklaşır, fark kapanır */ assert.ok(b > a + 0.4, `${a.toFixed(2)} ${b.toFixed(2)}`);
});
test('merdivende yaylı amortisör ve iyi çatal sarsıntıyı yutar, hızı daha az yedirir', () => {
  const { ground } = makeWorld(), run = lo => { const r = rider(ground, lo), W = createWheels({ ground, player: r.p }), geo = byId[lo.bike].geo; let n = 0, bar = 0, hit = 0; r.ph.place(0, 59.8, -44, 0, 6); r.run(3.2, p => { const w = W.update(1 / 60, geo, Math.abs(p.speed), 0); if (p.stair.on && p.pitch < -0.25) { n++; bar += w.bar ** 2; hit += w.hit; } return {}; }); assert.ok(n > 60, 'merdivende'); return { bar: Math.sqrt(bar / n), hit: hit / n, v: r.p.speed }; };
  const own = run(on('firtina')), calm = run(on('firtina', { shock: 'am_typhoon', fork: 'ma_nordin', bar: 'gi_kalin_siyah' })); show('merdiven', own, calm);
  assert.ok(calm.hit < own.hit * 0.6, `vuruş ${own.hit.toFixed(3)} → ${calm.hit.toFixed(3)}`); assert.ok(calm.bar < own.bar * 0.6, `gidon ${own.bar.toFixed(4)} → ${calm.bar.toFixed(4)}`); assert.ok(calm.v > own.v + 0.1, `hız ${own.v.toFixed(2)} → ${calm.v.toFixed(2)}`);
});
test('merdivende telefon da daha hafif titrer', () => {
  const buzz = calm => { const S = { k: 1, n: 0, step: 0, rate: 24, on: true, every: 0, next: -1, last: -1, calm }, bus = { on(k, f) { if (k === 'stairs') this.go = f; } }, out = [], H = createHaptics({ bus, buzz: p => out.push(p) }); countBeats(S, 8); bus.go({ phase: 'x', stair: S }); H.update(24, 8, 1000); return out.at(-1).filter((_, i) => i && i % 2 === 0).reduce((a, b) => a + b, 0); };
  const a = buzz(0), b = buzz(1); show('titreşim (ms)', a, b); assert.ok(b < a * 0.85 && b > 0, `${a} ${b}`);
});
test('farklar küçük ve dürüst: en iyi parçalar bisikleti bir üst bisiklete çevirmez, her parça bir şey katar, yalnız renktir ya da yalnız sestir', () => {
  for (const b of ITEMS.filter(i => i.slot === 'bike')) for (const slot in FACTORY) {
    const base = deriveStats(on(b.id)), opts = choices(b, slot).slice(1); for (const i of opts) { const s = deriveStats(on(b.id, { [slot]: i.id })); for (const k in s) if (k !== 'calm' && k !== 'brake' && k !== 'grip') assert.ok(Math.abs(s[k] - base[k]) < 15, `${b.id} ${i.id} ${k} ${s[k] - base[k]}`); if (/paint/.test(slot)) assert.deepEqual(s, base, i.id); }
    if (slot === 'hub') for (const i of opts) { assert.ok(i.voice, `${i.id}: göbeğin kattığı şey kendi sesidir`); assert.deepEqual(deriveStats(on(b.id, { hub: i.id })), base, `${i.id}: göbek bisikleti hızlandırmaz`); }
    if (!/paint|rims|hub/.test(slot) && opts.length) assert.ok(opts.some(i => i.add || i.stop || i.grip), `${b.id} ${slot}: hiçbiri bir şey katmıyor`);
  }
});
