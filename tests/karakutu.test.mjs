import test from 'node:test';
import assert from 'node:assert/strict';
import { createBus } from '../src/core/events.js';
import { createBlackBox, PART_NAMES } from '../src/core/karakutu.js';
import { createFlow, tellFlow } from '../src/core/flow.js';
import { setLang } from '../src/i18n/index.js';

/** Sahte telefon: saat elle ilerler, depo yazılanı tutar. */
async function rig(run, settings = {}) {
  const real = performance.now, wrote = []; let t = 1000; performance.now = () => t; const keep = globalThis.claude; globalThis.claude = { use: async n => (n === 'db' ? { doc: path => ({ set: async d => { wrote.push([path, d]); } }) } : null) };
  const add = globalThis.addEventListener; globalThis.addEventListener ||= () => {}; const bus = createBus(), player = { pos: { x: 3.4, y: 1, z: -7.6 }, speed: 6.24, steer: 0.5, brake: 0, mode: 'ride' }, scr = { now: '' };
  const programs = [{ id: 1, name: 'Zemin' }], camera = { quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ears = {}, canvas = { addEventListener: (n, f) => { ears[n] = f; } }, steady = { now: true };
  const pacer = { target: 60, detail: 2, get state() { return { hz: 60, target: this.target, step: 1, mp: 0.8, detail: this.detail, k: 1.1, F: 1, B: 9, cpu: 8, load: 0.7, late: true, spare: false, why: 'ilk' }; } };
  const box = createBlackBox({ store: { data: { settings } }, bus, player, renderer: { info: { render: { calls: 60, triangles: 131000 }, programs } }, pacer, quality: { level: 'low', px: 1 }, screen: () => scr.now, gpu: 'Mali', camera, canvas, steady: () => steady.now });
  let last = t; const frame = (gap, work = 2, part = 7) => { last = t = Math.max(t, last + gap); box.begin(); t += work; box.lap(part); box.mark(); box.end(gap); };
  try { await run({ box, bus, frame, scr, wrote, wait: ms => { t += ms; }, programs, camera, canvas, ears, steady, pacer, player }); } finally { performance.now = real; globalThis.claude = keep; globalThis.addEventListener = add; }
}
const settle = () => new Promise(r => setImmediate(r));

test('kara kutu: kareler dilimlenir, takılmanın nedeni bir önceki karenin en uzun bölümüdür', () => rig(async ({ box, frame, bus }) => {
  await box.open(); for (let i = 0; i < 200; i++) frame(16.7); frame(120); frame(16.7, 90, 3); frame(140); bus.emit('crash', { reason: 'Duvara çarptın' }); for (let i = 0; i < 120; i++) frame(16.7);
  const d = JSON.parse(box.text()); assert.equal(d.takil.length, 2); assert.match(d.takil[0], /js2 cizim2/); assert.match(d.takil[1], /140ms js90 canli90/, 'suç önceki karenin canlılar bölümünde');
  assert.ok(d.dilim.length >= 1); assert.equal(d.dilim[0].split(' ').length, d.alan.split(' ').length, 'her sütunun adı var'); assert.ok(PART_NAMES.every(n => d.alan.includes(n))); assert.ok(d.olay.some(o => o.includes('crash Duvara çarptın'))); assert.ok(d.iz.startsWith('3,-8,62'));
}));
test('kara kutu: ekran açılınca depoya yazar, aynı anda tek yazma gider', () => rig(async ({ box, frame, scr, wrote, wait }) => {
  await box.open(); for (let i = 0; i < 900; i++) frame(16.7); scr.now = 'pause'; frame(16.7); await settle(); assert.equal(wrote.length, 1); assert.match(wrote[0][0], /^olcum\/\d{8}-\d{6}-\w+$/);
  scr.now = ''; frame(16.7); scr.now = 'pause'; frame(16.7); await settle(); assert.equal(wrote.length, 1, 'yirmi saniye dolmadan yeniden yazılmaz'); wait(21000); scr.now = ''; for (let i = 0; i < 5; i++) frame(16.7); scr.now = 'map'; frame(16.7); await settle(); assert.equal(wrote.length, 2); assert.equal(wrote[0][0], wrote[1][0], 'aynı oturum, aynı belge');
}));
test('kara kutu: ayarlardan kapatılınca hiçbir şey yazılmaz', () => rig(async ({ box, frame, scr, wrote }) => {
  await box.open(); for (let i = 0; i < 900; i++) frame(16.7); scr.now = 'pause'; frame(16.7); await settle(); assert.equal(wrote.length, 0); assert.equal(JSON.parse(box.text()).dilim.length, 0);
}, { olcum: false }));

test('kara kutu: sürerken kurulan program adıyla, kamera sıçraması yeri ve açısıyla, bağlam kopması sayısıyla yazılır', () => rig(async ({ box, bus, frame, programs, camera, ears, steady, pacer }) => {
  await box.open(); let yaw = 0; const look = d => { yaw += d; camera.quaternion.y = Math.sin(yaw / 114.6); camera.quaternion.w = Math.cos(yaw / 114.6); };
  for (let i = 0; i < 60; i++) { look(1.4); frame(16.7); } let d = JSON.parse(box.text()); assert.deepEqual(d.sicrama, [], 'düzgün dönüş sıçrama değildir'); assert.deepEqual(d.derleme, [], 'başlıktan önce kurulanlar sayılmaz');
  look(6); frame(16.7); for (let i = 0; i < 5; i++) frame(16.7); bus.emit('respawn', {}); look(90); frame(16.7); for (let i = 0; i < 40; i++) frame(16.7); steady.now = false; look(40); frame(16.7); steady.now = true; for (let i = 0; i < 5; i++) frame(16.7);
  programs.push({ id: 2, name: 'Vitrin' }, { id: 3, type: 'Points' }); frame(16.7, 45, 7); frame(16.7); ears.webglcontextlost(); pacer.target = 30; frame(33); d = JSON.parse(box.text());
  assert.equal(d.sicrama.length, 1, d.sicrama.join(' | ')); assert.match(d.sicrama[0], / 4\.6 derece 17ms 3,-8 v6\.2$/); assert.equal(d.derleme.length, 1); assert.match(d.derleme[0], /45ms Vitrin\+Points surus/); assert.equal(d.kopma, 1); assert.match(d.tempo.at(-1), /ilk: 60 Hz 30\/sn 0\.8 mp, kart 1\+9\*mp k1\.1, islemci 8/); assert.ok(d.ilk.dokunus > 0);
}));
test('kara kutu: üç saatlik oturumda belge 200 KBı aşmaz, her karede bir şey biriktirmez', () => rig(async ({ box, bus, frame, player }) => {
  await box.open(); for (let i = 0; i < 270000; i++) { player.pos.x = i % 900; if (i % 90 === 0) frame(40, 90, 4); else frame(i % 90 === 1 ? 130 : 40); if (i % 70 === 0) bus.emit('toast', { text: 'Uzun bir bildirim yazısı, altmış harfe yakın sürer; öyle değil mi?' }); }
  const text = box.text(); assert.ok(text.length < 200000, `${text.length}`); const d = JSON.parse(text); assert.ok(d.dilim.length > 60 && d.takil.length >= 100 && d.iz.length > 3000); assert.deepEqual(box.blame(), { dunya: 200 }); assert.deepEqual(box.blame(1e9), {});
}));
test('akıcılığın sözü: kısa, dürüst; özet birkaç satır', () => {
  const f = createFlow(), run = (n, s, e = 1 / 60) => { for (let i = 0; i < n; i++) f.add(s, e); }; assert.equal(tellFlow({ ride: f.report() }).cumle, 'Not measured yet: ride a little, then look again.'); run(1800, 1 / 60);
  const base = { target: 60, hz: 60, late: true, mp: 0.63, sharp: 0.73, F: 1.5, B: 23, k: 1.1, gpu_ms: 17, cpu: 15.3, parts: { oyun: 5.9, cizim: 6.6, sayfa: 2.9 }, detail: 2, level: 'low', samples: 4, version: '2.1.2', gpu: 'ANGLE (ARM, Mali-G52, OpenGL ES 3.2)', phone: { model: 'SM-A125F', os: 'Android 12', screen: '844x390@2' }, first: { dokunus: 7100 }, why: 'ilk' }, tell = more => tellFlow({ ...base, ride: f.report(), ...more });
  assert.equal(tell().cumle, 'Smooth: 60 frames a second, no stutter.'); assert.match(tell({ target: 30, ride: { ...f.report(), fps: 30 } }).cumle, /30 frames a second, no stutter\. This phone cannot keep up 60 frames, so the game holds a steady 30\.$/);
  f.add(0.14, 1 / 60); assert.match(tell().cumle, /^Mostly smooth: \d+ frames a second, 1 stutter \(longest 0\.14 s\)\.$/); for (let i = 0; i < 9; i++) f.add(0.31, 1 / 60); assert.match(tell({ blame: { telefon: 8, cizim: 2 } }).cumle, /^It stutters: .*10 stutters \(longest 0\.31 s\)\. The cause is mostly outside the game/); assert.match(tell({ blame: { cizim: 8 } }).cumle, /choose one step less quality\.$/); setLang('tr'); assert.match(tell({ blame: { cizim: 8 } }).cumle, /^Takılıyor: saniyede \d+ kare, 10 takılma \(en uzunu 0,31 sn\)\. En çok çizim uzuyor: kaliteyi bir basamak düşür\.$/); setLang('en');
  const { yazi } = tell({ blame: { telefon: 8, cizim: 2 } }); assert.ok(yazi.length < 480 && yazi.split('\n').length <= 8, yazi); assert.match(yazi, /^JF 2\.1\.2 · ARM, Mali-G52, OpenGL ES 3\.2\nSM-A125F Android 12/); assert.match(yazi, /cause: phone 8, draw 2/); assert.ok(!/undefined|NaN|null/.test(tell({ ride: null, phone: {}, blame: {} }).yazi), 'sürülmeden de okunur');
});
