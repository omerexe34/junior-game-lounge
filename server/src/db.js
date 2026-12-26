import { DatabaseSync } from 'node:sqlite';

/**
 * Tek dosyalık veritabanı (node:sqlite). Bütün anlar saniyedir (unix). Adım eklenir, yazılmış adım değiştirilmez: sunucudaki dosya kaldığı adımdan sürer.
 * user.pub oyuna gösterilen kimliktir (gizleme ve şikâyet onunla yapılır), user.key adın benzer harfleri birleştirilmiş hâli (names.js), pass boşsa misafir.
 */
const STEPS = [`
  CREATE TABLE user (id INTEGER PRIMARY KEY, pub TEXT NOT NULL UNIQUE, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, pass TEXT, rescue TEXT, made INTEGER NOT NULL, seen INTEGER NOT NULL,
    banned INTEGER NOT NULL DEFAULT 0, renamed INTEGER NOT NULL DEFAULT 0, steps INTEGER NOT NULL DEFAULT 0, stepped INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX user_steps ON user (steps) WHERE steps > 0;
  CREATE TABLE token (hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES user ON DELETE CASCADE, seen INTEGER NOT NULL) WITHOUT ROWID;
  CREATE INDEX token_user ON token (user);
  CREATE TABLE save (user INTEGER PRIMARY KEY REFERENCES user ON DELETE CASCADE, rev INTEGER NOT NULL, at INTEGER NOT NULL, money INTEGER NOT NULL, time INTEGER NOT NULL, body TEXT NOT NULL);
  CREATE TABLE best (race TEXT NOT NULL, user INTEGER NOT NULL REFERENCES user ON DELETE CASCADE, ms INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (race, user)) WITHOUT ROWID;
  CREATE INDEX best_order ON best (race, ms);
  CREATE INDEX best_user ON best (user);
  CREATE TABLE report (who INTEGER NOT NULL REFERENCES user ON DELETE CASCADE, by INTEGER NOT NULL REFERENCES user ON DELETE CASCADE, name TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, by, name, why)) WITHOUT ROWID;
  CREATE INDEX report_by ON report (by);
`];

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
