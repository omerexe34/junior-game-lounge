import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { createFx } from '../src/game/fx.js'; import { BEAT } from '../src/game/stair-beat.js';

const W = 10, PUFF = 0, GRIT = 1, DROP = 3, LEAF = 4, DT = 1 / 60;
function setup(detail = 2) {
  const scene = new THREE.Scene(), fx = createFx({ scene, renderer: { domElement: { height: 720 } }, ground: { height: () => 0, cover: () => 0 } }), toz = scene.getObjectByName('toz'), g = toz.geometry, A = g.attributes.position.data.array; fx.setDetail(detail);
  const P = { mode: 'ride', grounded: true, airborne: false, onStairs: false, mat: 'cobble', speed: 0, skid: 0, yaw: 0, pitch: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), from: new THREE.Vector3(), stair: { on: false, k: 0, n: 0, step: 0, rate: 0, t: 0 } };
  /** O an yaşayan taneler, [x, y, z, boy, tür]. */
  const list = kind => { const o = []; for (let i = 0; toz.visible && i < g.drawRange.count; i++) if (kind === undefined || A[i * W + 8] === kind) o.push([A[i * W], A[i * W + 1], A[i * W + 2], A[i * W + 7]]); return o; };
  /** v m/s ile sn saniye; ortalama yaşayan tane. */
  const ride = (mat, v, sn, kind = PUFF) => { P.mat = mat; P.speed = v; P.vel.set(0, 0, v); let sum = 0, k = 0; for (let t = 0; t < sn; t += DT) { P.pos.z += v * DT; fx.update(DT, P); if (t > sn / 2) { sum += list(kind).length; k++; } } return sum / k; };
  return { fx, P, list, ride };
}

let tohum = 7; Math.random = () => { tohum = Math.imul(tohum ^ tohum >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((tohum ^ tohum >>> 13) >>> 0) / 4294967296; }; // tane sayısı az: gerçek rastlantıda yüzde birlik sapma testi kırmızı gösterirdi

test('iniş tozu halka olur: darbe büyüdükçe daha geniş, daha çok, her yöne', () => {
  const once = k => { const { fx, P, list } = setup(); fx.burst(P.pos, 'dirt', k, P); for (let i = 0; i < 24; i++) fx.update(DT, P); const p = list(PUFF), far = p.map(q => Math.hypot(q[0], q[2])).sort((a, b) => a - b), sides = new Set(p.map(q => Math.floor((Math.atan2(q[0], q[2]) + Math.PI) / (Math.PI / 4)) % 8)); return { n: p.length, r: far[Math.floor(far.length * 0.8)], sides: sides.size, top: Math.max(...p.map(q => q[1])) }; };
  const ring = k => { const all = Array.from({ length: 8 }, () => once(k)), mean = q => all.reduce((s, r) => s + r[q], 0) / all.length; return { n: mean('n'), r: mean('r'), sides: mean('sides'), top: Math.max(...all.map(r => r.top)) }; }; // tane tane rastgele: sekiz iniş
  const soft = ring(0.15), mid = ring(0.5), hard = ring(1); assert.ok(soft.n < mid.n && mid.n < hard.n, `tane ${soft.n} < ${mid.n} < ${hard.n}`); assert.ok(soft.r * 1.12 < mid.r && mid.r * 1.12 < hard.r, `yarıçap ${soft.r.toFixed(2)} ${mid.r.toFixed(2)} ${hard.r.toFixed(2)} m`);
  assert.ok(mid.sides >= 7, 'her yöne yayıldı'); assert.ok(hard.top < 0.7, `yere yakın: en yüksek ${hard.top.toFixed(2)} m`);
});

test('patikada toz hızla çoğalır ve büyür; ağır gidişte ve asfaltta kalkmaz', () => {
  const at = (mat, v) => setup().ride(mat, v, 3); const slow = at('trail', 5), mid = at('trail', 9), fast = at('trail', 13);
  assert.ok(slow * 1.6 < mid && mid * 1.2 < fast, `5/9/13 m/s: ${slow.toFixed(1)} ${mid.toFixed(1)} ${fast.toFixed(1)}`); assert.equal(at('trail', 2.5), 0); assert.equal(at('asphalt', 12), 0); assert.ok(at('gravel', 9) > mid, 'çakıl patikadan çok tozar');
  const { P, ride, list } = setup(), size = v => { ride('dirt', v, 3); const p = list(PUFF); return p.reduce((s, q) => s + q[3], 0) / p.length; }; const a = size(5); P.pos.z = 0; assert.ok(size(13) > a * 1.15, 'hızlı giden tekerin tozu daha iri');
});

test('merdiven tozu ortak vuruşta, arka tekerin altından çıkar; basamak başına değil', () => {
  for (const v of [5, 8, 11]) {
    const { fx, P, list } = setup(), S = P.stair, rate = v * 2.7; P.mat = 'stone'; P.onStairs = S.on = true; P.speed = v; P.vel.set(0, -v * 0.4, v); let was = 0, first = 0, last = 0, n = 0; const phases = [];
    for (let t = 0; t < 3; t += DT) { S.t = t; S.rate = rate; S.step += rate * DT; P.pos.z += v * DT; fx.update(DT, P); const born = list(PUFF).filter(q => Math.abs(q[2] - P.pos.z + 0.58) < v * DT * 0.5 + 0.02).length; if (born && !was) { n++; first ||= t; last = t; phases.push(S.step); } was = born; }
    const hz = (n - 1) / (last - first); assert.ok(hz <= BEAT + 0.2 && hz > 5, `${v} m/s: saniyede ${hz.toFixed(1)} öbek`);
    const gaps = phases.slice(1).map((q, i) => q - phases[i]), every = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length); assert.ok(every >= 1 && gaps.every(q => Math.abs(q - every) < rate * DT + 0.01), `${v} m/s: ${every} basamakta bir, eşit aralıklı`);
    assert.ok(list(GRIT).length > 2, 'taş kırıntısı sıçrar');
  }
});

test('çayırda ot savrulur; suya giriş taç açar; yük azalınca tane azalır, sınır aşılmaz', () => {
  assert.ok(setup().ride('grass', 9, 3, LEAF) > 5); assert.equal(setup().ride('grass', 3, 3, LEAF), 0);
  { const { fx, P, list } = setup(); P.mode = 'crash'; fx.splash(P.pos, 1); for (let i = 0; i < 18; i++) fx.update(DT, P); const p = list(DROP), far = p.filter(q => Math.hypot(q[0], q[2]) > 0.7); assert.ok(p.length > 40 && far.length > p.length * 0.45, `${far.length}/${p.length} damla dışa açıldı`); assert.ok(Math.max(...p.map(q => q[1])) > 0.9, 'sütun yükseldi'); }
  for (const [detail, cap] of [[0, 140], [2, 420]]) { const { fx, P, list } = setup(detail); let most = 0; for (let i = 0; i < 240; i++) { if (i % 6 === 0) fx.burst(P.pos, 'sand', 1, P); if (i % 30 === 0) fx.splash(P.pos, 2); fx.update(DT, P); const n = list().length; most = Math.max(most, n); } assert.ok(most <= cap && most > cap * 0.5, `kademe ${detail}: en çok ${most} tane`); assert.ok(list().flat().every(Number.isFinite)); for (let i = 0; i < 150; i++) fx.update(DT, P); assert.equal(list().length, 0, 'hepsi söndü'); }
});
