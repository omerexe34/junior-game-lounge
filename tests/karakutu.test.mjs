import test from 'node:test';
import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { createBlackBox, PART_NAMES } from '../src/core/karakutu.js';

/** Sahte telefon: saat elle ilerler, depo yazılanı tutar. */
async function rig(run, settings = {}) {
  const real = performance.now, wrote = []; let t = 1000; performance.now = () => t; const keep = globalThis.claude; globalThis.claude = { use: async n => (n === 'db' ? { doc: path => ({ set: async d => { wrote.push([path, d]); } }) } : null) };
  const add = globalThis.addEventListener; globalThis.addEventListener ||= () => {}; const bus = createBus(), player = { pos: { x: 3.4, y: 1, z: -7.6 }, speed: 6.24, steer: 0.5, brake: 0, mode: 'ride' }, scr = { now: '' };
  const box = createBlackBox({ store: { data: { settings } }, bus, player, renderer: { info: { render: { calls: 60, triangles: 131000 } } }, pacer: { state: { hz: 60, target: 60, step: 1, res: 0, detail: 2, dpr: 1 } }, quality: { level: 'low', px: 1 }, screen: () => scr.now, gpu: 'Mali' });
  let last = t; const frame = (gap, work = 2, part = 7) => { last = t = Math.max(t, last + gap); box.begin(t); t += work; box.lap(part); box.end(gap); };
  try { await run({ box, bus, frame, scr, wrote, wait: ms => { t += ms; } }); } finally { performance.now = real; globalThis.claude = keep; globalThis.addEventListener = add; }
}
const settle = () => new Promise(r => setImmediate(r));

test('kara kutu: kareler dilimlenir, takılmanın nedeni bir önceki karenin en uzun bölümüdür', () => rig(async ({ box, frame, bus }) => {
  await box.open(); for (let i = 0; i < 200; i++) frame(16.7); frame(120); frame(16.7, 90, 3); frame(140); bus.emit('crash', { reason: 'Duvara çarptın' }); for (let i = 0; i < 120; i++) frame(16.7);
  const d = JSON.parse(box.text()); assert.equal(d.takil.length, 2); assert.match(d.takil[0], /js2 cizim2/); assert.match(d.takil[1], /140ms js90 canli90/, 'suç önceki karenin canlılar bölümünde');
  assert.ok(d.dilim.length >= 1); assert.equal(d.dilim[0].split(' ').length, d.alan.split(' ').length, 'her sütunun adı var'); assert.ok(PART_NAMES.every(n => d.alan.includes(n))); assert.ok(d.olay.some(o => o.includes('crash Duvara çarptın'))); assert.ok(d.iz.startsWith('3,-8,62'));
}));
test('kara kutu: ekran açılınca depoya yazar, aynı anda tek yazma gider', () => rig(async ({ box, frame, scr, wrote, wait }) => {
  await box.open(); for (let i = 0; i < 900; i++) frame(16.7); scr.now = 'pause'; frame(16.7); await settle(); assert.equal(wrote.length, 1); assert.match(wrote[0][0], /^olcum\/\d{8}-\d{6}-\w+$/);
  scr.now = ''; frame(16.7); scr.now = 'pause'; frame(16.7); await settle(); assert.equal(wrote.length, 1, 'on saniye dolmadan yeniden yazılmaz'); wait(11000); scr.now = ''; for (let i = 0; i < 5; i++) frame(16.7); scr.now = 'map'; frame(16.7); await settle(); assert.equal(wrote.length, 2); assert.equal(wrote[0][0], wrote[1][0], 'aynı oturum, aynı belge');
}));
test('kara kutu: ayarlardan kapatılınca hiçbir şey yazılmaz', () => rig(async ({ box, frame, scr, wrote }) => {
  await box.open(); for (let i = 0; i < 900; i++) frame(16.7); scr.now = 'pause'; frame(16.7); await settle(); assert.equal(wrote.length, 0); assert.equal(JSON.parse(box.text()).dilim.length, 0);
}, { olcum: false }));
