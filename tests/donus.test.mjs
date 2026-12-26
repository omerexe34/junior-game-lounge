// Ekran kartı bağlamı kopunca sürüşe dönüş (ui/donus.js) ve süren görevin yeni sayfada kaldığı yerden açılması (missions keep/load).
import test from 'node:test';
import assert from 'node:assert/strict';

/** Yeterince DOM: olay dinleyen, içine yazı alan nesneler. */
class Node { constructor(tag = '') { this.tag = tag; this.kids = []; this.on = {}; this.attr = {}; } addEventListener(t, f) { (this.on[t] ||= []).push(f); } fire(t) { for (const f of this.on[t] || []) f({ preventDefault() {} }); } append(...k) { this.kids.push(...k); } setAttribute(k, v) { this.attr[k] = v; }
  get text() { return this.kids.map(k => (typeof k === 'string' ? k : k?.text ?? '')).join(' '); } find(tag) { for (const k of this.kids) { const q = k?.tag === tag ? k : k?.find?.(tag); if (q) return q; } return null; } }
globalThis.document = { createElement: t => new Node(t) };
const { createReturn, carrier } = await import('../src/ui/donus.js');

/** Sekme: sayfa yenilense de yaşayan depo; page() yeni bir sayfa açar. */
function tab({ app = false, closed = false } = {}) {
  const store = new Map(), api = { getItem: k => store.get(k) ?? null, setItem(k, v) { if (closed) throw new Error('kapalı'); store.set(k, v); }, removeItem: k => store.delete(k) }, T = { t: 1e6, store, name: '' };
  T.page = (state = () => null) => {
    const win = Object.assign(new Node(), { name: T.name, sessionStorage: app ? null : api, localStorage: app ? api : null, JFNative: app ? {} : undefined }), doc = Object.assign(new Node(), { hidden: false, body: new Node('body'), querySelector: () => doc.body.find('button'), createElement: t => new Node(t) }), canvas = new Node('canvas'), p = { win, doc, canvas, loads: 0, lost: 0 };
    p.r = createReturn({ canvas, state, onLost: () => p.lost++, box: carrier(win), reload: () => { p.loads++; T.name = win.name; win.fire('pagehide'); }, win, doc, now: () => T.t }); p.hide = v => { doc.hidden = v; doc.fire('visibilitychange'); }; T.name = win.name; return p;
  }; return T;
}
const RIDE = { at: [1, 2, 3, 0.5, 7], task: { id: 'yaris' } };

for (const kind of [{}, { app: true }, { closed: true }]) test('bağlam kopunca yer yazılır, sayfa yenilenir, yeni sayfa aynı yeri bulur ' + JSON.stringify(kind), t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const T = tab(kind), a = T.page(() => RIDE); assert.equal(a.r.back, null); a.canvas.fire('webglcontextlost'); assert.equal(a.lost, 1); assert.match(a.doc.body.text, /where you left off/); assert.equal(a.loads, 0); t.mock.timers.tick(1600); assert.equal(a.loads, 1);
  const b = T.page(); assert.deepEqual(b.r.back.at, RIDE.at); assert.equal(b.r.back.task.id, 'yaris'); assert.equal(T.page().r.back, null, 'yer bir kez kullanılır');
});
test('arka planda kopan bağlam, oyuncu dönünce yenilenir; arkada ölen sayfa da yerini bulur', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const T = tab({ app: true }), a = T.page(() => RIDE); a.hide(true); a.canvas.fire('webglcontextlost'); t.mock.timers.tick(5000); assert.equal(a.loads, 0, 'arkadayken yenilenmez'); a.hide(false); t.mock.timers.tick(1600); assert.equal(a.loads, 1); T.page();
  const c = T.page(() => RIDE); c.hide(true); T.t += 60e3; assert.deepEqual(T.page().r.back.at, RIDE.at, 'sayfa arkadayken öldü'); const d = T.page(() => RIDE); d.hide(true); d.hide(false); assert.equal(T.page().r.back, null, 'öne gelen oyuncu bir şey yitirmedi'); const e = T.page(() => RIDE); e.hide(true); T.t += 31 * 60e3; assert.equal(T.page().r.back, null, 'yarım saatten eskisi geçersiz');
});
test('oyuncu sayfayı kendisi kapatırsa yer silinir; art arda kopunca yenileme düğmeye bırakılır', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const T = tab(), a = T.page(() => RIDE); a.win.fire('pagehide'); a.hide(true); assert.equal(T.page().r.back, null, 'Chrome önce pagehide, sonra visibilitychange gönderir');
  const k = T.page(() => RIDE); k.hide(true); k.win.fire('pagehide'); assert.deepEqual(T.page().r.back.at, RIDE.at, 'arkadayken kapatan Android\'dir'); T.page();
  let p = T.page(() => RIDE); for (let i = 0; i < 3; i++) { p.canvas.fire('webglcontextlost'); t.mock.timers.tick(1600); assert.equal(p.loads, 1, 'yenileme ' + i); T.t += 5000; p = T.page(); assert.deepEqual(p.r.back.at, RIDE.at, 'açılırken kopsa da yer korunur'); }
  p.canvas.fire('webglcontextlost'); t.mock.timers.tick(9000); assert.equal(p.loads, 0); p.doc.body.find('button').fire('click'); assert.equal(p.loads, 1);
});
