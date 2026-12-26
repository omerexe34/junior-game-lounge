/** Sahibin oyunculara karşı komutları; iki evde aynıdır (yonet.js: "junior yasakla", bulutta: yolla.mjs --yonet yasakla). Her biri ekrana yazılacak sözü verir. */
export function createOwner({ db, accounts: A }) {
  const day = s => new Date(s * 1000).toLocaleDateString('tr-TR'), who = a => (a && A.byName(a)) || (() => { throw new Error(a ? `Bu adla bir oyuncu yok: ${a}` : 'Oyuncunun adını da yaz.'); })();
  return {
    sikayetler() { const rows = db.all('SELECT user.name AS now, report.name, report.why, COUNT(*) AS n, MAX(at) AS at FROM report JOIN user ON user.id = report.who GROUP BY who, report.name, why ORDER BY at DESC LIMIT 50'); return rows.length ? rows.map(r => `${r.name.padEnd(18)} ${r.why === 'name' ? 'ad kötü' : 'hile'}  ${r.n} kişi, son ${day(r.at)}${r.now !== r.name ? `  (şimdiki adı ${r.now})` : ''}`).join('\n') : 'Şikâyet yok.'; },
    'ad-sil'(a) { const u = who(a); A.resetName(u.id); return `${u.name} artık ${db.get('SELECT name FROM user WHERE id = ?', u.id).name}`; },
    yasakla(a, b) { const u = who(a); if (b !== undefined && !(+b > 0)) throw new Error('Gün sayısı yanlış: ' + b); A.ban(u.id, b === undefined ? undefined : +b); return `${u.name} ${b === undefined ? 'süresiz' : b + ' gün'} uzaklaştırıldı.`; },
    affet(a) { const u = who(a); A.ban(u.id, 0); db.run('UPDATE user SET renamed = 0 WHERE id = ?', u.id); return `${u.name} yeniden girebilir.`; },
    async 'hesap-sil'(a) { const u = who(a); await A.remove({ ...u, pass: null }); return `${u.name} ve ona ait her şey silindi.`; },
  };
}
