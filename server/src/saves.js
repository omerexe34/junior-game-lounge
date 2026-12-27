import { refuse } from './refusal.js';

const FULL = 4e9; // bayt: bulutun deposu 5 GB'tır; dolmaya yaklaşınca yeni kayıt açılmaz, olanlar yazılmayı sürdürür

/**
 * Bulut kaydı: hesabın tek kayıt dosyası. Her yazışta sürümü (rev) bir artar; yollayan en son gördüğü sürümü (base) söyler. Araya başka telefon girmişse yazılmaz,
 * sunucudakinin parası ve sürüş süresi döner: oyun oyuncuya hangisi kalsın diye bir kez sorar, seçilen öbürünün üstüne o sürümle yazılır.
 * v kaydın sürümüdür: money hangi para birimiyle yazılmış, oyun ondan anlar. İçine bakılmaz: oyun kendi kaydını okurken onarır (game/store.js repairSave).
 */
export function createSaves({ db, now = () => Math.floor(Date.now() / 1000) }) {
  const whole = v => (Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), 1e12) : 0), head = id => db.get('SELECT rev, at, money, time, v FROM save WHERE user = ?', id) || null;
  return {
    head,
    /** Yanıtın hazır yazısı: kayıt yeniden çözülüp yazılmaz. */
    read(id) { const s = db.get('SELECT * FROM save WHERE user = ?', id); if (!s) refuse('none', 404); return `{"rev":${s.rev},"at":${s.at},"money":${s.money},"time":${s.time},"v":${s.v},"save":${s.body}}`; },
    write(id, base, save) {
      if (!save || typeof save !== 'object' || Array.isArray(save) || !Number.isInteger(save.v) || !Number.isFinite(save.money)) refuse('bad'); const was = head(id); if (!was && db.size > FULL) refuse('busy', 503); if ((was?.rev || 0) !== base) refuse('conflict', 409, { save: was });
      const s = { rev: base + 1, at: now(), money: whole(save.money), time: whole(save.stats?.time), v: save.v };
      db.run('INSERT INTO save (user, rev, at, money, time, v, body) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user) DO UPDATE SET rev = excluded.rev, at = excluded.at, money = excluded.money, time = excluded.time, v = excluded.v, body = excluded.body', id, s.rev, s.at, s.money, s.time, s.v, JSON.stringify(save)); return s;
    },
  };
}
