import assert from 'node:assert/strict'; import test from 'node:test';
import { createBus } from '../src/core/events.js';
import { createStore } from '../src/game/store.js';
import { packSave, readSave } from '../src/game/savecode.js';
import { SIZE, writeState } from '../src/net/codec.js';
import { createCloud } from '../src/net/cloud.js';
import { readServer } from '../src/net/config.js';
import { createOnline } from '../src/net/online.js';
import { blankPose } from '../src/net/pose.js';
import { Track } from '../src/net/remotes.js';
import { loadoutOf, wearOf } from '../src/net/wear.js';
import { PASS, online, sleep, until } from './online-yardim.mjs';

/** Tarayıcısız bir oyun: kayıt, yayıncı, düz yolda giden sahte oyuncu. */
function game(port, { data = {}, map = 'm1' } = {}) {
  const bus = createBus(), store = createStore(bus, { storage: null }), said = []; Object.assign(store.data, data); bus.on('net', e => said.push(e));
  const P = { mode: 'ride', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, turn: 0, pitch: 0, lean: 0, speed: 0, steer: 0, slip: 0, crouch: 0, manual: 0, trick: null, compF: 0, compR: 0, airborne: false, grounded: true, pedaling: false, brake: 0, skid: 0, stair: { k: 0 }, walk: { grounded: true } };
  const net = createOnline({ store, bus, map: () => map, wear: () => wearOf(store.data), player: P, address: `ws://127.0.0.1:${port}` }); let timer = null, last = performance.now();
  const g = { net, bus, store, P, said, paused: false, on: null, tick() { const t = performance.now(), dt = (t - last) / 1000; last = t; P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; net.update(dt, g.paused); g.on?.(dt); }, run() { timer = setInterval(g.tick, 8); return g; }, stop() { clearInterval(timer); net.leave(); } }; return g.run();
}
const inside = g => until(() => g.net.phase === 'in', 'odaya girilemedi: ' + g.net.phase + ' ' + g.net.why), other = g => [...g.net.riders.values()][0];

test('sunucu adresi: boş adres kapalıdır, şifresiz adres yalnız kendi bilgisayarında', () => {
  assert.equal(readServer(''), ''); assert.equal(readServer('wss://Oyun.Ornek.net/'), 'wss://oyun.ornek.net'); assert.equal(readServer('ws://1.2.3.4'), ''); assert.equal(readServer('ws://127.0.0.1:81'), 'ws://127.0.0.1:81'); assert.equal(readServer('https://a.b'), ''); assert.equal(readServer('wss://a.b/yol'), ''); assert.equal(readServer('wss://a@b.c'), '');
  const store = createStore(createBus(), { storage: null }), net = createOnline({ store, bus: createBus(), map: () => 'm', wear: () => ({}), address: '' }); assert.equal(net.available, false); net.update(0.1, false); assert.equal(store.data.net, undefined, 'adres yokken kayda kimlik yazıldı');
});

test('kayıt kodu birlikte sürüş kimliğini taşımaz, değiştiremez', () => {
  const bus = createBus(), store = createStore(bus, { storage: null }); store.data.net = { at: 'wss://a.b', token: 'gizli', id: 'X' }; assert.ok(!atob(packSave(store.data).split('.')[1]).includes('gizli'));
  const body = btoa(JSON.stringify({ v: 2, money: 9, net: { server: 'wss://kotu.adres', token: 'x' } })); let k = 2166136261; for (const c of body) k = Math.imul(k ^ c.charCodeAt(0), 16777619); const raw = readSave(`JF1.${body}.${(k >>> 0).toString(36)}`); assert.ok(raw); store.adopt(raw); assert.equal(store.data.money, 9); assert.equal(store.data.net.token, 'gizli'); store.reset(); assert.equal(store.data.net.token, 'gizli');
});

test('giysi: bilinmeyen anahtar atılır, eksik ve yanlış ürün başlangıç donanımına düşer', () => {
  const store = createStore(createBus(), { storage: null }), w = wearOf(store.data); assert.deepEqual(loadoutOf(w), store.data.loadout); const l = loadoutOf({ bike: 'ida', helmet: 'ida', paint: 5, yeni: { a: 1 } }); assert.equal(l.bike, 'ida'); assert.equal(l.helmet, store.data.loadout.helmet); assert.equal(l.paint, 'p_orj'); assert.ok(!('yeni' in l)); assert.deepEqual(loadoutOf(null), store.data.loadout);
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
  for (let i = 90; i < out.length; i++) { const v = out[i], p = path(v.now - v.delay / 1000), q = out[i - 1], step = Math.hypot(v.x - q.x, v.z - q.z) * 60; worst = Math.max(worst, Math.hypot(v.x - p.x, v.z - p.z)); bump = Math.max(bump, Math.abs(step - R * w)); turn = Math.max(turn, Math.abs(((v.yaw - q.yaw + 9.42) % 6.283 - 3.1416) * 60 - w)); assert.ok(v.delay < 200, 'gecikme ' + v.delay); }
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

online('iki telefon: girince birbirini görür, giysisi gelir, 150 ms dolayında geriden akar', async s => {
  const a = game(s.port), b = game(s.port); try {
    a.store.data.loadout.bike = 'ida'; assert.equal(a.store.data.net, undefined, 'kimlik oyuncu istemeden alındı'); a.net.enter({ t: 'create' }); await inside(a); assert.match(a.net.room.code, /^[A-Z]{5}$/); assert.ok(a.store.data.net.token); assert.equal(a.net.account.me.guest, true);
    b.net.enter({ t: 'join', code: a.net.room.code.toLowerCase() }); await inside(b); await until(() => a.net.riders.size === 1 && b.net.riders.size === 1); assert.equal(loadoutOf(other(b).wear).bike, 'ida'); assert.equal(other(b).name, a.net.account.me.name);
    a.P.vel.z = 9; const gaps = []; b.on = () => { const v = other(b)?.track.view; if (v && !v.hidden && v.speed > 5) gaps.push(a.P.pos.z - v.z); }; await sleep(2500); const late = gaps.slice(60).map(g => g / 9 * 1000).sort((x, y) => x - y), mid = late[late.length >> 1]; assert.ok(mid > 60 && mid < 260, 'gecikme ' + mid.toFixed(0) + ' ms');
    a.store.owned('kartal') || a.store.gift('kartal'); a.store.equip('kartal'); await until(() => loadoutOf(other(b).wear).bike === 'kartal', 'yeni bisiklet karşıya gitmedi'); a.net.call(1); await until(() => other(b).call === 1); assert.ok(b.said.some(e => e.what === 'call' && e.k === 1));
    b.net.hide(other(b).id, true); a.net.call(0); await sleep(150); assert.equal(b.said.filter(e => e.what === 'call').length, 1, 'gizlenen oyuncunun sözü geldi'); const spot = other(b).track.behind(5); assert.ok(spot && a.P.pos.z - spot.z >= 4, 'arkasındaki yer bulunamadı');
    a.net.leave(); await until(() => b.net.riders.size === 0); assert.equal(a.net.phase, 'off');
  } finally { a.stop(); b.stop(); }
});

online('hat kopunca: oyuncu sürmeyi sürdürür, dönünce aynı yerine girer; karşıdaki kaybolup geri gelir', async s => {
  const a = game(s.port), b = game(s.port); try {
    a.net.enter({ t: 'create' }); await inside(a); b.net.enter({ t: 'join', code: a.net.room.code }); await inside(b); a.P.vel.z = 6; await until(() => other(b)?.track.live); const seat = a.net.room.seat; for (const r of s.app.rooms.people.values()) if (r.id === a.net.account.me.id) r.link.bye('sinama');
    await until(() => a.net.phase === 'back', 'kopuş fark edilmedi'); assert.equal(a.net.room.seat, seat); await inside(a); assert.equal(a.net.room.seat, seat); await until(() => other(b)?.track.live && !other(b).lost); assert.equal(a.said.filter(e => e.what === 'no').length, 0);
  } finally { a.stop(); b.stop(); }
});

test('sunucu yokken: kısa sürede vazgeçer, oyuncuya bir kez söylenir, kayda bir şey yazılmaz', async () => {
  const g = game(9); try { g.net.enter({ t: 'quick' }); await until(() => g.net.phase === 'off' && g.net.why === 'net', 'vazgeçmedi'); assert.equal(g.said.filter(e => e.what === 'no').length, 1); assert.ok(!g.store.data.net?.token); assert.deepEqual(await g.net.look(), { ok: false }); } finally { g.stop(); }
});

online('sunucu yeniden başlayınca: ikisi de aynı kodla aynı odada buluşur', async s => {
  const a = game(s.port), b = game(s.port); try {
    a.net.enter({ t: 'create' }); await inside(a); const { code } = a.net.room; b.net.enter({ t: 'join', code }); await inside(b); s.app.rooms.close('restart'); await until(() => a.net.phase === 'back' && b.net.phase === 'back'); await until(() => a.net.phase === 'in' && b.net.phase === 'in' && a.net.riders.size === 1 && b.net.riders.size === 1, 'buluşamadılar', 9000); assert.equal(a.net.room.code, code); assert.equal(b.net.room.code, code);
  } finally { a.stop(); b.stop(); }
});

online('kapıda: yanlış kod ve başka harita söylenir, bağlantı kapanır; hükümsüz misafir belirteci sessizce yenilenir', async s => {
  const a = game(s.port), b = game(s.port, { map: 'm2' }); try {
    a.net.enter({ t: 'join', code: 'ZZZZZ' }); await until(() => a.said.some(e => e.what === 'no')); assert.equal(a.said.find(e => e.what === 'no').why, 'no_room'); assert.equal(a.net.phase, 'off'); assert.equal(a.net.state, 'off'); a.net.enter({ t: 'create' }); await inside(a); b.net.enter({ t: 'join', code: a.net.room.code }); await until(() => b.said.some(e => e.what === 'no')); assert.equal(b.said.find(e => e.what === 'no').why, 'map');
    const id = b.net.account.me.id; b.store.data.net.token = 'A'.repeat(43); b.net.enter({ t: 'create' }); await inside(b); assert.notEqual(b.net.account.me.id, id); assert.equal(b.said.filter(e => e.what === 'no').length, 1);
  } finally { a.stop(); b.stop(); }
});

online('hesap ve bulut: ilerleme öbür telefona geçer; ikisinde birden ilerlenince bir kez sorulur', async s => {
  const a = game(s.port), b = game(s.port), ca = createCloud(a), cb = createCloud(b); function createCloud2() {} createCloud2(); try {
    await a.net.account.guest(); assert.equal((await a.net.account.register('Deniz48', 'kisa')).error, 'pass_short'); const r = await a.net.account.register('Deniz48', PASS); assert.ok(r.ok && r.code); a.store.money(700); a.store.stat('time', 900); await ca.sync(); assert.equal(a.store.data.net.rev, 1);
    assert.equal((await b.net.account.login('deniz48', 'yanlis parola')).error, 'wrong'); assert.ok((await b.net.account.login('deniz48', PASS)).ok); await cb.sync(); assert.ok(cb.waiting); cb.update(0, true); assert.equal(b.store.data.money, 1200); assert.equal(b.store.data.net.name, 'Deniz48'); assert.ok(!JSON.stringify(s.app.db.get('SELECT body FROM save')).includes('token'));
    b.store.money(100); await cb.sync(); assert.equal(b.store.data.net.rev, 2); a.store.money(50); await ca.sync(); await ca.sync(); const asks = a.said.filter(e => e.what === 'conflict'); assert.equal(asks.length, 1); assert.equal(asks[0].cloud.money, 1300); assert.equal(asks[0].phone.money, 1250); await ca.choose('phone'); assert.equal(a.store.data.net.rev, 3); await cb.sync(); cb.update(0, true); assert.equal(b.store.data.money, 1250);
    assert.ok((await a.net.account.logout()).ok); assert.equal(a.store.data.net.token, undefined); assert.equal(a.store.data.money, 1250); const again = await a.net.account.recover('Deniz48', r.code, PASS + '!'); assert.ok(again.ok && again.code !== r.code); assert.equal((await b.net.account.api('GET', '/api/me')).error, 'auth'); assert.equal((await a.net.account.remove('yanlis')).error, 'wrong'); assert.ok((await a.net.account.remove(PASS + '!')).ok); assert.equal(s.app.db.get('SELECT COUNT(*) AS n FROM user WHERE pass IS NOT NULL').n, 0);
  } finally { a.stop(); b.stop(); }
});
