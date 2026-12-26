// Girdi: klavye ve oyun kolu, sahte pencereyle. Menüde kol ok tuşu gibi davranır; oyunda sürer.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
test('oyun döngüsü gerçek saate bakmaz (duraklatınca zaman akmaz)', () => { for (const f of ['physics', 'tricks', 'camera', 'fx', 'cinema']) assert.ok(!/performance\.now|Date\.now/.test(readFileSync(new URL(`../src/game/${f}.js`, import.meta.url), 'utf8')), f); });

const L = {}, on = (o, t, f) => (o[t] ||= []).push(f), fire = (t, e) => { for (const f of L[t] || []) f({ type: t, target: null, preventDefault() {}, ...e }); };
const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }; let pads = [];
globalThis.KeyboardEvent = class { constructor(type, o) { Object.assign(this, o, { type }); } }; globalThis.addEventListener = (t, f) => on(L, t, f);
globalThis.document = { hidden: false, activeElement: null, addEventListener() {}, body: { dispatchEvent: e => fire(e.type, e) } }; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const { createInput } = await import('../src/core/input.js'); const acts = [], input = createInput({ addEventListener() {} }, a => acts.push(a));
const down = code => fire('keydown', { code }), up = code => fire('keyup', { code }), btn = (i, v) => { pad.buttons[i].pressed = v; pad.buttons[i].value = +v; };
test('klavye: W pedal, S fren, A sol; pencere odağı gidince tuşlar bırakılır', () => {
  down('KeyW'); down('KeyA'); let s = input.update(0.016, false); assert.ok(s.pedal && s.steer === 1 && !s.brake); up('KeyW'); down('KeyS'); s = input.update(0.016, false); assert.ok(!s.pedal && s.brake === 1 && s.pitch === 1); fire('blur', {}); s = input.update(0.016, false); assert.ok(!s.brake && s.steer === 0);
});
test('oyun kolu: tetikle gaz ve fren, çubukla yön; menüde yön tuşu ok tuşu olur ve basılı kalmaz', () => {
  pads = [pad]; fire('gamepadconnected', {}); input.update(0.016, false); btn(7, true); pad.axes[0] = -0.9; let s = input.update(0.016, false); assert.ok(s.pedal && s.steer > 0.8); btn(7, false); pad.axes[0] = 0; btn(6, true); assert.equal(input.update(0.016, false).brake, 1); btn(6, false);
  input.enabled = false; const seen = []; on(L, 'keydown', e => seen.push(e.code)); btn(12, true); input.update(0.016, false); btn(12, false); input.update(0.016, false); btn(1, true); input.update(0.016, false); btn(1, false); input.update(0.016, false); assert.deepEqual(seen, ['ArrowUp', 'Escape']);
  input.enabled = true; s = input.update(0.016, false); assert.ok(!s.pedal && !s.steer, 'menü tuşu oyuna taşındı'); assert.equal(input.lastDevice, 'pad'); pads = [];
});
test('oyun kolu sayfası: denenen düğme menüde gezdirmez, sayfa kapanırken basılı kalan B bir ekran daha kapatmaz', () => {
  const seen = [], step = () => input.update(0.016, false); on(L, 'keydown', e => seen.push(e.code)); pads = [pad]; fire('gamepadconnected', {}); input.enabled = false; input.trying = true; step();
  for (const i of [0, 1, 9, 12]) { btn(i, true); step(); btn(i, false); step(); } pad.axes[1] = 1; step(); pad.axes[1] = 0; btn(1, true); step(); input.trying = false; step(); assert.deepEqual(seen, []); btn(1, false); step(); btn(1, true); step(); btn(1, false); step(); assert.deepEqual(seen, ['Escape']); input.enabled = true; pads = [];
});
test('dokunmatik: parmak durumu geçer, kendiliğinden pedal bir kiptir; odak gidince parmaklar bırakılır, kip kalır', () => {
  const T = input.touch; Object.assign(T, { steer: 0.5, pitch: 0.4, jump: true, brake: true, trick: 'oto', auto: true }); input.lastDevice = 'touch';
  let s = input.update(0.016, true); assert.equal(s.steer, -0.5); assert.equal(s.pitch, 0.4); assert.ok(s.jump && s.brake === 1 && s.trick === 'oto' && s.auto && !s.pedal);
  fire('blur', {}); s = input.update(0.016, false); assert.ok(!s.jump && !s.brake && s.steer === 0 && s.trick === null, 'basılı kaldı'); assert.ok(s.auto, 'kip silindi');
  input.enabled = false; assert.equal(input.update(0.016, false).auto, false); input.enabled = true;
  pads = [pad]; fire('gamepadconnected', {}); btn(0, true); s = input.update(0.016, false); btn(0, false); assert.equal(s.auto, false, 'oyun kolunun kendi pedalı var'); input.update(0.016, false); pads = []; T.auto = false; input.lastDevice = 'touch';
});
test('kendini kol diye tanıtan aygıt: ortada hiç görülmeyen eksen bisikleti döndürmez, kamerayı çevirmez', () => {
  pads = []; for (let i = 0; i < 80; i++) input.update(0.016, false); // önceki kol çıktı
  pads = [pad]; pad.axes = [-1, 0, 1, -1]; fire('gamepadconnected', {}); input.lookX = input.lookY = 0; let s = input.update(0.016, false); assert.equal(s.steer, 0); assert.equal(input.lookX, 0); assert.equal(input.lookY, 0);
  pad.axes[0] = 0; input.update(0.016, false); pad.axes[0] = -1; s = input.update(0.016, false); assert.equal(s.steer, 1, 'gerçek çubuk ortadan geçince çalışır'); pad.axes = [0, 0, 0, 0]; pads = [];
});
test('girdi kare başına nesne üretmez: aynı durum nesnesi döner', () => { assert.equal(input.update(0.016, false), input.update(0.016, true)); });
