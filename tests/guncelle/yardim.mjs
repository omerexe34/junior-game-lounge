// Uzaktan güncelleme sınamalarının ortak parçaları: JVM'de çalışan telefon (Telefon.java, kabuğun kendi sınıfları) ve kendi sertifikasıyla bir https durağan sunucu.
import { execFileSync, spawn, spawnSync } from 'node:child_process'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { createServer } from 'node:https'; import { dirname, join } from 'node:path'; import { createInterface } from 'node:readline'; import { fileURLToPath } from 'node:url';
import { listText, split } from '../../tools/guncelle/liste.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), JAVA = join(HERE, '../../android/app/src/main/java/com/juniorfreeride/game');
export const hasJava = spawnSync('javac', ['-version']).status === 0;
const env = { ...process.env }; delete env.JAVA_TOOL_OPTIONS; delete env._JAVA_OPTIONS; const quiet = { env, stdio: 'pipe' };

/** Sınıfları derler, sunucunun sertifikasını üretir. */
export function prepare(dir) {
  const classes = join(dir, 'sinif'), p12 = join(dir, 'sunucu.p12'); mkdirSync(classes, { recursive: true });
  execFileSync('javac', ['--release', '8', '-nowarn', '-Xlint:none', '-encoding', 'UTF-8', '-d', classes, ...['UpdateList', 'UpdateStore', 'UpdateFetcher'].map(n => join(JAVA, n + '.java')), join(HERE, 'Telefon.java')], quiet);
  execFileSync('keytool', ['-genkeypair', '-keystore', p12, '-storetype', 'PKCS12', '-storepass', 'deneme', '-alias', 'a', '-keyalg', 'EC', '-groupname', 'secp256r1', '-dname', 'CN=localhost', '-ext', 'SAN=dns:localhost', '-validity', '30'], quiet); return { classes, p12 };
}
/** Durağan sunucu. log: istekler [yol, Range]; tweak(yol, baytlar) → değişmiş baytlar, null (404) ya da { to } (yönlendirme); cut: bu kadar bayttan sonra hat kopar; ranges: false ise kaldığı yerden vermez. */
export async function host(p12, root) {
  const s = { log: [], bytes: 0, tweak: null, cut: 0, ranges: true }, server = createServer({ pfx: readFileSync(p12), passphrase: 'deneme' }, (q, a) => {
    s.log.push([q.url, q.headers.range || '']); let b; try { b = readFileSync(join(root, q.url)); } catch { b = null; } if (s.tweak) b = s.tweak(q.url, b); if (b?.to) { a.writeHead(302, { Location: b.to }); return a.end(); } if (!b) { a.writeHead(404); return a.end(); }
    const from = s.ranges && +/^bytes=(\d+)-$/.exec(q.headers.range || '')?.[1] || 0, body = b.subarray(from); a.writeHead(from ? 206 : 200, { 'Content-Length': body.length, ...(from ? { 'Content-Range': `bytes ${from}-${b.length - 1}/${b.length}` } : {}) });
    if (s.cut && body.length > s.cut) { const n = s.cut; s.cut = 0; a.write(body.subarray(0, n), () => setTimeout(() => a.destroy(), 60)); s.bytes += n; } else { s.bytes += body.length; a.end(body); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); return Object.assign(s, { url: `https://localhost:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } });
}
/** Uygulama paketinin içi: www/ ve guncelle.txt. */
export function pack(dir, files, o) {
  for (const [name, b] of Object.entries(files)) { const to = join(dir, 'www', name); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, b); } writeFileSync(join(dir, 'guncelle.txt'), listText({ channel: 'deneme', shell: 1, version: '1.0.0', ...o, entries: split(files) })); return dir;
}
/** Telefon: phone('bak', 'kotali') → yanıt satırı. */
export function phone({ classes, p12 }) {
  const java = spawn('java', ['-cp', classes, '-Djavax.net.ssl.trustStore=' + p12, '-Djavax.net.ssl.trustStorePassword=deneme', '-Djavax.net.ssl.trustStoreType=PKCS12', 'com.juniorfreeride.game.Telefon'], { env, stdio: ['pipe', 'pipe', 'inherit'] }), wait = []; createInterface(java.stdout).on('line', l => wait.shift()?.(l));
  return Object.assign((...words) => new Promise(ok => { wait.push(ok); java.stdin.write(words.join(' ') + '\n'); }), { close: () => java.stdin.end() });
}
