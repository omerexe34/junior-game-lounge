/** Oda sayfası (ui/online.js) her hâlinde: çıkış hep durur, sarı iş tektir, dolu oda nedenini söyler, büyük oda yalnız sahibine çıkar. Sayfa sahte belgede kurulur; görünüşü dev/ui-tour.mjs --v dolu,yuz,odaayar. */
import assert from 'node:assert/strict'; import test from 'node:test';
import { createBus } from '../src/core/events.js';

class Node {
  constructor(tag) { this.tag = tag; this.kids = []; this.on = {}; this.hidden = false; this.style = { setProperty() {} }; const c = this.cl = new Set(); this.classList = { add: x => c.add(x), remove: x => c.delete(x), toggle: (x, o) => { if (o ?? !c.has(x)) c.add(x); else c.delete(x); }, contains: x => c.has(x) }; }
  set className(s) { for (const x of s.split(' ')) this.cl.add(x); } set innerHTML(s) { this.content = { firstChild: new Node('svg') }; } setAttribute() {} addEventListener(k, f) { this.on[k] = f; } blur() {} focus() {}
  take(a) { if (a instanceof Node) a.up = this; return a; } append(...k) { this.kids.push(...k.map(q => this.take(q))); } prepend(a) { this.kids.unshift(this.take(a)); } replaceChildren(...k) { this.kids = []; this.append(...k); } remove() { this.up.kids = this.up.kids.filter(q => q !== this); }
  insertBefore(a, b) { this.kids = this.kids.filter(q => q !== a); this.kids.splice(b ? this.kids.indexOf(b) : this.kids.length, 0, this.take(a)); } get children() { return this.kids; } get firstChild() { return this.kids[0] || null; } contains(x) { return this.all(q => q === x).length > 0; }
  all(f) { return [...(f(this) ? [this] : []), ...this.kids.flatMap(k => (k instanceof Node ? k.all(f) : []))]; } querySelector(q) { return this.all(n => n.cl.has(q.slice(1)))[0]; }
  set textContent(s) { this.kids = [s]; } get textContent() { return this.hidden ? '' : this.kids.map(k => (k instanceof Node ? k.textContent : String(k))).join(' ').replace(/ +/g, ' ').trim(); }
}
let drawn = 0; Object.assign(globalThis, { document: { createElement: t => new Node(t), createTextNode: s => s }, innerWidth: 640, IntersectionObserver: class { observe(e) { e.seen(false); } unobserve() {} } });
const { h } = await import('../src/ui/dom.js'), { createOnline } = await import('../src/ui/online.js');

function page({ size = 5, count = 5, knock = false, owner = 0, busy = false, phase = 'in', room = true, pass = size } = {}) {
  const bus = createBus(), opened = [], riders = new Map(Array.from({ length: count - 1 }, (_, i) => [i + 1, { id: 'r' + i, name: 'R' + i, s: i + 1, wear: {}, track: { n: 1 } }])), btn = (sel, label, fn, props = {}) => h('button.' + sel, { ...props, onclick: fn }, ...[].concat(label));
  const net = { phase, server: { state: 'on', name: 'x', riders: 3, sells: [], find() {} }, room: room ? { code: 'KVRTP', seat: 0, owner, size, knock, open: false } : null, riders, count, account: { me: { name: 'Me' }, pass: { size: pass }, mutes: () => false }, sky: room ? { hour: 19, hold: true, rain: 'dry', mine: owner === 0 } : null, others: () => [...riders.values()].map(r => ({ r, d: 9 })), enter: o => opened.push(['enter', o.t]), leave() {} };
  const ctx = { bus, net, btn, act: () => { drawn++; return Promise.resolve(null); }, open: (...a) => opened.push(a), ride() {}, back() {}, toast() {}, store: { data: { loadout: { bike: 'keci' } } }, together: { busy, next: { name: 'Blackroot DH' }, race: { phase: 'run' }, item: { name: 'Pine Flow' }, mine: () => null }, voice: { row: h('div') }, page: (n, title, body, extra) => h('section.' + n, null, h('header.ust', null, extra), body) };
  const O = createOnline(ctx); O.open(); O.close(); const shown = n => { for (let q = n; q; q = q.up) if (q.hidden) return false; return true; }, B = O.el.all(n => n.tag === 'button' && !n.cl.has('surucu')).filter(shown);
  return { O, opened, words: B.map(b => b.textContent), main: B.filter(b => b.cl.has('ok')).map(b => b.textContent), plate: O.el.querySelector('.odaplaka').textContent, says: O.el.all(n => n.cl.has('durumu')).filter(shown).map(n => n.textContent).join(), tap: s => B.find(b => b.textContent.includes(s)).on.click() };
}
test('odanın her hâlinde "Odadan çık" durur, sarı iş tektir', () => {
  for (const o of [{ count: 1 }, { count: 3 }, { knock: true }, { owner: 2 }, { size: 100, count: 100 }, { size: 30, count: 30, pass: 100 }, { count: 3, busy: true }, { count: 3, phase: 'back' }, { count: 12 }]) { const p = page(o); assert.ok(p.words.includes('Leave the room'), JSON.stringify(o)); assert.equal(p.main.length, 1, JSON.stringify([o, p.main])); assert.ok(p.words.length <= 7, p.words.join()); }
});
test('dolu oda: nedeni yazar, çağırma kalkar, büyük oda yalnız sahibine ve daha büyüğü varsa çıkar', () => {
  const own = page({ knock: true }), guest = page({ owner: 2 }), top = page({ size: 100, count: 100 }), over = page({ count: 12 }); assert.match(own.plate, /5 of 5 riders/); assert.equal(own.says, 'The room is full, someone could not get in.'); assert.ok(own.words.includes('Bigger room') && !own.words.includes('Invite a friend')); own.tap('Bigger room'); assert.deepEqual(own.opened, [['roomsize']]);
  assert.equal(guest.says, 'The room is full.'); assert.ok(!guest.words.includes('Bigger room') && !guest.words.includes('Room settings')); assert.ok(!top.words.includes('Bigger room')); assert.match(top.plate, /100 of 100 riders/); assert.equal(over.says, 'No one new can come in now.'); assert.match(over.plate, /12 riders here/);
});
test('kalabalık odada yarış 16 kişiliktir, düğmesinde yazar; küçük odada yazmaz', () => { assert.deepEqual(page({ size: 100, count: 100 }).main, ['Start race It takes the 16 nearest riders']); assert.deepEqual(page({ count: 3 }).main, ['Start race']); });
test('yüz kişinin resmi görünmeden çizilmez; yeni oda önce boyunu sorar', () => {
  drawn = 0; page({ size: 100, count: 100 }); const n = drawn; assert.ok(n < 10, String(n)); const p = page({ room: false, count: 1 }); p.tap('New room for friends'); assert.deepEqual(p.opened, [['roomsize']]); p.O.open('yeni'); p.O.close(); assert.deepEqual(p.opened.at(-1), ['enter', 'create']);
});
