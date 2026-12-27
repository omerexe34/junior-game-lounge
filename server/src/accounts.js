import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { createLimiter } from './limits.js';
import { nameKey, plainName, readName } from './names.js';
import { refuse } from './refusal.js';

const DAY = 86400, FOREVER = 9e9, TOKENS = 10; // bir hesabın en çok bu kadar açık oturumu olur; yenisi en eskisini kapatır
export const KEEP = { guest: 180 * DAY, account: 730 * DAY, token: 400 * DAY, report: 365 * DAY, empty: 14 * DAY }; // bu kadar süre uğramayan silinir (gizlilik sayfası bunları yazar)
const REPORTS = 3, LOCK = 7 * DAY; // adı bu kadar kişi şikâyet edince ad sıfırlanır, bu süre değiştirilemez
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // kurtarma kodunda birbirine benzeyen harf ve rakam yok
const COMMON = 'password password1 passw0rd qwerty123 iloveyou sunshine princess football baseball superman trustno1 starwars whatever computer michelle jennifer 1q2w3e4r 1qaz2wsx abc12345 letmein1 welcome1 freeride juniorfreeride'.split(' '), ROWS = '01234567890 09876543210 abcdefghijklmnopqrstuvwxyz qwertyuiopasdfghjklzxcvbnm'.split(' ');

const sha = s => createHash('sha256').update(s).digest('base64url'), same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const letters = n => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join(''), bare = code => (typeof code === 'string' && code.length < 100 ? code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');

/** Parola özeti: "s1$logN$r$p$tuz$özet". Ayarlar özetin yanında durur, ileride ağırlaştırılınca eskiler de çalışır. */
function crypt(password, salt, logN, r, p) {
  return new Promise((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, { N: 2 ** logN, r, p, maxmem: 256 * 2 ** logN * r }, (e, k) => (e ? no(e) : ok(k))));
}

/** Hesaplar. now saniye verir. onRename(user): adı sunucunun değiştirdiği oyuncu; o an odadaysa öbürleri yeni adı görsün. */
export function createAccounts({ db, now = () => Math.floor(Date.now() / 1000), logN = 16, onRename = () => {} }) {
  const ms = () => now() * 1000, tries = createLimiter(1 / 60, 8, ms), guesses = createLimiter(1 / 30, 60, ms), names = createLimiter(1 / 1200, 5, ms), reports = createLimiter(1 / 3600, 12, ms);

  // Özet 64 MB bellek ve onda bir iki saniye ister: sırayla hesaplanır, yoksa yirmi giriş birden sunucuyu durdurur
  let tail = Promise.resolve(), queued = 0;
  function slow(f) { if (queued >= 24) refuse('busy', 503); queued++; const r = tail.then(f); tail = r.catch(() => {}).then(() => { queued--; }); return r; }
  const seal = password => slow(async () => { const salt = randomBytes(16); return ['s1', logN, 8, 1, salt.toString('base64url'), (await crypt(password, salt, logN, 8, 1)).toString('base64url')].join('$'); });
  /** Hesap yoksa da aynı süre harcanır: yanıtın hızından hangi adların var olduğu anlaşılmasın. */
  const opens = (password, stored) => slow(async () => { const [, n, r, p, salt, hash] = (stored || `s1$${logN}$8$1$${'A'.repeat(22)}$-`).split('$'); return same((await crypt(password, Buffer.from(salt, 'base64url'), +n, +r, +p)).toString('base64url'), hash); });

  function readPassword(raw, name) {
    if (typeof raw !== 'string' || raw.length > 200) refuse('pass_short'); const p = raw.normalize('NFKC'), low = p.toLowerCase(); if ([...p].length < 8) refuse('pass_short');
    if (new Set(low).size < 4 || COMMON.includes(low) || ROWS.some(r => r.includes(low)) || nameKey(low) === nameKey(name)) refuse('pass_weak'); return p;
  }
  function issue(id) {
    const token = randomBytes(32).toString('base64url'), t = now(); db.run('INSERT INTO token (hash, user, seen) VALUES (?, ?, ?)', sha(token), id, t);
    db.run('DELETE FROM token WHERE user = ? AND hash NOT IN (SELECT hash FROM token WHERE user = ? ORDER BY seen DESC, hash = ? DESC LIMIT ?)', id, id, sha(token), TOKENS); return token;
  }
  /** Boş bir "Rider12345" adıyla f'yi dener; çakışırsa başka sayıyla. */
  function unnamed(f) { for (let i = 0; ; i++) { const name = i < 8 ? plainName(Math.random) : 'Rider' + randomInt(1e6, 1e9); try { return f(name, nameKey(name)); } catch (e) { if (i > 20 || !/UNIQUE/.test(e.message)) throw e; } } }
  const taken = f => { try { return f(); } catch (e) { if (/UNIQUE/.test(e.message)) refuse('name_taken', 409); throw e; } };
  const byId = id => db.get('SELECT * FROM user WHERE id = ?', id);
  const card = u => ({ id: u.pub, name: u.name, guest: !u.pass });

  /** Misafir: oyuncu ilk kez birlikte sürmek isteyince açılır, hiçbir şey sorulmaz. */
  function guest() {
    const t = now(), pub = letters(10), id = unnamed((name, key) => db.get('INSERT INTO user (pub, name, key, made, seen) VALUES (?, ?, ?, ?, ?) RETURNING id', pub, name, key, t, t).id); return { token: issue(id), ...card(byId(id)) };
  }
  /** Oturumun sahibi; yoksa null. Görülme anı günde bir yazılır. */
  function who(token) {
    if (typeof token !== 'string' || token.length !== 43) return null; const h = sha(token), u = db.get('SELECT user.*, token.seen AS used FROM token JOIN user ON user.id = token.user WHERE token.hash = ?', h); if (!u) return null;
    const t = now(); if (u.banned > t) refuse('banned', 403, { until: u.banned }); if (t - u.used > DAY) { db.run('UPDATE token SET seen = ? WHERE hash = ?', t, h); db.run('UPDATE user SET seen = ? WHERE id = ?', t, u.id); } return u;
  }
  function rename(u, raw) {
    const n = readName(raw); if (n.name === u.name) return card(u); if (u.renamed > now()) refuse('name_locked', 403, { until: u.renamed }); const wait = names.take(u.id); if (wait) refuse('slow', 429, { wait });
    taken(() => db.run('UPDATE user SET name = ?, key = ? WHERE id = ?', n.name, n.key, u.id)); return card(byId(u.id));
  }
  const fresh = () => { const code = letters(16); return { code: code.match(/.{4}/g).join('-'), hash: sha(code) }; };
  /** Misafirken yapılan her şey hesaba kalır: kimlik aynıdır, yalnız ad ve parola eklenir. */
  async function register(u, raw, password) {
    if (u.pass) refuse('registered', 409); const n = readName(raw), p = readPassword(password, n.name); if (u.renamed > now() && n.key !== u.key) refuse('name_locked', 403, { until: u.renamed });
    if (db.get('SELECT 1 FROM user WHERE key = ? AND id <> ?', n.key, u.id)) refuse('name_taken', 409); const pass = await seal(p), r = fresh();
    if (!taken(() => db.run('UPDATE user SET name = ?, key = ?, pass = ?, rescue = ? WHERE id = ? AND pass IS NULL', n.name, n.key, pass, r.hash, u.id))) refuse('registered', 409); return { ...card(byId(u.id)), code: r.code };
  }
  /** Parola denemesi pahalıdır: hesaba ve adrese göre sınırlanır. Hesabın kovası adresle birliktedir; başkası denedi diye sahibi dışarıda kalmaz. */
  function guess(raw, address) { const key = typeof raw === 'string' && raw.length <= 100 ? nameKey(raw.normalize('NFKC').trim()) : refuse('wrong', 401), wait = Math.max(tries.take(key + ' ' + address), guesses.take(address)); if (wait) refuse('slow', 429, { wait }); return db.get('SELECT * FROM user WHERE key = ? AND pass IS NOT NULL', key); }
  async function login(raw, password, address, from = null) {
    const u = guess(raw, address); if (typeof password !== 'string' || password.length > 200 || !await opens(password, u?.pass) || !u) refuse('wrong', 401); if (u.banned > now()) refuse('banned', 403, { until: u.banned });
    if (from && !from.pass && from.id !== u.id) absorb(from.id, u.id); return { token: issue(u.id), ...card(u) };
  }
  /** Bu telefonda misafirken inilen hatların dereceleri ve satın almaları hesaba geçer, misafir silinir: listede iki kez durmasın. */
  function absorb(guest, id) {
    db.tx(() => {
      db.run('INSERT INTO best (race, user, ms, at) SELECT race, ?, ms, at FROM best WHERE user = ? ON CONFLICT (race, user) DO UPDATE SET ms = excluded.ms, at = excluded.at WHERE excluded.ms < ms', id, guest);
      db.run('UPDATE user SET steps = steps + (SELECT steps FROM user WHERE id = ?), wheelie = MAX(wheelie, (SELECT wheelie FROM user WHERE id = ?)) WHERE id = ?', guest, guest, id); db.run('UPDATE receipt SET user = ? WHERE user = ?', id, guest); db.run('DELETE FROM user WHERE id = ? AND pass IS NULL', guest);
    });
  }
  /** Parolasını unutan, hesabı açarken verilen kodla yenisini koyar. Kod tek kullanımlıktır, yenisi verilir; açık bütün oturumlar kapanır. from: girişteki gibi, bu telefonun misafiri hesaba katılır. */
  async function recover(raw, code, password, address, from = null) {
    const u = guess(raw, address), c = bare(code); if (!u || c.length !== 16 || !same(sha(c), u.rescue)) refuse('wrong', 401); const p = readPassword(password, u.name), pass = await seal(p), r = fresh();
    if (!db.run('UPDATE user SET pass = ?, rescue = ? WHERE id = ? AND rescue = ?', pass, r.hash, u.id, u.rescue)) refuse('wrong', 401); db.run('DELETE FROM token WHERE user = ?', u.id); if (from && !from.pass && from.id !== u.id) absorb(from.id, u.id); return { token: issue(u.id), ...card(u), code: r.code };
  }
  async function verify(u, password) { const wait = tries.take(u.id); if (wait) refuse('slow', 429, { wait }); if (typeof password !== 'string' || password.length > 200 || !await opens(password, u.pass)) refuse('wrong', 401); }
  async function changePassword(u, old, next, token) {
    if (!u.pass) refuse('guest', 409); const p = readPassword(next, u.name); await verify(u, old); db.run('UPDATE user SET pass = ? WHERE id = ?', await seal(p), u.id); db.run('DELETE FROM token WHERE user = ? AND hash <> ?', u.id, sha(token));
  }
  /** Hesap, oturumlar, bulut kaydı, dereceler ve şikâyetler birlikte gider. */
  async function remove(u, password) { if (u.pass) await verify(u, password); db.run('DELETE FROM user WHERE id = ?', u.id); return u.id; }

  /** Şikâyet. Adı birkaç kişi şikâyet edince beklemeden sıfırlanır; bir günden yeni hesaplar bu sayıya girmez, biri üç hesap açıp başkasının adını silmesin. */
  function report(u, pub, why) {
    const it = typeof pub === 'string' && db.get('SELECT * FROM user WHERE pub = ?', pub); if (!it || it.id === u.id) refuse('none', 404); if (!['name', 'cheat'].includes(why)) refuse('bad'); const wait = reports.take(u.id); if (wait) refuse('slow', 429, { wait });
    db.run('INSERT OR IGNORE INTO report (who, by, name, why, at) VALUES (?, ?, ?, ?, ?)', it.id, u.id, it.name, why, now());
    if (why === 'name' && db.get("SELECT COUNT(*) AS n FROM report JOIN user ON user.id = report.by WHERE who = ? AND report.name = ? AND why = 'name' AND user.made < ?", it.id, it.name, now() - DAY).n >= REPORTS) resetName(it.id);
  }
  function resetName(id) { unnamed((name, key) => db.run('UPDATE user SET name = ?, key = ?, renamed = ? WHERE id = ?', name, key, now() + LOCK, id)); onRename(byId(id)); }
  /** days 0: yasağı kaldırır, boş: süresiz. */
  const ban = (id, days) => db.run('UPDATE user SET banned = ? WHERE id = ?', days === undefined ? FOREVER : days > 0 ? now() + Math.round(days * DAY) : 0, id);

  function sweep() {
    const t = now(); db.run('DELETE FROM user WHERE pass IS NULL AND seen < ? AND banned < ?', t - KEEP.guest, t);
    // Bir kez açılıp hiç kullanılmamış misafir: çoğu robottur. Oyuncuysa telefonu sessizce yenisini alır
    db.run("DELETE FROM user WHERE pass IS NULL AND seen < ? AND seen - made < ? AND steps = 0 AND wheelie = 0 AND name LIKE 'Rider%' AND banned < ? AND id NOT IN (SELECT user FROM best) AND id NOT IN (SELECT user FROM receipt WHERE user IS NOT NULL)", t - KEEP.empty, DAY, t); db.run('DELETE FROM user WHERE pass IS NOT NULL AND seen < ? AND banned < ?', t - KEEP.account, t);
    db.run('DELETE FROM token WHERE seen < ?', t - KEEP.token); db.run('DELETE FROM report WHERE at < ?', t - KEEP.report); for (const l of [tries, guesses, names, reports]) l.sweep();
  }
  return { guest, who, card, rename, register, login, recover, changePassword, logout: token => db.run('DELETE FROM token WHERE hash = ?', sha(token)), remove, report, resetName, ban, sweep, byName: raw => db.get('SELECT * FROM user WHERE key = ?', nameKey(String(raw).normalize('NFKC').trim())) };
}
