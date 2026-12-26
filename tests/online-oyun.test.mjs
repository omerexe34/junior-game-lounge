import assert from 'node:assert/strict'; import test from 'node:test';
import { wrap } from '../src/core/math.js';
import { createBus } from '../src/core/events.js';
import { FACTORY, SLOTS, byId, worn } from '../src/data/catalog.js';
import { packSave, readSave } from '../src/game/savecode.js';
import { createStore } from '../src/game/store.js';
import { createBeat, createClock, pong } from '../src/net/clock.js';
import { SIZE, writeState } from '../src/net/codec.js';
import { mapOf, readServer } from '../src/net/config.js';
import { openNet } from '../src/net/index.js';
import { blankPose } from '../src/net/pose.js';
import { Track } from '../src/net/remotes.js';
import { loadoutOf, wearOf } from '../src/net/wear.js';
import { readWear } from '../server/src/rooms.js';

test('sunucu adresi: boş adres kapalıdır, şifresiz adres yalnız kendi bilgisayarında', () => {
  assert.equal(readServer(''), ''); assert.equal(readServer('wss://Oyun.Ornek.net/'), 'wss://oyun.ornek.net'); assert.equal(readServer('ws://1.2.3.4'), ''); assert.equal(readServer('ws://127.0.0.1:81'), 'ws://127.0.0.1:81'); assert.equal(readServer('https://a.b'), ''); assert.equal(readServer('wss://a.b/yol'), ''); assert.equal(readServer('wss://a@b.c'), '');
});

test('sunucusu bilinmeyen oyun: istek çıkmaz, kayda bir şey yazılmaz', async () => {
  const bus = createBus(), store = createStore(bus, { storage: null }), net = await openNet({ store, bus, world: { env: null }, player: null, ground: null, fetch: () => assert.fail('ağa çıktı'), socket: () => assert.fail('ağa çıktı') }); assert.equal(net.address, ''); assert.equal(net.server.state, 'idle'); for (let i = 0; i < 2000; i++) net.update(0.5, i % 2 > 0); assert.equal(store.data.net, undefined);
});
test('adres varken de oyuncu istemeden tek istek çıkmaz', async () => {
  const bus = createBus(), store = createStore(bus, { storage: null }), net = await openNet({ store, bus, world: { env: null }, player: null, ground: null, address: 'wss://yok.ornek', fetch: () => assert.fail('ağa çıktı'), socket: () => assert.fail('ağa çıktı') }); for (let i = 0; i < 2000; i++) net.update(0.5, i % 2 > 0); bus.emit('equip', {}); bus.emit('result', {}); assert.equal(store.data.net, undefined);
});
test('haritanın sürümü: son hanesi oynayan açı değiştirmez, yolu değişen hat değiştirir', () => {
  const at = (x, y, z) => ({ x, y, z }), w = e => ({ races: [{ points: [at(12.35 + e, 0.05 + e, -4.25 - e), at(0 + e, 0 - e, 7)] }], transfers: [{ from: at(1.15 - e, 2, 3), to: at(4, 5, 6.05 + e) }], shuttleStops: [] }), a = mapOf(w(0)); assert.match(a, /^[\w.-]{1,16}$/); assert.equal(mapOf(w(1e-9)), a); assert.equal(mapOf(w(-1e-9)), a); assert.notEqual(mapOf(w(0.3)), a);
});

test('kayıt kodu birlikte sürüş kimliğini taşımaz, değiştiremez', () => {
  const bus = createBus(), store = createStore(bus, { storage: null }); store.data.net = { at: 'wss://a.b', token: 'gizli', id: 'X' }; assert.ok(!atob(packSave(store.data).split('.')[1]).includes('gizli'));
  const body = btoa(JSON.stringify({ v: 2, money: 9, net: { server: 'wss://kotu.adres', token: 'x' } })); let k = 2166136261; for (const c of body) k = Math.imul(k ^ c.charCodeAt(0), 16777619); const raw = readSave(`JF1.${body}.${(k >>> 0).toString(36)}`); assert.ok(raw); store.adopt(raw); assert.equal(store.data.money, 9); assert.equal(store.data.net.token, 'gizli'); store.reset(); assert.equal(store.data.net.token, 'gizli');
});

test('giysi: bisiklet, bütün parçalar, iki renk, kask ve giysiler gidip gelir; tanınmayan ürün başlangıç donanımına düşer', () => {
  const store = createStore(createBus(), { storage: null }), base = store.data.loadout; assert.deepEqual(loadoutOf(wearOf(store.data)), base); let biggest = 0;
  const full = { ...base }; for (const { id } of SLOTS) { const all = Object.values(byId).filter(i => i.slot === id && i.price > 0); assert.ok(all.length, id); full[id] = all.sort((a, b) => b.id.length - a.id.length)[0].id; } const wear = wearOf({ loadout: full }); assert.equal(Object.keys(wear).length, SLOTS.length); assert.deepEqual(loadoutOf(readWear(JSON.parse(JSON.stringify(wear)))), full, 'sunucudan geçmedi'); biggest = JSON.stringify(wear).length; assert.ok(biggest < 900, 'giysi iletisi ' + biggest + ' bayt');
  assert.ok(!Object.values(wearOf({ loadout: { ...base, bike: 'kartal' } })).some(id => Object.values(FACTORY).includes(id)));
  const l = loadoutOf({ bike: 'ida', helmet: 'ida', paint: 5, paint2: 'constructor', fork: '__proto__', yeni: { a: 1 } }); assert.equal(l.bike, 'ida'); assert.equal(l.helmet, base.helmet); assert.equal(l.paint, FACTORY.paint); assert.equal(l.paint2, FACTORY.paint2); assert.equal(l.fork, FACTORY.fork); assert.ok(!('yeni' in l)); assert.deepEqual(loadoutOf(null), base); for (const { id } of SLOTS) assert.ok(worn(l, id));
});
/** Saniyede 12 durum yazan, yolda jitter ile geciken bir sürücüyü 60 karede gösterir. path(t sn) -> { x, z, vx, vz, … } */
function watch(path, { seconds = 6, jitter = 20, lag = 60, lose = () => false } = {}) {
  const T = new Track(), b = new Uint8Array(SIZE), queue = [], out = []; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, start = 1e6; let next = 0;
  for (let t = 0; t < seconds * 1000; t += 1000 / 60) {
    while (next <= t) { const s = { ...blankPose(), ...path(next / 1000), t: start + next }; if (!lose(next / 1000)) { const q = new Uint8Array(SIZE); writeState(s, q); queue.push([Math.max(next + lag + rnd() * jitter, queue.at(-1)?.[0] || 0), q]); } next += 1000 / 12; }
    while (queue.length && queue[0][0] <= t) T.push(queue.shift()[1], 0, start + t); const v = T.sample(start + t, 1 / 60); if (v) out.push({ ...v, now: t / 1000, delay: T.delay, shown: T.shown });
  } return { out, T };
}
test('hareket: 12 durumdan 60 kare pürüzsüz akar, gerçek yoldan santimlerle ayrılır', () => {
  const R = 14, w = 0.75, path = t => ({ x: R * Math.sin(w * t), z: R * Math.cos(w * t), vx: R * w * Math.cos(w * t), vz: -R * w * Math.sin(w * t), yaw: w * t + Math.PI / 2, lean: 0.4 }), { out } = watch(path); let worst = 0, bump = 0, turn = 0;
  for (let i = 90; i < out.length; i++) { const v = out[i], p = path(v.now - v.delay / 1000), q = out[i - 1], step = Math.hypot(v.x - q.x, v.z - q.z) * 60; worst = Math.max(worst, Math.hypot(v.x - p.x, v.z - p.z)); bump = Math.max(bump, Math.abs(step - R * w)); turn = Math.max(turn, Math.abs(wrap(v.yaw - q.yaw) * 60 - w)); assert.ok(v.delay < 200, 'gecikme ' + v.delay); }
  assert.ok(worst < 0.04, 'yoldan sapma ' + worst.toFixed(3)); assert.ok(bump < 1.6, 'hız sekmesi ' + bump.toFixed(2)); assert.ok(turn < 0.25, 'dönüş sekmesi ' + turn.toFixed(2));
});
test('hareket: kısa boşlukta sürer, uzun boşlukta kaybolur, dönünce sıçramadan akar', () => {
  const path = t => ({ x: 0, z: 9 * t, vx: 0, vz: 9 }), short = watch(path, { lose: t => t > 2 && t < 2.35 }).out; let bump = 0; for (let i = 90; i < short.length; i++) bump = Math.max(bump, Math.abs((short[i].z - short[i - 1].z) * 60 - 9)); assert.ok(bump < 4.5, 'kısa boşluk sekmesi ' + bump.toFixed(1)); assert.ok(short.every(v => !v.hidden));
  const long = watch(path, { seconds: 9, lose: t => t > 2 && t < 6 }).out, gone = long.filter(v => v.hidden); assert.ok(gone.length > 60, 'uzun boşlukta kaybolmadı'); const back = long.findIndex((v, i) => i > 300 && !v.hidden && long[i - 1].hidden); assert.ok(back > 0 && long[back].fresh, 'dönünce yaylar sıfırlanmadı'); assert.ok(Math.abs(long.at(-1).z - 9 * (long.at(-1).now - long.at(-1).delay / 1000)) < 0.1);
  const drift = long.filter(v => v.now > 2.5 && v.now < 3.5).at(-1); assert.ok(drift.z < 9 * 2 + 9 * 0.9, 'susan sürücü duvarların içinden gitmeyi sürdürdü: ' + drift.z);
});
test('hareket: ışınlanan sürücü yolu uçarak geçmez, yeni yerinde belirir; duran sürücünün kalkışı gecikmez', () => {
  const hop = watch(t => (t < 2 ? { x: 0, z: 5 * t, vz: 5 } : { x: 80, z: 5 * t, vz: 5 })).out; assert.ok(!hop.some(v => v.x > 1 && v.x < 79), 'arada görüldü'); assert.equal(hop.filter((v, i) => i > 5 && v.fresh).length, 1);
  const T = new Track(), b = new Uint8Array(SIZE); let s = { ...blankPose(), still: true, t: 1e6 }; writeState(s, b); T.push(b, 0, 1e6 + 50); T.sample(1e6 + 50, 0.016); for (let k = 0; k < 6; k++) { s = { ...s, still: false, t: 1e6 + 2000 + k * 83, z: k * 0.3, vz: 3.6 }; writeState(s, b); T.push(b, 0, s.t + 60); } let early = 0; for (let t = 60; t < 1800; t += 16) early = Math.max(early, Math.abs(T.sample(1e6 + t, 0.016).z)); assert.ok(early < 0.02, 'durduğu yerde kaydı ' + early);
});
test('hareket: kare işi gecikse de yan yana giden sürücü titremez', () => {
  const V = 12, F = 1000 / 60, T = new Track(), queue = [], mine = createBeat(), his = createBeat(), shake = []; let seed = 3, z = 0, own = 0, slot = 0, was = 0, gap = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 1200; i++) { // iki telefon da kareyi 0-10 ms geç işler; dünyaları düzgün adımla ilerler
    const t = 1e6 + i * F, a = t + rnd() * 10, b = t + rnd() * 10, k = Math.floor(a * 12 / 1000), at = his(a, F); if (k !== slot) { slot = k; const q = new Uint8Array(SIZE); writeState({ ...blankPose(), t: was, z, vz: V }, q); queue.push([a + 40 + rnd() * 15, q]); } z += V * F / 1000; was = at;
    while (queue.length && queue[0][0] <= b) T.push(queue.shift()[1], 0, b); const v = T.sample(mine(b, F), F / 1000); own += V * F / 1000; if (v && i > 300) shake.push(Math.abs(v.z - own - gap)); if (v) gap = v.z - own;
  } shake.sort((x, y) => x - y); assert.ok(shake[shake.length >> 1] < 0.006, 'kareden kareye titreme ' + shake[shake.length >> 1].toFixed(3) + ' m'); assert.ok(shake.at(-1) < 0.035, 'en kötüsü ' + shake.at(-1).toFixed(3) + ' m');
});
test('saat: telefon uyuyunca kendi saati durur; ilk yanıtla düzelir, eski ölçümlere takılmaz; ağır hat saati bozmaz', () => {
  let here = 1000, there = 5e6; const c = createClock(() => here), ask = (up, down) => { const p = c.ping(); here += up; there += up; const q = pong(p, there); here += down; there += down; c.pong(q); }; for (let i = 0; i < 18; i++) { ask(20, 20); here += 5000; there += 5000; } assert.ok(Math.abs(c.now() - there) < 1);
  there += 9000; ask(60, 40); assert.ok(Math.abs(c.now() - there) < 60, 'uykudan sonra saat ' + (there - c.now()).toFixed(0) + ' ms geri'); for (let i = 0; i < 6; i++) ask(20, 20); assert.ok(Math.abs(c.now() - there) < 5); ask(900, 30); assert.ok(Math.abs(c.now() - there) < 5, 'ağır yanıt saati kaydırdı');
});
test('hareket: çoktan kopmuş birinin odada kalan eski durumu gelecekten gelmiş gibi okunmaz', () => {
  const T = new Track(), b = new Uint8Array(SIZE), now = 1e6; writeState({ ...blankPose(), t: now - 44e3 }, b); T.push(b, 0, now); for (let i = 0; i < 60; i++) T.sample(now + i * 16, 0.016); assert.ok(!T.live, 'kopan sürücü yerinde dikiliyor'); writeState({ ...blankPose(), t: now + 900 }, b); T.push(b, 0, now + 1000); T.sample(now + 1016, 0.016); T.sample(now + 1032, 0.016); assert.ok(T.live);
});
