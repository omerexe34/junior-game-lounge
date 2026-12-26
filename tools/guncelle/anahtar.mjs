// Uzaktan güncellemenin anahtar çiftini üretir. Kullanım: node tools/guncelle/anahtar.mjs [klasör, varsayılan ~/.junior-freeride]
//   guncelleme-gizli.pem  yayını imzalar. Depoya, sohbete, sunucuya KONMAZ; yedeğini sakla: kaybolursa telefonlardaki uygulama bir daha uzaktan güncellenemez, yeni APK ister.
//   guncelleme-acik.pem   APK'ya girer (tools/android/build-apk.mjs), gizli değildir.
import { generateKeyPairSync } from 'node:crypto'; import { existsSync, mkdirSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os'; import { join, relative, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../..'), dir = resolve(process.argv[2] || join(homedir(), '.junior-freeride')), hidden = join(dir, 'guncelleme-gizli.pem'), open = join(dir, 'guncelleme-acik.pem');
const fail = text => { console.error(text); process.exit(1); };
if (!relative(ROOT, dir).startsWith('..')) fail('Anahtar deponun içine konmaz: ' + dir); if (existsSync(hidden)) fail('Anahtar zaten var, üstüne yazılmadı: ' + hidden);
const pair = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
mkdirSync(dir, { recursive: true }); writeFileSync(hidden, pair.privateKey, { mode: 0o600, flag: 'wx' }); writeFileSync(open, pair.publicKey); console.log(`gizli: ${hidden} (yalnız sende kalsın, yedekle)\naçık:  ${open}`);
