// Dokunmatik düzenin geometrisi, parmak takibi ve titreşim. DOM gerekmez; gerçek dokunma olaylarıyla deneme: dev/ui-touch.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { padLayout, hitPad, MARGIN, REACH } from '../src/ui/padlayout.js';
import { createFingers, SWIPES } from '../src/ui/fingers.js';
import { createHaptics } from '../src/ui/haptics.js';
import { createBus } from '../src/core/events.js';
import { TRICKS } from '../src/game/tricks.js';
import { bikeClass, specs } from '../src/ui/shop.js';
import { ITEMS } from '../src/data/catalog.js';

const SCREENS = [[568, 320], [640, 360], [740, 360], [844, 390], [915, 412], [1280, 800], [390, 844], [360, 640]];
const CUTOUT = { l: 44, r: 44, t: 0, b: 21 }, NONE = { l: 0, r: 0, t: 0, b: 0 };
const every = f => {
  for (const [w, h] of SCREENS) for (const safe of [NONE, CUTOUT]) for (const controls of ['basit', 'klasik']) for (const steerBy of ['cubuk', 'tus']) for (const hand of ['sag', 'sol']) for (const scale of [0.75, 1, 1.5])
    f(padLayout({ w, h, safe, controls, steerBy, hand, scale }), { w, h, safe, controls, steerBy, hand, scale }, `${w}x${h} ${controls} ${steerBy} ${hand} ${scale} çentik ${safe.l}`);
};
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;

test('düğmeler hiçbir ekranda taşmaz, üst üste binmez, güvenli alanda kalır', () => every((L, o, name) => {
  for (const [mode, set] of Object.entries(L.sets)) {
    const steer = L.arrows && mode !== 'walk' ? L.arrows : [L.stick], all = [...set, ...steer];
    for (const p of all) {
      assert.ok(p.x - p.r >= o.safe.l - 1 && p.x + p.r <= o.w - o.safe.r + 1 && p.y + p.r <= o.h - o.safe.b + 1, `${name}: ${mode}/${p.id || 'çubuk'} taştı`);
      assert.ok(p.y - p.r >= (o.h < 480 ? 96 : o.h * 0.38), `${name}: ${mode}/${p.id || 'çubuk'} göstergelerin üstünde`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(gap(all[i], all[j]) > 2, `${name}: ${mode} ${all[i].id}/${all[j].id || 'çubuk'} çakıştı`);
  }
}));
test('başparmak ölçüsü: Zıpla ~100 px, Fren en az 64 px, hepsi 44 px üstünde', () => {
  const L = padLayout({ w: 844, h: 390 }), [jump, brake] = L.sets.ride; assert.equal(jump.id, 'jump'); assert.equal(jump.r, 50); assert.equal(brake.r, 36); assert.equal(L.reach, REACH);
  every((q, o, name) => { for (const set of Object.values(q.sets)) for (const p of set) assert.ok(p.r >= 22, name); });
});
test('sol el düzeni sağın aynasıdır; soldaki ok hep sola çevirir', () => {
  const o = { w: 844, h: 390, steerBy: 'tus' }, a = padLayout(o), b = padLayout({ ...o, hand: 'sol' });
  for (const k in a.sets) a.sets[k].forEach((p, i) => { assert.equal(b.sets[k][i].x, 844 - p.x); assert.equal(b.sets[k][i].y, p.y); }); assert.equal(b.stick.x, 844 - a.stick.x);
  for (const L of [a, b]) { assert.equal(L.arrows[0].id, 'left'); assert.ok(L.arrows[0].x < L.arrows[1].x); }
});
test('görünmez pay: düğmenin 12 px dışı ve ekranın kenarı da basılır, uzağı basılmaz', () => {
  const L = padLayout({ w: 844, h: 390 }), [jump, brake] = L.sets.ride;
  assert.equal(hitPad(L.sets.ride, jump.x, jump.y - jump.r - 12, true), jump); assert.equal(hitPad(L.sets.ride, 843, 389, true), jump); assert.equal(hitPad(L.sets.ride, brake.x, 389, true), brake);
  assert.equal(hitPad(L.sets.ride, jump.x, jump.y - jump.r - MARGIN - 2, true), null); assert.equal(hitPad(L.sets.ride, 300, 300, true), null);
});

const setup = (o = {}) => {
  const T = {}, log = { look: [0, 0], press: [] }, L = padLayout({ w: 844, h: 390, ...o });
  const F = createFingers({ T, look: (x, y) => { log.look[0] += x; log.look[1] += y; }, press: id => log.press.push(id) }); F.layout(L, o.controls || 'basit'); return { T, F, L, log, pad: (id, m = 'ride') => L.sets[m].find(p => p.id === id) };
};
test('iki parmak birbirini engellemez: yön + zıpla + fren + bakış', () => {
  const { T, F, pad, log } = setup(), j = pad('jump'), b = pad('brake');
  F.down(1, 120, 300, 0); F.move(1, 120 + REACH, 300); assert.ok(T.steer > 0.99, 'tam kırma 45 px'); F.down(2, j.x, j.y, 10); assert.ok(T.jump && T.steer > 0.99);
  F.down(3, b.x, b.y, 20); assert.ok(T.brake && T.jump); F.down(4, 500, 150, 30); F.move(4, 520, 140); assert.deepEqual(log.look, [20, -10]);
  F.up(2); assert.ok(!T.jump && T.brake && T.steer > 0.99); F.up(1); assert.ok(T.steer === 0 && T.brake); F.up(3); F.up(4); assert.ok(!T.brake); assert.equal(F.count, 0);
});
test('çubuk: ölü bölge küçük, başlangıç yumuşak, taban parmağı izler', () => {
  const { T, F } = setup(); F.down(1, 100, 300, 0); F.move(1, 104, 300); assert.equal(T.steer, 0); F.move(1, 100 + REACH / 2, 300); assert.ok(T.steer > 0.25 && T.steer < 0.45, String(T.steer));
  F.move(1, 220, 300); assert.ok(T.steer > 0.99); F.move(1, 220 - REACH, 300); assert.equal(T.steer, 0, 'taban izledi: 45 px geri gelince düz'); F.move(1, 220 - 2 * REACH, 300); assert.ok(T.steer < -0.99);
});
test('yerde dikey kayma takla ya da pompa sayılmaz; kalkışta dikey sıfırdan başlar', () => {
  const { T, F } = setup(); F.down(1, 100, 250, 0); F.move(1, 100, 330); assert.equal(T.pitch, 0); assert.ok(!T.press); F.setMode('ride', true, 100); F.move(1, 101, 330); assert.equal(T.pitch, 0); F.move(1, 101, 380); assert.ok(T.pitch > 0.9);
});
test('Hareket düğmesi: basılı tut = oto, kaydır = yön; kısa dokunuş da sayılır', () => {
  const { T, F, pad } = setup(), t = pad('trick', 'air'); F.setMode('ride', true, 0);
  F.down(1, t.x, t.y, 1000); assert.equal(T.trick, null, 'önce kaydırma beklenir'); F.tick(1100, 0.016); assert.equal(T.trick, 'oto');
  for (const [dir, dx, dy] of [['up', 0, -40], ['left', -40, 0], ['right', 40, 0], ['down', 0, 40]]) { F.move(1, t.x + dx, t.y + dy); assert.equal(T.trick, SWIPES[dir]); assert.ok(TRICKS[T.trick], T.trick); } F.tick(1300, 0.016); F.up(1); assert.equal(T.trick, null);
  F.down(2, t.x, t.y, 2000); F.tick(2030, 0.016); F.up(2); assert.equal(T.trick, 'oto', 'dokun çek'); F.tick(2200, 0.016); assert.equal(T.trick, null);
});
test('basılı zıpla parmağı havada hemen hareket yapmaz; kaydırınca ya da uzun tutunca yapar', () => {
  const { T, F, pad } = setup(), j = pad('jump'); F.down(1, j.x, j.y, 0); F.setMode('ride', true, 100); F.tick(200, 0.016); assert.equal(T.trick, null); F.move(1, j.x, j.y - 40); assert.equal(T.trick, 'superman'); assert.ok(!T.jump); F.release();
  F.setMode('ride', false, 300); F.down(2, j.x, j.y, 400); F.setMode('ride', true, 500); F.tick(800, 0.016); assert.equal(T.trick, null); F.tick(1100, 0.016); assert.equal(T.trick, 'oto');
});
test('teker yerden kesildikten sonra basılan Zıpla beklemeden hareket olur', () => {
  const { T, F, pad } = setup(), j = pad('jump'); F.down(1, j.x, j.y, 1050); F.setMode('ride', true, 1160, 1000); F.tick(1170, 0.016); assert.equal(T.trick, 'oto'); assert.ok(!T.jump);
});
test('hareketi tutarak inen parmak hemen zıplama kurmaz', () => {
  const { T, F, pad } = setup(), t = pad('trick', 'air'); F.setMode('ride', true, 0); F.down(1, t.x, t.y, 10); F.tick(200, 0.016); F.setMode('ride', false, 300); assert.ok(!T.jump && !T.trick); F.tick(500, 0.016); assert.ok(!T.jump); F.tick(800, 0.016); assert.ok(T.jump, 'tutmaya devam ederse kurulur');
});
test('kaza: tutan parmak kalkmaya geçer, sonra kendiliğinden zıplamaz', () => {
  const { T, F, pad } = setup(), t = pad('trick', 'air'); F.setMode('ride', true, 0); F.down(1, t.x, t.y, 10); F.setMode('crash', false, 300); assert.ok(T.jump); F.setMode('ride', false, 900); assert.ok(!T.jump);
});
test('düğmeler arasında kayma: fren <-> zıpla; klasikte pedal <-> zıpla', () => {
  let q = setup(), b = q.pad('brake'), j = q.pad('jump'); q.F.down(1, b.x, b.y, 0); q.F.move(1, (b.x + j.x) / 2 - 4, b.y + 5); assert.ok(q.T.brake, 'arada kalınca eski düğme sürer'); q.F.move(1, j.x - 20, j.y); assert.ok(q.T.jump && !q.T.brake);
  q = setup({ controls: 'klasik' }); const p = q.pad('pedal'); j = q.pad('jump'); q.F.down(1, p.x, p.y, 0); assert.ok(q.T.pedal); q.F.move(1, j.x, j.y); assert.ok(q.T.jump && !q.T.pedal); q.F.move(1, p.x, p.y); assert.ok(q.T.pedal && !q.T.jump);
});
test('klasik: havada parmağın altında beliren düğme kendiliğinden basılmaz; kaydırınca basılır, inince pedala döner', () => {
  const { T, F, pad } = setup({ controls: 'klasik' }), p = pad('pedal'), s = pad('superman', 'air'), w = pad('tailwhip', 'air'); F.down(1, p.x, p.y, 0); F.setMode('ride', true, 100); F.move(1, p.x + 3, p.y); assert.equal(T.trick, null); assert.ok(T.pedal);
  F.move(1, s.x, s.y); assert.equal(T.trick, 'superman'); F.move(1, w.x, w.y); assert.equal(T.trick, 'tailwhip'); F.setMode('ride', false, 900); assert.ok(T.pedal && !T.trick);
});
test('oklar: dokununca ince ayar, tutunca tam kırma; iki ok birbirini götürür; yürürken çubuk olur', () => {
  const { T, F, L } = setup({ steerBy: 'tus' }), [l, r] = L.arrows; F.down(1, l.x, l.y, 0); assert.ok(T.steer < -0.25 && T.steer > -0.4); for (let i = 0; i < 20; i++) F.tick(16 * i, 0.016); assert.equal(T.steer, -1);
  F.down(2, r.x, r.y, 400); assert.equal(Math.abs(T.steer), 0); F.up(1); assert.ok(T.steer > 0.25); F.move(2, l.x + 10, l.y); assert.ok(T.steer < 0, 'kayınca yön değişir'); F.up(2); assert.equal(Math.abs(T.steer), 0);
  F.setMode('walk', false, 900); F.down(3, 120, 300, 900); F.move(3, 120, 300 - REACH); assert.ok(T.pitch < -0.9 && T.pedal, 'sonuna dayanınca koşar'); F.move(3, 120, 300 - REACH / 2); assert.ok(!T.pedal);
});
test('bırakma: her durumda sıfırlanır, bilinmeyen parmak zarar vermez', () => {
  const { T, F, pad } = setup(), j = pad('jump'); F.down(1, 100, 300, 0); F.move(1, 200, 300); F.down(2, j.x, j.y, 0); F.release(); assert.ok(!T.jump && T.steer === 0 && T.pitch === 0); assert.equal(F.move(1, 10, 10), false); assert.equal(F.up(2), false); assert.ok(!T.jump && T.steer === 0);
  F.down(5, j.x, j.y, 0); F.down(5, 100, 300, 10); assert.ok(!T.jump, 'aynı kimlik yeniden gelirse eskisi biter'); assert.equal(F.count, 1);
});

/* ---- Titreşim ---- */
test('titreşim: aynı karenin olayları tek çağrı, merdiven desen olarak gider, inince susar', () => {
  const bus = createBus(), out = [], H = createHaptics({ bus, buzz: p => out.push(p) }); bus.emit('jump', {}); bus.emit('land', { quality: 'good', airTime: 0.8, impact: 6, score: 100 }); bus.emit('combo', { state: 'add', mult: 2 }); H.update(0, 8, 0); assert.equal(out.length, 1, 'tek çağrı'); assert.ok(Array.isArray(out[0]) && out[0][0] > 15, 'iniş kazanır');
  out.length = 0; for (let t = 0; t < 3000; t += 1000 / 60) H.update(t < 2500 ? 14 : 0, 8, 1000 + t); assert.ok(out.length <= 6, `3 saniyelik merdivende ${out.length} çağrı`); assert.equal(out[out.length - 1], 0, 'basamak bitince susar');
  const p = out[0]; for (let i = 0; i < p.length; i += 2) { assert.ok(p[i] >= 18 && p[i] <= 26, `vuruş ${p[i]} ms`); assert.ok(p[i + 1] >= 60, `ara ${p[i + 1]} ms`); }
});
test('titreşim: sert iniş yumuşaktan uzun, küçük sekme ve düşüşten önceki iniş sessiz', () => {
  const at = e => { const bus = createBus(), out = []; const H = createHaptics({ bus, buzz: p => out.push(p) }); bus.emit('land', { quality: 'good', airTime: 0.8, impact: 3, score: 0, ...e }); H.update(0, 8, 0); return out[0]; };
  assert.ok(at({ impact: 10 }) > at({ impact: 2 }) + 10); assert.equal(at({ airTime: 0.1 }), undefined); assert.equal(at({ quality: 'crash' }), undefined);
});

test('dükkân: her bisiklet bir sınıfa düşer, ölçüleri eksiksiz yazılır', () => {
  const name = type => bikeClass({ type })[1];
  for (const [t, c] of [['Downhill', 'Downhill'], ['DH karbon', 'Downhill'], ['Freeride', 'Freeride'], ['Enduro karbon', 'Enduro'], ['Slopestyle', 'Sokak, park'],
    ['Dirt jump', 'Sokak, park'], ['Sokak hardtail', 'Hardtail'], ['Dağ hardtail', 'Hardtail'], [undefined, 'Hardtail']]) assert.equal(name(t), c, t);
  for (const b of ITEMS.filter(i => i.slot === 'bike')) for (const [k, v] of specs(b)) assert.doesNotMatch(`${k} ${v}`, /undefined|NaN|null/, b.id);
  const geo = { wheelR: 0.37, wheelRr: 0.352, hta: 63.5, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true };
  assert.deepEqual(specs({ geo }).map(s => s[1]), ['203 mm', '200 mm', '29/27,5"', '63,5°', 'Çift taç']);
  assert.deepEqual(specs({ geo: { ...geo, wheelR: 0.338, wheelRr: undefined, travelR: 0, shock: false, fork: 'single' } }).map(s => s[1]), ['203 mm', 'Yok', '26"', '63,5°', 'Tek taç']);
});
