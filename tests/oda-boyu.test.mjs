/** Oda boyu sayfası (ui/odayeri.js): ne alındığı ödemeden önce yazar, kasa kapalıyken satılmaz, her sonuç oyuncuya söylenir. Sayfa küçük bir sahte belgede kurulur; görünüşü dev/ui-tour.mjs --v odayeri,odaal,gecis,dolu. */
import assert from 'node:assert/strict'; import test from 'node:test';
import { createBus } from '../src/core/events.js'; import { ROOMS } from '../src/data/market.js'; import { createAccount } from '../src/net/account.js'; import { BESIDE, SEATS } from '../src/net/codec.js';

class Node {
  constructor(tag) { this.tag = tag; this.kids = []; this.at = {}; this.on = {}; this.style = {}; this.hidden = false; }
  append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; } setAttribute(k, v) { this.at[k] = String(v); } addEventListener(k, f) { this.on[k] = f; }
  get textContent() { return this.hidden ? '' : this.kids.map(k => (k instanceof Node ? k.textContent : String(k))).join(' '); } set textContent(s) { this.kids = [s]; }
  all(f) { return [...(f(this) ? [this] : []), ...this.kids.flatMap(k => (k instanceof Node ? k.all(f) : []))]; }
}
globalThis.document = { createElement: t => new Node(t), createTextNode: s => s };
const { h } = await import('../src/ui/dom.js'), { createRoomSize } = await import('../src/ui/odayeri.js');

const DAY = 86400, NOW = 1e9, FREE = { free: 5, size: 5, until: 0, list: [], now: NOW }, TERMS = '30 days. It does not renew by itself. Only you pay, your friends join for free.';
function page({ pass = FREE, till = null, room = null, count = 1, guest = true, sells = ['google'] } = {}) {
  const bus = createBus(), said = [], opened = [], ctx = { bus, sfx() {}, buzz() {}, toast: o => said.push([o.text, o.sub].filter(Boolean).join('. ')), open: (...a) => opened.push(a), till: till && { brand: 'google', ...till }, net: { account: { pass, me: { guest } }, room, count, server: { state: 'on', sells } }, btn: (sel, label, fn, props = {}) => h('button.' + sel, { ...props, onclick: fn }, ...[].concat(label)), page: (name, title, body, extra) => h('section', null, extra, body) };
  const S = createRoomSize(ctx); S.open(); const buttons = () => S.el.all(n => n.tag === 'button'), find = s => buttons().find(b => b.textContent.includes(s));
  return { ctx, bus, S, said, opened, find, text: () => S.el.textContent, tap: s => find(s).on.click(), chosen: () => buttons().find(b => b.at['aria-pressed'] === 'true')?.textContent };
}
const soon = () => new Promise(r => setTimeout(r, 5));

test('beş kişilik oda bedava ve seçili gelir; dört boy ve fiyatları görünür', () => {
  const p = page(); assert.match(p.chosen(), /5 riders.*Free/); for (const r of ROOMS) assert.ok(p.find(`${r.seats} riders`).textContent.includes(`30 days $${r.usd}`), p.find(`${r.seats} riders`).textContent); assert.ok(!p.text().includes('renew'));
  p.tap('Open the room'); assert.deepEqual(p.opened, [['online', 'yeni']]);
});
test('satış kapalıyken satın al düğmesi yoktur, nedeni yazar', () => { const p = page(); p.tap('12 riders'); assert.ok(p.text().includes(TERMS)); assert.ok(p.text().includes('Not on sale yet')); assert.ok(!p.find('Buy')); });
test('ne alındığı ödemeden önce yazar; mağazanın söylediği fiyat görünür, alınca oda büyür', async () => {
  const bought = [], till = { open: true, prices: { room_l: '€2.29' }, buy: async id => { bought.push(id); p.ctx.net.account.pass = { free: 5, size: 30, until: NOW + 30 * DAY, list: [{ size: 30, until: NOW + 30 * DAY }], now: NOW }; return { pass: {} }; } }, p = page({ till });
  p.tap('30 riders'); assert.ok(p.text().includes(TERMS)); p.tap('Buy for €2.29'); p.tap('One moment'); await soon(); assert.deepEqual(bought, ['room_l'], 'iki kez basan bir kez öder'); assert.deepEqual(p.said, ['Thank you. Your rooms hold 30 riders now']); assert.match(p.chosen(), /30 riders 30 days left Yours/); assert.ok(p.find('Open the room'));
});
test('her sonuç söylenir: vazgeçti, bekliyor, sonra gelecek, satılamıyor, tutmadı', async () => {
  for (const [r, words, line] of [[{}, [], ''], [{ wait: true }, ['Waiting for the payment. Your room grows when it is paid'], ''], [{ later: true }, ['You have paid. The bigger room comes when the server answers'], ''], [{ closed: 'shop' }, [], 'Not on sale yet'], [{ closed: 'net' }, [], 'No connection to the server'], [{ no: true }, [], 'The purchase did not go through'], [null, [], 'The purchase did not go through']]) {
    const p = page({ till: { open: true, prices: {}, buy: async () => r || Promise.reject(new Error('mağaza')) } }); p.tap('12 riders'); p.tap('Buy for'); await soon(); assert.deepEqual(p.said, words, JSON.stringify(r)); if (line) assert.ok(p.text().includes(line), line); assert.ok(p.find('Buy for'), 'yeniden denenebilir');
  }
});
test('geçişi olan kalan gününü, arkasında bekleyeni ve yeni alımın ne yapacağını okur', () => {
  const pass = { free: 5, size: 30, until: NOW + 22.4 * DAY, list: [{ size: 30, until: NOW + 22.4 * DAY }, { size: 12, until: NOW + 31.4 * DAY }], now: NOW }, p = page({ pass, till: { open: true, prices: {} } }), t = p.text(); assert.ok(t.includes('23 days left') && t.includes('Then 12 riders for 9 days') && t.includes('After that 5 riders again'), t);
  p.tap('30 more days $1.99'); assert.ok(p.text().includes('30 days are added')); p.tap('100 riders'); assert.ok(p.text().includes('your days for 30 riders wait behind it')); p.tap('12 riders 30 days $0.99'); assert.ok(p.text().includes('It starts when your bigger room runs out.'));
});
test('dolu odasından gelen sahibe bir sonraki boy seçili durur; başkasının odasındaki kendi odasını açabilir', () => {
  const till = { open: true, prices: {} }, own = page({ till, count: 5, room: { open: false, owner: 0, seat: 0, size: 5 } }); assert.match(own.chosen(), /12 riders/); assert.ok(own.text().includes('5 of 5 riders are in your room.')); own.tap('5 riders'); assert.ok(!own.find('Open the room'));
  const guest = page({ till, count: 5, room: { open: false, owner: 1, seat: 0, size: 5 } }); assert.ok(guest.find('Open the room'));
});
test('arkadan gelen geçiş söylenir', () => { const p = page(); p.S.el.hidden = true; p.ctx.net.account.pass = { ...FREE, size: 12, until: NOW + DAY, list: [{ size: 12, until: NOW + DAY }] }; p.bus.emit('shop', { pass: {} }); assert.deepEqual(p.said, ['Thank you. Your rooms hold 12 riders now']); });

test('sunucu geçiş satmıyorsa satın al düğmesi hiç çıkmaz; ulaşılamayan sunucuda düğme durur, nedeni basınca yazar', () => {
  const till = { open: true, prices: {} }; for (const sells of [[], ['apple'], undefined]) { const p = page({ till, sells: sells || null }); p.tap('100 riders'); assert.ok(!p.find('Buy') && p.text().includes('Not on sale yet'), String(sells)); assert.ok(!p.text().includes('Open an account')); }
  const p = page({ till, sells: [] }); p.ctx.net.server.state = 'down'; p.tap('12 riders'); assert.ok(p.find('Buy for')); p.ctx.net.server.state = 'on'; p.bus.emit('net', { what: 'server' }); assert.ok(!p.find('Buy for'), 'sunucu bulununca sayfa kendini düzeltir');
});
test('on altıdan büyük odada yarışın ve çizilen kişinin sınırı ödemeden önce yazar', () => {
  const p = page({ till: { open: true, prices: {} } }), limit = `A race takes ${SEATS} riders. You see the ${BESIDE} nearest`; p.tap('12 riders'); assert.ok(!p.text().includes('A race takes')); for (const n of [30, 100]) { p.tap(n + ' riders'); assert.ok(p.text().includes(limit), p.text()); }
});
test('misafire hesap açması önerilir, zorlanmaz; hesabı olana ve bedava odada kalana hiçbir şey yazmaz', () => {
  const till = { open: true, prices: {} }, p = page({ till }); assert.ok(!p.text().includes('Open an account')); p.tap('12 riders'); assert.ok(p.text().includes('Open an account and your pass comes with you to another phone.') && p.find('Buy for')); p.tap('Create account'); assert.deepEqual(p.opened, [['account']]);
  const m = page({ till, guest: false }); m.tap('12 riders'); assert.ok(!m.text().includes('Open an account')); const has = page({ till, pass: { ...FREE, size: 12, until: NOW + 9 * DAY, list: [{ size: 12, until: NOW + 9 * DAY }] } }); assert.ok(has.text().includes('Open an account'), 'geçişi olan misafire de');
});
test('yeni alınan geçiş 30 gün görünür: telefonun saati sunucudan birkaç dakika şaşsa da', () => {
  for (const lag of [-200, -140, -2, 0, 2, 60, 140, 149, 200, 4000]) { const real = Date.now, data = { net: { at: 'x', token: 't', id: 'a' } }, A = createAccount({ store: { data, save: () => true, touch() {} }, bus: { emit() {} }, server: () => 'wss://x' }), at = Math.floor(real() / 1000); Date.now = () => real() - lag * 1000; try { A.passed({ now: at, free: 5, size: 12, until: at + 30 * DAY, list: [{ size: 12, until: at + 30 * DAY }] }); assert.ok(page({ pass: A.pass }).text().includes('30 days left'), `saat ${lag} sn geri`); } finally { Date.now = real; } }
});
test('kalabalık odada yarış düğmesi kaç kişilik olduğunu söyler; dışarıda kalan nedenini duyar, içeridekine ve küçük odaya bir şey çıkmaz', async () => {
  const { createRaceButton } = await import('../src/ui/yarissec.js'), { createRaceSign } = await import('../src/ui/davet.js'), btn = (sel, label, fn, props = {}) => h('button.' + sel, { ...props, onclick: fn }, ...[].concat(label)), said = [], bus = createBus(); let me = null;
  const net = { room: { open: false, seat: 40 }, count: 100, riders: new Map(), race: null, clock: { now: () => 0 }, send() {} }, ctx = { btn, bus, net, sfx() {}, buzz() {}, toast: o => said.push([o.text, o.sub].filter(Boolean).join('. ')), together: { next: { id: 'x', name: 'Blackroot DH' }, item: { id: 'x', name: 'Blackroot DH' }, mine: () => me } }, B = createRaceButton(ctx);
  B.draw(); assert.equal(B.btn.textContent, 'Start race Blackroot DH, the 16 nearest'); net.count = 12; B.draw(); assert.equal(B.btn.textContent, 'Start race Blackroot DH'); const K = createRaceButton(ctx, {}, true); K.draw(); assert.equal(K.btn.textContent.trim(), 'Start race'); net.count = 30; K.draw(); assert.equal(K.btn.textContent, 'Start race It takes the 16 nearest riders');
  Node.prototype.classList = { add() {}, remove() {}, toggle() {} }; createRaceSign(ctx); const race = (n, at) => ({ id: 'x', phase: 'count', at, by: 0, riders: Array.from({ length: n }, (_, s) => ({ s, name: 'R' + s })) }), go = (r, was = null) => { net.race = r; bus.emit('net', { what: 'race', race: r, was }); };
  go(race(16, 1)); assert.deepEqual(said, ['Race on: Blackroot DH. It takes the 16 nearest riders']); go(race(16, 1), race(16, 1)); go(race(5, 2)); assert.equal(said.length, 1); me = { s: 3, out: true }; go(race(16, 3)); assert.equal(said.length, 1, 'yarıştakine yazılmaz');
});
