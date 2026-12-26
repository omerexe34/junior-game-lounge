/**
 * Sunucunun bütün verisini bir evden ötekine taşır (bulut ile kiralık sunucu arasında, yedekten geriye). Dosyası kiralık sunucunun yedeğiyle aynıdır: sıkıştırılmış SQLite.
 * Şemaya tablo eklenince buraya da eklenir (tests/online-yedek.test.mjs unutulanı söyler). Sırası önemlidir: önce sahibi, sonra ona bağlı olanlar.
 */
const TABLES = { user: { key: ['id'] }, token: { key: ['hash'], of: ['user'] }, save: { key: ['user'], of: ['user'], many: 2 }, best: { key: ['race', 'user'], of: ['user'] }, report: { key: ['who', 'by', 'name', 'why'], of: ['who', 'by'] }, ride: { key: ['key'], of: ['user'] }, receipt: { key: ['hash'], free: ['user'] } }; // many: bir sayfadaki satır; kayıt 400 KB'tır, tırnakları kaçırılınca 800; bulutun deposu bir satıra 2 MB alır; free: sahibi gitmişse satır atılmaz, sahipsiz yazılır
export const NAMES = Object.keys(TABLES), MANY = 1500;

/** Tablonun after'dan sonraki sayfası. Atlayarak değil anahtarından sürer: okunan satır da günün hakkından düşer. -> { rows, next: sürdürülecek yer ya da null } */
export function page(db, table, after = null) {
  if (!Object.hasOwn(TABLES, table)) throw new Error('Böyle bir tablo yok: ' + table); const { key, many = MANY } = TABLES[table], k = key.join(), rows = db.all(`SELECT * FROM "${table}" ${after ? `WHERE (${k}) > (${key.map(() => '?').join()})` : ''} ORDER BY ${k} LIMIT ${many}`, ...(after || []));
  return { rows, next: rows.length === many ? key.map(c => rows.at(-1)[c]) : null };
}
export const counts = db => Object.fromEntries(NAMES.map(t => [t, db.get(`SELECT COUNT(*) AS n FROM "${t}"`).n]));

/** Eskisini siler, sayfaları ({ table, rows }) yerine yazar: ya hepsi ya hiçbiri. Sayfalar okunurken gelen ya da giden oyuncunun sahipsiz kalan satırı atlanır. */
export function pour(db, pages) {
  db.tx(() => {
    for (const t of [...NAMES].reverse()) db.run(`DELETE FROM "${t}"`); const users = new Set();
    for (const { table, rows } of pages) {
      const { of = [], free = [] } = TABLES[table]; for (const r of rows) { if (!of.every(c => users.has(r[c]))) continue; for (const c of free) if (!users.has(r[c])) r[c] = null; const c = Object.keys(r); if (!c.every(x => /^\w+$/.test(x))) throw new Error('Yedekte tanınmayan sütun'); db.run(`INSERT OR IGNORE INTO "${table}" (${c.map(x => `"${x}"`).join()}) VALUES (${c.map(() => '?').join()})`, ...Object.values(r)); if (table === 'user') users.add(r.id); }
    }
  }); return counts(db);
}
export function* pages(db) { for (const table of NAMES) { let next = null; do { const p = page(db, table, next); next = p.next; if (p.rows.length) yield { table, rows: p.rows }; } while (next); } }
