import { createAccounts } from './accounts.js';
import { createApi } from './http.js';
import { createPlay } from './play.js';
import { createRooms } from './rooms.js';
import { createSaves } from './saves.js';
import { createScores } from './scores.js';

/**
 * Sunucunun evden bağımsız yarısı: hesaplar, kayıtlar, dereceler, odalar, HTTP yanıtları, bağlantıların kuralları. İki evi vardır: app.js (Node, kiralık sunucu) ve bulut/src/isci.js (Cloudflare).
 * Ev şunları verir: db { get, all, run, tx } (db.js), now ölçü saati (ms), copies silinenin yedeklerde kaldığı gün sayısı (gizlilik sayfası yazar), up kaç saniyedir açık; check'i yarım saniyede bir, minute'ü dakikada bir çağırır.
 */
export function createCore({ db, now = () => performance.now(), up, lag, mail = '', version, max = 1500, logN = 16, times, pack, copies, log = console }) {
  const accounts = createAccounts({ db, logN, onRename: u => rooms.renamed(u) }), saves = createSaves({ db }), scores = createScores({ db }), rooms = createRooms({ scores, times, now, pack });
  const api = createApi({ accounts, saves, scores, rooms, mail, copies, version, up, lag, log }), play = createPlay({ accounts, rooms, max, now, log }); let day = 0;
  const guard = f => () => { try { f(); } catch (e) { log.error('iş', e.stack); } };
  /** Yasak ve ad düzeltmesi başka süreçten (yonet.js) gelebilir: bağlı oyuncular dakikada bir yoklanır. */
  function minute() {
    for (const r of [...rooms.people.values()]) { const u = db.get('SELECT * FROM user WHERE id = ?', r.user); if (!u) rooms.gone(r.user, 'auth'); else if (u.banned > Date.now() / 1000) rooms.gone(r.user, 'banned'); else rooms.renamed(u); }
    for (const x of [rooms, api, play, scores]) x.sweep(); if (Date.now() - day > 864e5) { day = Date.now(); accounts.sweep(); }
  }
  return { db, accounts, saves, scores, rooms, api, play, check: guard(play.check), minute: guard(minute), /** Oyunculara haber verir; oyun birkaç saniye sonra yeniden bağlanır. */ close(why) { play.close(why); rooms.close(why); } };
}
