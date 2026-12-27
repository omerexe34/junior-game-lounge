/**
 * Veritabanının adımları; iki ev de (db.js: node:sqlite, bulut/src/depo.js: Durable Object) bunları işler. Bütün anlar saniyedir (unix). Adım eklenir, yazılmış adım değiştirilmez: sunucudaki veritabanı kaldığı adımdan sürer.
 * user.pub oyuna gösterilen kimliktir (gizleme ve şikâyet onunla yapılır), user.key adın benzer harfleri birleştirilmiş hâli (names.js), pass boşsa misafir.
 */
export const STEPS = [`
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
`, // 2: tek başına inişin başı. Bellekte dursaydı sunucu o sırada yeniden başlayınca ya da uyuyunca (bulut) derece giderdi
`
  CREATE TABLE ride (key TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES user ON DELETE CASCADE, course TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE INDEX ride_user ON ride (user);
`, // 3: en uzun tek teker (m) ve son yazılışının anı
`
  ALTER TABLE user ADD COLUMN wheelie INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE user ADD COLUMN wheeled INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX user_wheelie ON user (wheelie) WHERE wheelie > 0;
`, // 4: satın almalar (purchases.js). hash makbuzun özetidir; hesap silinince satır sahipsiz kalır ki aynı makbuz bir daha kullanılmasın
`
  CREATE TABLE receipt (hash TEXT PRIMARY KEY, user INTEGER REFERENCES user ON DELETE SET NULL, item TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE INDEX receipt_user ON receipt (user);
`, // 5: kaydın sürümü. 4'ten önceki kaydın parası eski birimledir (100 eski Coin bir yeni Coin); gövde ve money sütunu çevrilmez, oyun okurken çevirir (src/game/store.js MIGRATE)
`
  ALTER TABLE save ADD COLUMN v INTEGER NOT NULL DEFAULT 3;
`, // 6: oda geçişleri (passes.js). void: iadesi alınmış makbuz, sayılmaz ama yeniden de kullanılamaz; room: oyuncunun açık duran geçişli odası, roomed: orada en son görüldüğü an
`
  ALTER TABLE receipt ADD COLUMN void INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE user ADD COLUMN room TEXT;
  ALTER TABLE user ADD COLUMN roomed INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX user_room ON user (room) WHERE room IS NOT NULL;
`];
