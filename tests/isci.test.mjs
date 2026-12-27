// Arka plan işçisi (core/worker.js): işler sırayla biter; işçi açılmaz, ölür ya da susarsa bekleyen bütün işler null döner ki çağıran kendisi yapsın.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openWorker } from '../src/core/worker.js';

/** Sahte işçi: reply(iş sırası, ileti, işçi) cevabı verir. */
function fake(reply, hello = true) {
  let n = 0; const seen = { closed: 0 };
  globalThis.Worker = class { constructor() { if (hello) setTimeout(() => this.onmessage?.({ data: 'hazir' })); } postMessage(m) { reply(++n, m, this); } terminate() { seen.closed++; } }; return seen;
}
const soon = (w, data) => setTimeout(() => w.onmessage?.({ data }));

test('işler verildikleri sırayla biter', async () => {
  fake((n, m, w) => soon(w, m.name + m.job)); const w = openWorker('kod');
  assert.deepEqual(await Promise.all([w.run('a', 1), w.run('b', 2), w.run('a', 3)]), ['a1', 'b2', 'a3']); w.close(); assert.equal(await w.run('a', 4), null);
});
test('işçi yarıda ölürse biten iş durur, bekleyenler null döner', async () => {
  const seen = fake((n, m, w) => (n === 1 ? soon(w, 'ilk') : setTimeout(() => w.onerror?.({}), 5))); const w = openWorker('kod');
  assert.deepEqual(await Promise.all([w.run('x', 1), w.run('x', 2), w.run('x', 3)]), ['ilk', null, null]); assert.equal(await w.run('x', 4), null); assert.equal(seen.closed, 1);
});
test('susan işçiyi bekçi kapatır', async () => {
  fake(() => {}, false); assert.equal(await openWorker('kod', { start: 20, max: 40 }).run('x', 1), null);
  fake(() => {}); assert.equal(await openWorker('kod', { start: 20, max: 40 }).run('x', 1), null);
});
test('işçi hiç açılamazsa hemen null döner', async () => {
  globalThis.Worker = class { constructor() { throw new Error('engelli'); } }; assert.equal(await openWorker('kod').run('x', 1), null);
  delete globalThis.Worker; assert.equal(await openWorker('kod').run('x', 1), null); assert.equal(await openWorker('').run('x', 1), null);
});
test('uygulamada işçi kendi dosyasından açılır: dosya gelene dek işler bekler, dosya yoksa null döner', async () => {
  const was = globalThis.fetch; let asked = 0; globalThis.fetch = async name => { asked++; await new Promise(r => setTimeout(r, 15)); return { ok: name !== 'veri/isci-yok.js', text: async () => 'kod' }; };
  try {
    fake((n, m, w) => soon(w, m.name + m.job)); const w = openWorker('veri/isci-dene.js'), z = openWorker('veri/isci-dene.js'); assert.deepEqual(await Promise.all([w.run('a', 1), w.run('b', 2), z.run('c', 3)]), ['a1', 'b2', 'c3']); assert.equal(asked, 1, 'aynı dosya bir kez okunur');
    const c = openWorker('veri/isci-kapanan.js'), late = c.run('a', 1); c.close(); assert.equal(await late, null); await new Promise(r => setTimeout(r, 30)); assert.equal(await c.run('a', 2), null, 'kapatılan işçi dosyası gelince açılmaz');
    assert.equal(await openWorker('veri/isci-yok.js').run('a', 1), null);
  } finally { globalThis.fetch = was; }
});
