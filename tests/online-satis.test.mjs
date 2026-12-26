/** Satın almanın sunucu yanı, sahte Google'a karşı: SUNUCU=bulut ile aynı sınamalar Cloudflare'in motorunda da koşar. Gerçek Google Play'e hiç sorulmadı. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import { createVerify, generateKeyPairSync } from 'node:crypto';
import { createBus } from '../src/core/events.js'; import { START_MONEY, createStore } from '../src/game/store.js'; import { PRODUCTS, createTill, receiptOf } from '../src/game/till.js'; import { createAccount } from '../src/net/account.js'; import { KNOWN, readKey } from '../server/src/purchases.js'; import { online, PASS, start } from './online-yardim.mjs';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), KEY = JSON.stringify({ type: 'service_account', client_email: 'satis@ornek.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }), DAY = 86400;

/** Google'ın iki kapısı: geçiş (oauth2) ve satın alma (productsv2). sold: makbuz -> ürün ve durum. */
async function google() {
  const it = { sold: new Map(), entries: 0, asks: 0, mode: '', pass: 'gecis-1' };
  const server = createServer((q, r) => { let b = ''; q.on('data', d => { b += d; }).on('end', () => {
    const say = (status, o) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(typeof o === 'string' ? o : JSON.stringify(o)); }, url = decodeURIComponent(q.url);
    if (url === '/token') {
      it.entries++; const f = new URLSearchParams(b), [h, c, s] = f.get('assertion').split('.'), claim = JSON.parse(Buffer.from(c, 'base64url')); it.claim = claim; it.head = JSON.parse(Buffer.from(h, 'base64url'));
      const fine = f.get('grant_type') === 'urn:ietf:params:oauth:grant-type:jwt-bearer' && createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, Buffer.from(s, 'base64url')); return fine && it.mode !== 'locked' ? say(200, { access_token: it.pass, expires_in: 3600, token_type: 'Bearer' }) : say(400, { error: 'invalid_grant' });
    }
    it.asks++; const m = /^\/androidpublisher\/v3\/applications\/com\.juniorfreeride\.game\/purchases\/productsv2\/tokens\/(.+)$/.exec(url); if (!m) return say(404, 'yok'); if (q.headers.authorization !== 'Bearer ' + it.pass) return say(401, { error: { code: 401, message: 'Invalid Credentials' } });
    if (it.mode === 'down') return say(503, '<html>'); if (it.mode === 'forbidden') return say(403, { error: { code: 403, message: 'The current user has insufficient permissions' } }); if (it.mode === 'noapp') return say(404, { error: { code: 404, message: 'No application was found for the given package name.' } });
    const p = it.sold.get(m[1]); return p ? say(200, { kind: 'androidpublisher#productPurchaseV2', orderId: 'GPA.1', productLineItem: [{ productId: p.id, productOfferDetails: { quantity: 1, consumptionState: 'CONSUMPTION_STATE_CONSUMED' } }], purchaseStateContext: { purchaseState: p.state } }) : say(404, { error: { code: 404, message: 'The purchase token was not found.', errors: [{ reason: 'purchaseTokenNotFound' }] } });
  }); }); await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`; let n = 0;
  it.play = { key: KEY, auth: base + '/token', api: base }; it.sell = (id, state = 'PURCHASED') => { const token = `${id}.AO-J1${++n}_makbuz`; it.sold.set(token, { id, state }); return token; }; it.stop = () => new Promise(ok => { server.closeAllConnections(); server.close(ok); }); return it;
}
const G = await google(); test.after(() => G.stop());
const shop = (name, run, o = {}) => online(name, async s => { Object.assign(G, { mode: '', asks: 0, entries: 0 }); const guest = async () => (await s.api('POST', '/api/guest')).token, buy = async (token, id, receipt) => { const r = await s.api('POST', '/api/purchase', { id, token: receipt }, token); return r.error || r.receipt; }, list = async token => (await s.api('GET', '/api/purchases', undefined, token)).list.map(r => r.id); await run({ s, guest, buy, list }); }, { play: G.play, ...o });

test('sunucunun ürünleri oyununkilerle aynıdır; bozuk anahtar kendini ele vermez', () => {
  assert.deepEqual([...KNOWN].sort(), [...PRODUCTS].sort()); assert.equal(readKey(KEY).mail, readKey(Buffer.from(KEY).toString('base64')).mail); for (const bad of ['', '{}', 'gizli-anahtar', '{"private_key":"gizli"}']) assert.throws(() => readKey(bad), e => !/gizli/.test(e.message));
});
shop('makbuz: Google onaylarsa hesaba yazılır, ikinci hesap kullanamaz, aynı hesap yeniden sorabilir', async ({ s, guest, buy, list }) => {
  const a = await guest(), b = await guest(), t = G.sell('coins_40k'); assert.equal(await buy(a, 'coins_40k', t), await receiptOf(t), 'sunucunun fişi oyununkidir'); assert.deepEqual([G.head, G.claim.iss, G.claim.scope, G.claim.aud, G.claim.exp - G.claim.iat], [{ alg: 'RS256', typ: 'JWT' }, 'satis@ornek.iam.gserviceaccount.com', 'https://www.googleapis.com/auth/androidpublisher', G.play.auth, 3600]);
  assert.equal(await buy(a, 'coins_40k', t), await receiptOf(t)); assert.equal(G.asks, 1, 'bilinen makbuz Google\'a yeniden sorulmaz'); assert.equal(await buy(b, 'coins_40k', t), 'used'); assert.equal(await buy(a, 'coins_750k', t), 'unpaid', 'aynı makbuz başka ürüne yazılmaz'); assert.deepEqual(await list(a), ['coins_40k']); assert.deepEqual(await list(b), []);
  const both = G.sell('coins_100k'), r = await Promise.all([buy(a, 'coins_100k', both), buy(b, 'coins_100k', both)]); assert.equal(r.filter(x => x === 'used').length, 1, 'aynı anda gelen iki istekten biri alır: ' + r); assert.equal(G.entries, 1, 'geçiş saklanır'); assert.equal((await s.api('POST', '/api/purchase', { id: 'coins_40k', token: t })).status, 401); assert.equal((await s.api('GET', '/api/purchases')).status, 401);
});
shop('ödenmemiş, iptal edilmiş, uydurma ve başka ürünün makbuzu yazılmaz', async ({ guest, buy, list }) => {
  const a = await guest(), wait = G.sell('coins_40k', 'PENDING'); assert.equal(await buy(a, 'coins_40k', wait), 'pending'); G.sold.get(wait).state = 'PURCHASED'; assert.equal(await buy(a, 'coins_40k', wait), await receiptOf(wait), 'ödenince geçer');
  assert.equal(await buy(a, 'coins_40k', G.sell('coins_40k', 'CANCELLED')), 'unpaid'); assert.equal(await buy(a, 'coins_40k', 'uydurma-makbuz-1'), 'unpaid'); assert.equal(await buy(a, 'coins_750k', G.sell('coins_40k')), 'unpaid', 'ucuz paketin makbuzuyla pahalısı alınmaz');
  for (const [id, t] of [['coins_9m', 'uydurma-makbuz-1'], ['coins_40k', ''], ['coins_40k', null], ['coins_40k', { a: 1 }], ['coins_40k', 'boşluklu makbuz'], ['coins_40k', 'x'.repeat(2001)], [null, 'uydurma-makbuz-1']]) assert.equal(await buy(a, id, t), 'bad'); assert.deepEqual(await list(a), ['coins_40k']);
});
test('Google yanıt vermezse oyuncu geçersiz sayılmaz: "shop", sonra yeniden sorulur; günlükte sır yoktur', async () => { const s = await start({ play: G.play }); try {
  const a = (await s.api('POST', '/api/guest')).token, t = G.sell('coins_40k'), ask = async () => { const r = await s.api('POST', '/api/purchase', { id: 'coins_40k', token: t }, a); return [r.status, r.error]; };
  for (const mode of ['locked', 'down', 'forbidden', 'noapp']) { G.mode = mode; assert.deepEqual(await ask(), [503, 'shop'], mode); } G.mode = ''; G.pass = 'gecis-2'; assert.deepEqual(await ask(), [200, undefined], 'eskiyen geçiş yenilenir'); G.pass = 'gecis-1';
  } finally { G.mode = ''; await s.stop(); } assert.equal(s.errors.length, 4, s.errors.join('\n')); assert.ok(s.errors.every(e => !/PRIVATE|gecis|makbuz/.test(e)), 'günlükte anahtar, geçiş, makbuz yoktur');
});
online('anahtarsız sunucu satış bilmez, geri kalanı çalışır', async s => { const a = (await s.api('POST', '/api/guest')).token, r = await s.api('POST', '/api/purchase', { id: 'coins_40k', token: 'uydurma-makbuz-1' }, a); assert.deepEqual([r.status, r.error], [503, 'shop']); assert.deepEqual((await s.api('GET', '/api/purchases', undefined, a)).list, []); });
shop('misafirin aldığı girdiği hesaba geçer; silinen hesabın makbuzu yeniden kullanılmaz', async ({ s, guest, buy, list }) => {
  const a = await guest(); await s.api('POST', '/api/register', { name: 'Alıcı', password: PASS }, a); await buy(a, 'coins_40k', G.sell('coins_40k')); const phone = await guest(), t = G.sell('coins_750k'); await buy(phone, 'coins_750k', t);
  const { token } = await s.api('POST', '/api/login', { name: 'Alıcı', password: PASS }, phone); assert.deepEqual((await list(token)).sort(), ['coins_40k', 'coins_750k']); await s.api('POST', '/api/delete', { password: PASS }, token); const b = await guest(); assert.equal(await buy(b, 'coins_750k', t), 'used'); assert.deepEqual(await list(b), []);
});
shop('başlangıç paketi Google hesabında durur: yeni telefondaki misafire geçer, parolalı hesaptan alınmaz', async ({ s, guest, buy, list }) => {
  const a = await guest(), b = await guest(), t = G.sell('starter'); await buy(a, 'starter', t); assert.equal(await buy(b, 'starter', t), await receiptOf(t)); assert.deepEqual([await list(a), await list(b)], [[], ['starter']]); await s.api('POST', '/api/register', { name: 'Sahibi', password: PASS }, b); assert.equal(await buy(a, 'starter', t), 'used');
  await s.api('POST', '/api/delete', { password: PASS }, b); assert.equal(await buy(a, 'starter', t), await receiptOf(t), 'hesabını silen kaybetmez'); assert.equal(await buy(a, 'coins_40k', t), 'unpaid'); G.sold.get(t).state = 'CANCELLED'; assert.equal(await buy(await guest(), 'starter', t), 'unpaid', 'iadesi alınan geçmez');
});
shop('uydurma makbuz yağdıran yavaşlatılır', async ({ guest, buy }) => { const a = await guest(); let r = ''; for (let i = 0; i < 25 && r !== 'slow'; i++) r = await buy(a, 'coins_40k', 'uydurma-makbuz-' + i); assert.equal(r, 'slow'); assert.ok(G.asks <= 21); });
shop('boş misafir süpürülür, alışverişi olan durur', async ({ s, guest, buy, list }) => {
  const a = await guest(), b = await guest(); await buy(a, 'coins_40k', G.sell('coins_40k')); await s.app.db.run('UPDATE user SET made = made - ?, seen = seen - ?', 20 * DAY, 20 * DAY); await s.app.accounts.sweep(); assert.deepEqual(await list(a), ['coins_40k']); assert.equal((await s.api('GET', '/api/purchases', undefined, b)).status, 401);
});
shop('oyunun kasası gerçek sunucuyla: Coin yeni telefona gelir, yalnız bir kez', async ({ s }) => {
  const phone = () => { const m = new Map(), bus = createBus(), store = createStore(bus, { storage: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }, autosave: 1e6 }), account = createAccount({ store, bus, server: () => `ws://127.0.0.1:${s.port}` }); return { store, account, bus, till: createTill({ native: { prices: () => ({}), buy: async id => ({ receipt: G.sell(id) }), shop: { owned: () => [], on() {}, refresh() {}, done() {} } }, store, bus, net: () => ({ address: 'x', account }) }) }; };
  const a = phone(); assert.deepEqual(await a.till.buy('coins_40k'), { coins: 80000 }); assert.equal(a.store.data.net?.owed, undefined); const r = await a.account.register('Gezgin', PASS); assert.ok(r.ok, JSON.stringify(r));
  const b = phone(); assert.ok((await b.account.login('Gezgin', PASS)).ok); await b.till.pull(); await b.till.pull(); assert.equal(b.store.data.money, START_MONEY + 80000);
});
