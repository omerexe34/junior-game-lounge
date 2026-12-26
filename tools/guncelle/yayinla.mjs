// Uzaktan güncelleme yayını: www/ klasöründen imzalı liste ve yalnız değişenleri indirten parça klasörü yapar. Çıkan klasör herhangi bir https durağan sunucuya olduğu gibi konur; bu araç hiçbir yere yüklemez.
// Kullanım: node tools/guncelle/yayinla.mjs [www klasörü] [--cikti klasör] [--kanal deneme|magaza] [--anahtar gizli.pem] [--kabuk N] [--insa N] [--sunucu-degisti] [--dunyasiz] [--kuru]
//   Varsayılanlar: www/, .preview/guncelle, deneme, ~/.junior-freeride/guncelleme-gizli.pem ya da GUNCELLE_GIZLI (dosya yolu ya da PEM'in kendisi).
//   Aynı klasöre yeniden yayımla: eski parçalar kalır (indirmesi süren telefon için son 3 yayınınki), yalnız yeniler eklenir.
//   --sunucu-degisti: oyunun bağlandığı sunucu bir önceki yayındakinden farklıysa bunu bilerek yaptığını söyler (ONLINE unutulursa herkesin birlikte sürüşü kapanırdı).
//   --kuru: yazmadan yalnız ne ineceğini söyler.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os'; import { join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { LEVELS, WWW, readApp } from '../app.mjs'; import { ROOT, VERSION } from '../build.mjs'; import { KABUK } from '../../src/core/guncelle.js';
import { buildNow, fileOf, listText, openList, piecesOf, privateKey, publicKey, readList, serversOf, signList, split } from './liste.mjs';

const KEEP = 3, MB = n => (n / 1048576).toFixed(2) + ' MB';
/** Dönen: { list, entries, fresh: önceki yayına göre inecek parçalar, bytes, total }. */
export function publish({ files, out, channel = 'deneme', pem, version, shell = KABUK, build = buildNow(), moved = false, dry = false }) {
  const key = privateKey(pem), open = publicKey(pem), dir = join(out, channel), at = join(dir, 'surum.txt'), servers = serversOf(files['oyun.js']); let was = null;
  if (existsSync(at)) { was = openList(readFileSync(at), open); if (build <= was.build) throw new Error(`Yapım numarası büyümeli: yayındaki ${was.build}, bu ${build}. Bir dakika sonra yeniden dene.`); }
  if (was && !moved && was.servers.join() !== servers.join()) throw new Error(`Oyunun bağlandığı sunucular değişmiş.\n  yayındaki: ${was.servers.join(' ') || 'yok'}\n  bu:        ${servers.join(' ') || 'yok'}\nwww klasörü ONLINE=wss://… ile mi derlendi? Bilerek değiştiyse --sunucu-degisti ekle.`);
  const entries = split(files), text = listText({ channel, version, build, shell, servers, entries }), list = readList(text), all = piecesOf({ entries }), had = new Set(was ? piecesOf(was).map(p => p.hash) : []), fresh = all.filter(p => !had.has(p.hash)), sum = a => a.reduce((n, p) => n + p.load, 0);
  if (!dry) {
    const put = (to, body) => { writeFileSync(to + '.yeni', body); renameSync(to + '.yeni', to); }; mkdirSync(join(out, 'p'), { recursive: true }); mkdirSync(join(dir, 'eski'), { recursive: true });
    for (const p of all) if (!existsSync(join(out, fileOf(p)))) put(join(out, fileOf(p)), p.body);
    const body = signList(text, key); openList(body, open); put(join(dir, 'eski', build + '.txt'), body); put(at, body); // liste en son: yarım yayın görünmez
    writeFileSync(join(out, '.nojekyll'), ''); writeFileSync(join(out, '_headers'), '/p/*\n  Cache-Control: public, max-age=31536000, immutable\n/*/surum.txt\n  Cache-Control: no-cache\n'); // GitHub Pages ve Cloudflare Pages için; ötekiler görmezden gelir
    clean(out);
  }
  return { list, entries, fresh, bytes: sum(fresh), total: sum(all), first: !was };
}
/** Her kanalın son KEEP yayınında geçmeyen parçaları siler. */
function clean(out) {
  const used = new Set();
  for (const c of readdirSync(out, { withFileTypes: true })) { const old = join(out, c.name, 'eski'); if (!c.isDirectory() || !existsSync(old)) continue; const names = readdirSync(old).filter(n => /^\d+\.txt$/.test(n)).sort((a, b) => parseInt(b) - parseInt(a)); names.slice(KEEP).forEach(n => rmSync(join(old, n))); for (const n of names.slice(0, KEEP)) { const b = readFileSync(join(old, n)); for (const p of piecesOf(readList(b.toString('utf8', b.indexOf(10) + 1)))) used.add(fileOf(p).slice(2)); } }
  for (const n of readdirSync(join(out, 'p'))) if (!used.has(n)) rmSync(join(out, 'p', n));
}
/** Gizli anahtar: açık seçenek, ortam değişkeni (yol ya da PEM), ev dizini. İçeriği hiçbir iletiye yazılmaz. */
export function secret(path) {
  const env = process.env.GUNCELLE_GIZLI || ''; if (!path && env.includes('PRIVATE KEY')) return env.replaceAll('\\n', '\n'); const file = resolve(path || env || join(homedir(), '.junior-freeride/guncelleme-gizli.pem'));
  if (file.startsWith(ROOT + '/')) throw new Error('Gizli anahtar deponun içinde durmaz: taşı ve yenisini üret.'); if (!existsSync(file)) throw new Error(`Gizli anahtar yok: ${file}\nÜretmek için: node tools/guncelle/anahtar.mjs`); return readFileSync(file, 'utf8');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), VALUED = ['--cikti', '--kanal', '--anahtar', '--kabuk', '--insa'], opt = n => { const i = a.indexOf('--' + n); return i < 0 ? null : a[i + 1]; }, from = resolve(a.find((x, i) => !x.startsWith('--') && !VALUED.includes(a[i - 1])) || WWW), out = resolve(opt('cikti') || join(ROOT, '.preview/guncelle'));
  try {
    const files = readApp(from), missing = LEVELS.filter(l => !files[`dunya-${l}.bin`]); if (missing.length && !a.includes('--dunyasiz')) throw new Error(`Hazır dünya eksik ya da eski (${missing.join(', ')}): önce npm run app`); if (!files['oyun.js'].includes(`"${VERSION}"`)) throw new Error(`Klasördeki oyun ${VERSION} sürümü değil: önce npm run app`);
    const channel = opt('kanal') || 'deneme', r = publish({ files, out, channel, pem: secret(opt('anahtar')), version: VERSION, shell: +(opt('kabuk') || KABUK), build: +(opt('insa') || buildNow()), moved: a.includes('--sunucu-degisti'), dry: a.includes('--kuru') }), names = new Map(r.entries.flatMap(e => e.parts.map(p => [p.hash, e.name]))), by = new Map(); for (const p of r.fresh) by.set(names.get(p.hash), (by.get(names.get(p.hash)) || 0) + p.load);
    console.log(`Stepdown ${VERSION}, yapım ${r.list.build}, kanal ${channel}, en az kabuk ${r.list.shell}\nsunucular: ${r.list.servers.join(' ') || 'yok (birlikte sürüş kapalı derlenmiş)'}\nbütün oyun ${MB(r.total)}; ${r.first ? 'bu klasörde ilk yayın, telefon paketindekiyle karşılaştırıp yalnız farkı indirir' : 'bir önceki yayından gelen telefon ' + MB(r.bytes) + ' indirir'}`);
    if (!r.first) for (const [name, n] of [...by].sort((x, y) => y[1] - x[1]).slice(0, 12)) console.log('  ' + name.padEnd(28), MB(n)); console.log(a.includes('--kuru') ? 'Kuru deneme: hiçbir şey yazılmadı.' : `${out}\nBu klasörün içindekiler APK'daki GUNCELLE adresine olduğu gibi konur: önce p/, en son ${channel}/surum.txt.`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
