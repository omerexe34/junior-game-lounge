// Oyunun döngüsü gerçek dünyada, acemi botla: Oyna, iniş, denize atlayış, sonuç kartı, yukarı çık (tests/feel-lab.mjs session, rolling, finish)
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld } from './feel-world.mjs';
import { HAND, createGame, wrap } from './feel-bots.mjs';
import { createLab } from './feel-lab.mjs';

HAND.reaction = 0.4; const W = makeWorld(), L = createLab(W), mean = (a, f) => a.reduce((s, q) => s + f(q), 0) / a.length, show = a => JSON.stringify(a.map(({ g, ...q }) => q), (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v));

test('ilk iki dakika: Oyna der demez iner, hızlı kalır, hatları bitirir, düşmez', () => {
  const R = Array.from({ length: 6 }, (_, k) => L.session('kolay', k)), why = show(R);
  for (const r of R) { assert.ok(r.down < 3, 'ilk iniş ' + why); assert.ok(r.lines.length >= 1 && r.lines[0].id === 'tepedenLimana', 'ilk hat bitmedi ' + why); assert.equal(r.splash, 0, 'denize uçmuş sayıldı ' + why); }
  assert.ok(mean(R, r => r.kmh40) > 20, 'ilk 40 sn ' + why); assert.ok(mean(R, r => r.kmh) > 22, 'ortalama hız ' + why); assert.ok(mean(R, r => r.up) < 0.12, 'yokuş yukarı ' + why); assert.ok(mean(R, r => r.lines.length) >= 1.6, 'biten hat ' + why); assert.ok(mean(R, r => r.crash) <= 0.35, 'düşme ' + why);
});
test('yazısız dersler: oyuncu kendi yaparsa çabuk biter, hiç dokunmazsa kendiliğinden olur; kötü anda açılmaz, her biri bir kez', () => {
  for (const passive of [false, true]) for (let k = 0; k < 4; k++) {
    const r = L.session('kolay', k, { seconds: 48, passive }), n = id => r.lessons.filter(l => l.id === id).length, done = r.g.store.data.done, why = `${passive} ${k} ` + JSON.stringify(r.lessons);
    assert.equal(r.crash, 0, why); assert.ok(done['ders:hop'] && done['ders:trick'], 'öğrenilmedi ' + why); assert.ok(n('steer') <= 1 && n('hop') <= 1 && n('trick') <= 2, why); assert.ok(r.lessons.filter(l => l.bad).length <= 1, 'kötü an ' + why); if (passive) assert.ok(n('hop') && n('trick'), 'dokunmayan ders görür ' + why);
  }
});
test('final: yavaş, orta ve hızlı gelen acemi rampadan denize uçar, kart açılır, kaza, kıyıya ışınlanma, sudayken "yola alındın" yazısı olmaz', () => {
  let good = 0; const all = []; for (const v of [2.5, 7, 12]) { const R = Array.from({ length: 6 }, (_, k) => L.finish('kolay', 'tepedenLimana', k, v)), why = `${v} m/s ` + show(R); all.push(why); assert.ok(R.every(r => r.ok && !r.crash && !r.splash && !r.said), why); good += R.filter(r => r.dive && r.lip > 6 && r.out > 4).length; assert.ok(R.every(r => !r.dive || r.out > 2), 'rıhtımın dibine düşen ' + why); /* rampayı yandan kaçıran da denize gider, uçuşu kısadır */ }
  assert.ok(good >= 15, `rampadan uçan ${good}/18 ` + all.join(' ')); // on iki yolculukta biri rampaya yandan girer: hız başına değil, toplamına bakılır
});
test('yukarı çıkılan her tepeden acemi hattı baştan sona iner (0,3 ve 0,45 sn tepki)', () => {
  for (const { id } of W.world.races) for (const reaction of [0.3, 0.45]) for (let k = 0; k < 2; k++) { const r = L.rolling('kolay', id, k, { reaction }), why = `${id} tepki ${reaction} tohum ${k} süre ${r.time.toFixed(0)}`; assert.ok(r.ok, why); assert.equal(r.splash, 0, why); assert.ok(r.crash <= 3, `${why} kaza ${r.crash}`); assert.equal(r.dive, id === 'tepedenLimana', why); }
});
test('tepedeki başlangıçlar: yere basar, ilk takın gerisinde ve ona dönük, önü açık; bütün hatlar yokuş aşağı', () => {
  const g = createGame(W, {}), hit = {}, seen = new Set(); assert.equal(g.missions.lines.length, W.world.races.length); assert.equal(g.missions.nextLine().id, 'tepedenLimana');
  for (const l of g.missions.lines) {
    const q = g.missions.rollPoint(l.id), P = W.world.races.find(r => r.id === l.id).points, d = Math.hypot(P[0].x - q.x, P[0].z - q.z), s = Math.sin(q.yaw), c = Math.cos(q.yaw), h = W.ground.height(q.x, q.z, q.y + 1); assert.ok(l.drop > 15, `${l.id} düşüş ${l.drop}`); assert.ok(Math.abs(h - q.y) < 0.05, `${l.id} havada`); assert.ok(q.v > 5 && q.v < 8);
    assert.ok(d > 3 && d < 9, `${l.id} taka uzaklık ${d}`); assert.ok(Math.abs(wrap(Math.atan2(P[0].x - q.x, P[0].z - q.z) - q.yaw)) < 0.35, `${l.id} taka dönük değil`); for (let t = 0; t < d + 3; t += 0.5) { const x = q.x + s * t, z = q.z + c * t; W.ground.collide(x, z, 0.4, W.ground.height(x, z, q.y + 1) + 0.6, q.y + 1.8, hit); assert.ok(!hit.hit, `${l.id} önü kapalı ${t}`); } seen.add(`${q.x.toFixed(0)},${q.z.toFixed(0)}`);
  }
  assert.ok(seen.size >= W.world.races.length - 2); // şehrin üç hattı aynı terastan başlar
});
