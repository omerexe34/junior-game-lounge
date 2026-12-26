import test from 'node:test'; import assert from 'node:assert/strict';
import { HEAD, PING, PONG, SIZE, STATES, courseOf, eachState, openTime, put32, readState, writeState } from '../src/net/codec.js';
import { createClock, pong } from '../src/net/clock.js';
import { TRICKS } from '../src/game/tricks.js';
import { rng, wrap } from '../src/core/math.js';

const NOW = 5_000_123_456; // sunucu iki aydır açık: 32 bitlik sayaç dönmüş
const state = (o = {}) => ({ t: NOW, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0, manual: 0, mode: 'ride', trick: null, k: 0, spin: 0, compF: 0, compR: 0, air: false, pedal: false, brake: false, stairs: false, skid: false, still: false, ...o });
const trip = (s, now = NOW) => { const b = new Uint8Array(SIZE + 4).fill(255); assert.equal(writeState(s, b, 2), 2 + SIZE); assert.deepEqual([b[0], b[1], b[SIZE + 2], b[SIZE + 3]], [255, 255, 255, 255], 'yalnız kendi yerine yazar'); return readState(b, 2, now); };

test('durum: gidip gelince görünür bir fark kalmaz', () => {
  const r = rng(7); for (let i = 0; i < 4000; i++) {
    const s = state({ t: NOW - Math.floor(r() * 5000), x: r.range(-900, 900), y: r.range(-20, 400), z: r.range(-900, 900), vx: r.range(-30, 30), vy: r.range(-30, 12), vz: r.range(-30, 30), yaw: r.range(-9, 9), pitch: r.range(-7, 7), lean: r.range(-3, 3), steer: r.range(-1.5, 1.5), crouch: r(), manual: r(), k: r(), spin: r.range(-7, 7), compF: r(), compR: r(),
      mode: r.pick(['ride', 'walk', 'crash']), trick: r.pick([null, ...Object.keys(TRICKS)]), air: r.chance(0.5), pedal: r.chance(0.5), brake: r.chance(0.5), stairs: r.chance(0.5), skid: r.chance(0.5), still: r.chance(0.5) }), q = trip(s);
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(q[k] - s[k]) <= 0.0051, k); for (const k of ['vx', 'vy', 'vz']) assert.ok(Math.abs(q[k] - s[k]) <= 0.126, k);
    for (const k of ['yaw', 'pitch', 'lean']) assert.ok(Math.abs(wrap(q[k] - s[k])) < 1e-4, k); assert.ok(Math.abs(q.steer - s.steer) < 0.007); assert.ok(Math.abs(wrap(q.spin - s.spin)) < 0.026);
    for (const k of ['crouch', 'manual', 'k', 'compF', 'compR']) assert.ok(Math.abs(q[k] - s[k]) < 0.034, k); for (const k of ['t', 'mode', 'trick', 'air', 'pedal', 'brake', 'stairs', 'skid', 'still']) assert.equal(q[k], s[k], k);
  }
});
test('durum: sınırın dışı taşmaz, uçta durur; tanınmayan hareket boş geçer', () => {
  const q = trip(state({ x: 1e7, z: -1e7, vx: 90, vy: -90, steer: 9, crouch: 4, manual: -2, mode: 'dance', trick: 'moonwalk' })); assert.ok(q.x > 80000 && q.z < -80000); assert.deepEqual([q.vx, q.vy, q.crouch, q.manual, q.mode, q.trick], [31.75, -31.75, 1, 0, 'ride', null]); assert.ok(Math.abs(q.steer - 1.6) < 1e-9);
});
test('hareketlerin hepsi iletide var', () => { for (const id of Object.keys(TRICKS)) assert.equal(trip(state({ trick: id, k: 1 })).trick, id); });
test('saat: 16 bit, 30 saniye geriye ve ileriye doğru açılır', () => { for (const d of [-30000, -65, 0, 1, 40, 12000, 30000]) assert.equal(openTime((NOW - d) & 0xffff, NOW + 0.4), NOW - d); });

test('STATES: her sürücü sırasıyla okunur, boyu tutmayan ileti atılır', () => {
  const b = new Uint8Array(HEAD + 2 * (SIZE + 1)); b[0] = STATES; put32(b, 1, NOW); b[5] = 2; b[HEAD] = 3; writeState(state({ x: 11 }), b, HEAD + 1); b[HEAD + SIZE + 1] = 15; writeState(state({ x: 22 }), b, HEAD + SIZE + 2);
  const seen = []; assert.equal(eachState(b, (seat, o) => seen.push([seat, readState(b, o, NOW).x])), NOW % 2 ** 32); assert.deepEqual(seen, [[3, 11], [15, 22]]);
  assert.equal(eachState(b.subarray(0, b.length - 1), () => assert.fail()), -1); assert.equal(eachState(new Uint8Array(0), () => assert.fail()), -1); assert.equal(eachState(Uint8Array.of(PING, 0, 0, 0, 0), () => assert.fail()), -1);
});

test('sunucu saati: dalgalanan yolda birkaç milisaniye yanılır, sıçramaz', () => {
  const r = rng(3), real = 987654.25; let t = 4294967000, max = 0, last = null; const c = createClock(() => t); assert.equal(c.ready, false); // yerel saat ölçüm sırasında 32 biti aşar
  for (let i = 0; i < 60; i++) {
    const up = 22 + r() ** 4 * 300, down = 22 + r() ** 4 * 300, p = c.ping(); t += up; const answer = pong(p, t + real); t += down; assert.equal(c.pong(answer), true); const err = c.now() - (t + real);
    if (i > 8) max = Math.max(max, Math.abs(err)); if (i > 8 && last !== null) assert.ok(Math.abs(err - last) < 12); last = err; t += 1000;
  }
  assert.ok(max < 8, `yanılma ${max.toFixed(1)} ms`); assert.ok(c.rtt >= 44 && c.rtt < 60); assert.equal(c.pong(new Uint8Array(13)), false); assert.equal(c.pong(new Uint8Array(3)), false);
});

test('hattın tanımı: yardım düzeyi değişse de aynıdır', () => {
  const r = { id: 'cam', points: [{ x: 1.04, y: 3, z: -2.06, yaw: 0, w: 4 }, { x: 30, y: 1, z: 0 }], times: { gold: 50, silver: 60 }, times0: { gold: 42.04, silver: 55 } }; assert.deepEqual(courseOf(r), { id: 'cam', gold: 42, pts: [[1, -2.1], [30, 0]] });
});

test('yarıştan önce saat yumuşatılmadan düzelir', () => {
  let t = 1000; const c = createClock(() => t), ask = lag => { const p = c.ping(), b = new Uint8Array(13), v = new DataView(b.buffer); b[0] = PONG; b.set(p.subarray(1), 1); v.setFloat64(5, t + lag + 5000, true); t += lag * 2; c.pong(b); };
  const late = () => { const p = c.ping(), b = new Uint8Array(13); b[0] = PONG; b.set(p.subarray(1), 1); new DataView(b.buffer).setFloat64(5, t + 2 + 5000, true); t += 124; c.pong(b); }; late(); const off = () => Math.abs(c.now() - t - 5000); assert.ok(off() > 40); ask(2); assert.ok(off() > 30, 'olağan ölçüm yumuşaktır'); c.sharpen(3); ask(2); assert.ok(off() < 1); });
