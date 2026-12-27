import { createHash, randomBytes } from 'node:crypto';
import { refuse } from './refusal.js';

const TOP = 50, SHARE = 0.45, PACE = 22, BURST = 30; // altın süresinin bu payından çabuk, ortalama PACE m/s'den ya da iki kapı arasında BURST m/s'den hızlı inilmez
const LATE = 1500, WAIT = 15 * 60e3; // ms: iki saatin farkına tanınan pay; bitmiş bir inişin sonucu bu kadar gecikebilir (telefon o sıra çekmiyor olabilir)
const STEP_RATE = 25, STEP_START = 400000; // saniyede en çok basamak; hesap açılmadan önce inilenlerden en çok bu kadarı sayılır
const WHEEL_PACE = 16, WHEEL_TOP = 20000, SLACK = 5; // m/s: arka tekerin üstünde ortalama bundan hızlı gidilmez; m: bundan uzunu yazılmaz; sn: iki saatin farkı

/**
 * Hattın tanımı (src/net/codec.js courseOf). Sunucu haritayı bilmez, yollanan tanıma da güvenmez: dereceler tanımın özetine yazılır. Hattı kısa göstermek isteyen ayrı bir listeye yazmış olur, gerçek listeye dokunamaz.
 * -> { id, key, n: kapı sayısı, gold, start, finish: [x, z], min: inilebilecek en kısa süre (ms), reach: [her kapıya en erken varış, ms] }
 */
export function readCourse(raw) {
  const { id, gold, pts } = raw && typeof raw === 'object' ? raw : {}, real = v => typeof v === 'number' && Math.abs(v) < 20000; if (typeof id !== 'string' || !/^[\w-]{1,32}$/.test(id) || !real(gold) || gold < 5 || gold > 1800 || !Array.isArray(pts) || pts.length < 2 || pts.length > 120 || !pts.every(p => Array.isArray(p) && p.length === 2 && p.every(real))) refuse('bad');
  let way = 0; const P = pts.map(p => p.map(v => Math.round(v * 10))), G = Math.round(gold * 10), reach = P.map((p, i) => (i ? Math.round((way += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) / 10) / BURST * 1000) : 0)); if (way < 20) refuse('bad');
  return { id, n: P.length, gold: G / 10, start: P[0].map(v => v / 10), finish: P.at(-1).map(v => v / 10), min: Math.round(Math.max(G * 100 * SHARE, way / PACE * 1000)), reach, key: id + '.' + createHash('sha256').update(JSON.stringify([id, G, P])).digest('base64url').slice(0, 16) };
}

/** Dereceler ve basamak listesi. clock: inişin süresini ölçen saat (ms); takvimdir ki yeniden başlayan sunucu da ölçebilsin. now: takvim (sn). */
export function createScores({ db, clock = Date.now, now = () => Math.floor(Date.now() / 1000) }) {
  const drop = () => db.run('DELETE FROM ride WHERE at < ?', clock() - 3600e3 - WAIT);

  /** Yalnız iyileşen derece yazılır. -> { ms: en iyisi, record, rank } */
  function record(user, course, ms) {
    const better = db.run('INSERT INTO best (race, user, ms, at) VALUES (?, ?, ?, ?) ON CONFLICT (race, user) DO UPDATE SET ms = excluded.ms, at = excluded.at WHERE excluded.ms < ms', course.key, user, ms, now()), best = db.get('SELECT ms FROM best WHERE race = ? AND user = ?', course.key, user).ms;
    return { ms: best, record: better > 0, rank: rankOf(course.key, best) };
  }
  const rankOf = (key, ms) => 1 + db.get('SELECT COUNT(*) AS n FROM best WHERE race = ? AND ms < ?', key, ms).n;

  /** Tek başına inişin başı. Her başlangıcın tek sonucu olur; yenisi öncekini kapatır. */
  function start(user, course) { const key = randomBytes(12).toString('base64url'); db.run('DELETE FROM ride WHERE user = ?', user); db.run('INSERT INTO ride (key, user, course, at) VALUES (?, ?, ?, ?)', key, user, JSON.stringify({ key: course.key, min: course.min }), Math.round(clock())); return key; }
  /** Süre, başlangıçtan beri geçenden uzun olamaz; fine: kaçan kapıların cezası (ms), saatte geçmez. */
  function finish(user, key, ms, fine = 0) {
    const r = typeof key === 'string' && db.get('SELECT course, at FROM ride WHERE key = ? AND user = ?', key, user); if (!r) refuse('none', 404); if (!Number.isInteger(ms) || !Number.isInteger(fine) || fine < 0 || fine > ms) refuse('bad'); db.run('DELETE FROM ride WHERE key = ?', key); const gone = clock() - r.at, course = JSON.parse(r.course);
    if (ms < course.min || ms - fine > gone + LATE || gone > ms - fine + WAIT) refuse('odd', 422); return record(user, course, ms);
  }

  const line = r => ({ id: r.pub, name: r.name, v: r.v });
  /** Liste: en iyi elli, oyuncunun kendi sırası. ids verilirse (odadakiler) yalnız onlar. */
  function board(user, course, ids = null) {
    if (ids) return { top: ids.length ? db.all(`SELECT pub, name, ms AS v FROM best JOIN user ON user.id = best.user WHERE race = ? AND user IN (${ids.map(Number).join()}) ORDER BY ms, at`, course.key).map(line) : [] };
    const me = db.get('SELECT ms FROM best WHERE race = ? AND user = ?', course.key, user);
    return { top: db.all('SELECT pub, name, ms AS v FROM best JOIN user ON user.id = best.user WHERE race = ? ORDER BY ms, at LIMIT ?', course.key, TOP).map(line), of: db.get('SELECT COUNT(*) AS n FROM best WHERE race = ?', course.key).n, me: me ? { v: me.ms, rank: rankOf(course.key, me.ms) } : null };
  }
  /** İnilen toplam basamak. Oyun toplamı yollar; geçen saatlere sığmayan artış kırpılır. time: oyuncunun sürüş süresi (sn), ilk seferde eskiden inilenlere sınır olur. */
  function steps(u, total, time) {
    if (!Number.isFinite(total) || total < 0) refuse('bad'); const t = now(), room = u.stepped ? (t - u.stepped) * STEP_RATE : Math.min(STEP_START, Number.isFinite(time) && time > 0 ? time * STEP_RATE : 0), v = Math.floor(Math.min(total, u.steps + room));
    if (v > u.steps || !u.stepped) db.run('UPDATE user SET steps = ?, stepped = ? WHERE id = ?', Math.max(v, u.steps), t, u.id); return stairs(u.id);
  }
  /**
   * En uzun tek teker. Yeni rekor bir öncekinden sonra sürülmüştür, araya sığmayan geri çevrilir (kırpılmaz: kırpılan metre kimsenin sürmediği bir rekordur).
   * time: oyuncunun sürüş süresi (sn), ilk seferde sınır odur. Kısa ya da eşit olan sessizce geçer: öbür telefonun eski rekoru olabilir.
   */
  function wheelie(u, m, time) {
    if (!Number.isInteger(m) || m < 1) refuse('bad'); const t = now(); if (m <= u.wheelie) return { ...wheelies(u.id).me, record: false };
    if (m > WHEEL_TOP || m > ((u.wheeled ? t - u.wheeled : Number.isFinite(time) ? time : 0) + SLACK) * WHEEL_PACE) refuse('odd', 422);
    db.run('UPDATE user SET wheelie = ?, wheeled = ? WHERE id = ?', m, t, u.id); return { ...wheelies(u.id).me, record: true };
  }
  /** Kişinin satırında duran toplamların listesi. what: sütun, yalnız aşağıdaki iki yerden gelir. */
  function most(what, user, ids = null) {
    if (ids) return { top: ids.length ? db.all(`SELECT pub, name, ${what} AS v FROM user WHERE ${what} > 0 AND id IN (${ids.map(Number).join()}) ORDER BY ${what} DESC`).map(line) : [] };
    const v = db.get(`SELECT ${what} AS v FROM user WHERE id = ?`, user)?.v || 0;
    return { top: db.all(`SELECT pub, name, ${what} AS v FROM user WHERE ${what} > 0 ORDER BY ${what} DESC LIMIT ?`, TOP).map(line), of: db.get(`SELECT COUNT(*) AS n FROM user WHERE ${what} > 0`).n, me: v ? { v, rank: 1 + db.get(`SELECT COUNT(*) AS n FROM user WHERE ${what} > ?`, v).n } : null };
  }
  const stairs = (user, ids) => most('steps', user, ids), wheelies = (user, ids) => most('wheelie', user, ids);
  return { record, start, finish, board, steps, stairs, wheelie, wheelies, sweep: drop };
}
