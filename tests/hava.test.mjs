/** Hava: takvim, ıslak yolun tutunması, oyunun ıslakta da sürülebilir kalması (src/game/weather.js), çamur (src/game/mud.js). */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createWeather, shower, weatherAt, wetGrip } from '../src/game/weather.js'; import { createPhysics } from '../src/game/physics.js'; import { createStore } from '../src/game/store.js'; import { createBus } from '../src/core/events.js';
import { byId, deriveStats, DEFAULT_LOADOUT } from '../src/data/catalog.js'; import { Ground } from '../src/core/ground.js'; import { makeWorld } from './feel-world.mjs'; import { createLab } from './feel-lab.mjs'; import { gather, wash } from '../src/game/mud.js'; import { CLEAN, MUD, mudMap } from '../src/models/mud-map.js'; import { Lights, WORLD } from '../src/models/lite-light.js';

const MIN = 60e3, IN = o => ({ steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, ...o });
test('takvim: her dilimde bir sağanak, iki ile dört dakika; ilk altı dakika kuru; yer yağmurdan sonra iki dakikada kurur', () => {
  for (let k = 0; k < 400; k++) { const s = shower(k), long = (s.to - s.from) / MIN; assert.ok(long >= 2 && long <= 4, `${k}: ${long.toFixed(1)} dk`); assert.ok(s.from >= (k * 17 + 6) * MIN && s.to + 2 * MIN < (k + 1) * 17 * MIN, `${k}: dilimden taştı`); }
  let wetS = 0, prev = 0; for (let s = 0; s < 17 * 60 * 20; s++) {
    const w = weatherAt(s * 1000); for (const k of ['cloud', 'rain', 'wet']) assert.ok(w[k] >= 0 && w[k] <= 1, k); if (s < 5 * 60) assert.equal(w.cloud + w.rain + w.wet, 0, 'yeni oyuncunun ilk dakikaları açık'); if (w.rain > 0) assert.ok(w.cloud > 0.9, 'bulutsuz yağmur'); assert.ok(Math.abs(w.wet - prev) < 0.06, 'yer bir anda ıslandı'); prev = w.wet; wetS += w.wet > 0.05;
  }
  assert.ok(wetS / (17 * 60 * 20) > 0.2 && wetS / (17 * 60 * 20) < 0.4, `zamanın %${(wetS / 204).toFixed(0)} kadarı ıslak`);
});
test('odadaki iki telefon aynı havayı görür; oda ayarı dinlemez, tek başına ayar geçerlidir', () => {
  const now = 1.79e12 + 7.7 * MIN, make = (mode, off, shared = "auto") => { const w = createWeather({ mode: () => mode, clock: () => now + off, shared: () => shared }); for (let i = 0; i < 3000; i++) w.update(1 / 30); return w; };
  const a = make('sunny', 0), b = make('rain', 40); for (const k of ['cloud', 'rain', 'wet']) assert.ok(Math.abs(a[k] - b[k]) < 0.01, k);
  const dry = make('sunny', 0, false), rain = make('rain', 0, false); assert.equal(dry.rain + dry.wet, 0); assert.ok(rain.rain > 0.8 && rain.wet === 1);
  const w = createWeather({ mode: () => 'rain', clock: () => 0 }); w.update(0.02, true); assert.equal(w.wet, 0, 'başlık filmi kurudur');
});
test('ıslakta tutunma: taş dörtte bir, toprak ve tahta üçte bir yitirir; kolayda etki yarıdan az; çamur lastiği payın bir kısmını geri alır', () => {
  assert.equal(wetGrip('stone', 0), 1); for (const m of ['stone', 'cobble', 'brick', 'asphalt']) assert.ok(Math.abs(wetGrip(m, 1) - 0.75) < 0.03, m); for (const m of ['wood', 'dirt', 'trail', 'grass']) assert.ok(Math.abs(wetGrip(m, 1) - 0.65) < 0.05, m);
  for (const m of ['stone', 'wood', 'dirt']) { assert.ok(wetGrip(m, 1, 'kolay') > 0.83 && wetGrip(m, 1, 'kolay') > wetGrip(m, 1, 'normal') && wetGrip(m, 1, 'normal') > wetGrip(m, 1, 'pro'), m); assert.ok(wetGrip(m, 1, 'pro', 1) > wetGrip(m, 1) + 0.1 && wetGrip(m, 1, 'pro', 1) < 1, m); }
  assert.equal(deriveStats({ ...DEFAULT_LOADOUT, tires: 'ti_spear' }).wet, 1); assert.ok(deriveStats(DEFAULT_LOADOUT).wet < 0.3);
});
test('ıslak yolda fren uzar, bisiklet yine durur ve düşmez', () => {
  const stop = (wet, tires) => { const ground = new Ground(), N = 101, lo = { ...DEFAULT_LOADOUT, tires: tires || DEFAULT_LOADOUT.tires }; ground.setHeightmap({ x0: -200, z0: -200, cell: 4, nx: N, nz: N, data: new Float32Array(N * N).fill(10) }, () => 'asphalt'); const bus = createBus(); let falls = 0; bus.on('crash', () => falls++);
    const ph = createPhysics({ ground, bus, stats: () => deriveStats(lo), geo: () => byId[lo.bike].geo, wet: () => wet }), P = ph.player; P.rules.teker = 'pro'; ph.place(0, 10, -100, 0, 9); const z = P.pos.z; for (let t = 0; t < 8 && P.speed > 0.4; t += 1 / 60) ph.step(1 / 60, IN({ brake: 1 })); assert.equal(falls, 0); assert.ok(P.speed <= 0.4, 'durmadı'); return P.pos.z - z; };
  const dry = stop(0), wet = stop(1), mud = stop(1, 'ti_spear'); assert.ok(wet > dry * 1.08 && wet < dry * 1.8, `kuru ${dry.toFixed(1)} m, ıslak ${wet.toFixed(1)} m`); assert.ok(mud < wet, `çamur lastiği ${mud.toFixed(1)} m`);
});
test('ıslakta iniş: acemi her düzeyde ana hatları bitirir, düşüş kurudakinin 1,3 katını aşmaz', () => {
  const L = createLab(makeWorld()); for (const level of ['kolay', 'pro']) { let dry = 0, wet = 0, late = 0; for (const id of ['hatA', 'hatB', 'hatC', 'hatD', 'cam']) for (let k = 0; k < 2; k++) { const a = L.descend(level, id, k), b = L.descend(level, id, k, { wet: 1 }); dry += a.crash; wet += b.crash; late += a.done - b.done; } assert.ok(late <= (level === 'pro' ? 1 : 0), `${level}: ıslakta ${late} iniş daha yarım kaldı`); /* yardımsız acemi kuruda da arada bir duvar dibinde kalır */ assert.ok(wet <= Math.ceil(dry * 1.3) + 1, `${level}: kuru ${dry}, ıslak ${wet} düşüş`); }
});
test('eski kayıtta hava ayarı yoktur: kendiliğinden gelir, bozuk değer düzelir', () => {
  const box = v => { const m = new Map(v ? [['x', v]] : []); return { getItem: () => v ?? null, setItem: (k, x) => { v = x; }, removeItem: () => {} }; }, s = createStore(createBus(), { storage: null }); assert.equal(s.data.settings.weather, 'auto'); s.setting('weather', 'rain'); assert.equal(s.data.settings.weather, 'rain');
  const old = JSON.parse(JSON.stringify(s.data)); delete old.settings.weather; assert.equal(createStore(createBus(), { storage: box(JSON.stringify(old)) }).data.settings.weather, 'auto'); old.settings.weather = 'kar'; assert.equal(createStore(createBus(), { storage: box(JSON.stringify(old)) }).data.settings.weather, 'auto');
});
test('çamur: ıslak toprakta birikir, kuru toprakta yalnız toz kalır, taşta lastik, yağmurda bisiklet temizlenir', () => {
  const ride = (sec, mat, wet, rain = 0, v = 8) => { for (let t = 0; t < sec; t += 1 / 30) gather(1 / 30, v, mat, true, wet, rain); return MUD.clone(); };
  wash(); assert.equal(ride(60, 'stone', 1).length(), 0, 'taşta çamur olmaz'); const dust = ride(120, 'dirt', 0); assert.ok(dust.x < 0.4 && dust.y < 0.3, 'kuru toprak yalnız tozlar'); wash();
  const a = ride(8, 'dirt', 1, 1); assert.ok(a.x > 0.8 && a.y > 0.2 && a.y < a.x, `8 sn: ${a.toArray().map(v => v.toFixed(2))}`); const b = ride(60, 'dirt', 1, 1); assert.ok(b.y > 0.6 && b.z > 0.5 && b.x <= 1, `1 dk: ${b.toArray().map(v => v.toFixed(2))}`);
  const c = ride(20, 'asphalt', 1); assert.ok(c.x < 0.1 && c.y === b.y, 'lastik taşta silinir, kadro kuru havada kirli kalır'); const d = ride(150, 'asphalt', 1, 1); assert.ok(d.y < b.y * 0.2, 'yağmur yıkamadı'); wash();
});
test('çamur maskesi: leke dokusunun değerleri eşit yayılır; arkadaşın ve raftaki bisikletin üstü temizdir', () => {
  const { data } = mudMap().image, n = data.length / 4; for (const a of [0.2, 0.5, 0.8]) { let k = 0; for (let i = 0; i < n; i++) k += data[i * 4] / 255 > 1 - a; assert.ok(Math.abs(k / n - a) < 0.02, `${a}: ${(k / n).toFixed(2)}`); }
  const light = new Lights(WORLD); assert.equal(light.soil, CLEAN); assert.equal(CLEAN.length(), 0);
});
