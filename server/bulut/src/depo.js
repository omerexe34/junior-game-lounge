import { Refusal } from '../../src/refusal.js';
import { STEPS } from '../../src/schema.js';

/** Bedava günlük haklardan biri bitince Cloudflare'in attığı hatadan "day" nedeni çıkar, başka hatada null. Haklar 00:00 UTC'de tazelenir. */
export const spent = e => (/exceeded.*free|free tier|daily.*limit/i.test(e?.message || '') ? new Refusal('day', 503, { until: (Math.floor(Date.now() / 864e5) + 1) * 86400 }) : null);

/** Durable Object'in SQLite deposu, db.js'in verdiği yüzle. PRAGMA user_version yasaktır: kalınan adım kendi tablosunda durur. Yabancı anahtarlar burada hep denetlenir. */
export function openDepo(storage) {
  const { sql } = storage, ask = f => { try { return f(); } catch (e) { throw spent(e) || e; } }; // yalnız yazma ya da okuma hakkı bitebilir: nesne ayaktadır, deposu geri çevirir
  const used = { read: 0, written: 0 }, count = c => { used.read += c.rowsRead || 0; used.written += c.rowsWritten || 0; }, all = (q, ...a) => ask(() => { const c = sql.exec(q, ...a), rows = c.toArray(); count(c); return rows; }), get = (q, ...a) => all(q, ...a)[0], tx = f => storage.transactionSync(f);
  sql.exec('CREATE TABLE IF NOT EXISTS depo (key TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID'); const done = get("SELECT n FROM depo WHERE key = 'step'")?.n || 0; if (done > STEPS.length) throw new Error(`Veritabanı bu sunucudan yeni (${done} > ${STEPS.length})`);
  for (let i = done; i < STEPS.length; i++) tx(() => { sql.exec(STEPS[i]); sql.exec("INSERT INTO depo VALUES ('step', ?) ON CONFLICT (key) DO UPDATE SET n = excluded.n", i + 1); });
  return { get, all, /** Sıfırdan büyükse bir şey değişti (dizinlerin satırları da sayılır). */ run: (q, ...a) => ask(() => { const c = sql.exec(q, ...a); count(c); return c.rowsWritten; }), tx, /** Deponun boyu (bayt). */ get size() { return sql.databaseSize; }, /** Açılıştan beri okunan ve yazılan satır. */ used,
    /** Küçük sayı defteri: v verilirse yazar. */ note: (key, v) => (v === undefined ? get('SELECT n FROM depo WHERE key = ?', key)?.n : all('INSERT INTO depo VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET n = excluded.n', key, v)) };
}
