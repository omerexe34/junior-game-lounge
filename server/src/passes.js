/**
 * Oda geçişleri: kodlu oda bedava FREE kişiliktir (sahibi dahil); daha büyüğü için yalnız odanın sahibi otuz günlük geçiş alır, gelenler hiçbir şey ödemez. Açık şehirle ilgisi yoktur.
 * Geçiş ayrı bir yerde durmaz: hesaptaki makbuzlardan (receipt tablosu, purchases.js) her soruşta yeniden hesaplanır. Bu yüzden misafirin aldığı girdiği hesaba makbuzuyla geçer, iadesi alınan (receipt.void) kendiliğinden düşer, bir makbuz iki kez sayılamaz.
 * Süre sunucunun saatiyle, makbuzun hesaba yazıldığı an (receipt.at) başlar.
 */
export const FREE = 5, TERM = 30 * 86400, PASSES = { room_m: 12, room_l: 30, room_xl: 100 };
const SIZES = Object.values(PASSES).sort((a, b) => b - a), RECENT = 1200, NAMES = Object.keys(PASSES).map(p => `'${p}'`).join(); // sn: sunucu yenilenince son bu kadar zamanda açık olan oda, geçişiyle birlikte aynı kodla kurulur

/**
 * bought: [{ size, at }] eskiden yeniye. Hep en büyük geçiş işler, küçüğünün kalan günleri durup onun arkasını bekler; aynısı yeniden alınınca günleri eklenir.
 * -> [{ size, until }] büyükten küçüğe; until (sn) o geçişin biteceği an.
 */
export function timeline(bought, now) {
  const left = new Map(SIZES.map(s => [s, 0])); let t = 0;
  const burn = to => { for (const s of SIZES) { const n = Math.min(left.get(s), Math.max(0, to - t)); left.set(s, left.get(s) - n); t += n; } t = Math.max(t, to); };
  for (const b of bought) { burn(b.at); left.set(b.size, left.get(b.size) + TERM); } burn(now); let at = now; return SIZES.filter(s => left.get(s) > 0).map(size => ({ size, until: at += left.get(size) }));
}

/** base: geçişsiz oda kaç kişilik (yalnız deneme sunucusunda büyütülür: JF_ROOM_TEST, bulutta ROOM_TEST; 12, 30 ya da 100, başka değer sayılmaz). */
export function createPasses({ db, base = 0, now = () => Math.floor(Date.now() / 1000) }) {
  const free = SIZES.includes(+base) ? +base : FREE;
  const list = user => timeline(db.all(`SELECT item, at FROM receipt WHERE user = ? AND void = 0 AND item IN (${NAMES}) ORDER BY at`, user).map(r => ({ size: PASSES[r.item], at: r.at })), now());
  return {
    free,
    /** Oyuncunun açtığı oda kaç kişilik ve bu ne zaman değişecek: { size, until (sn; 0: değişmez) }. */
    of(user) { const [top] = list(user); return top ? { size: Math.max(free, top.size), until: top.until } : { size: free, until: 0 }; },
    /** Oyuna giden: { now: sunucunun saati (sn), free, size, until, list: [{ size, until }] işleyen ve arkasında bekleyenler }. */
    state(user) { const l = list(user), top = l[0]; return { now: now(), free, size: Math.max(free, top?.size || 0), until: top && top.size >= free ? top.until : 0, list: l }; },
    /* Geçişle büyüyen açık oda, sahibinin satırında durur: sunucu yenilenince odayı ilk kuran çoğu kez sahibi değildir, telefonun "sahibi oydu" sözüne de büyüklük verilmez. */
    note(user, code) { db.run('UPDATE user SET room = ?, roomed = ? WHERE id = ?', code, now(), user); },
    forget(user, code) { db.run('UPDATE user SET room = NULL WHERE id = ? AND room = ?', user, code); },
    /** Bu kodla az önce açık olan geçişli odanın sahibi ya da 0. */
    hostOf: code => db.get('SELECT id FROM user WHERE room = ? AND roomed > ?', code, now() - RECENT)?.id || 0,
  };
}
