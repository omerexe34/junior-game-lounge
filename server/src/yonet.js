import { createWriteStream, createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { createAccounts } from './accounts.js';
import { openDb } from './db.js';

/** Sunucunun sahibinin komutları ("junior durum"). Çalışan sunucunun yanında ayrı bir süreçtir; ad ve yasak değişikliğini sunucu bir dakika içinde görür. */
const HELP = `junior durum              çalışıyor mu, kaç kişi oynuyor
junior yedek              şimdi yedek al
junior yedekler           yedekleri göster
junior geri-yukle DOSYA   yedeğe dön (şimdiki veritabanı da saklanır)
junior sikayetler         şikâyet edilen adlar
junior ad-sil AD          kötü adı "Rider12345" gibi bir adla değiştir
junior yasakla AD [GÜN]   oyuncuyu çevrimiçinden uzaklaştır (gün yazılmazsa süresiz)
junior affet AD           yasağı kaldır
junior hesap-sil AD       hesabı ve ona ait her şeyi sil
junior kayitlar           sunucunun yazdıkları (sorun ararken)
junior guncelle DOSYA     yeni sürümü kur`; // yedekler, geri-yukle, kayitlar ve guncelle kur.sh'in koyduğu "junior" betiğindedir: sistem yetkisi ister

const DAYS = 14, size = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1e3) + ' KB'), day = s => new Date(s * 1000).toLocaleDateString('tr-TR'), span = s => (s < 3600 ? Math.round(s / 60) + ' dakikadır' : s < 172800 ? Math.round(s / 3600) + ' saattir' : Math.round(s / 86400) + ' gündür');

export async function manage(command, [a, b], { file, port }) {
  if (!existsSync(file) && command !== 'yardim') throw new Error(`Veritabanı yok: ${file}`); const db = command === 'yardim' ? null : openDb(file), A = db && createAccounts({ db }), who = () => (a && A.byName(a)) || (() => { throw new Error(a ? `Bu adla bir oyuncu yok: ${a}` : 'Oyuncunun adını da yaz.'); })();
  const jobs = {
    yardim: () => console.log(HELP),
    async durum() {
      let s = null; try { s = await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(4000) })).json(); } catch { /* çalışmıyor */ }
      const n = q => db.get(q).n; console.log(s ? `Sunucu ÇALIŞIYOR (${span(s.up)}, sürüm ${s.version}). Şu an ${s.riders} kişi çevrimiçi, ${s.rooms} oda açık.` : 'Sunucu ÇALIŞMIYOR. Yeniden başlatmak için: systemctl restart junior-freeride');
      console.log(`Hesap: ${n('SELECT COUNT(*) AS n FROM user WHERE pass IS NOT NULL')}, misafir: ${n('SELECT COUNT(*) AS n FROM user WHERE pass IS NULL')}. Bugün gelen: ${n(`SELECT COUNT(*) AS n FROM user WHERE seen > ${Math.floor(Date.now() / 1000) - 86400}`)}. Veritabanı ${size(statSync(file).size)}.`); if (!s) process.exitCode = 1;
    },
    /** VACUUM INTO çalışan veritabanını bozmadan tek dosyaya yazar; eski yedekler silinir. */
    async yedek() {
      const dir = a || 'yedek', name = 'junior-' + new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-') + '.db'; mkdirSync(dir, { recursive: true }); const raw = join(dir, name), part = raw + '.gz.yarim'; rmSync(raw, { force: true }); db.exec(`VACUUM INTO '${raw.replace(/'/g, "''")}'`);
      await pipeline(createReadStream(raw), createGzip(), createWriteStream(part, { mode: 0o600 })); rmSync(raw); renameSync(part, raw + '.gz'); for (const f of readdirSync(dir)) if (/^junior-[\d-]+\.db\.gz$/.test(f) && Date.now() - statSync(join(dir, f)).mtimeMs > DAYS * 864e5) rmSync(join(dir, f)); console.log(`Yedek alındı: ${raw}.gz (${size(statSync(raw + '.gz').size)})`);
    },
    /** Geri yüklenecek dosya gerçekten bu sunucunun sağlam bir veritabanı mı? (openDb sürümüne bakar.) */
    saglam() { const r = db.get('PRAGMA integrity_check').integrity_check; if (r !== 'ok') throw new Error('Yedek bozuk: ' + r); console.log(`Sağlam: ${db.get('SELECT COUNT(*) AS n FROM user').n} oyuncu`); },
    sikayetler() { const rows = db.all('SELECT user.name AS now, report.name, report.why, COUNT(*) AS n, MAX(at) AS at FROM report JOIN user ON user.id = report.who GROUP BY who, report.name, why ORDER BY at DESC LIMIT 50'); if (!rows.length) return console.log('Şikâyet yok.'); for (const r of rows) console.log(`${r.name.padEnd(18)} ${r.why === 'name' ? 'ad kötü' : 'hile'}  ${r.n} kişi, son ${day(r.at)}${r.now !== r.name ? `  (şimdiki adı ${r.now})` : ''}`); },
    'ad-sil'() { const u = who(); A.resetName(u.id); console.log(`${u.name} artık ${db.get('SELECT name FROM user WHERE id = ?', u.id).name}`); },
    yasakla() { const u = who(); if (b !== undefined && !(+b > 0)) throw new Error('Gün sayısı yanlış: ' + b); A.ban(u.id, b === undefined ? undefined : +b); console.log(`${u.name} ${b === undefined ? 'süresiz' : b + ' gün'} uzaklaştırıldı.`); },
    affet() { const u = who(); A.ban(u.id, 0); console.log(`${u.name} yeniden girebilir.`); },
    async 'hesap-sil'() { const u = who(); await A.remove({ ...u, pass: null }); console.log(`${u.name} ve ona ait her şey silindi.`); },
  };
  try { if (!Object.hasOwn(jobs, command)) throw new Error(`Böyle bir komut yok: ${command}\n\n${HELP}`); await jobs[command](); } finally { db?.close(); }
}
