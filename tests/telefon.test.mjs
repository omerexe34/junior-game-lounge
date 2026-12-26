import test from 'node:test'; import assert from 'node:assert/strict';
import { FAR, NEAR, createEye, fovOf } from '../src/game/telefon-goz.js';
import { createAlbum, memory } from '../src/game/telefon-album.js';
import { createRecorder, frameOf, videoType, withDuration } from '../src/game/telefon-kayit.js';
import { createFiles } from '../src/core/native.js';

const DT = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const run = (E, sec, at = null, step) => { for (let i = 0; i < sec / DT; i++) { step?.(i * DT); E.update(DT, at, 0, 1.5, 0); } };
/** Hedefin çerçevedeki yeri: -1..1 yatay, -1..1 düşey. */
const where = (E, t) => { const d = Math.hypot(t.x, t.z), h = Math.tan(E.fov / 2); return [Math.tan(wrap(Math.atan2(t.x, t.z) - E.lookYaw)) / (h * E.aspect), Math.tan(Math.atan2(t.y - 1.5, d) - E.lookPitch) / h]; };
const rider = () => ({ x: 0, y: 1, z: 12, vx: 0, vy: 0, vz: 0, tall: 1.8 });

test('parmak bakışı çevirir: tuttuğun yer parmağının altında kalır', () => {
  const E = createEye(); E.start(0.4, 0); run(E, 1); const y = E.lookYaw; E.drag(0.25, 0); run(E, 1.5); assert.ok(wrap(E.lookYaw - y) > 0.12, 'sağa sürükleyince bakış sola döner'); assert.ok(wrap(E.lookYaw - y) < 0.35);
  const p = E.lookPitch; E.drag(0, 0.25); run(E, 1.5); assert.ok(E.lookPitch > p + 0.1, 'aşağı sürükleyince bakış yukarı kalkar'); for (let i = 0; i < 40; i++) E.drag(0, 1); run(E, 2); assert.ok(E.lookPitch < 1.45);
});
test('objektifler: 0.5x geniş, 3x dar; iki parmak arada kalan her değeri verir ve sınırda durur', () => {
  const E = createEye(); E.start(0, 0); assert.ok(fovOf(0.5) > 1.2 && fovOf(3) < 0.3); E.pick(3); run(E, 1.5); assert.ok(Math.abs(E.zoom - 3) < 0.03); E.pinch(0.6); run(E, 1.5); assert.ok(Math.abs(E.zoom - 1.8) < 0.05); E.pinch(99); run(E, 2); assert.ok(E.zoom <= FAR + 1e-6); E.pinch(0.001); run(E, 2); assert.ok(E.zoom >= NEAR - 1e-6);
});
test('el hafifçe oynar ama durulur', () => {
  const E = createEye(); E.start(0, 0); run(E, 4); let lo = 9, hi = -9; run(E, 4, null, () => { lo = Math.min(lo, E.lookYaw); hi = Math.max(hi, E.lookYaw); }); assert.ok(hi - lo > 0.0004, 'canlı'); assert.ok(hi - lo < 0.02, 'titremez ' + (hi - lo));
});
for (const [name, v, z] of [['bisikletin hızında', 9, 1], ['yakınlaştırılmışken', 9, 3], ['çok hızlı', 16, 1]]) test('izlenen sürücü çerçevede kalır: ' + name, () => {
  const E = createEye(), t = rider(); t.x = -14; t.z = 13; E.start(Math.atan2(t.x, t.z), 0); E.pick(z); run(E, 1.2, t); let far = 0, lead = 0, n = 0, last = E.lookYaw, jerk = 0, lv = 0; t.vx = v;
  run(E, 28 / v, t, () => { t.x += v * DT; const [x] = where(E, t); far = Math.max(far, Math.abs(x)); lead += x; n++; const w = wrap(E.lookYaw - last) / DT; if (n > 20) jerk = Math.max(jerk, Math.abs(w - lv)); lv = w; last = E.lookYaw; });
  assert.ok(far < 0.95, 'çerçevede ' + far.toFixed(2)); assert.ok(jerk < 0.35, 'sıçramaz ' + jerk.toFixed(2));
});
test('dibinden geçen sürücü kareye sığar: yakınlaştırılmış objektif kendiliğinden açılır, geçince geri döner', () => {
  const E = createEye(), t = rider(); t.x = -14; t.z = 3; E.start(Math.atan2(t.x, t.z), 0); E.pick(3); run(E, 1.2, t); let top = 0; t.vx = 8; run(E, 28 / 8, t, () => { t.x += 8 * DT; top = Math.max(top, t.tall / (2 * Math.hypot(t.x, t.z) * Math.tan(E.fov / 2))); });
  assert.ok(top < 0.9, 'boyu ' + top.toFixed(2)); t.vx = 0; run(E, 3, t); assert.ok(E.zoom > 2.7, 'yakınlık ' + E.zoom.toFixed(2));
});
test('zıplayan sürücü de kaybolmaz ve takip bırakılınca bakış olduğu yerde durulur', () => {
  const E = createEye(), t = rider(); E.start(0, 0); run(E, 1, t); let far = 0; t.vy = 7; run(E, 1.4, t, () => { t.vy -= 9.8 * DT; t.y = Math.max(1, t.y + t.vy * DT); far = Math.max(far, Math.abs(where(E, t)[1])); }); assert.ok(far < 0.95, far.toFixed(2)); const y = E.lookYaw; E.lose(); run(E, 1); assert.ok(Math.abs(wrap(E.lookYaw - y)) < 0.05);
});
test('arkadaş başka yere ışınlanınca telefon kırbaç gibi savrulmaz, dönüp onu bulur', () => {
  for (const x of [-20, 20, 3]) { const E = createEye(), t = rider(); E.start(0, 0); run(E, 1.5, t); t.x = x; t.z = -9; t.fresh = true; let top = 0, last = E.lookYaw; run(E, 2.6, t, k => { if (k > 0) t.fresh = false; top = Math.max(top, Math.abs(wrap(E.lookYaw - last)) / DT); last = E.lookYaw; }); assert.ok(top < 3, 'dönüş ' + top.toFixed(1)); assert.ok(Math.abs(where(E, t)[0]) < 0.3 && Math.abs(wrap(Math.atan2(t.x, t.z) - E.lookYaw)) < 0.3, 'buldu'); }
});
test('filmin boyu görüntü ayarına bağlı değildir: hiçbir telefonda 720p altına inmez, gücü ve yeri olan 1080p çeker', () => {
  const size = (ms, tall = 0, left) => { let t = 0; const R = createRecorder({ sound: () => null, done() {}, now: () => t }); for (let i = 0; i < 90; i++) { t += ms; R.pace(tall); } R.start({ left }); return R.size[1]; }; const was = [globalThis.MediaRecorder, globalThis.HTMLCanvasElement, globalThis.document];
  class Rec { static isTypeSupported() { return true; } constructor(s) { this.stream = s; } start() {} stop() {} } const cv = () => ({ getContext: () => ({}), captureStream: () => ({ getTracks: () => [], getVideoTracks: () => [{}], addTrack() {} }) }); Object.assign(globalThis, { MediaRecorder: Rec, HTMLCanvasElement: class { captureStream() {} }, document: { createElement: cv } });
  try { assert.equal(size(16.7), 720); assert.equal(size(33), 720); assert.equal(size(16.7, 1000), 1080, 'keskin resim çizen, yetişen telefon'); assert.equal(size(24, 1000), 720); assert.equal(size(16.7, 1000, 5e7), 720, 'yer azsa'); } finally { [globalThis.MediaRecorder, globalThis.HTMLCanvasElement, globalThis.document] = was; }
});
test('takip ve sallanma kare başına nesne üretmez', { skip: !globalThis.gc }, () => {
  const E = createEye(), t = rider(); E.start(0, 0); run(E, 200, t); let more = 1e9; for (let i = 0; i < 4; i++) { gc(); const a = process.memoryUsage().heapUsed; run(E, 120, t); more = Math.min(more, process.memoryUsage().heapUsed - a); } assert.ok(more < 40000, more + ' bayt'); // derleyicinin kendi çöpü ilk turlara karışır
});

test('dosyaya giren çerçeve her ekranda 16:9', () => { for (const [w, h] of [[844, 390], [1280, 720], [390, 844], [1024, 768]]) { const f = frameOf(w, h); assert.ok(Math.abs(f.w / f.h - 16 / 9) < 1e-6); assert.ok(f.x >= 0 && f.y >= 0 && f.w <= w + 1e-6 && f.h <= h + 1e-6); } });
test('kayıt biçimi: mp4 varsa mp4, yoksa webm, o da yoksa video önerilmez', () => {
  const cv = class { captureStream() {} }, R = f => ({ isTypeSupported: f }); assert.match(videoType(R(() => true), cv), /^video\/mp4/); assert.match(videoType(R(t => t.includes('webm')), cv), /webm/); assert.equal(videoType(R(() => false), cv), ''); assert.equal(videoType(undefined, cv), ''); assert.equal(videoType(R(() => true), class {}), '');
});
test('webm dosyasına süresi yazılır', async () => {
  const head = [0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, 0x01, 255, 255, 255, 255, 255, 255, 255, 0x15, 0x49, 0xa9, 0x66, 0x87, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, 0x1f, 0x43, 0xb6, 0x75], out = new Uint8Array(await (await withDuration(new Blob([new Uint8Array(head)], { type: 'video/webm' }), 12500)).arrayBuffer());
  const i = out.findIndex((b, k) => b === 0x44 && out[k + 1] === 0x89); assert.ok(i > 0); assert.equal(new DataView(out.buffer).getFloat64(i + 3), 12500); assert.deepEqual([...out.slice(-4)], head.slice(-4)); const mp4 = new Blob(['x'], { type: 'video/mp4' }); assert.equal(await withDuration(mp4, 1), mp4);
});

const shot = { kind: 'photo', type: 'image/jpeg', w: 16, h: 9, ms: 0, who: '', place: '' }, file = n => new Blob([new Uint8Array(n)], { type: 'image/jpeg' });
test('albüm: ekle, oku, sil; sonraki açılışta yerinde', async () => {
  const disk = memory(), A = createAlbum({ disk: () => disk, estimate: null }); await A.ready; const a = await A.add(shot, file(10)), b = await A.add(shot, file(20)); assert.deepEqual(A.list.map(s => s.id), [b.id, a.id]); assert.equal(A.room.used, 30); await A.remove(b.id); assert.equal((await A.file(a.id)).size, 10); assert.equal(A.room.n, 1);
  const B = createAlbum({ disk: () => disk, estimate: null }); await B.ready; assert.deepEqual(B.list.map(s => s.id), [a.id]);
});
test('albüm dolunca yalnız telefona kaydedilmiş ya da paylaşılmış eskiler yer açar', async () => {
  const D = memory(), A = createAlbum({ disk: () => D, limit: 100, estimate: null }); await A.ready; const a = await A.add(shot, file(40)), b = await A.add(shot, file(40)); assert.equal(await A.add(shot, file(40)), null, 'kaydedilmemiş çekim kendiliğinden silinmez'); assert.equal(A.room.n, 2);
  await A.keep(b.id); const c = await A.add(shot, file(40)); assert.ok(c); assert.deepEqual(A.list.map(s => s.id), [c.id, a.id]); assert.ok(A.room.used <= 100);
});
test('dosya köprüden parça parça geçer; kabuk hata verirse söylenir', async () => {
  const got = [], shell = { fileOpen: (n, t) => { got.push([n, t]); return 7; }, filePart: (id, s) => { got.push(Buffer.from(s, 'base64')); return id === 7; }, fileShare: id => id === 7, fileKeep: () => false, canKeep: () => true }, b = new Uint8Array(900001).map((x, i) => i * 31), F = createFiles(shell, {});
  assert.equal(await F.share(new Blob([b], { type: 'image/jpeg' }), 'a.jpg'), true); assert.deepEqual(got.shift(), ['a.jpg', 'image/jpeg']); assert.ok(got.length > 1); assert.ok(Buffer.concat(got).equals(Buffer.from(b))); assert.equal(await F.keep(new Blob([b]), 'a.jpg'), false); assert.equal(createFiles({ ...shell, canKeep: () => false }, {}).canKeep, false);
});
