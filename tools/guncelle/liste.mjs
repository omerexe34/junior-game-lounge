// Uzaktan güncellemenin dosya listesi: oyunun klasörünü (www/) parçalara böler, özetler, yazar, imzalar. Okuyan: android/.../UpdateList.java. Anlatım: docs/GUNCELLEME.md.
// Biçim düz yazıdır, satır satır:
//   imza BASE64            (yalnız yayında; ECDSA P-256, SHA-256, DER; bu satırdan sonraki bütün baytların imzası)
//   stepdown-guncelleme 1
//   kanal, surum, insa (yapım numarası: 1970'ten beri dakika), kabuk (en az kabuk), pakette ayrıca adres ve anahtar
//   dosya AD               ardından onun parçaları, sırayla:
//   parca ÖZET BOY İNEN z|b   (özet açılmış içeriğin SHA-256'sı; z: p/ÖZET.z gzip, b: p/ÖZET.b olduğu gibi)
import { createHash, createPrivateKey, createPublicKey, sign as signBytes, verify } from 'node:crypto';
import { gzipSync } from 'node:zlib';

export const HEAD = 'stepdown-guncelleme 1', NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/, CHANNEL = /^[a-z][a-z0-9-]{0,30}$/;
const sha = b => createHash('sha256').update(b).digest('hex');

/** Dosyanın kesileceği yerler. Derlemenin özeti hazır dünyanın ve sayfanın başında yazar ve her derlemede değişir: orası ayrı parçadır ki kalan megabaytlar yeniden inmesin. Hazır dünya kendi bölümlerinden kesilir. */
function cuts(name, b) {
  if (/^dunya-\w+\.bin$/.test(name) && b.toString('latin1', 0, 4) === 'JFD1') {
    const start = 8 + b.readUInt32LE(4), at = Object.values(JSON.parse(b.toString('utf8', 8, start)).parts).map(p => start + p[0]).filter(p => p < b.length); return [...new Set([start, ...at])].sort((x, y) => x - y);
  }
  if (name === 'index.html') { const at = b.indexOf('>', b.indexOf('name="kaynak"')) + 1; return b.includes('name="kaynak"') && at ? [at] : []; }
  return [];
}
/** files: { ad: baytlar } → [{ name, parts: [{ hash, size, load, gzip, body (inecek baytlar) }] }] */
export function split(files) {
  const seen = new Map(), piece = b => { const hash = sha(b); if (!seen.has(hash)) { const z = gzipSync(b, { level: 9 }), gzip = z.length < b.length * 0.97; seen.set(hash, { hash, size: b.length, load: gzip ? z.length : b.length, gzip, body: gzip ? z : b }); } return seen.get(hash); };
  return Object.keys(files).sort().map(name => { if (!NAME.test(name)) throw new Error('dosya adı olmaz: ' + name); const b = files[name], at = [0, ...cuts(name, b), b.length]; return { name, parts: at.slice(1).map((end, i) => piece(b.subarray(at[i], end))).filter((p, i, all) => p.size || all.length === 1) }; });
}
export function listText({ channel, version, build, shell, address = '', key = '', servers = [], entries }) {
  if (!CHANNEL.test(channel)) throw new Error('kanal adı küçük harf, rakam ve kısa çizgi olmalı: ' + channel); if (!/^[\w.-]+$/.test(version) || !(build > 0) || !Number.isSafeInteger(build) || !(shell > 0)) throw new Error('sürüm, yapım ya da kabuk numarası bozuk');
  return [HEAD, `kanal ${channel}`, `surum ${version}`, `insa ${build}`, `kabuk ${shell}`, address && `adres ${address}`, key && `anahtar ${key}`, ...servers.map(s => `sunucu ${s}`),
    ...entries.flatMap(e => [`dosya ${e.name}`, ...e.parts.map(p => `parca ${p.hash} ${p.size} ${p.load} ${p.gzip ? 'z' : 'b'}`)])].filter(Boolean).join('\n') + '\n';
}
export function readList(text) {
  const out = { servers: [], entries: [] }; if (!text.startsWith(HEAD + '\n')) throw new Error('liste biçimi yabancı');
  for (const line of text.split('\n').slice(1)) {
    const [k, ...w] = line.split(' ');
    if (k === 'dosya') out.entries.push({ name: w[0], parts: [] }); else if (k === 'parca') out.entries.at(-1).parts.push({ hash: w[0], size: +w[1], load: +w[2], gzip: w[3] === 'z' });
    else if (k === 'sunucu') out.servers.push(w[0]); else if (k === 'insa' || k === 'kabuk') out[{ insa: 'build', kabuk: 'shell' }[k]] = +w[0]; else if (k) out[{ kanal: 'channel', surum: 'version', adres: 'address', anahtar: 'key' }[k] || k] = w[0];
  }
  return out;
}
/** Listedeki bütün parçalar, tekrarsız. */
export const piecesOf = list => [...new Map(list.entries.flatMap(e => e.parts).map(p => [p.hash, p])).values()];
export const fileOf = p => `p/${p.hash}.${p.gzip ? 'z' : 'b'}`;

/** Yalnız P-256: kabuğun denetlediği tek tür. */
export function privateKey(pem) { const k = createPrivateKey(pem); if (k.asymmetricKeyType !== 'ec' || k.asymmetricKeyDetails.namedCurve !== 'prime256v1') throw new Error('anahtar ECDSA P-256 değil (node tools/guncelle/anahtar.mjs üretir)'); return k; }
/** Pakete giren biçim: X.509 (SPKI), base64, tek satır. PEM açık anahtardan da gizli anahtardan da çıkar. */
export function publicKey(pem) { const k = createPublicKey(pem); if (k.asymmetricKeyType !== 'ec' || k.asymmetricKeyDetails.namedCurve !== 'prime256v1') throw new Error('açık anahtar ECDSA P-256 değil'); return k.export({ type: 'spki', format: 'der' }).toString('base64'); }
export function signList(text, key) { const body = Buffer.from(text); return Buffer.concat([Buffer.from(`imza ${signBytes('sha256', body, key).toString('base64')}\n`), body]); }
/** İmzalı dosyayı denetleyip listeyi verir; tutmazsa hata. spki: base64 */
export function openList(file, spki) {
  const cut = file.indexOf(10), first = file.toString('utf8', 0, cut), body = file.subarray(cut + 1); if (!first.startsWith('imza ')) throw new Error('liste imzasız');
  if (!verify('sha256', body, createPublicKey({ key: Buffer.from(spki, 'base64'), type: 'spki', format: 'der' }), Buffer.from(first.slice(5), 'base64'))) throw new Error('imza bu anahtarın değil'); return readList(body.toString('utf8'));
}
/** Oyunun bağlanacağı sunucular (ONLINE) ve adres dosyası (POINTER): betiğin içinde yazan. Yayın, bunlar sessizce değişmesin diye denetler. */
export function serversOf(script) { return [...new Set([...script.toString('latin1').matchAll(/wss:\/\/[\w.-]+(?::\d+)?(?:\/[\w./-]*)?|https:\/\/[\w./-]+\/online\.json/g)].map(m => m[0]))].sort(); }
export const buildNow = () => Math.floor(Date.now() / 60000);
/** Adres hep https ve / ile biter; boş: kapalı. */
export function hostOf(text) { if (!text) return ''; const u = new URL(text); if (u.protocol !== 'https:' || u.username || u.search || u.hash) throw new Error('GUNCELLE https://… biçiminde düz bir adres olmalı: ' + text); return u.href.replace(/\/*$/, '/'); }
