// Dokunmatik düzenin geometrisi, parmak takibi ve titreşim. DOM gerekmez; gerçek dokunma olaylarıyla deneme: dev/ui-touch.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { padLayout, readOwn, hitPad, MARGIN, REACH, TOP } from '../src/ui/padlayout.js';
import { createFingers, SWIPES } from '../src/ui/fingers.js';
import { createHaptics } from '../src/ui/haptics.js';
import { createBus } from '../src/core/events.js';
import { TRICKS } from '../src/game/tricks.js';
import { figures, range, shortName, specs } from '../src/ui/garaj.js';
import { DEFAULT_LOADOUT, FACTORY, ITEMS, withBike } from '../src/data/catalog.js';

const SCREENS = [[568, 320], [640, 320], [640, 360], [740, 340], [844, 390], [915, 412], [1280, 800], [390, 844], [360, 640]];
const CUTOUT = { l: 44, r: 44, t: 0, b: 21 }, NONE = { l: 0, r: 0, t: 0, b: 0 };
const every = f => {
  for (const [w, h] of SCREENS) for (const safe of [NONE, CUTOUT]) for (const controls of ['basit', 'klasik']) for (const steerBy of ['cubuk', 'tus']) for (const hand of ['sag', 'sol']) for (const scale of [0.75, 1, 1.5])
    f(padLayout({ w, h, safe, controls, steerBy, hand, scale }), { w, h, safe, controls, steerBy, hand, scale }, `${w}x${h} ${controls} ${steerBy} ${hand} ${scale} çentik ${safe.l}`);
};
let crowd = 0;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;

/* ---- Yerleşim ---- */
test('düğmeler hiçbir ekranda taşmaz, üst üste binmez, güvenli alanda kalır', () => every((L, o, name) => {
  for (const [mode, set] of Object.entries(L.sets)) {
    const steer = L.arrows && mode !== 'walk' ? L.arrows : [L.stick], all = [...set, ...steer];
    for (const p of all) {
      assert.ok(p.x - p.r >= o.safe.l - 1 && p.x + p.r <= o.w - o.safe.r + 1 && p.y + p.r <= o.h - o.safe.b + 1, `${name}: ${mode}/${p.id || 'çubuk'} taştı`);
      assert.ok(p.y - p.r >= (o.h < 480 ? TOP - 1 : o.h * 0.38), `${name}: ${mode}/${p.id || 'çubuk'} göstergelerin üstünde`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(gap(all[i], all[j]) > 2, `${name}: ${mode} ${all[i].id}/${all[j].id || 'çubuk'} çakıştı`);
  }
}));
test('tek eylem: disk 76 px üstünde, yerde ve havada aynı yerde; hiçbir düğme 44 px altında değil', () => {
  const L = padLayout({ w: 844, h: 390 }), [jump] = L.sets.ride; assert.deepEqual(L.sets.ride.map(p => p.id), ['jump', 'teker', 'brake']); assert.ok(jump.r * 2 >= 80, `${jump.r * 2} px`); assert.deepEqual(L.sets.air.slice(0, 2), L.sets.ride.slice(0, 2)); assert.deepEqual(L.sets.air.map(p => p.id), ['jump', 'teker', 'superman', 'tailwhip']); assert.deepEqual(L.sets.crash, [jump]); assert.equal(L.reach, REACH);
  every((q, o, name) => { for (const set of Object.values(q.sets)) for (const p of set) assert.ok(p.r >= 22, name); });
});
test('sol el düzeni sağın aynasıdır; soldaki ok hep sola çevirir', () => {
  for (const controls of ['basit', 'klasik']) {
    const o = { w: 844, h: 390, steerBy: 'tus', controls }, a = padLayout(o), b = padLayout({ ...o, hand: 'sol' });
    for (const k in a.sets) a.sets[k].forEach((p, i) => { assert.equal(b.sets[k][i].x, 844 - p.x); assert.equal(b.sets[k][i].y, p.y); }); assert.equal(b.stick.x, 844 - a.stick.x); assert.deepEqual([b.zone.x0, b.zone.x1], [844 - a.zone.x1, 844 - a.zone.x0]);
    for (const L of [a, b]) { assert.equal(L.arrows[0].id, 'left'); assert.ok(L.arrows[0].x < L.arrows[1].x); }
  }
});
test('klasikte görünmez pay: düğmenin 12 px dışı ve ekranın kenarı da basılır, uzağı basılmaz', () => {
  const L = padLayout({ w: 844, h: 390, controls: 'klasik' }), at = id => L.sets.ride.find(p => p.id === id), jump = at('jump'), brake = at('brake'), pedal = at('pedal');
  assert.equal(hitPad(L.sets.ride, jump.x, jump.y - jump.r - 12, true), jump); assert.equal(hitPad(L.sets.ride, 843, 389, true), pedal); assert.equal(hitPad(L.sets.ride, brake.x, 389, true), brake);
  assert.equal(hitPad(L.sets.ride, jump.x, jump.y - jump.r - MARGIN - 2, true), null); assert.equal(hitPad(L.sets.ride, 300, 300, true), null);
});

/* ---- Parmaklar. t ms; F.tick oyunun bir karesidir ---- */
const setup = (o = {}) => {
  const T = {}, log = { look: [0, 0], press: [], hops: 0 }, L = padLayout({ w: 844, h: 390, ...o }); let was = false;
  const eye = new Map(), look = { down: (id, x, y) => { eye.set(id, [x, y]); }, move: (id, x, y) => { const p = eye.get(id); if (!p) return; log.look[0] += x - p[0]; log.look[1] += y - p[1]; p[0] = x; p[1] = y; }, up: id => eye.delete(id), release: () => eye.clear() };
  const F = createFingers({ T, look, press: id => log.press.push(id) }); F.layout(L, o.controls || 'basit', o.kur);
  /** ms kadar oynat: her karede önce girdi okunur (zıplama basış anında bir kez sayılır), sonra tick. */
  const play = (t0, ms) => { for (let t = t0; t < t0 + ms; t += 1000 / 60) { if (T.jump && !was) log.hops++; was = !!T.jump; F.tick(t, 1 / 60); } };
  return { T, F, L, log, play, pad: (id, m = 'ride') => L.sets[m].find(p => p.id === id) };
};
test('sağ yarının altı zıplatır, sol yarının altı döndürür, ekranın üstü bakıştır', () => {
  for (const hand of ['sag', 'sol']) {
    const X = x => (hand === 'sol' ? 844 - x : x);
    for (const [x, y] of [[430, 200], [500, 180], [840, 385], [752, 302], [600, 370]]) { const { F, log, play } = setup({ hand }); F.down(1, X(x), y, 0); play(0, 70); assert.equal(log.hops, 1, `${hand} ${x},${y} zıplatmadı`); F.up(1); play(70, 200); assert.equal(log.hops, 1); }
    for (const [x, y] of [[430, 40], [800, 20], [600, 120], [60, 130], [300, 30]]) { const { T, F, log, play } = setup({ hand }); F.down(1, X(x), y, 0); play(0, 50); F.move(1, X(x) + 3, y + 1); assert.deepEqual(log.look, [3, 1], 'ilk pikselden döner'); F.move(1, X(x) + 60, y + 60); play(50, 300); assert.ok(!log.hops && !T.steer && !T.brake, `${hand} ${x},${y} bakış değil`); }
    for (const [x, y] of [[10, 380], [410, 175], [200, 200]]) { const { T, F } = setup({ hand }); F.down(1, X(x), y, 0); F.move(1, X(x) + 60, y); assert.ok(T.steer > 0.9 && !T.jump, `${hand} ${x},${y} döndürmedi`); }
  }
});
test('basınca hemen zıplar, bir kez: tutmak da bırakmak da yeniden zıplatmaz', () => {
  const { T, F, log, play } = setup(); F.down(1, 700, 300, 0); assert.ok(T.jump, 'basış karesinde'); play(0, 1500); F.up(1); play(1500, 500); assert.equal(log.hops, 1);
  F.down(2, 700, 300, 2100); F.up(2); assert.ok(T.jump, 'iki kare arasında kalkan parmak da sayılır'); play(2100, 200); F.down(3, 600, 200, 2300); play(2300, 200); assert.equal(log.hops, 3);
});
test('iki başparmak birbirini engellemez: dönerken zıplar, zıplarken fren yapar', () => {
  const { T, F } = setup(); F.down(1, 120, 250, 0); F.move(1, 120 + REACH, 250); assert.ok(T.steer > 0.99); F.down(2, 700, 300, 10); assert.ok(T.jump && T.steer > 0.99);
  F.move(1, 120, 250 + 60); assert.ok(T.brake && T.jump); F.up(2); assert.ok(T.brake); F.up(1); assert.ok(!T.brake && T.steer === 0); assert.equal(F.count, 0);
});
test('çubuk: ölü bölge birkaç piksel, sonrası neredeyse doğrusal, taban parmağı izler', () => {
  const { T, F } = setup(); F.down(1, 100, 250, 0); F.move(1, 103, 250); assert.equal(T.steer, 0); F.move(1, 110, 250); assert.ok(T.steer > 0.06 && T.steer < 0.16, `10 px ${T.steer}`); F.move(1, 100 + REACH / 2, 250); assert.ok(T.steer > 0.4 && T.steer < 0.52, `yarım yol ${T.steer}`);
  F.move(1, 260, 250); assert.ok(T.steer > 0.99); F.move(1, 260 - REACH, 250); assert.equal(T.steer, 0, 'taban izledi: menzil kadar geri gelince düz'); F.move(1, 260 - 2 * REACH, 250); assert.ok(T.steer < -0.99);
});
test('fren: parmak aşağı çekilince basılır, tuttukça sürer, az kaldırınca bırakılır', () => {
  const { T, F, play } = setup(); F.down(1, 120, 220, 0); F.move(1, 120, 220 + 34); assert.ok(!T.brake, '34 px fren değil'); F.move(1, 122, 220 + 42); assert.ok(T.brake); play(0, 4000); assert.ok(T.brake, 'tutarken bıraktı');
  F.setMode('ride', true, 4000); assert.ok(T.brake, 'tümsekte havalanınca bıraktı'); F.setMode('ride', false, 4200); assert.ok(T.brake); F.move(1, 122, 220 + 30); assert.ok(T.brake, 'titreme freni açıp kapamamalı'); F.move(1, 122, 220 + 20); assert.ok(!T.brake);
  F.move(1, 122, 385); assert.ok(T.brake); F.move(1, 122, 385 - REACH); assert.ok(!T.brake, 'en alta inen parmak menzil kadar kalkınca bıraktı');
});
test('fren yanlışlıkla basılmaz: yana kırarken çizilen yay, yorulup aşağı süzülen el', () => {
  let q = setup(); q.F.down(1, 100, 220, 0); q.play(0, 50); q.F.move(1, 130, 232); q.play(50, 60); q.F.move(1, 152, 248); q.play(110, 60); q.F.move(1, 160, 262); assert.ok(!q.T.brake && q.T.steer > 0.9, 'yay fren sayıldı');
  q = setup(); q.F.down(1, 100, 220, 0); for (let i = 1; i <= 60; i++) { q.F.move(1, 100, 220 + i); q.play(i * 100, 100); } assert.ok(!q.T.brake, 'altı saniyede 60 px süzülen el fren yaptı'); q.F.move(1, 100, 280 + 42); assert.ok(q.T.brake, 'sonra bilerek çekince basmalı');
});
test('çubuk ileri itilince pedal: tuttukça sürer, ortaya dönünce süzülür, uzağa itilmiş çubuktan frene de yakın', () => {
  const { T, F, play } = setup(); F.down(1, 120, 260, 0); assert.ok(!T.pedal, 'dokunmak pedal değil'); F.move(1, 120, 252); assert.ok(!T.pedal, '8 px'); F.move(1, 121, 240); assert.ok(T.pedal && !T.brake && F.view.go); play(0, 5000); assert.ok(T.pedal, 'tutarken bıraktı');
  F.move(1, 170, 236); assert.ok(T.pedal && T.steer > 0.7, 'pedallarken döner'); F.move(1, 120, 100); assert.ok(T.pedal); F.move(1, 120, 118); assert.ok(!T.pedal && !T.brake && !F.view.go, 'ortada süzülür'); F.move(1, 120, 134); assert.ok(T.brake && !T.pedal && T.squeeze < 0.6, 'fren yakın ve yumuşak'); F.move(1, 120, 158); assert.ok(T.squeeze > 0.95, 'çekildikçe sıkar'); F.up(1); assert.ok(!T.pedal && !T.brake);
  const k = setup({ controls: 'klasik' }); k.F.down(1, 100, 300, 0); k.F.move(1, 100, 260); assert.ok(k.T.pedal, 'klasikte de çubuk iter'); k.F.move(1, 100, 340); assert.ok(!k.T.pedal);
  const o = setup(); o.T.auto = true; o.F.down(1, 120, 260, 0); o.F.move(1, 120, 220); assert.ok(!o.T.pedal && !o.F.view.go, 'kendi pedallayan bisiklette çubuk pedal değildir');
});
test('pedal yanlışlıkla ne basılır ne bırakılır: yana kırma yayı, yorulan el, tümsek, takla, kaza', () => {
  let q = setup(); q.F.down(1, 100, 260, 0); q.F.move(1, 150, 243); assert.ok(!q.T.pedal, 'yay pedal sayıldı'); q.F.move(1, 152, 284); q.play(0, 3000); q.F.move(1, 101, 262); assert.ok(!q.T.pedal && !q.T.brake, 'uzun dönüşün yayı birikti');
  q = setup(); q.F.down(1, 100, 260, 0); q.F.move(1, 100, 225); for (let i = 1; i <= 60; i++) { q.F.move(1, 100, 225 + i * 0.7); q.play(i * 100, 100); } assert.ok(q.T.pedal, 'altı saniyede 42 px süzülen el pedalı bıraktı'); q.F.move(1, 100, 267 + 30); assert.ok(!q.T.pedal, 'bilerek geri alınca bırakmalı');
  q = setup(); q.F.down(1, 100, 260, 0); q.F.move(1, 100, 225); q.F.setMode('ride', true, 100); assert.ok(q.T.pitch === 0 && !q.T.pedal); q.F.setMode('ride', false, 300); assert.ok(q.T.pedal, 'tümsekten sonra sürmeli');
  q.F.setMode('ride', true, 400); q.F.move(1, 100, 310); assert.ok(q.T.pitch > 0.8); q.F.setMode('ride', false, 1200); q.F.level(); assert.ok(!q.T.brake && !q.T.pedal, 'takladan sonra süzülür'); q.F.move(1, 100, 290); assert.ok(q.T.pedal);
  q.F.setMode('crash', false, 1300); assert.ok(!q.T.pedal); q.F.setMode('ride', false, 2200); assert.ok(q.T.pedal, 'kazadan sonra ileri duran çubuk sürer'); q.F.setMode('walk', false, 2300); q.F.setMode('ride', false, 2400); assert.ok(!q.T.pedal && !q.T.brake, 'binince parmağın yeri sıfır');
});
test('oklarda pedal: okların üstündeki disk düz sürer, oktan yukarı kayan parmak dönerken de pedallar; kendi pedallayan bisiklette disk yok', () => {
  const { T, F, L } = setup({ steerBy: 'tus' }), [l, , p] = L.arrows; assert.equal(p.id, 'pedal'); F.down(1, p.x, p.y, 0); assert.ok(T.pedal && Math.abs(T.steer) === 0 && F.held('pedal')); F.move(1, l.x, l.y); assert.ok(!T.pedal && T.steer < 0, 'oka kayınca döner'); F.move(1, l.x, l.y - 18); assert.ok(T.pedal && T.steer < 0); F.up(1); assert.ok(!T.pedal);
  assert.equal(padLayout({ w: 844, h: 390, steerBy: 'tus', pedal: 'oto' }).arrows.length, 2); assert.equal(padLayout({ w: 844, h: 390, steerBy: 'tus', controls: 'klasik' }).arrows.length, 2);
});
test('yerde dikey kayma takla ya da pompa sayılmaz; kalkışta dikey sıfırdan başlar', () => {
  const { T, F } = setup(); F.down(1, 100, 250, 0); F.move(1, 100, 330); assert.equal(T.pitch, 0); assert.ok(!T.press); F.setMode('ride', true, 100); F.move(1, 101, 330); assert.equal(T.pitch, 0); F.move(1, 101, 385); assert.ok(T.pitch > 0.8);
});
test('basılı kalan parmak kalkıştan hemen sonra hareket yapar, bırakınca biter; inişte dinlenir, sonraki uçuşta yine yapar', () => {
  const { T, F, log, play } = setup(); F.down(1, 700, 300, 0); play(0, 100); F.setMode('ride', true, 100); play(100, 34); assert.equal(T.trick, 'oto', 'kipten sonraki iki karede'); assert.ok(!T.jump);
  play(134, 400); F.setMode('ride', false, 550); assert.equal(T.trick, null); play(550, 900); assert.equal(T.trick, null); assert.equal(log.hops, 1, 'basılı parmak inişte zıplattı'); F.setMode('ride', true, 1500); play(1500, 34); assert.equal(T.trick, 'oto', 'yokuştan uçunca'); F.up(1); play(1540, 100); assert.equal(T.trick, null);
});
test('havada: dokun = oto, kaydır = yön; kısa dokunuş ve fiske de hareketi gösterir', () => {
  const { T, F, play } = setup(); F.setMode('ride', true, 0); F.down(1, 560, 250, 1000); assert.equal(T.trick, null, 'önce kaydırma beklenir'); play(1000, 120); assert.equal(T.trick, 'oto');
  for (const [dir, dx, dy] of [['up', 0, -24], ['left', -24, 0], ['right', 24, 0], ['down', 0, 24], ['downleft', -24, 24], ['downright', 24, 24]]) { F.release(); F.down(1, 560, 250, 1200); F.move(1, 560 + dx, 250 + dy); assert.equal(T.trick, SWIPES[dir]); assert.ok(TRICKS[T.trick.split(':')[0]], T.trick); assert.equal(F.view.swipe, dir); }
  F.move(1, 560, 330); F.move(1, 560, 270); assert.equal(T.trick, SWIPES.up, 'yön değiştirmek için başa dönmek gerekmez'); F.release();
  F.down(2, 560, 250, 2000); play(2000, 30); F.up(2); assert.equal(T.trick, 'oto', 'dokun çek'); play(2030, 200); assert.equal(T.trick, null); F.down(3, 560, 250, 2300); F.move(3, 595, 250); play(2300, 30); F.up(3); play(2330, 150); assert.equal(T.trick, 'barspin', 'fiske'); play(2480, 200); assert.equal(T.trick, null);
});
test('yön halkası yalnız havada ve parmak basılıyken görünür', () => {
  const { F, play } = setup(); F.down(1, 560, 250, 0); assert.ok(!F.view.ways); F.setMode('ride', true, 100); assert.ok(F.view.ways); assert.deepEqual([F.view.wx, F.view.wy], [560, 250]); F.up(1); play(100, 300); assert.ok(!F.view.ways);
  F.down(2, 560, 250, 500); assert.ok(F.view.ways); F.setMode('ride', false, 700); assert.ok(!F.view.ways);
});
test('inmeden az önce basılan Zıpla unutulmaz: parmak basılıysa da kalktıysa da inince bir kez zıplatır; erken basan zıplatmaz', () => {
  for (const kur of [false, true]) for (const [ago, up, hops] of [[130, 0, 1], [40, 0, 1], [130, 1, 1], [60, 1, 1], [260, 0, 0], [260, 1, 0]]) {
    const { T, F, log, play } = setup({ kur }), way = `kur ${kur} ${ago} ms ${up ? 'kalktı' : 'basılı'}`; F.setMode('ride', true, 0); play(0, 500 - ago); F.down(1, 560, 250, 500 - ago); play(500 - ago, ago - 20); if (up) F.up(1); F.setMode('ride', false, 500); play(500, 200); assert.equal(log.hops, hops, way); if (!up && hops) assert.ok(T.hold, way);
  }
});
test('zıplatan parmak basılı kaldıkça T.hold sürer: boyu basış süresi belirler', () => { const { T, F, play } = setup(); F.down(1, 700, 300, 0); assert.ok(T.hold); play(0, 100); F.setMode('ride', true, 90); assert.ok(T.hold); F.up(1); assert.ok(!T.hold); F.down(2, 700, 300, 300); assert.ok(!T.hold, 'havadaki yeni basış harekettir'); });
test('tek teker diski: basılı tutunca sürer, zıpla diskine kayınca zıplar, havada geri kayınca arka tekere iner', () => {
  for (const o of [{}, { hand: 'sol' }, { w: 640, h: 320 }, { w: 1000, h: 450, safe: { l: 44, r: 44, t: 0, b: 21 } }, { controls: 'klasik', kur: true }]) {
    const { T, F, L, log, play, pad } = setup(o), a = pad('teker'), b = pad('jump'), way = JSON.stringify(o); assert.ok(a.r * 2 >= 56, `${way} ${a.r * 2} px`);
    F.down(1, a.x, a.y, 0); assert.ok(T.manual && !T.jump, way); play(0, 900); assert.ok(T.manual); assert.equal(log.hops, 0, way); F.move(1, (a.x * 2 + b.x) / 3, (a.y * 2 + b.y) / 3); assert.equal(log.hops, 0);
    F.move(1, b.x, b.y); assert.ok(!T.manual && T.jump, way); play(900, 60); assert.equal(log.hops, 1, way); if (o.controls) continue;
    F.setMode('ride', true, 1000); play(1000, 60); assert.equal(T.trick, 'oto', way); F.move(1, a.x, a.y); play(1060, 400); assert.ok(T.manual && !T.trick, way); F.setMode('ride', false, 1500); assert.ok(T.manual, 'inerken parmak yerinde'); F.up(1); assert.ok(!T.manual);
  }
  for (const hand of ['sag', 'sol']) for (const go of [30, 60, 90, 110]) for (const lift of [0, 100, 600]) { // fiske: ne kadar uzun olursa olsun, parmak inişe dek ne kadar durursa dursun, tek teker başlatmaz
    const { T, F, play, pad } = setup({ hand }), b = pad('jump'), d = hand === 'sol' ? 1 : -1; F.setMode('ride', true, 0); F.down(1, b.x, b.y, 200); play(200, 40); for (let i = 1; i <= 4; i++) { F.move(1, b.x + d * go * i / 4, b.y); play(240 + i * 16, 16); }
    play(304, lift); F.setMode('ride', false, 310 + lift); play(310 + lift, 400); assert.ok(!T.manual, `${hand} ${go} px, ${lift} ms`); F.up(1); }
  const { T, F, play, pad } = setup(), a = pad('teker'); F.setMode('ride', true, 0); F.down(2, a.x, a.y, 10); play(10, 200); assert.ok(T.manual && !T.trick, 'havada diske basan hareket yapmaz'); F.setMode('crash', false, 300); assert.ok(!T.manual);
});
test('fren diski: basınca fren, zıplatmaz; Zıpla diskine kayınca zıplar; havada basılı kalan fren hareket yapmaz', () => {
  const { T, F, log, play, pad } = setup(), b = pad('brake'), j = pad('jump'); assert.ok(b.r * 2 >= 60); F.down(1, b.x, b.y, 0); assert.ok(T.brake && !T.jump); play(0, 300); assert.equal(log.hops, 0); F.setMode('ride', true, 320); play(320, 200); assert.ok(T.brake && !T.trick); F.setMode('ride', false, 600); assert.ok(T.brake);
  F.move(1, j.x, j.y); assert.ok(!T.brake); play(600, 60); assert.equal(log.hops, 1); F.up(1); F.down(2, 140, 280, 1000); F.move(2, 140, 240); F.down(3, b.x, b.y, 1010); assert.ok(T.brake, 'pedalken fren');
});
test('havada disklerin her biri kendi hareketi: dokunuş yeter, kaydırma yine yön seçer, basılı duran bir sonraki uçuşta yine yapar', () => {
  const { T, F, L, play } = setup(), at = id => L.sets.air.find(p => p.id === id); F.setMode('ride', true, 0);
  for (const id of ['superman', 'tailwhip']) { const p = at(id); F.down(1, p.x, p.y, 1000); assert.equal(T.trick, id, 'beklemeden'); F.up(1); assert.equal(T.trick, id); play(1000, 260); assert.equal(T.trick, null); }
  const p = at('tailwhip'); F.down(1, p.x, p.y, 2000); F.move(1, p.x + 26, p.y); assert.equal(T.trick, 'barspin'); F.up(1); play(2000, 400);
  F.down(1, p.x, p.y, 3000); F.setMode('ride', false, 3300); play(3300, 200); assert.ok(!T.trick && !T.jump); F.setMode('ride', true, 3600); assert.equal(T.trick, 'tailwhip'); F.up(1); play(3600, 400); assert.equal(T.trick, null);
});
test('avuç içi: ilk değen ve hiç kıpırdamayan dokunuş çubuğu gerçek parmağa bırakır, kıpırdayan parmak bırakmaz', () => {
  const { T, F, play } = setup(); F.down(1, 20, 370, 0); play(0, 900); F.down(2, 150, 280, 900); F.move(2, 212, 280); assert.ok(Math.abs(T.steer) > 0.9); F.down(3, 60, 200, 2000); F.move(3, 10, 200); assert.ok(Math.abs(T.steer) > 0.9, 'süren parmak kapılmaz');
});
test('eğerek yönlenme: yön telefondan, çubuk yalnız pedal ve fren; havada ve yayan çubuk yine dört yön', () => {
  const { T, F, play } = setup({ steerBy: 'egim' }); F.tilt = 0.5; play(0, 20); assert.equal(T.steer, 0.5); F.down(1, 140, 280, 20); F.move(1, 190, 250); assert.equal(T.steer, 0.5); assert.ok(T.pedal, 'yana da kayan parmak pedallar'); F.move(1, 190, 330); assert.ok(T.brake);
  F.setMode('ride', true, 100); assert.ok(T.steer > 0.6 || T.steer === 0); F.setMode('walk', false, 200); F.move(1, 250, 330); assert.ok(T.steer > 0.6);
});
test('kendi düzenim: kesir olarak saklanır, her ekranda sığar, hiçbir disk üst üste binmez, bozuk yazı zarar vermez', () => {
  assert.deepEqual(readOwn('{{'), {}); assert.deepEqual(readOwn('{"basit":{"jump":[1,"a",2],"x":1},"z":3}'), {}); assert.deepEqual(readOwn(''), {}); let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) for (const [w, h] of [[640, 320], [844, 390], [1000, 450]]) for (const controls of ['basit', 'klasik']) for (const steerBy of ['cubuk', 'tus']) {
    const ids = ['jump', 'brake', 'teker', 'pedal', 'stick', 'left', 'right', 'tailwhip', 'superman'], own = readOwn(JSON.stringify({ [controls]: Object.fromEntries(ids.filter(() => R() < 0.5).map(id => [id, [R(), R(), 0.7 + R() * 0.5]])) }));
    const L = padLayout({ w, h, safe: CUTOUT, controls, steerBy, own, hand: n % 2 ? 'sol' : 'sag' });
    for (const m of ['ride', 'air']) { const all = [...L.sets[m], ...(L.arrows || [L.stick])]; for (const p of all) assert.ok(p.x - p.r >= CUTOUT.l && p.x + p.r <= w - CUTOUT.r && p.y + p.r <= h - CUTOUT.b && p.y - p.r >= TOP - 1, `${w} ${controls} ${m} ${p.id} taştı`); for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) if (gap(all[i], all[j]) < 2) crowd++; }
  }
  assert.equal(crowd, 0); const own = { basit: { jump: [0.4, 0.3, 1] } }, a = padLayout({ w: 844, h: 390, own }), b = padLayout({ w: 844, h: 390, own, hand: 'sol' }); assert.equal(a.sets.ride[0].x, 844 - b.sets.ride[0].x);
});
test('kendi düzenimde öbür yarıya konan disk çubuktan önce gelir', () => {
  const { T, F, pad } = setup({ own: { basit: { brake: [0.85, 0.7, 1] } } }), b = pad('brake'); assert.ok(b.x < 422); F.down(1, b.x, b.y, 0); assert.ok(T.brake); F.down(2, 140, 300, 10); F.move(2, 202, 300); assert.ok(Math.abs(T.steer) > 0.9 && T.brake);
});
test('kaza: ekranın neresine dokunursa dokunsun kaldırır; kalkınca kendiliğinden zıplamaz', () => {
  for (const [x, y] of [[100, 300], [700, 300], [420, 30], [800, 100]]) { const { T, F, play } = setup(); F.setMode('crash', false, 0); assert.ok(!T.jump); F.down(1, x, y, 300); play(300, 200); assert.ok(T.jump, `${x},${y}`); F.setMode('ride', false, 600); assert.ok(!T.jump && !T.trick, 'kalkınca zıpladı'); }
  const { T, F } = setup(); F.down(1, 700, 300, 0); F.tick(100, 1 / 60); F.tick(120, 1 / 60); F.setMode('crash', false, 200); assert.ok(!T.jump, 'düşerken basılı olan parmak yeni dokunuş sayılmaz');
});
test('dururken: sağ yarıda sürüklemek kamerayı çevirir, dokunmak zıplatır, disk hep zıplatır', () => {
  const { T, F, log, pad, play } = setup(), j = pad('jump'); F.still = true; F.down(1, 560, 200, 0); assert.ok(!T.jump, 'sürükleyecek mi belli değil'); F.move(1, 580, 190); F.move(1, 620, 180); assert.deepEqual(log.look, [60, -20], 'eşik yoldan düşülmez'); F.up(1); play(0, 100); assert.equal(log.hops, 0);
  F.down(2, 560, 200, 200); F.up(2); play(200, 100); assert.equal(log.hops, 1, 'dokunuş zıplatır'); F.down(3, j.x, j.y, 400); assert.ok(T.jump); F.still = false; F.release(); F.down(4, 560, 200, 600); play(600, 90); assert.ok(log.hops > 1, 'giderken alt bölümün her yeri zıplatır');
});
test('yardımsız düzeyde Zıpla kurulur: basılı tut, bırak', () => {
  const { T, F } = setup({ kur: true }); F.down(1, 700, 300, 0); for (let i = 0; i < 30; i++) F.tick(i * 16, 0.016); assert.ok(T.jump, 'kurma sürmeli'); F.up(1); assert.ok(!T.jump);
  F.down(1, 700, 300, 600); F.setMode('ride', true, 700); F.tick(800, 0.016); assert.equal(T.trick, null, 'dudaktan kurarak çıkan parmak hareket yapmaz'); assert.ok(T.jump); F.tick(1200, 0.016); assert.equal(T.trick, 'oto'); assert.ok(!T.jump); F.setMode('ride', false, 1300); assert.ok(!T.jump); F.tick(1800, 0.016); assert.ok(T.jump, 'tutmaya devam ederse yeniden kurulur');
});
test('klasik: pedal, fren ve zıpla ayrı düğmedir; parmak aralarında kayar', () => {
  const { T, F, pad, log } = setup({ controls: 'klasik' }), p = pad('pedal'), j = pad('jump'), b = pad('brake'); F.down(1, p.x, p.y, 0); assert.ok(T.pedal && !T.jump); F.move(1, j.x, j.y); assert.ok(T.jump && !T.pedal); F.move(1, p.x, p.y); assert.ok(T.pedal && !T.jump); F.move(1, b.x, b.y); assert.ok(T.brake && !T.pedal); F.up(1);
  F.down(2, 100, 300, 0); F.move(2, 100, 380); assert.ok(!T.brake, 'klasikte çubuk fren yapmaz'); F.down(3, 420, 150, 30); F.move(3, 440, 140); assert.deepEqual(log.look, [20, -10], 'boşluk kamerayı çevirir');
});
test('klasik: havada parmağın altında beliren düğme kendiliğinden basılmaz; kaydırınca basılır, inince pedala döner', () => {
  const { T, F, pad } = setup({ controls: 'klasik' }), p = pad('pedal'), s = pad('superman', 'air'), w = pad('tailwhip', 'air'); F.down(1, p.x, p.y, 0); F.setMode('ride', true, 100); F.move(1, p.x + 3, p.y); assert.equal(T.trick, null); assert.ok(T.pedal);
  F.move(1, s.x, s.y); assert.equal(T.trick, 'superman'); F.move(1, w.x, w.y); assert.equal(T.trick, 'tailwhip'); F.setMode('ride', false, 900); assert.ok(T.pedal && !T.trick);
});
test('oklar: dokununca ince ayar, tutunca tam kırma; ikisi birden ya da aşağı çekmek fren; yürürken çubuk olur', () => {
  const { T, F, L } = setup({ steerBy: 'tus' }), [l, r] = L.arrows; F.down(1, l.x, l.y, 0); assert.ok(T.steer < -0.25 && T.steer > -0.4); for (let i = 0; i < 20; i++) F.tick(16 * i, 0.016); assert.equal(T.steer, -1);
  F.down(2, r.x, r.y, 400); assert.ok(Math.abs(T.steer) === 0 && T.brake, 'iki ok birden durdurur'); F.up(1); assert.ok(T.steer > 0.25 && !T.brake); F.move(2, l.x + 10, l.y); assert.ok(T.steer < 0, 'kayınca yön değişir'); F.move(2, l.x + 10, l.y + 45); assert.ok(T.brake); F.up(2); assert.ok(Math.abs(T.steer) === 0 && !T.brake);
  F.setMode('walk', false, 900); F.down(3, 120, 250, 900); F.move(3, 120, 250 - REACH); assert.ok(T.pitch < -0.9 && T.pedal, 'sonuna dayanınca koşar'); F.move(3, 120, 250 - REACH / 2); assert.ok(!T.pedal && !T.brake);
});
test('yürürken: çubuk dört yöne yürütür, disk zıplatır, Bin düğmesi bindirir, boşluk kamerayı çevirir', () => {
  const { T, F, pad, log } = setup(); F.setMode('walk', false, 0); const j = pad('jump', 'walk'), m = pad('mount', 'walk'); F.down(1, 100, 250, 0); F.move(1, 100, 300); assert.ok(T.pitch > 0.7 && !T.brake); F.down(2, j.x, j.y, 10); assert.ok(T.jump); F.up(2); F.down(3, m.x, m.y, 20); assert.deepEqual(log.press.slice(-1), ['mount']); F.down(4, 500, 120, 30); F.move(4, 530, 120); assert.equal(log.look[0], 30);
});
test('bırakma: her durumda sıfırlanır, bilinmeyen parmak zarar vermez', () => {
  const { T, F } = setup(); F.down(1, 100, 300, 0); F.move(1, 200, 300); F.down(2, 700, 300, 0); F.release(); assert.ok(!T.jump && T.steer === 0 && T.pitch === 0); assert.equal(F.move(1, 10, 10), false); assert.equal(F.up(2), false); assert.ok(!T.jump && T.steer === 0);
  F.down(5, 700, 300, 0); F.down(5, 100, 300, 10); assert.equal(F.count, 1, 'aynı kimlik yeniden gelirse eskisi biter'); F.move(5, 160, 300); assert.ok(T.steer > 0.8);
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

test('garaj: ölçüler tek satır; bisikletin beş sayısı var, parçanın en çok iki; tanıtım en çok beş kelime', () => {
  const bikes = ITEMS.filter(i => i.slot === 'bike'), geo = { wheelR: 0.37, wheelRr: 0.352, hta: 63.5, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true }, D = DEFAULT_LOADOUT, ok = v => Number.isInteger(v) && v >= 0 && v <= 120;
  assert.equal(specs({ geo }), '203/200 mm travel, 29/27.5 inch, 63.5°'); assert.equal(specs({ geo: { ...geo, wheelR: 0.338, wheelRr: undefined, travelR: 0, shock: false } }), '203 mm fork, hardtail, 26 inch, 63.5°');
  for (const a of bikes) { assert.doesNotMatch(specs(a), /undefined|NaN|null/, a.id); for (const b of bikes) { const l = figures('bike', withBike(D, a.id), withBike(D, b.id)); assert.equal(l.length, 5); for (const [name, now, then] of l) { assert.ok(name && ok(now) && ok(then), `${a.id} ${b.id} ${name} ${now} ${then}`); if (a === b) assert.equal(now, then); } } }
  for (const b of bikes) for (const slot in FACTORY) { // her raf: takılı olanın farkı yok, en az biri sayıyı oynatır (fren 100 ile sınırlıdır); boya yalnız renk, arka göbek yalnız sestir, sayıları olmaz
    const l = withBike(D, b.id), list = range(slot, b); if (/^paint|^hub$/.test(slot)) { for (const i of list) assert.deepEqual(figures(slot, l, { ...l, [slot]: i.id }), [], i.id); continue; } if (list.length < 2) continue; let most = 0;
    for (const [, now, then] of figures(slot, l, l)) assert.equal(now, then, `${b.id} ${slot}`);
    for (const i of list) { const q = figures(slot, l, { ...l, [slot]: i.id }); assert.ok(q.length >= 1 && q.length <= 2 || slot === 'rims' && list.every(i => !i.add), `${b.id} ${i.id}: ${q.length} sayı`); for (const [name, now, then] of q) { assert.ok(ok(now) && ok(then), `${b.id} ${i.id} ${name} ${now} ${then}`); most = Math.max(most, Math.abs(then - now)); } }
    assert.ok(most > 0, `${b.id} ${slot} ${most}`);
  }
  for (const i of ITEMS) assert.ok(shortName(i.name).length <= 17 && shortName(i.name) !== '', `${i.id}: ${shortName(i.name)}`); // raf gözüne sığar
  const he = figures('helmet', { ...D, helmet: 'he_bere' }, { ...D, helmet: 'he_karbon' }); assert.deepEqual(he.map(q => q[0]), ['Protection']); assert.ok(he[0][2] > he[0][1] + 20); assert.deepEqual(figures('jersey', D, { ...D, jersey: 'je_siyah' }), [], 'yalnız görünüş');
  for (const i of ITEMS) { assert.ok((i.desc || '').split(/\s+/).length <= 5, `${i.id}: ${i.desc}`); assert.doesNotMatch(i.name + (i.desc || ''), /[;.–—]\s|[;.–—]$/, i.id); }
});
test('freni görüp basan parmak: disk o anda harekete dönse de fren olur, inince tutar; geç basan hareket yapar, inişten sonra da kalkmazsa frenler', () => {
  const { T, F, play } = setup(), b = F.set.find(p => p.id === 'brake'); play(0, 500); F.setMode('ride', true, 500); F.down(1, b.x, b.y, 640); play(640, 100); assert.ok(T.brake && !T.trick); F.setMode('ride', false, 900); play(900, 50); assert.ok(T.brake); F.up(1); assert.ok(!T.brake);
  F.setMode('ride', true, 1500); F.down(2, b.x, b.y, 1900); play(1900, 30); assert.equal(T.trick, 'superman'); assert.ok(!T.brake); F.setMode('ride', false, 2300); play(2300, 200); assert.ok(!T.brake, 'inerken elini kaldıracak zamanı var'); play(2500, 300); assert.ok(T.brake && !T.trick);
});
test('avuç içi sonradan değse de yuvarlansa da başparmak kıpırdayınca direksiyon ondadır, avuç kalkınca da', () => {
  const { T, F, play } = setup(); F.down(1, 150, 280, 0); play(0, 900); F.down(2, 30, 370, 900); F.move(2, 48, 370); F.move(1, 212, 280); assert.ok(T.steer > 0.9, 'başparmak geri aldı'); F.move(2, 70, 370); assert.ok(T.steer > 0.9, 'yuvarlanan avuç geri kapamaz'); F.up(2); assert.ok(T.steer > 0.9); F.up(1); assert.equal(T.steer, 0);
});

/* ---- Sürerken bakış ---- */
test('sürerken bakış: Zıpla\'nın dışından sürüklenen parmak zıplatmaz; geç sürüklenen zıplamayı geri alır; diskten başlayan hep zıplamadır', () => {
  const drag = (x, y, wait, o = {}) => { const s = setup(o), { F, T, play, log } = s; let undo = 0, t = 0; F.down(2, x, y, 0); const go = ms => { for (let e = t + ms; t < e; t += 1000 / 60) { play(t, 1); undo += T.undo ? 1 : 0; } }; go(wait); for (let i = 1; i <= 10; i++) { F.move(2, x - i * 9, y - i * 2); go(17); } F.up(2); go(300); return { hops: log.hops, look: log.look[0], undo, T }; };
  let r = drag(560, 260, 0); assert.ok(!r.hops && r.look === -90 && !r.undo, JSON.stringify(r)); r = drag(560, 260, 120); assert.ok(r.hops === 1 && r.undo > 0 && r.undo < 4 && r.look < -60, 'zıplama başlamıştı: ' + JSON.stringify(r)); assert.ok(!r.T.jump && !r.T.undo && !r.T.hold);
  r = drag(752, 302, 0); assert.ok(r.hops === 1 && !r.look && !r.undo, 'diskten kayan zıplar'); r = drag(560, 260, 200, { kur: true }); assert.ok(r.undo && !r.T.jump, 'kurulan zıplama boşa gider');
  const { F, T, log, play } = setup(); F.down(1, 110, 300, 0); F.move(1, 110 + REACH, 300); F.down(2, 500, 90, 10); F.move(2, 440, 100); assert.ok(T.steer > 0.99 && log.look[0] === -60, 'bir el yön verirken öbürü bakar'); F.setMode('ride', true, 100); F.move(2, 400, 100); play(100, 200); assert.ok(!T.trick && log.look[0] === -100, 'basılı bakış havada da bakıştır'); F.down(3, 600, 90, 320); F.move(3, 560, 90); play(320, 60); assert.equal(T.trick, 'tailwhip', 'havada zıpla yarısının üstü de harekettir');
});
test('baş parmakların isabeti: yavaş, olağan ve aceleci elde Zıpla ve fren yüzde birden az, bakış zıplatması yüzde birden az şaşar', () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd()), N = 2000, miss = {};
  for (const [name, aim, roll, ms, speed] of [['yavaş', 7, 2, 190, 260], ['olağan', 11, 3, 110, 650], ['aceleci', 17, 5, 70, 1500]]) for (const what of ['zıpla', 'fren', 'boşluk', 'bakış']) for (const [w, h] of [[844, 390], [640, 320]]) {
    const L = padLayout({ w, h }), pad = L.sets.ride.find(p => p.id === (what === 'fren' ? 'brake' : 'jump')); let bad = 0, late = 0;
    for (let i = 0; i < N; i++) {
      const { F, T, log } = setup({ w, h }); let x = pad.x + g() * aim, y = pad.y + g() * aim, was = false, undo = false, brake = false, t = 0; if (what === 'boşluk') { const q = L.sets.ride.find(p => p.id === 'teker'); x = (w / 2 + q.x - q.r) / 2 + g() * aim; y = h * 0.72 + g() * aim; } if (what === 'bakış') do { x = w * (0.52 + rnd() * 0.47); y = h * (0.05 + rnd() * 0.75); } while (L.sets.ride.some(p => Math.hypot(p.x - x, p.y - y) < p.r + (p.id === 'jump' ? 27 : 25)));
      x = Math.min(w - 1, x); y = Math.min(h - 1, y); const long = what === 'bakış' ? 60 + rnd() * 160 : Math.abs(g()) * roll, a = what === 'bakış' ? (rnd() < 0.5 ? 0 : Math.PI) + g() * 0.35 : rnd() * 6.28, T1 = what === 'bakış' ? long / speed * 1000 : ms * (0.7 + rnd() * 0.6), start = rnd() * 16; F.down(1, x, y, 0);
      for (t = start; t < T1 + 120; t += 1000 / 60) { if (t < T1) { const k = t / T1, q = what === 'bakış' ? k * k * (3 - 2 * k) : k; F.move(1, x + Math.cos(a) * long * q, y + Math.sin(a) * long * q); } else F.up(1); if (T.jump && !was) log.hops++; was = !!T.jump; undo ||= T.undo; brake ||= T.brake; F.tick(t, 1 / 60); }
      late += undo; if (what === 'fren' ? !brake : what === 'bakış' ? log.hops && !undo : log.hops !== 1 || undo) bad++;
    }
    miss[`${name} ${what} ${w}`] = +(bad / N * 100).toFixed(2); if (what === 'bakış' && process.env.OLC) console.log(name, w, 'geri alınan zıplama yüzde', late / N * 100);
  }
  if (process.env.OLC) console.log(miss); for (const k in miss) assert.ok(miss[k] < 1, `${k} yüzde ${miss[k]}`);
});
