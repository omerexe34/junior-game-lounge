// Garajın "tam takım" düğmesi ve zil, küçük bir DOM taklidiyle: ekran gerçek kodla kurulur, düğmelere gerçekten basılır.
import test from 'node:test';
import assert from 'node:assert/strict';

class Text { constructor(s) { this.data = String(s); } get textContent() { return this.data; } }
class El {
  constructor(tag) { Object.assign(this, { tag, kids: [], at: {}, on: {}, hidden: false, className: '', dataset: {}, style: { setProperty() {} }, scrollTop: 0 }); const e = this; this.classList = { contains: c => e.className.split(' ').includes(c), add: c => { if (!this.classList.contains(c)) e.className += ' ' + c; }, remove: c => { e.className = e.className.split(' ').filter(x => x !== c).join(' '); }, toggle: (c, on = !this.classList.contains(c)) => (on ? this.classList.add(c) : this.classList.remove(c)) }; }
  append(...k) { this.kids.push(...k.map(x => (typeof x === 'object' ? x : new Text(x)))); } prepend(...k) { this.kids.unshift(...k); } replaceChildren(...k) { this.kids = []; this.append(...k); } remove() {}
  get children() { return this.kids.filter(k => k instanceof El); } get childElementCount() { return this.children.length; } get lastElementChild() { return this.children.at(-1); } get firstChild() { return this.kids[0]; } get content() { return { firstChild: new El('svg') }; } cloneNode() { return new El(this.tag); }
  get textContent() { return this.kids.map(k => k.textContent).join(' ').trim(); } set textContent(s) { this.kids = [new Text(s)]; }
  setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return this.at[k] ?? null; } removeAttribute(k) { delete this.at[k]; } addEventListener(k, f) { this.on[k] = f; } click() { this.on.click({ currentTarget: this }); } contains() { return false; } focus() {} scrollTo() {} scrollIntoView() {} getBoundingClientRect() { return { top: 0, bottom: 0, height: 1 }; }
  all() { return this.children.flatMap(c => [c, ...c.all()]); } querySelector(q) { const [, k, v] = q.match(/^\[(.+)=(.+)\]$/); return this.all().find(e => e.at[k] === v) || null; }
}
globalThis.document = { createElement: t => new El(t), createTextNode: s => new Text(s), documentElement: new El('html'), activeElement: null };
globalThis.Image ??= class { decode() { return Promise.resolve(); } };
const { createGarage } = await import('../src/ui/garaj.js'), { createStore } = await import('../src/game/store.js'), { createBus } = await import('../src/core/events.js'), { h } = await import('../src/ui/dom.js'), { ITEMS, byId } = await import('../src/data/catalog.js'), { thumb } = await import('../src/ui/thumbs.js'), { KITS } = await import('../src/data/takim.js');

function garage(money) {
  const bus = createBus(), store = createStore(bus, { storage: null }), acts = [], rung = [], seen = []; store.data.money = money; store.data.level = 50; bus.on('bell-try', e => rung.push(e.kind));
  const ctx = { store, bus, touch: true, has: () => true, buzz() {}, sfx: n => acts.push(n), open: n => acts.push('open ' + n), back() {}, ride() {}, act: (n, a) => { if (n === 'preview') seen.push(a); }, btn: (sel, label, fn, props = {}) => h('button.' + sel, { ...props, onclick: fn }, ...[].concat(label)) };
  const g = createGarage(ctx), press = w => { const b = g.el.all().find(e => e.tag === 'button' && (e.at['aria-label'] || e.textContent).includes(w)); assert.ok(b, 'düğme yok: ' + w); b.click(); }; return { g, store, press, acts, rung, seen, has: w => g.el.textContent.includes(w) };
}
test('tam takım: hepsi birden üstte denenir, tutar yazar, tek düğmeyle alınıp giyilir; "yalnız bu parça" geri döner', () => {
  const G = garage(9e4), kit = KITS.find(k => k[0] === 'je_at_limon'), sum = kit.reduce((n, id) => n + G.store.cost(id), 0); G.g.open('je_at_limon'); G.press('Full kit');
  for (const id of kit) assert.equal(G.seen.at(-1)[byId[id].slot], id); assert.ok(G.has(`Buy ${kit.length} items`) && G.has('0 of 6 are yours'));
  G.press('One item only'); assert.equal(G.seen.at(-1).jersey, 'je_at_limon'); assert.notEqual(G.seen.at(-1).pants, 'pt_at_limon'); G.press('Full kit');
  const had = G.store.data.money; G.press('Buy 6 items'); assert.equal(had - G.store.data.money, sum); for (const id of kit) assert.equal(G.store.data.loadout[byId[id].slot], id); assert.ok(G.has('Your whole kit') && !G.has('Buy '));
});
test('tam takım: para yetmezse eksiği yazar, hiçbir şey alınmaz', () => { const G = garage(20); G.store.data.money = 20; G.g.open('je_at_kor'); G.press('Full kit'); assert.ok(G.has('You need') && !G.has('Buy 6')); assert.ok(!G.store.owned('je_at_kor')); });
test('zil garajda seçilince kendi sesini duyurur', () => { const G = garage(500); G.g.open('ze_can'); const duck = ITEMS.find(i => i.model === 'ordek'); G.press(duck.name.split(' ').at(-1)); assert.deepEqual(G.rung, ['ordek']); });
test('resmi henüz çekilmemiş ürün: gözde adı ikinci kez yazmaz, kendi renginde levha durur', () => { const e = thumb('je_at_limon.x'); assert.equal(e.textContent, ''); assert.ok(e.className.includes('resimsiz') && e.kids[0].style.cssText.includes('linear-gradient(115deg,#')); });
test('sürerken: zil düğmesi yalnız zil takılıyken görünür, basınca çalar', async () => {
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true }); El.prototype.getContext = () => any;
  const { createHud } = await import('../src/ui/hud.js'), bus = createBus(), store = createStore(bus, { storage: null }), pressed = [];
  const ctx = { store, bus, touch: true, has: () => false, act() {}, buzz() {}, sfx() {}, open() {}, input: { press: a => pressed.push(a), touch: {} }, world: any, btn: (sel, label, fn, props = {}) => h('button.' + sel, { ...props, onclick: fn }, ...[].concat(label)) };
  const hud = createHud(ctx), bell = hud.el.all().find(e => e.at['aria-label'] === 'Bell'), tick = () => { const n = performance.now; const at = n.call(performance) + (tick.k = (tick.k || 0) + 5000); performance.now = () => at; try { hud.update({ mode: 'ride', speed: 20, grounded: true, pos: { x: 0, y: 0, z: 0 }, yaw: 0 }); } finally { performance.now = n; } };
  tick(); assert.equal(bell.hidden, true); store.data.owned.push('ze_ordek'); store.equip('ze_ordek'); tick(); assert.equal(bell.hidden, false); bell.click(); assert.deepEqual(pressed, ['bell']); store.equip('ze_yok'); tick(); assert.equal(bell.hidden, true);
});
