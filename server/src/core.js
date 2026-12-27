import { createAccounts } from './accounts.js';
import { createApi } from './http.js';
import { createPasses } from './passes.js';
import { createPlay } from './play.js';
import { createPurchases } from './purchases.js';
import { createRooms } from './rooms.js';
import { createSaves } from './saves.js';
import { createScores } from './scores.js';

/**
 * Sunucunun evden bağımsız yarısı: hesaplar, kayıtlar, dereceler, odalar, HTTP yanıtları, bağlantıların kuralları. İki evi vardır: app.js (Node, kiralık sunucu) ve bulut/src/isci.js (Cloudflare).
 * Herkese açık bedava evin ayarları (kiralık sunucuda boştur): day günün hakkının defteri (bulut/src/gun.js), flood saniyede en çok ileti ve birikimi, crowd bir adresten en çok bağlantı, same açık bir odada aynı adresten en çok sürücü, joins misafir ve hesap açma hızı, doors bağlantı ve kimliksiz istek hızı (kiralık sunucuda geniş: telefon şirketinin yüzlerce müşterisi tek adresten gelir); swept eskiler en son ne zaman silindi.
 * city: açık odanın yeri (varsayılanı rooms.js'te; oyun bunu sunucudan okur), cityPack: orada bir iletiye konan durum sayısı.
 * play: satışın anahtarı { key } (purchases.js); yoksa satın alma doğrulanmaz; oda geçişi günlük hakkı (day) olan evde hiç satılmaz; apple: { test } App Store (apple.js).
 * room: geçişsiz arkadaş odası kaç kişilik (passes.js); verilmezse 5. Yalnız deneme sunucusunda büyütülür.
 * Ev şunları verir: db { get, all, run, tx } (db.js), now ölçü saati (ms), copies silinenin yedeklerde kaldığı gün sayısı (gizlilik sayfası yazar), up kaç saniyedir açık; check'i yarım saniyede bir, minute'ü dakikada bir çağırır.
 */
export function createCore({ db, now = () => performance.now(), up, lag, mail = '', version, max = 1500, logN = 16, times, pack, city, cityPack, copies, log = console, day = null, flood, crowd, same, joins, doors, swept = { at: 0 }, play: google = null, apple = null, room = 0 }) {
  const accounts = createAccounts({ db, logN, onRename: u => rooms.renamed(u) }), saves = createSaves({ db }), scores = createScores({ db }), passes = createPasses({ db, base: room }), purchases = createPurchases({ db, play: google, apple, passes, rent: !day, onPass: id => rooms.passed(id), log }), rooms = createRooms({ scores, passes, log, times, now, pack, city, cityPack, same, talk: day ? () => day.level() < day.TALK : undefined });
  const api = createApi({ accounts, saves, scores, purchases, rooms, mail, copies, version, up, lag, log, day, joins, doors }), play = createPlay({ accounts, rooms, max, now, log, day, flood, crowd, doors });
  const guard = f => () => { try { f(); } catch (e) { log.error('iş', e.stack); } };
  /** Yasak ve ad düzeltmesi başka süreçten (yonet.js) gelebilir: bağlı oyuncular dakikada bir yoklanır. */
  function minute() {
    for (const r of [...rooms.people.values()]) { const u = db.get('SELECT * FROM user WHERE id = ?', r.user); if (!u) rooms.gone(r.user, 'auth'); else if (u.banned > Date.now() / 1000) rooms.gone(r.user, 'banned'); else { const more = day?.stay(u, r.from); if (more) rooms.gone(r.user, 'day', more); else rooms.renamed(u); } }
    for (const x of [rooms, api, play, scores, purchases]) x.sweep(); if (Date.now() - swept.at > 864e5) { swept.at = Date.now(); accounts.sweep(); } day?.minute();
  }
  return { db, accounts, saves, scores, purchases, passes, rooms, api, play, check: guard(play.check), minute: guard(minute), /** Oyunculara haber verir; oyun birkaç saniye sonra yeniden bağlanır. */ close(why) { play.close(why); rooms.close(why); } };
}
