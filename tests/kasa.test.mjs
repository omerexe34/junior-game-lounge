/** Kasa: mağazada ödenen Coin ne kaybolur ne iki kez verilir. Kabuk sahtedir (Shop.java'nın sözleşmesi), sunucu gerçek değildir (gerçeği tests/online-satis.test.mjs). */
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { createBus } from '../src/core/events.js'; import { STARTER } from '../src/data/market.js'; import { START_MONEY, createStore } from '../src/game/store.js'; import { PRODUCTS, createTill, receiptOf } from '../src/game/till.js';
const mem = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }, tick = async () => { for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, 1)); await crypto.subtle.digest('SHA-256', new Uint8Array(1)); } }, until = async f => { for (let i = 0; i < 1000 && !f(); i++) await tick(); }, P60 = START_MONEY + 800; // ilk paket iki kattır
// tick özet de bekler: kasa makbuzun özetini ayrı iş parçacığında alır, yoğun bilgisayarda birkaç milisaniye yetmez.
let nth = 0; const E = f => async () => { try { await f(); } finally { delete globalThis.JFNative; delete globalThis.JFHost; delete globalThis.document; } };

/** Google Play'in yerine: ödenen alım tüketilene dek durur, uygulama ölse de. */
function play() {
  const it = { owned: new Map(), next: 'ok', n: 0, finished: [], buys: [], deaf: false }; let ended = null;
  const list = () => [...it.owned.values()]; it.news = () => globalThis.JFHost?.shop(); it.pay = (id, paid = true) => { const token = 'makbuz-' + id + '-' + ++it.n; it.owned.set(token, { id, token, paid, done: false }); return token; };
  it.shell = () => ({
    shop: () => true, shopOpen: ids => { it.asked = ids; setTimeout(it.news); }, save() {}, load: () => '', saved: () => '0',
    shopRead() { const e = ended; ended = null; return JSON.stringify({ prices: { coins_s: '₺29,99' }, owned: list(), ...(e && { ended: e }) }); },
    shopBuy(id, who) { it.buys.push([id, who]); let how = it.next, token = ''; if (how === 'ok' && list().some(p => p.id === id)) how = 'owned'; if (how === 'ok' || how === 'wait') token = it.pay(id, how === 'ok'); ended = { id, how, token }; setTimeout(it.news); },
    shopDone(token, keep) { it.finished.push([token, keep]); if (it.deaf) return; if (keep) it.owned.get(token).done = true; else it.owned.delete(token); },
  }); return it;
}
/** Oyunun açılışı: köprü yüklenirken kabuğu bir kez arar, her açılış için ayrı yüklenir. */
async function launch(shop, storage, net = null, o = {}) {
  globalThis.JFNative = shop.shell(); globalThis.document = { documentElement: { style: {} }, querySelector: () => null }; globalThis.localStorage ??= undefined; const { createNative } = await import('../src/core/native.js?kasa' + ++nth), bus = createBus(), got = [], store = createStore(bus, { storage, autosave: 1e6, ...o });
  bus.on('shop', e => { if (e.coins) got.push(e.coins); }); const native = createNative(), till = createTill({ native, store, bus, net: () => net }); return { native, store, till, got, bus };
}
/** Sunucu: made(id, token) yanıtı verir. */
const server = (reply = () => ({ ok: true })) => { const s = { address: 'wss://x', asked: [], list: [], account: { me: { id: 'BEN', token: 't', guest: false, out: false }, guest: async () => ({ ok: true }), expire() {}, async purchase(id, token) { s.asked.push(token); const r = await reply(id, token); if (r.ok && !s.list.some(q => q.token === token)) s.list.push({ id, token, receipt: await receiptOf(token) }); return r; }, purchases: async () => ({ ok: true, list: s.list }) } }; return s; };

test('satın alma: Coin gelir, mağazaya bir kez söylenir, sonraki açılışta yeniden gelmez; fiyat mağazanınkidir', E(async () => {
  const g = play(), disk = mem(), net = server(), a = await launch(g, disk, net); a.till.start(); await tick(); assert.equal(g.asked, PRODUCTS.join()); assert.deepEqual(a.till.prices, { coins_s: '₺29,99' });
  assert.deepEqual(await a.till.buy('coins_s'), { coins: 800 }); assert.equal(a.store.data.money, P60); assert.deepEqual(g.buys, [['coins_s', 'BEN']]); assert.equal(g.owned.size, 0); assert.deepEqual(g.finished.map(f => f[1]), [false]); assert.equal(net.asked.length, 1); assert.deepEqual(a.got, [], 'düğmenin yanıtı ayrıca bildirilmez');
  const b = await launch(g, disk, net); b.till.start(); await tick(); await tick(); assert.equal(b.store.data.money, P60); assert.deepEqual(b.got, []); assert.deepEqual(await b.till.buy('coins_s'), { coins: 400 }, 'ikinci alım tek kattır');
}));
test('ödeme ile Coin arasında uygulama ölürse sonraki açılışta gelir', E(async () => {
  const g = play(), disk = mem(); g.pay('coins_m'); const a = await launch(g, disk); a.till.start(); await tick(); await tick(); assert.equal(a.store.data.money, START_MONEY + 2000); assert.deepEqual(a.got, [2000]); assert.equal(g.owned.size, 0);
}));
test('Coin verildikten sonra, mağazaya söylenmeden ölürse iki kez verilmez, yalnız söylenir', E(async () => {
  const g = play(), disk = mem(); g.deaf = true; const a = await launch(g, disk); await a.till.buy('coins_s'); assert.equal(g.owned.size, 1); g.deaf = false; const b = await launch(g, disk); b.till.start(); await tick(); await tick(); assert.equal(b.store.data.money, P60); assert.equal(g.owned.size, 0); assert.deepEqual(b.got, []);
}));
test('telefon kaydı yazamadıysa mağazaya söylenmez: satın alma durur', E(async () => {
  const g = play(), full = { getItem: () => null, setItem() { throw new Error('dolu'); }, removeItem() {} }, a = await launch(g, full); assert.deepEqual(await a.till.buy('coins_s'), { coins: 800 }); assert.equal(g.finished.length, 0); assert.equal(g.owned.size, 1);
}));
test('aynı alım pencereden, listeden ve öne gelişten birlikte gelir: bir kez verilir', E(async () => {
  let go; const slow = new Promise(r => { go = r; }), g = play(), net = server(async () => { await slow; return { ok: true }; }), a = await launch(g, mem(), net), w = a.till.buy('coins_s'); await tick(); a.till.resume(); g.news(); a.till.pull(); await tick(); go(); assert.deepEqual(await w, { coins: 800 }); await tick(); await tick(); assert.equal(a.store.data.money, P60); assert.deepEqual(a.got, []); assert.equal(net.asked.length, 1);
}));
test('vazgeçmek sessizdir, açılamayan mağaza hata verir, sonraki deneme çalışır', E(async () => {
  const g = play(), a = await launch(g, mem()); g.next = 'cancel'; assert.deepEqual(await a.till.buy('coins_s'), {}); g.next = 'fail'; await assert.rejects(a.till.buy('coins_s')); g.next = 'ok'; assert.equal((await a.till.buy('coins_s')).coins, 800); const two = a.till.buy('coins_xl'); await assert.rejects(a.till.buy('coins_xl'), /busy/); await two;
}));
test('sonra ödenecek alım: ödenince gelir, önce hiçbir şey verilmez ve bitirilmez', E(async () => {
  const g = play(), a = await launch(g, mem()); g.next = 'wait'; assert.deepEqual(await a.till.buy('coins_s'), { wait: true }); await tick(); assert.equal(a.store.data.money, START_MONEY); assert.equal(g.finished.length, 0); for (const p of g.owned.values()) p.paid = true; a.till.resume(); await tick(); await tick(); assert.equal(a.store.data.money, P60); assert.deepEqual(a.got, [800]);
}));
test('sunucu geçersiz ya da kullanılmış derse Coin verilmez, mağazaya da söylenmez', E(async () => {
  for (const error of ['used', 'unpaid']) { const g = play(), a = await launch(g, mem(), server(() => ({ ok: false, error }))); assert.deepEqual(await a.till.buy('coins_s'), { no: true }); assert.equal(a.store.data.money, START_MONEY); assert.equal(g.finished.length, 0); }
}));
test('sunucu susarsa ödeyen beklemez; makbuz kaydı silinse de durur, sunucu dönünce hesaba yazılır', E(async () => {
  let up = false; const g = play(), disk = mem(), net = server(() => (up ? { ok: true } : { ok: false, error: 'net' })), a = await launch(g, disk, net); assert.equal((await a.till.buy('coins_s')).coins, 800); assert.equal(g.owned.size, 0); a.store.reset(); await tick(); assert.equal(a.store.data.net.owed.length, 1); assert.equal(a.store.data.money, START_MONEY);
  up = true; const b = await launch(g, disk, net); b.till.start(); await tick(); await tick(); assert.equal(b.store.data.net.owed, undefined); assert.equal(net.list.length, 1); assert.equal(b.store.data.money, P60, 'parası ödenmiş Coin silinen kayda geri gelir'); await b.till.pull(); assert.equal(b.store.data.money, P60);
}));
test('yeni telefon: hesaptaki alımlar gelir; bulut kaydında zaten varsa iki kez gelmez', E(async () => {
  const net = server(), a = await launch(play(), mem(), net); await a.till.buy('coins_s'); const b = await launch(play(), mem(), net); b.bus.emit('net', { what: 'sign' }); await tick(); assert.equal(b.store.data.money, P60); b.store.adopt(a.store.data); await tick(); await tick(); assert.equal(b.store.data.money, P60);
}));
test('başlangıç paketi: hesapta kalır (ikinci kez satılmaz), yeni telefonda sunucusuz da geri gelir', E(async () => {
  const g = play(), a = await launch(g, mem()); assert.equal((await a.till.buy('starter')).coins, STARTER.coins); assert.deepEqual(g.finished.map(f => f[1]), [true]); assert.ok(STARTER.items.every(a.store.owned)); assert.equal(a.store.starter(), false); assert.deepEqual(await a.till.buy('starter'), {}); assert.equal(a.store.data.money, START_MONEY + STARTER.coins);
  const b = await launch(g, mem()); b.till.start(); await until(() => b.store.owned(STARTER.items[0])); assert.ok(b.store.owned(STARTER.items[0])); assert.equal(b.store.data.money, START_MONEY + STARTER.coins); assert.equal(g.finished.length, 1, 'söylenmiş alım yeniden söylenmez');
}));
test('satışı olmayan kabukta ve tarayıcıda kasa kapalıdır', E(async () => {
  const g = play(); g.shell = (s => () => ({ ...s(), shop: () => false }))(g.shell); const a = await launch(g, mem()); assert.equal(a.till.open, false); assert.equal(a.native.buy, undefined); a.till.start(); a.till.resume(); await a.till.pull(); assert.deepEqual(a.till.prices, {});
}));
test('fiş sunucununkiyle aynı hesaptır', async () => { for (const s of ['a', 'oghcp.AO-J1Oy_çş', 'x'.repeat(900)]) assert.equal(await receiptOf(s), createHash('sha256').update(s).digest('base64url')); });

/* Oda geçişi: onu sunucu verir. Sunucu yazmadan mağazaya "verildi" denmez, Coin gelmez, ilk paketin iki katı harcanmaz. */
const hall = (reply = () => ({ ok: true }), sells = ['google']) => { const s = server(reply), { purchases } = s.account; s.account.pass = { size: 5 }; s.account.purchases = async () => ({ ...(await purchases()), pass: s.account.pass, sells }); const buy = s.account.purchase; s.account.purchase = async (id, token) => { const r = await buy(id, token); if (r.ok && id === 'room_m') s.account.pass = { size: 12 }; return r; }; return s; };
/** Kasa Android'deki gibi: mağazası Google. */
const google = async f => { const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 14)' }, configurable: true }); try { await f(); } finally { was ? Object.defineProperty(globalThis, 'navigator', was) : delete globalThis.navigator; } };
test('oda geçişi: sunucu yazınca işler ve bitirilir; Coin vermez, ilk paketin iki katı durur, sonraki açılışta yeniden gelmez', E(() => google(async () => {
  const g = play(), disk = mem(), net = hall(), a = await launch(g, disk, net); assert.deepEqual(await a.till.buy('room_m'), { pass: { size: 12 } }); assert.equal(a.store.data.money, START_MONEY); assert.deepEqual(g.finished.map(f => f[1]), [false]); assert.equal(a.store.data.market.bought, 0); assert.equal((await a.till.buy('coins_s')).coins, 800);
  const b = await launch(g, disk, net); b.till.start(); await tick(); await tick(); await b.till.pull(); assert.equal(b.store.data.money, P60); assert.deepEqual(b.got, []); assert.equal(net.asked.length, 2);
})));
test('oda geçişi: sunucu yoksa, susuyorsa ya da mağazayı doğrulayamıyorsa ödeme penceresi açılmaz', E(() => google(async () => {
  for (const [net, why] of [[null, 'closed'], [hall(undefined, []), 'shop'], [hall(undefined, ['apple']), 'shop'], [server(), 'shop']]) { const g = play(), a = await launch(g, mem(), net); assert.deepEqual(await a.till.buy('room_m'), { closed: why }); assert.equal(g.buys.length, 0); }
  const g = play(), mute = hall(); mute.account.purchases = async () => ({ ok: false, error: 'net' }); assert.deepEqual(await (await launch(g, mem(), mute)).till.buy('room_m'), { closed: 'net' }); const out = hall(); out.account.me.out = true; assert.deepEqual(await (await launch(g, mem(), out)).till.buy('room_m'), { closed: 'auth' }); assert.equal(g.buys.length, 0);
})));
test('oda geçişi: ödendikten sonra sunucu susarsa alım mağazada bekler, sunucu dönünce geçiş gelir ve haber verilir', E(() => google(async () => {
  let why = 'net'; const g = play(), disk = mem(), net = hall(() => (why ? { ok: false, error: why } : { ok: true })), a = await launch(g, disk, net), said = []; for (why of ['net', 'shop', 'bad', 'test']) { g.owned.clear(); assert.deepEqual(await a.till.buy('room_m'), { later: true }, why); assert.equal(g.owned.size, 1, 'mağazada durur'); } assert.equal(g.finished.length, 0); assert.equal(a.store.data.net?.owed, undefined);
  const b = await launch(g, disk, net); b.bus.on('shop', e => { if (e.pass) said.push(e.pass.size); }); b.till.start(); await tick(); await tick(); assert.deepEqual(said, []); why = ''; b.bus.emit('net', { what: 'server' }); await tick(); await tick(); assert.deepEqual(said, [12]); assert.equal(g.owned.size, 0); assert.equal(b.store.data.money, START_MONEY);
})));
