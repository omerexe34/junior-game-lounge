/**
 * Günün bedava hakkının defteri. Cloudflare 00:00 UTC'ye dek 100 bin istek (20 WebSocket iletisi bir istek), 100 bin satır yazma, 5 milyon satır okuma verir; biri bitince sunucu herkese kapanır.
 * Yabancı biri bunu bilerek bitirebilirdi. Bu yüzden: gün yarılanınca payını aşan ev (adres) durur; günün yarısından çoğu gidince kalan, dünden beri oyunda olanlara ayrılır; sona varmadan herkes nedenini duyarak kapanır.
 * Gün boşken pay sorulmaz: aynı evde sekiz arkadaş dört saatte günün %36'sını harcayabilir, onlara "bugünlük doldu" demek yalan olurdu.
 * Kapıya gelen istekler (isci.js default) ayrı bir haktır: biri onu boş istekle bitirse de içeride sürenlerin iletileri nesnenin hakkından gider, onlar atılmaz.
 * Adresler yalnız bellektedir. Harcanan, nesne uyuyup uyansa da kalsın diye depoya yazılır.
 */
const UNITS = 1e5, WRITES = 1e5, READS = 5e6, MESSAGE = 1 / 20;
const TALK = 0.55, SHARE = 0.3, HALF = 0.5, NEWS = 0.6, STRANGERS = 0.75, END = 0.97, DAY = 86400; // konuşma en önce kapanır, sürmek ondan önemlidir; bir adresin payı; payın sorulmaya başladığı an; yeni misafir ve bugün açılmış hesap içeri alınmaz; içeridekiler de çıkarılır; herkese kapanır
export const today = () => Math.floor(Date.now() / 864e5);

/** db: depo.js (used: okunan ve yazılan satır, note: küçük sayı defteri). */
export function createDay(db, times = 1) {
  const u = db.used, homes = new Map(); let day = today(), units = 0, door = 0, saved = 0; if (db.note('day') === day) { units = saved = db.note('units') || 0; door = db.note('door') || 0; u.written += db.note('written') || 0; u.read += db.note('read') || 0; }
  const more = () => ({ until: (day + 1) * DAY }), level = () => times * Math.max(units / UNITS, u.written / WRITES, u.read / READS), used = () => Math.max(level(), times * door / UNITS), fresh = user => Date.now() / 1000 - user.made < DAY;
  function turn() { if (day === today()) return; day = today(); units = door = saved = u.written = u.read = 0; homes.clear(); save(); }
  function save() { saved = units; for (const [k, v] of [['day', day], ['units', Math.round(units)], ['door', door], ['written', u.written], ['read', u.read]]) db.note(k, v); }
  function spend(address, n) { homes.set(address, (homes.get(address) || 0) + n); }
  const shut = address => { turn(); const l = level(); return l >= END || l >= HALF && times * (homes.get(address) || 0) > SHARE * UNITS ? more() : null; };
  return {
    level, /** Harcanan pay, kapınınki de içinde: sahibine gösterilen. */ used, save, fresh, TALK, /** Bu adrese kapalı mı? null ya da { until }. */ shut,
    /** Nesneye bir istek vardı; geri çevrilecek olan da haktan düşer. knocks: kapının son bildirdiğinden beri gördükleri. Kapalıysa { until }. */
    arrive(address, knocks = 1) { turn(); units++; door += knocks; if (units - saved > 400) save(); return shut(address) || (used() >= END ? more() : null); },
    /** f çalışırken yazılan ve okunan satırlar da adresin payına yazılır. */
    async request(address, f) { const w = u.written, r = u.read; try { return await f(); } finally { spend(address, 1 + Math.max(0, u.written - w) + Math.max(0, u.read - r) / (READS / UNITS)); } },
    message(address) { units += MESSAGE; spend(address, MESSAGE); },
    /** Yeni misafir alınır mı; oyuncu (hesap satırı) odaya girer mi, içeride kalır mı? null ya da { until }. */
    newcomer: () => (level() >= NEWS ? more() : null), enter: user => (level() >= NEWS && fresh(user) ? more() : null), stay: (user, address) => shut(address) || (level() >= STRANGERS && fresh(user) ? more() : null),
    /** Dakikada bir. */ minute() { turn(); if (units !== saved) save(); },
  };
}
