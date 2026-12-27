/**
 * DOĞRULANACAK TEK DEĞER: Apple Root CA - G3 sertifikasının SHA-256 parmak izi (64 onaltılık harf, iki nokta konabilir).
 * Yalnız Apple'ın kendi sayfasından alınır: https://www.apple.com/certificateauthority/ → "Apple Root CA - G3 Root" indirilir, sonra
 *   openssl x509 -inform der -in AppleRootCA-G3.cer -noout -fingerprint -sha256
 * O sayfa bu dosyanın yazıldığı ortama kapalıydı; ezberden yazılmadı. BOŞKEN APPLE SATIŞI DOĞRULANMAZ: sunucu 'shop' der, oyun makbuzu saklar ve sonra yeniden sorar.
 */
export const APPLE_ROOT = '';

const BUNDLE = 'com.juniorfreeride.game', DAY = 864e5, text = new TextEncoder(), hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const bytes = (s, url = false) => Uint8Array.from(atob(url ? s.replace(/-/g, '+').replace(/_/g, '/') : s), c => c.charCodeAt(0)), json = s => JSON.parse(new TextDecoder().decode(bytes(s, true)));
const CURVES = { '2a8648ce3d030107': ['P-256', 32], '2b81040022': ['P-384', 48] }, HASHES = { '2a8648ce3d040302': 'SHA-256', '2a8648ce3d040303': 'SHA-384' };
// Apple'ın kendi doğrulayıcısının baktığı iki işaret: mağazanın imza sertifikası ve onu veren ara makam
const LEAF = '2a864886f76364060b01', MIDDLE = '2a864886f76364060201';

/** DER: bir ögenin yeri. all: başlığıyla bayt dizisi, body: içi. Taşan uzunlukta atar. */
function item(b, at = 0) {
  let n = b[at + 1], from = at + 2; if (n > 127) { let k = n & 127; if (!k || k > 3) throw new Error('der'); for (n = 0; k--;) n = n * 256 + b[from++]; } const end = from + n; if (!(end <= b.length)) throw new Error('der'); return { tag: b[at], all: b.subarray(at, end), body: b.subarray(from, end), end };
}
/** Bütün dizi tek bir SEQUENCE olmalı. */
const whole = b => { const i = item(b); if (i.tag !== 0x30 || i.end !== b.length) throw new Error('der'); return i.body; };
function items(b) { const out = []; for (let at = 0; at < b.length;) { const i = item(b, at); out.push(i); at = i.end; } return out; }
/** 17: iki haneli yıl, 18: dört haneli. */
function date({ tag, body }) { const s = String.fromCharCode(...body), y = tag === 0x17 ? (+s.slice(0, 2) < 50 ? '20' : '19') : '', m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/.exec(y + s); if (!m) throw new Error('der'); return Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]); }
/** Sertifikanın bakılan yerleri. */
export function readCert(der) {
  const [tbs, alg, sig] = items(whole(der)), p = items(tbs.body); if (tbs.tag !== 0x30 || alg.tag !== 0x30 || sig.tag !== 3 || sig.body[0]) throw new Error('der'); if (p[0].tag === 0xa0) p.shift(); const [, inner, issuer, time, subject, spki, ...rest] = p; if (hex(inner.all) !== hex(alg.all)) throw new Error('der'); const [from, to] = items(time.body).map(date), ext = new Map();
  const more = rest.find(x => x.tag === 0xa3); if (more) for (const e of items(item(more.body).body)) { const l = items(e.body); ext.set(hex(l[0].body), l.at(-1).body); } const ca = ext.get('551d13'), flag = ca && items(item(ca).body)[0];
  return { tbs: tbs.all, hash: HASHES[hex(items(alg.body)[0].body)], sig: sig.body.subarray(1), issuer: hex(issuer.all), subject: hex(subject.all), from, to, spki: spki.all, curve: CURVES[hex(items(items(spki.body)[0].body)[1].body)], ext, ca: flag?.tag === 1 && flag.body[0] > 0 };
}
const key = c => { if (!c.curve) throw new Error('eğri'); return crypto.subtle.importKey('spki', c.spki, { name: 'ECDSA', namedCurve: c.curve[0] }, false, ['verify']); };
/** Sertifikadaki imza iki DER sayısıdır, WebCrypto eşit boyda yan yana ister. */
function flat(der, size) { const out = new Uint8Array(size * 2); items(whole(der)).forEach(({ tag, body }, i) => { if (tag !== 2) throw new Error('imza'); let n = body; while (n.length > size && !n[0]) n = n.subarray(1); if (n.length > size || i > 1) throw new Error('imza'); out.set(n, size * (i + 1) - n.length); }); return out; }
export async function issued(child, by) { return !!child.hash && child.issuer === by.subject && crypto.subtle.verify({ name: 'ECDSA', hash: child.hash }, await key(by), flat(child.sig, by.curve[1]), child.tbs); }

/**
 * App Store'un imzaladığı alışveriş (StoreKit 2 jwsRepresentation). Ağa çıkmaz: imza zinciri Apple'ın kök sertifikasına kadar burada yürünür. Adımlar Apple'ın kendi kitaplığının (app-store-server-library) çevrimdışı yoluyla aynıdır;
 * iptal edilmiş sertifika (OCSP) sorulmaz. root: sınamaların kendi kökü. test: deneme alışverişi (Sandbox: TestFlight, Apple'ın incelemesi) de hesaba yazılsın mı.
 * ask(id, token) -> { state: 'paid' | 'unpaid' | 'test', deal: alışveriş numarası, back: parası geri verilmiş alışverişin numarası, why }. why yalnız günlük içindir.
 */
export function createAppStore({ root = APPLE_ROOT, test = false, now = Date.now } = {}) {
  const pin = root.replace(/[:\s]/g, '').toLowerCase(); if (!/^[0-9a-f]{64}$/.test(pin)) return null;
  async function open(token) {
    const [h, p, s, extra] = token.split('.'), head = json(h); if (extra !== undefined || head.alg !== 'ES256' || head.x5c?.length !== 3) throw new Error('biçim');
    const ders = head.x5c.map(c => bytes(c)), [leaf, middle, top] = ders.map(readCert); if (hex(new Uint8Array(await crypto.subtle.digest('SHA-256', ders[2]))) !== pin) throw new Error('kök Apple\'ın değil');
    if (!middle.ca || !top.ca || !leaf.ext.has(LEAF) || !middle.ext.has(MIDDLE) || !await issued(top, top) || !await issued(middle, top) || !await issued(leaf, middle)) throw new Error('zincir');
    if (leaf.curve?.[0] !== 'P-256' || !await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await key(leaf), bytes(s, true), text.encode(h + '.' + p))) throw new Error('imza');
    // İmzalandığı gün geçerli olmaları yeter: oyuncu makbuzu aylar sonra yollayabilir
    const deal = json(p), at = deal.signedDate; if (!Number.isFinite(at) || at > now() + DAY || [leaf, middle, top].some(c => at < c.from - 6e4 || at > c.to + 6e4)) throw new Error('tarih'); return deal;
  }
  return {
    async ask(id, token) {
      let d = null; try { d = await open(token); } catch (e) { return { state: 'unpaid', why: e.message }; } const no = why => ({ state: 'unpaid', why });
      if (d.bundleId !== BUNDLE) return no('başka uygulama'); if (d.productId !== id) return no('başka ürün'); if (typeof d.transactionId !== 'string' || !/^\d{1,40}$/.test(d.transactionId)) return no('numara'); if (d.revocationDate) return { ...no('iade'), back: d.transactionId };
      return d.environment === 'Production' || (test && d.environment === 'Sandbox') ? { state: 'paid', deal: d.transactionId } : d.environment === 'Sandbox' ? { state: 'test' } : no('ortam');
    },
  };
}
