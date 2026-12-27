import test from 'node:test'; import assert from 'node:assert/strict';
import { Ground } from '../src/core/ground.js'; import { createBus } from '../src/core/events.js'; import { createPhysics, RULES } from '../src/game/physics.js'; import { createTricks, TRICKS } from '../src/game/tricks.js';
import { PRO_LOADOUT, byId, deriveStats } from '../src/data/catalog.js'; import { createBike } from '../src/models/bike.js'; import { createRider } from '../src/models/rider.js'; import { B, SIDE_N } from '../src/models/rider-rig.js';
import { TURN, swingBar, swingCrank } from '../src/models/whip-shape.js'; import { SIZE, TRICKS as SENT, readState, writeState } from '../src/net/codec.js'; import { SWIPES, wayOf } from '../src/ui/fingers.js'; import TR from '../src/i18n/tr.js';

const IN = o => ({ steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, ...o });
/** h metrelik düz bir kenardan 9 m/s ile uçuş. each(P, i): her karede; dönen giriş. */
function fly(h, level, each) {
  const g = new Ground(), n = 61, bus = createBus(), ev = [], log = []; g.setHeightmap({ x0: -60, z0: -60, cell: 2, nx: n, nz: n, data: new Float32Array(n * n) }); g.addBox({ x: 0, z: -30, w: 20, d: 60, y0: 0, y1: h });
  for (const k of ['land', 'crash', 'trick', 'skid']) bus.on(k, e => ev.push([k, e])); const ph = createPhysics({ ground: g, bus, stats: () => deriveStats(PRO_LOADOUT), geo: () => byId[PRO_LOADOUT.bike].geo }), P = ph.player, tr = createTricks({ bus, player: P });
  P.rules = { ...RULES[level] }; ph.place(0, h, -9, 0, 9); for (let i = 0; i < 200; i++) { ph.step(1 / 60, IN(each(P, i))); tr.update(1 / 60); log.push({ air: P.airborne, swing: P.swing, pos: P.pos.clone(), yaw: P.yaw, poise: P.poise }); }
  const at = log.findIndex((q, i) => i && log[i - 1].air && !q.air); return { P, ev, log, at, of: k => ev.filter(e => e[0] === k).map(e => e[1]) };
}
const ask = id => P => ({ trick: P.airborne && P.airTime > 0.1 ? id : null });

test('whip: uçuş çizgisine dokunmaz, inmeden toplanır, her düzeyde düşürmez', () => {
  for (const level of ['kolay', 'normal', 'pro']) for (const h of [1.2, 2.4, 4.5]) for (const id of ['whip:l', 'whip:r', 'whip']) {
    const a = fly(h, level, ask(id)), b = fly(h, level, () => ({})), top = Math.max(...a.log.map(q => Math.abs(q.swing))); assert.ok(top > 0.3, `${h} m: ${top.toFixed(2)}`); assert.ok(a.at > 0 && a.at === b.at);
    for (let i = 0; i < a.at; i++) { assert.ok(a.log[i].pos.distanceTo(b.log[i].pos) < 1e-6, `${level} ${h} kare ${i}`); assert.equal(a.log[i].yaw, b.log[i].yaw); }
    assert.ok(Math.abs(a.log[a.at - 3].swing) < 0.08, `inişe üç kare kala ${a.log[a.at - 3].swing.toFixed(2)}`); assert.equal(a.of('crash').length, 0, `${level} ${h} ${id}`); assert.ok(a.of('trick').some(e => e.id === 'whip'));
  }
});
test('whip: yanı isteğe uyar, iki yan birbirinin aynası; boyu ve puanı uçuşla büyür; hiç sıçramaz', () => {
  const size = h => { const l = fly(h, 'normal', ask('whip:l')), r = fly(h, 'normal', ask('whip:r')); l.log.forEach((q, i) => assert.ok(Math.abs(q.swing + r.log[i].swing) < 1e-9)); for (let i = 1; i < l.log.length; i++) assert.ok(Math.abs(l.log[i].swing - l.log[i - 1].swing) < 0.2, `kare ${i}`); return [Math.max(...l.log.map(q => q.swing)) * 180 / Math.PI, l.of('trick').find(e => e.id === 'whip').points]; };
  const [a, b, c] = [1.2, 2.4, 8].map(size); assert.ok(a[0] > 18 && a[0] < 40, `küçük ${a[0].toFixed(0)}°`); assert.ok(b[0] > a[0] + 5 && c[0] > 75 && c[0] < 92, `${b[0].toFixed(0)}° ${c[0].toFixed(0)}°`); assert.ok(b[1] > a[1], `${a[1]} ${b[1]}`);
  assert.ok(TRICKS.tabletop.base < TRICKS.whip.base && TRICKS.whip.base < TRICKS.superman.base);
});
test('whip: yanı söylenmeden istenince direksiyon seçer ve bisiklet dönmeye başlamaz', () => {
  for (const s of [-1, 1]) { const a = fly(4.5, 'normal', P => ({ ...ask('whip')(P), steer: P.airborne && P.airTime > 0.1 ? s : 0 })), b = a.log.slice(0, a.at), top = b.reduce((m, q) => Math.abs(q.swing) > Math.abs(m) ? q.swing : m, 0); assert.equal(Math.sign(top), s); assert.ok(Math.abs(b.at(-1).yaw - b[0].yaw) < 0.15, 'dönüş'); }
});
test('whip: erken bırakınca döner; dudakta istenince önce kurulur', () => {
  const a = fly(4.5, 'normal', P => ({ trick: P.airborne && P.airTime > 0.1 && P.airTime < 0.35 ? 'whip:l' : null })); const top = a.log.findIndex(q => q.swing === Math.max(...a.log.map(p => p.swing))); assert.ok(top < a.at - 12); assert.ok(a.log[a.at - 8].swing < 0.1);
  const b = fly(4.5, 'normal', P => ({ ready: P.airborne ? null : 'whip:l' })); assert.ok(Math.max(...b.log.map(q => q.poise)) > 0.5); assert.ok(Math.abs(b.log.at(-1).poise - 1) < 0.1 || b.log.at(-1).poise < 0.05);
});
test('whip: savrulmuşken iniş kolayda affedilir, proda düşürür; az yamuk iniş kısa bir kayışla düzelir', () => {
  const late = (level, s) => fly(4.5, level, P => { const T = P.trick; if (T?.id === 'whip' && P.airTime > 0.3) { P.swing = T.swing = T.from = s; T.back = 0; } return ask('whip:l')(P); });
  assert.equal(late('kolay', 1.3).of('crash').length, 0); assert.ok(late('pro', 1.3).of('crash').length, 'pro'); const a = late('pro', 0.3); assert.equal(a.of('crash').length, 0); assert.ok(a.of('skid').length); assert.ok(Math.abs(a.log[a.at].swing) > 0.12); assert.equal(a.log[a.at + 40].swing, 0);
});

test('whip pozu: arka yanda ve yukarıda, bisiklet az yatık, sürücü gittiği yere bakar, eller ve ayaklar yerinde; iki yan ayna', () => {
  for (const bike of ['firtina', 'marti', 'cakal', 'yaman', 'taklaci']) { const seen = [];
    for (const g of [1, -1]) {
      const lo = { ...PRO_LOADOUT, bike }, b = createBike(lo, { lod: 1 }), r = createRider(lo, { lod: 1 }), s = g * TURN; b.update({ dt: 0 }); const at = trick => ({ dt: 1 / 60, mode: 'ride', bike: b, crouch: 0, lean: 0, steer: 0, pitch: 0, grounded: false, airTime: 0.5, speed: 9, pedaling: false, brake: 0, trick, look: 0, impact: 0, toLand: 0.8, gaze: -0.3 });
      for (let i = 0; i < 30; i++) r.update(at(null)); for (let i = 1; i <= 50; i++) { const w = s * Math.min(1, i / 24); b.update({ dt: 1 / 60, swing: w, steer: swingBar(w), crank: swingCrank(g < 0 ? Math.PI : 0, w) }); r.update(at({ id: 'whip', k: Math.abs(w) / TURN, swing: w })); }
      const P = b.points, F = P.axleF, R = P.axleR, p = r.rig.pos, J = r.rig.J, yaw = Math.atan2((R.x - F.x) * g, -(R.z - F.z)) * 180 / Math.PI; assert.ok(yaw > 70 && yaw < 100, `${bike} sapma ${yaw.toFixed(0)}`); assert.ok(R.y > F.y + 0.2, 'arka teker yukarıda');
      const top = p[B.head].clone().sub(p[B.chest]).normalize(); assert.ok(top.y > 0.68, `gövde dik ${top.y.toFixed(2)}`); assert.ok(p[B.head].y > p[B.hips ?? 0].y + 0.4);
      for (let k = 0; k < 2; k++) { assert.ok(J.W[k].distanceTo(k ? P.gripR : P.gripL) < 0.11, `${bike} el`); assert.ok(J.A[k].distanceTo(k ? P.pedalR : P.pedalL) < 0.14, `${bike} ayak`); }
      const o = g > 0 ? 'pedalL' : 'pedalR', q = g > 0 ? 'pedalR' : 'pedalL', fwd = F.clone().sub(R).normalize(); assert.ok(P[o].y > P.bb.y + 0.1 && P[q].y < P.bb.y - 0.05, 'dıştaki pedal yukarıda'); assert.ok(P[o].clone().sub(P[q]).dot(fwd) < -0.1, 'dıştaki pedal arkada'); const kn = J.K[g > 0 ? 0 : 1]; assert.ok(kn.y < p[B.chest].y - 0.05, `diz göğse dayanmaz ${bike}`); assert.ok(P.pedalAngle > 0.3, 'burunlar aşağıda');
      const i = g > 0 ? 1 : 0, E = J.E[i], W = J.W[i], far = (a, b, c, d) => { let m = 9; for (let n = 0; n <= 100; n++) m = Math.min(m, a.clone().lerp(b, n % 10 / 9).distanceTo(c.clone().lerp(d, Math.floor(n / 10) / 10))); return m; }, palm = E.clone().set(0, 1, 0).applyQuaternion(r.rig.quat[B.hand + (i ? SIDE_N : 0)]);
      assert.ok(E.z > p[B.chest].z - 0.07 && W.z > p[B.hips ?? 0].z - 0.04, `${bike} arkadaki kol gövdenin arkasına kaçmaz`); assert.ok(far(E, W, J.H[i], J.K[i]) > 0.11, `${bike} önkol uyluğa girmez`); assert.ok(palm.angleTo(W.clone().sub(E)) < 0.87, `${bike} bilek kırılmaz ${(palm.angleTo(W.clone().sub(E)) * 57.3).toFixed(0)}`);
      seen.push([p[B.head], p[B.chest], F, R].map(v => v.clone()));
    }
    seen[0].forEach((v, i) => { const w = seen[1][i]; assert.ok(Math.hypot(v.x + w.x, v.y - w.y, v.z - w.z) < 0.05, `${bike} ayna ${i}`); });
  }
});
test('whip iletisi: açı gidip gelir; eski sürüm hareketi tanımaz ve düz bisiklet çizer, eskilerin sırası bozulmaz', () => {
  assert.deepEqual(SENT.slice(0, 10), [null, 'barspin', 'tailwhip', 'nohander', 'superman', 'cancan', 'nofoot', 'tabletop', 'xup', 'onehand']); assert.equal(SENT[10], 'whip'); assert.ok(SENT.length <= 16);
  for (const spin of [-TURN, -0.4, 0.4, TURN]) { const b = new Uint8Array(SIZE), s = { t: 5000, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0, manual: 0, mode: 'ride', trick: 'whip', k: Math.abs(spin) / TURN, spin, compF: 0, compR: 0 }; writeState(s, b, 0); const r = readState(b, 0, 5000); assert.equal(r.trick, 'whip'); assert.ok(Math.abs(r.spin - spin) < 0.03); assert.equal(SENT.slice(0, 10)[b[23] & 15] || null, null); }
});
test('kaydırma dilimleri: dört eski yön geniş payla yerinde, aşağı çaprazlar whip', () => {
  const at = (deg, was, d, least) => wayOf(Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), was, d, least); // + aşağı
  for (const d of [-20, -10, 0, 10, 20]) { assert.equal(at(d), 'right'); assert.equal(at(180 - d), 'left'); assert.equal(at(90 + d), 'down'); assert.equal(at(-90 + d), 'up'); } for (const d of [35, 45, 55]) { assert.equal(SWIPES[at(d)], 'whip:r'); assert.equal(SWIPES[at(180 - d)], 'whip:l'); }
  assert.equal(at(28, null, 20, 20), null, 'sınırda acele karar vermez'); assert.equal(at(33, null, 32, 20), 'downright'); assert.equal(at(32, 'right'), 'right', 'seçilen yön titremez'); assert.equal(at(60, 'down'), 'down'); assert.equal(at(45, 'down'), 'downright');
});
test('aceleci başparmak: gürültülü kaydırmada eski dört yön yerini korur, whip de çıkar; ilk karar sonradan değişmez', () => {
  let s = 7; const r = () => (s = s * 48271 % 2147483647) / 2147483647, n = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r()), N = 2000;
  for (const [aim, deg] of Object.entries({ right: 0, left: 180, down: 90, up: -90, downright: 45, downleft: 135 })) { let good = 0, flip = 0; for (let i = 0; i < N; i++) {
    const a = (deg + n() * 10) * Math.PI / 180, bend = n() * 0.1, len = 30 + r() * 50, T = 4 + r() * 5; let dir = null, first = null; // yön 10 derece şaşar, yol eğilir, parmak titrer
    for (let k = 1; k <= T + 2; k++) { const u = Math.min(1, k / T), l = len * u * (2 - u), x = Math.cos(a + bend * u) * l + n() * 1.2, y = Math.sin(a + bend * u) * l + n() * 1.2, d = Math.hypot(x, y); if (d < 22) continue; dir = wayOf(x, y, dir, d, 22); first ||= dir; } dir ||= wayOf(Math.cos(a), Math.sin(a)); good += dir === aim; flip += !!first && first !== dir; }
    assert.ok(good / N > (aim.length > 5 ? 0.9 : 0.97), `${aim} ${(good / N * 100).toFixed(1)}`); assert.ok(flip / N < 0.02, `${aim} titreme ${flip}`); }
});
test('whip sözleri Türkçede var', () => { for (const k of ['Whip', 'Whip, A or D picks the side', 'Down left|swipe', 'Down right|swipe', 'Four more tricks']) assert.ok(TR[k], k); assert.equal(TR.Whip, 'Whip'); });
