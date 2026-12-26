import { DatabaseSync } from 'node:sqlite';
import { STEPS } from './schema.js';

/** Tek dosyalık veritabanı (node:sqlite). */
export function openDb(file = ':memory:') {
  const db = new DatabaseSync(file), ready = new Map();
  // secure_delete: silinen hesabın bilgisi dosyada iz bırakmasın. NORMAL: her yazışta diski beklemez; elektrik kesilirse son saniyeler gider, dosya bozulmaz.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000; PRAGMA secure_delete = ON');
  const done = db.prepare('PRAGMA user_version').get().user_version; if (done > STEPS.length) throw new Error(`Veritabanı bu sunucudan yeni (${done} > ${STEPS.length})`);
  const q = sql => { let s = ready.get(sql); if (!s) ready.set(sql, s = db.prepare(sql)); return s; };
  /** Hepsi ya da hiçbiri. */
  function tx(f) { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  for (let i = done; i < STEPS.length; i++) tx(() => { db.exec(STEPS[i]); db.exec(`PRAGMA user_version = ${i + 1}`); });
  return { get: (sql, ...a) => q(sql).get(...a), all: (sql, ...a) => q(sql).all(...a), /** Değişen satır sayısı. */ run: (sql, ...a) => Number(q(sql).run(...a).changes), tx, exec: sql => db.exec(sql), close: () => db.close() };
}
