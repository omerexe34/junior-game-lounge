import test from 'node:test'; import assert from 'node:assert/strict';
import { createAccounts } from '../server/src/accounts.js';
import { openDb } from '../server/src/db.js';
import { addressOf, createLimiter } from '../server/src/limits.js';
import { nameKey, readName } from '../server/src/names.js';
import { rng } from '../src/core/math.js';

const code = f => { try { f(); return 'geçti'; } catch (e) { return e.message; } }, wait = async p => { try { await p; return 'geçti'; } catch (e) { return e.message; } };
/** logN düşük: sınama parolanın ağırlığını değil kuralları sınar. */
function setup() { let t = 1_800_000_000; const db = openDb(), renamed = [], A = createAccounts({ db, now: () => t, logN: 10, onRename: u => renamed.push(u.name) }); return { db, A, renamed, later: s => { t += s; }, count: table => db.get(`SELECT COUNT(*) AS n FROM ${table}`).n }; }
const PASS = 'mavi bisiklet 48', ADDR = '203.0.113.7';

/* ---- Adlar ---- */
test('ad: her dilden sıradan adlar geçer', () => {
  for (const n of ['Max', 'Ali48', 'Ana1', 'Cassandra', 'Scunthorpe', 'Essex', 'Hancock', 'Nigeria', 'Montenegro', 'Cumhur', 'Nazim', 'Nazli', 'Merdan', 'Badminton', 'Arsenal', 'Dominique', 'Yörük', 'Şahin', 'Müller', 'Łukasz', 'Øyvind', 'Nguyễn', 'Борис', 'Ελένη', 'محمد', 'नमस्ते', 'สมชาย', '小明', '민수', 'サトシ', 'Rider12345']) assert.equal(code(() => readName(n)), 'geçti', n);
});
test('ad: kısa, uzun, işaretli, görünmez, karışık alfabeli ve kötü sözlü ad geri döner', () => {
  const no = { name_short: ['', 'ab', '  a  '], name_long: ['a'.repeat(17), '山田太郎花子次郎三'], name_chars: ['a b c', '<b>x</b>', 'x\u0000yz', '\u3164\u3164\u3164', '\u200b\u200b\u200b', 'ᴀᴅᴍɪɴ', 'Аdmin', '😀😀😀', 'Z\u0338\u0337\u0327a', 'абв\u0301', "x';--", '../..', null, 48, {}, ['Max'], 'a'.repeat(5000)], name_rude: ['fuck', 'FUUUCK', 'sh1t', 'n1gg3r', 'nlgger', 'f7u8c9k', 'ｆｕｃｋ', 'fück', 'orospu', 's1kt1r', 'Piç', 'сука', 'хуйло', '씨발', '傻逼', 'puta', 'x1488', 'admin', 'Admin99', 'SUPPORT'] };
  for (const [why, list] of Object.entries(no)) for (const n of list) assert.equal(code(() => readName(n)), why, JSON.stringify(n));
});
test('ad: benzeyen iki ad aynı sayılır', () => { for (const [a, b] of [['Max1', 'MAXL'], ['Müller', 'muller'], ['ışık', 'ISIK'], ['Zoro', 'Z0r0'], ['сор', 'cop']]) assert.equal(nameKey(a), nameKey(b)); assert.notEqual(nameKey('ガガガ'), nameKey('カカカ')); });

/* ---- Hesap ---- */
test('misafir: oturumuyla tanınır, belirteç açık yazılmaz', () => {
  const g = setup(), a = g.A.guest(), b = g.A.guest(); assert.match(a.name, /^Rider\d{5}$/); assert.ok(a.guest); assert.notEqual(a.id, b.id); assert.equal(g.A.who(a.token).pub, a.id); assert.equal(g.A.who('x'.repeat(43)), null); assert.equal(g.A.who(null), null);
  assert.ok(!JSON.stringify(g.db.all('SELECT * FROM token')).includes(a.token)); g.A.logout(a.token); assert.equal(g.A.who(a.token), null); assert.ok(g.A.who(b.token));
});
test('kayıt, giriş, parola değişimi, çıkış', async () => {
  const g = setup(), a = g.A.guest(), u = g.A.who(a.token), r = await g.A.register(u, 'Jackal', PASS); assert.deepEqual([r.id, r.name, r.guest], [a.id, 'Jackal', false]); assert.match(r.code, /^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
  assert.ok(!JSON.stringify(g.db.all('SELECT * FROM user')).includes(PASS)); assert.equal(await wait(g.A.register(g.A.who(a.token), 'Baska', PASS)), 'registered'); assert.equal(await wait(g.A.login('Jackal', PASS + '!', ADDR)), 'wrong'); assert.equal(await wait(g.A.login('Yok', PASS, ADDR)), 'wrong');
  const b = await g.A.login(' jackaL ', PASS, ADDR); assert.equal(b.id, a.id); assert.notEqual(b.token, a.token); assert.equal(await wait(g.A.changePassword(g.A.who(b.token), 'yanlis parola', 'yeni parola 1', b.token)), 'wrong');
  await g.A.changePassword(g.A.who(b.token), PASS, 'yeni parola 1', b.token); assert.equal(g.A.who(a.token), null, 'öbür telefon dışarı atılır'); assert.ok(g.A.who(b.token)); assert.equal(await wait(g.A.login('Jackal', PASS, ADDR)), 'wrong'); assert.equal((await g.A.login('Jackal', 'yeni parola 1', ADDR)).id, a.id);
});
test('kayıt: alınmış ad, kısa ve kolay parola', async () => {
  const g = setup(), a = g.A.guest(), b = g.A.guest(), u = g.A.who(b.token); await g.A.register(g.A.who(a.token), 'Maximus', PASS); assert.equal(await wait(g.A.register(u, 'MAX1MUS', PASS)), 'name_taken'); assert.equal(code(() => g.A.rename(u, 'maximus')), 'name_taken');
  for (const [p, why] of [['kisa', 'pass_short'], [undefined, 'pass_short'], ['aaaaaaaaaa', 'pass_weak'], ['12345678', 'pass_weak'], ['QWERTYUIOP', 'pass_weak'], ['password', 'pass_weak'], ['Penguen48', 'pass_weak'], ['x'.repeat(300), 'pass_short']]) assert.equal(await wait(g.A.register(u, 'Penguen48', p)), why, p);
  const two = await Promise.allSettled([g.A.register(u, 'Ayni', PASS), g.A.register(u, 'Ayni2', PASS)]); assert.deepEqual(two.map(r => r.status).sort(), ['fulfilled', 'rejected'], 'aynı anda iki kayıt: biri tutar'); assert.equal(g.A.who(b.token).pass.split('$').length, 6);
});
test('kurtarma kodu: bir kez geçer, oturumları kapatır, yenisini verir', async () => {
  const g = setup(), a = g.A.guest(), { code } = await g.A.register(g.A.who(a.token), 'Unutkan', PASS); assert.equal(await wait(g.A.recover('Unutkan', 'AAAA-AAAA-AAAA-AAAA', 'yepyeni parola', ADDR)), 'wrong'); assert.equal(await wait(g.A.recover('Unutkan', '', 'yepyeni parola', ADDR)), 'wrong'); assert.equal(await wait(g.A.recover('Unutkan', code, 'kisa', ADDR)), 'pass_short');
  const r = await g.A.recover('unutkan', code.toLowerCase().replaceAll('-', ' '), 'yepyeni parola', ADDR); assert.equal(r.id, a.id); assert.notEqual(r.code, code); assert.equal(g.A.who(a.token), null); assert.ok(g.A.who(r.token)); assert.equal(await wait(g.A.recover('Unutkan', code, 'baska parola 1', ADDR)), 'wrong'); assert.equal((await g.A.login('Unutkan', 'yepyeni parola', ADDR)).id, a.id);
});
test('parola denemesi: aynı yerden sınırlı, sahibi başka yerden girer', async () => {
  const g = setup(), a = g.A.guest(); await g.A.register(g.A.who(a.token), 'Kilitli', PASS); for (let i = 0; i < 8; i++) assert.equal(await wait(g.A.login('Kilitli', 'deneme ' + i, ADDR)), 'wrong'); assert.equal(await wait(g.A.login('Kilitli', PASS, ADDR)), 'slow'); assert.equal((await g.A.login('Kilitli', PASS, '198.51.100.1')).id, a.id);
  g.later(120); assert.equal((await g.A.login('Kilitli', PASS, ADDR)).id, a.id); const many = await Promise.allSettled(Array.from({ length: 60 }, (_, i) => g.A.login('Yok' + i, PASS, '10.0.0.' + i))); assert.ok(many.some(r => r.reason.message === 'busy') && many.some(r => r.reason.message === 'wrong'), 'yığılan istek beklemeden döner');
});
test('girişte misafirin dereceleri hesaba geçer, misafir silinir', async () => {
  const g = setup(), a = g.A.guest(), b = g.A.guest(), [ua, ub] = [a, b].map(x => g.A.who(x.token)); await g.A.register(ua, 'Esas', PASS); const put = (u, race, ms) => g.db.run('INSERT INTO best VALUES (?, ?, ?, 1)', race, u.id, ms); put(ua, 'cam', 50000); put(ua, 'kaz', 40000); put(ub, 'cam', 45000); put(ub, 'kaz', 44000); put(ub, 'dag', 30000); g.db.run('UPDATE user SET steps = 100 WHERE id IN (?, ?)', ua.id, ub.id);
  await g.A.login('Esas', PASS, ADDR, ub); assert.deepEqual(g.db.all('SELECT race, ms FROM best WHERE user = ? ORDER BY race', ua.id).map(r => [r.race, r.ms]), [['cam', 45000], ['dag', 30000], ['kaz', 40000]]); assert.equal(g.A.who(b.token), null); assert.equal(g.count('user'), 1); assert.equal(g.count('best'), 3); assert.equal(g.A.who(a.token).steps, 200);
});
test('silinen hesaptan geriye bir şey kalmaz', async () => {
  const g = setup(), a = g.A.guest(), b = g.A.guest(), u = g.A.who(a.token); await g.A.register(u, 'Gidici', PASS); g.db.run('INSERT INTO save (user, rev, at, money, time, body) VALUES (?, 1, 1, 1, 1, ?)', u.id, '{}'); g.db.run('INSERT INTO best VALUES (?, ?, 1, 1)', 'cam', u.id); g.A.report(g.A.who(b.token), a.id, 'cheat'); g.A.report(g.A.who(a.token), b.id, 'name');
  assert.equal(await wait(g.A.remove(g.A.who(a.token), 'yanlis parola')), 'wrong'); await g.A.remove(g.A.who(a.token), PASS); for (const t of ['save', 'best', 'report']) assert.equal(g.count(t), 0, t); assert.equal(g.A.who(a.token), null); assert.equal(await wait(g.A.login('Gidici', PASS, ADDR)), 'wrong'); await g.A.remove(g.A.who(b.token)); assert.equal(g.count('user') + g.count('token'), 0);
});
test('ad değişimi sınırlı; üç kişi şikâyet edince ad sıfırlanır ve kilitlenir', () => {
  const g = setup(), a = g.A.guest(), u = () => g.A.who(a.token), others = Array.from({ length: 4 }, () => g.A.guest()); assert.equal(g.A.rename(u(), 'Kaba').name, 'Kaba'); assert.equal(g.A.rename(u(), 'KABA').name, 'KABA', 'kendi adının yazılışı değişebilir'); for (let i = 0; i < 3; i++) g.A.rename(u(), 'Kaba' + 'abc'[i]); assert.equal(code(() => g.A.rename(u(), 'Kabad')), 'slow'); const bad = u().name;
  g.later(3600); for (const o of others) g.A.report(g.A.who(o.token), a.id, 'name'); assert.equal(u().name, bad, 'yeni açılmış hesapların şikâyeti yalnız yazılır'); g.later(86400); g.A.report(g.A.who(others[0].token), a.id, 'name'); assert.match(u().name, /^Rider\d+$/); assert.deepEqual(g.renamed, [u().name]); assert.equal(code(() => g.A.rename(u(), 'Kaba')), 'name_locked'); g.later(8 * 86400); assert.equal(g.A.rename(u(), 'Kibar').name, 'Kibar');
  assert.equal(code(() => g.A.report(u(), a.id, 'name')), 'none'); assert.equal(code(() => g.A.report(u(), others[0].id, 'x')), 'bad'); assert.equal(code(() => g.A.report(u(), "' OR 1=1", 'name')), 'none');
});
test('yasaklı oyuncu giremez; süre dolunca girer', async () => { const g = setup(), a = g.A.guest(); await g.A.register(g.A.who(a.token), 'Yasakli', PASS); g.A.ban(g.A.who(a.token).id, 2); assert.equal(code(() => g.A.who(a.token)), 'banned'); assert.equal(await wait(g.A.login('Yasakli', PASS, ADDR)), 'banned'); g.later(3 * 86400); assert.ok(g.A.who(a.token)); });
test('uğramayan silinir: misafir altı ayda, hesap iki yılda; arada uğrayan kalır', async () => {
  const g = setup(), a = g.A.guest(), b = g.A.guest(), c = g.A.guest(); await g.A.register(g.A.who(b.token), 'Kalici', PASS); g.later(100 * 86400); g.A.who(c.token); g.later(100 * 86400); g.A.sweep(); assert.equal(g.A.who(a.token), null); assert.ok(g.A.who(c.token)); assert.ok(g.A.who(b.token)); g.later(740 * 86400); g.A.sweep(); assert.equal(g.count('user') + g.count('token'), 0);
});
test('oturum sayısı sınırlı: on birinci giriş en eskisini kapatır', async () => { const g = setup(), a = g.A.guest(); await g.A.register(g.A.who(a.token), 'Cok', PASS); let last; for (let i = 0; i < 10; i++) { g.later(100); last = await g.A.login('Cok', PASS, 'ip' + i); } assert.equal(g.count('token'), 10); assert.equal(g.A.who(a.token), null); assert.ok(g.A.who(last.token)); });

/* ---- Sınırlar ---- */
test('kova: birikeni harcar, dolunca yeniden verir, boşalan silinir', () => { let t = 0; const l = createLimiter(2, 3, () => t); assert.deepEqual([l.take('a'), l.take('a'), l.take('a'), l.take('a')], [0, 0, 0, 1]); assert.equal(l.take('b'), 0); t = 500; assert.equal(l.take('a'), 0); assert.equal(l.take('a'), 1); l.sweep(); assert.equal(l.size, 1, 'dolmuş olan b silindi, a duruyor'); t = 9000; l.sweep(); assert.equal(l.size, 0); });
test('adres: yazılan başlığa yalnız yerel vekil için inanılır, IPv6 evi tek sayılır', () => {
  const at = (remoteAddress, f) => addressOf({ socket: { remoteAddress }, headers: f ? { 'x-forwarded-for': f } : {} }); assert.equal(at('127.0.0.1', '1.2.3.4'), '1.2.3.4'); assert.equal(at('::1', 'uydurma, 1.2.3.4'), '1.2.3.4'); assert.equal(at('::ffff:127.0.0.1', '1.2.3.4'), '1.2.3.4'); assert.equal(at('9.9.9.9', '1.2.3.4'), '9.9.9.9'); assert.equal(at('::ffff:9.9.9.9'), '9.9.9.9');
  assert.equal(at('2001:db8:1:2:aaaa::1'), at('2001:0DB8:1:2:bbbb:cccc:0:9')); assert.equal(at('2001:db8::1'), '2001:db8:0:0::'); assert.notEqual(at('2001:db8:1:3::1'), at('2001:db8:1:2::1'));
});
test('rastgele bozuk girdi hesap kurallarını düşürmez', async () => {
  const g = setup(), r = rng(11), junk = () => r.pick([undefined, null, 0, NaN, true, [], {}, '', '\u0000', 'a'.repeat(1 + Math.floor(r() * 300)), String.fromCodePoint(...Array.from({ length: 6 }, () => 32 + Math.floor(r() * 60000))).replace(/[\ud800-\udfff]/g, ''), '\ud800', "'; DROP TABLE user;--", '__proto__', 'constructor']);
  const a = g.A.guest(); for (let i = 0; i < 400; i++) { const u = g.A.who(a.token); for (const f of [() => g.A.rename(u, junk()), () => g.A.register(u, junk(), junk()), () => g.A.login(junk(), junk(), 'ip' + i), () => g.A.recover(junk(), junk(), junk(), 'ip' + i), () => g.A.report(u, junk(), junk()), () => g.A.who(junk())]) { try { await f(); } catch (e) { assert.equal(e.constructor.name, 'Refusal', e.stack); } } if (g.A.who(a.token).pass) break; } assert.ok(g.count('user') >= 1);
});
