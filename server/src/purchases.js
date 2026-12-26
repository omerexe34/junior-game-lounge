import { createAppStore } from './apple.js';
import { createLimiter } from './limits.js';
import { refuse } from './refusal.js';

const STARTER = 'starter';
/** Satılan ürünler. Oyunun listesinden (src/data/market.js) alınmaz: o dosya sözlüğü ve kataloğu da sunucuya taşırdı. Ayrılırlarsa tests/online-satis.test.mjs düşer. */
export const KNOWN = ['coins_40k', 'coins_100k', 'coins_300k', 'coins_750k', STARTER];
const APPLE_MAX = 16384; // Apple'ın imzaladığı yazı sertifikalarını da taşır, birkaç KB'tır
const PACKAGE = 'com.juniorfreeride.game', SCOPE = 'https://www.googleapis.com/auth/androidpublisher', text = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), json64 = o => b64(text.encode(JSON.stringify(o)));
/** Makbuzun fişi: sunucuda makbuzun kendisi değil bu durur. Oyun da aynısını hesaplar (src/game/till.js receiptOf). Apple'da makbuzun yazısından değil 'apple:' ile alışveriş numarasından: Apple aynı alışverişi her seferinde yeniden imzalar. */
export const receiptOf = async token => b64(await crypto.subtle.digest('SHA-256', text.encode(token)));

/** Hizmet hesabının anahtar dosyası (JSON), olduğu gibi ya da base64. Anlaşılmazsa atar; iletide anahtardan parça yoktur. */
export function readKey(raw) {
  let k = null; try { k = JSON.parse(raw.trim().startsWith('{') ? raw : new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/\s/g, '')), c => c.charCodeAt(0)))); } catch { /* aşağıda */ }
  if (typeof k?.client_email !== 'string' || !/BEGIN PRIVATE KEY/.test(k.private_key || '')) throw new Error('Satış anahtarı hizmet hesabının JSON dosyası değil'); return { mail: k.client_email, pem: k.private_key };
}

/**
 * Google Play'e sorar: bu makbuzla bu ürün gerçekten ödendi mi. key: hizmet hesabının anahtarı; yalnız ortamdan gelir (JF_PLAY_KEY, bulutta gizli değişken PLAY_KEY), depoya ve ekrana yazılmaz.
 * auth, api: sınamalar sahte Google'ın adresini verir. ask(id, token) -> 'paid' | 'pending' | 'unpaid'; Google'a sorulamadıysa atar.
 */
export function createPlayStore({ key, auth = 'https://oauth2.googleapis.com/token', api = 'https://androidpublisher.googleapis.com' }) {
  const { mail, pem } = readKey(key); let pass = null, asking = null; const get = (url, o) => fetch(url, { ...o, signal: AbortSignal.timeout(8000) });
  /** Bir saatlik geçiş: hizmet hesabı adına imzalanan istekle alınır, bitene dek saklanır. */
  async function enter() {
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0)), sign = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']), t = Math.floor(Date.now() / 1000);
    const claim = `${json64({ alg: 'RS256', typ: 'JWT' })}.${json64({ iss: mail, scope: SCOPE, aud: auth, iat: t, exp: t + 3600 })}`, jwt = `${claim}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', sign, text.encode(claim)))}`;
    const r = await get(auth, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) }), m = await r.json().catch(() => ({})); if (!r.ok || !m.access_token) throw new Error(`Google geçiş vermedi: ${r.status} ${m.error || ''}`);
    return pass = { text: m.access_token, end: Date.now() + ((+m.expires_in || 3600) - 120) * 1000 };
  }
  const entry = async () => (pass && pass.end > Date.now() ? pass : asking ||= enter().finally(() => { asking = null; }));
  async function ask(id, token, again = true) {
    const { text: bearer } = await entry(), r = await get(`${api}/androidpublisher/v3/applications/${PACKAGE}/purchases/productsv2/tokens/${encodeURIComponent(token)}`, { headers: { authorization: 'Bearer ' + bearer } });
    if (r.status === 401 && again) { pass = null; return ask(id, token, false); } const m = await r.json().catch(() => ({}));
    // Makbuzu tanımıyor. Uygulamayı tanımıyorsa kurulum eksiktir: ödeyen oyuncu geçersiz sayılmaz
    if ([400, 404, 410].includes(r.status) && !/application|package/i.test(JSON.stringify(m.error || ''))) return 'unpaid'; if (!r.ok) throw new Error(`Google Play yanıtı ${r.status} ${m.error?.message || ''}`.slice(0, 200));
    if (!m.productLineItem?.some(p => p.productId === id)) return 'unpaid'; return { PURCHASED: 'paid', PENDING: 'pending' }[m.purchaseStateContext?.purchaseState] || 'unpaid';
  }
  return { ask };
}

/**
 * Satın almalar: Google'ın doğruladığı makbuz oyuncunun hesabına yazılır, telefon değişince Coin oradan geri gelir. Bir makbuz tek hesabındır; hesap silinse de kullanılmış sayılır (receipt.user boş kalır).
 * Başlangıç paketi tüketilmez, Google hesabında durur: sahibi misafirken telefon değiştirdiyse ya da hesabını sildiyse yeni kimliğine geçer. Parolalı hesaptan alınmaz, o hesaba girmek yeter.
 * play: createPlayStore'un seçenekleri, apple: createAppStore'unkiler; anahtar (Apple'da kök sertifika) yoksa sunucu o mağazayı bilmez ('shop'), oyun makbuzu saklar ve sonra yeniden sorar.
 * Bir daha geçmeyecek makbuza hep 'unpaid' ya da 'used' denir, 'bad' değil: oyun ancak o zaman yollamayı bırakır.
 */
export function createPurchases({ db, play = null, apple = null, now = () => Math.floor(Date.now() / 1000), log = console }) {
  let store = null; if (play?.key) try { store = createPlayStore(play); } catch (e) { log.error('satış', e.message); } const asks = createLimiter(1 / 20, 20), appStore = apple && createAppStore(apple);
  const find = hash => db.get('SELECT receipt.*, user.pass FROM receipt LEFT JOIN user ON user.id = receipt.user WHERE hash = ?', hash);
  /** Google yanıtlarken hesap silinmiş, makbuz başka telefondan yazılmış olabilir: burada yeniden bakılır. */
  function write(user, id, hash) {
    db.tx(() => {
      if (!db.get('SELECT 1 FROM user WHERE id = ?', user.id)) refuse('auth', 401); const r = find(hash); if (r && r.user !== user.id && !loose(r, id)) refuse('used', 409);
      db.run('INSERT INTO receipt (hash, user, item, at) VALUES (?, ?, ?, ?) ON CONFLICT (hash) DO UPDATE SET user = excluded.user', hash, user.id, id, now());
    }); return { receipt: hash };
  }
  const loose = (r, id) => r.item === STARTER && id === STARTER && !r.pass, slowly = user => { const wait = asks.take(user.id); if (wait) refuse('slow', 429, { wait }); };
  async function addApple(user, id, token) {
    if (!KNOWN.includes(id) || typeof token !== 'string') refuse('bad'); if (!appStore) refuse('shop', 503); slowly(user); if (token.length > APPLE_MAX) refuse('unpaid', 409);
    const { state, deal, why } = await appStore.ask(id, token); if (why) log.warn?.('satış', 'Apple: ' + why); if (state !== 'paid') refuse(state, 409); const hash = await receiptOf('apple:' + deal), old = find(hash); if (old?.user === user.id && old.item === id) return { receipt: hash }; return write(user, id, hash);
  }
  async function add(user, id, token, from) {
    if (from === 'apple') return addApple(user, id, token); if (!KNOWN.includes(id) || typeof token !== 'string' || !/^[\x21-\x7e]{10,2000}$/.test(token)) refuse('bad'); const hash = await receiptOf(token), mine = { receipt: hash }, old = find(hash);
    if (old?.user === user.id) return old.item === id ? mine : refuse('unpaid', 409); if (old && !loose(old, id)) refuse('used', 409);
    if (!store) refuse('shop', 503); slowly(user);
    let state = ''; try { state = await store.ask(id, token); } catch (e) { log.error('satış', e.message); refuse('shop', 503); } if (state === 'pending') refuse('pending', 409); if (state !== 'paid') refuse('unpaid', 409);
    return write(user, id, hash);
  }
  return { add, /** Eskiden yeniye. */ list: user => ({ list: db.all('SELECT item AS id, hash AS receipt FROM receipt WHERE user = ? ORDER BY at, hash', user) }), sweep() { asks.sweep(); } };
}
