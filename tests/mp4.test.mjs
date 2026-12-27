import test from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { annexB, avcConfig, createMp4, readFilm, readSps, units } from '../src/core/mp4.js';
import { ascOf, onGrid, plainFilm } from '../src/game/film-sade.js';

const ff = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0, D = ff ? mkdtempSync(join(tmpdir(), 'jf-mp4-')) : '', at = n => join(D, n); process.on('exit', () => { if (D) rmSync(D, { recursive: true, force: true }); });
const run = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-threads', '2', ...a], { stdio: ['ignore', 'pipe', 'pipe'] }), film = (sec = 3, fps = 30) => ['-f', 'lavfi', '-i', `testsrc2=s=640x360:r=${fps}:d=${sec}`, '-f', 'lavfi', '-i', `sine=440:r=48000:d=${sec}`, '-ac', '2'];
const X264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '30'], blobOf = n => new Blob([readFileSync(at(n))]), out = async (b, n) => { writeFileSync(at(n), Buffer.from(await b.arrayBuffer())); return at(n); };
const probe = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f])), sound = (f, ...m) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, ...m, '-fps_mode', 'passthrough', '-f', 'md5', '-']).toString();

/** Dosyanın kutuları: sırası, boyları, parçalı olup olmadığı. Galerilerin istediği budur. */
export function strict(buf) {
  const boxes = []; for (let o = 0; o < buf.length;) { let n = buf.readUInt32BE(o); const name = buf.toString('latin1', o + 4, o + 8); if (n === 1) n = Number(buf.readBigUInt64BE(o + 8)); assert.ok(n >= 8 && o + n <= buf.length, `${name} kutusunun boyu`); boxes.push([name, o, n]); o += n; }
  assert.deepEqual(boxes.map(b => b[0]), ['ftyp', 'moov', 'mdat'], 'başlık önde, tek parça'); assert.equal(buf.toString('latin1', 8, 12), 'mp42'); const moov = buf.subarray(boxes[1][1], boxes[1][1] + boxes[1][2]).toString('latin1'); assert.ok(!/mvex|moof/.test(moov)); const mv = moov.indexOf('mvhd'); assert.ok(buf.readUInt32BE(boxes[1][1] + mv + 20) > 0, 'süre yazılı'); return boxes;
}
async function good(b, n, { audio = true, fps = 30, frames, sec, w = 640, h = 360, loose = false }) {
  assert.equal(b.type, 'video/mp4'); const f = await out(b, n); strict(readFileSync(f)); const p = probe(f), v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio');
  assert.equal(v.codec_name, 'h264'); assert.equal(v.codec_tag_string, 'avc1'); assert.equal(v.pix_fmt, 'yuv420p'); assert.equal(v.width, w); assert.equal(v.height, h); assert.equal(+v.nb_frames, frames); if (!loose) assert.equal(v.avg_frame_rate, `${fps}/1`); assert.ok(Math.abs(+v.duration - sec) < 0.05, 'resmin süresi ' + v.duration); assert.ok(Math.abs(+p.format.duration - sec) < 0.15, 'süre ' + p.format.duration);
  if (audio) { assert.equal(a.codec_name, 'aac'); assert.equal(a.profile, 'LC'); assert.equal(a.codec_tag_string, 'mp4a'); assert.equal(a.channels, 2); assert.ok(Math.abs(+a.duration - sec) < 0.15, 'sesin süresi ' + a.duration); } else assert.equal(a, undefined);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-xerror', '-err_detect', 'explode', '-i', f, '-f', 'null', '-']); assert.equal(r.status, 0); assert.equal(String(r.stderr), '', 'her kare hatasız çözülür'); return f;
}

test('H.264 başlığı: SPS okunur, boy ve profil doğrudur', { skip: !ff }, () => {
  for (const [size, prof, tail] of [['1920x1080', 'high', 4], ['640x360', 'baseline', 0], ['2560x1440', 'main', 0]]) { const b = run('-f', 'lavfi', '-i', `color=s=${size}:r=30:d=0.1`, '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', prof, '-pix_fmt', 'yuv420p', '-bsf:v', 'h264_mp4toannexb', '-f', 'h264', '-'), u = units(b), s = u.find(q => (q[0] & 31) === 7), p = u.find(q => (q[0] & 31) === 8), r = readSps(s); assert.equal(`${r.w}x${r.h}`, size); const c = avcConfig(s, p); assert.equal(c.length, 11 + s.length + p.length + (r.profile === 100 ? 4 : 0)); assert.equal(c[1], s[1]); if (tail) assert.equal(r.profile, 100); }
});
test('parçalı mp4 (kaydedicinin yazdığı): sıradan mp4 olur, tek kare ve tek ses örneği değişmez', { skip: !ff }, async () => {
  run(...film(), ...X264, '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', at('parcali.mp4')); const b = blobOf('parcali.mp4'), F = await readFilm(b); assert.equal(F.plain, false); assert.equal(F.video.samples.length, 90); const p = await plainFilm(b, { native: null }), f = await good(p, 'a.mp4', { frames: 90, sec: 3, loose: true /* ffmpeg parçalı dosyanın ilk karesini uzatır */ });
  assert.equal(sound(f, '-map', '0:v', '-c', 'copy'), sound(at('parcali.mp4'), '-map', '0:v', '-c', 'copy')); assert.equal(sound(f, '-map', '0:v'), sound(at('parcali.mp4'), '-map', '0:v')); const again = await plainFilm(p, { native: null }); assert.equal(again, p, 'sıradan dosyaya dokunulmaz');
});
test('durgun film: 256-511 baytlık kare 00 00 01 ile başlar ama Ek B sanılmaz', { skip: !ff }, async () => {
  run('-f', 'lavfi', '-i', 'testsrc=s=640x360:r=30:d=1', '-f', 'lavfi', '-i', 'sine=r=48000:d=1.5', '-ac', '2', '-c:v', 'libx264', '-bf', '0', '-crf', '30', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', at('durgun.mp4')); const b = blobOf('durgun.mp4'), F = await readFilm(b); assert.ok(F.video.samples.some(s => s.n > 260 && s.n < 516), 'örnekte öyle kare var ' + F.video.samples.map(s => s.n)); await good(await plainFilm(b, { native: null }), 'd.mp4', { frames: 30, sec: 1, loose: true });
  const u = new Uint8Array(304); u[2] = 1; u[3] = 300 - 256; u[4] = 0x41; assert.equal(annexB(u), false); assert.equal(annexB(Uint8Array.of(0, 0, 0, 1, 0x67, 1, 2)), true); assert.equal(annexB(Uint8Array.of(0, 0, 1, 0x41, 9, 9, 9)), true);
});
test('60 kare, B kareleri ve her türlü parça: gösterme sırası korunur', { skip: !ff }, async () => {
  run(...film(2, 60), '-c:v', 'libx264', '-preset', 'veryfast', '-bf', '2', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', 'frag_every_frame+empty_moov', at('b.mp4')); const f = await good(await plainFilm(blobOf('b.mp4'), { native: null }), 'b2.mp4', { frames: 120, sec: 2, fps: 60, loose: true }); const kare = n => execFileSync('ffmpeg', ['-v', 'error', '-i', n, '-map', '0:v', '-fps_mode', 'passthrough', '-f', 'framemd5', '-']).toString().split('\n').filter(l => l[0] === '0').map(l => l.split(',').pop().trim()), A = kare(f), B = kare(at('b.mp4')); assert.equal(A.length, 120); assert.deepEqual([A[0], A[5], A[119]], [B[0], B[5], B.at(-1)]);
});
test('başlığı sonda duran mp4 öne alınır; sessiz film de olur', { skip: !ff }, async () => {
  run(...film(1), ...X264, '-an', at('son.mp4')); assert.equal((await readFilm(blobOf('son.mp4'))).plain, false); await good(await plainFilm(blobOf('son.mp4'), { native: null }), 'c.mp4', { frames: 30, sec: 1, audio: false });
});
test('H.264 taşıyan webm (mkv) de taşınır; ek B yazanın başlığı kurulur', { skip: !ff }, async () => {
  run(...film(2), ...X264, '-c:a', 'aac', '-f', 'matroska', '-live', '1', at('h.mkv')); await good(await plainFilm(blobOf('h.mkv'), { native: null }), 'd.mp4', { frames: 60, sec: 2 });
});
test('Opus sesli film: ses kabuğun kodlayıcısından geçer', { skip: !ff }, async () => {
  run(...film(2), ...X264, '-c:a', 'libopus', '-movflags', 'frag_keyframe+empty_moov', '-strict', '-2', at('o.mp4')); const F = await readFilm(blobOf('o.mp4')); assert.equal(F.audio.codec, 'opus'); assert.equal(String.fromCharCode(...F.audio.config.slice(0, 8)), 'OpusHead'); await assert.rejects(plainFilm(blobOf('o.mp4'), { native: null }), { name: 'NoAac' });
  // Tarayıcının çözücüsü ve Android'in kodlayıcısı yerine ffmpeg: köprünün sözleşmesi aynıdır (16 bit parça parça gider, boyu önünde kareler döner)
  const G = globalThis, was = [G.AudioDecoder, G.EncodedAudioChunk], pcm = []; let given = 0; G.EncodedAudioChunk = class { constructor(o) { Object.assign(this, o); } };
  const raw = run('-i', at('o.mp4'), '-vn', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'), wave = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); G.AudioDecoder = class { static async isConfigSupported() { return { supported: true }; } constructor(o) { this.o = o; this.decodeQueueSize = 0; } configure() { } decode(c) { const at0 = given, n = Math.min(960, wave.length / 2 - given); if (n <= 0) return; given += n; this.o.output({ numberOfFrames: n, numberOfChannels: 2, timestamp: c.timestamp, copyTo(f, { planeIndex: k }) { for (let i = 0; i < n; i++) f[i] = wave[(at0 + i) * 2 + k]; }, close() { } }); } async flush() { } close() { } };
  const N = { aacOpen: (r, c) => (r === 48000 && c === 2 ? 5 : 0), aacPart(id, s) { assert.equal(id, 5); pcm.push(Buffer.from(s, 'base64')); return ''; }, aacEnd() { writeFileSync(at('p.pcm'), Buffer.concat(pcm)); const b = run('-f', 's16le', '-ar', '48000', '-ac', '2', '-i', at('p.pcm'), '-c:a', 'aac', '-f', 'adts', '-'), L = []; for (let o = 0; o < b.length;) { const n = (b[o + 3] & 3) << 11 | b[o + 4] << 3 | b[o + 5] >> 5, u = b.subarray(o + 7, o + n); L.push(Buffer.from([u.length >> 8, u.length & 255]), u); o += n; } return Buffer.concat(L).toString('base64'); } };
  try { await good(await plainFilm(blobOf('o.mp4'), { native: N }), 'e.mp4', { frames: 60, sec: 2 }); } finally { [G.AudioDecoder, G.EncodedAudioChunk] = was; }
});
test('webm: izler, süreler ve anahtar kareler okunur; H.264 kodlayıcısı yoksa söylenir', { skip: !ff }, async () => {
  run(...film(2), '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '1M', '-c:a', 'libopus', '-live', '1', '-f', 'webm', at('v.webm')); const F = await readFilm(blobOf('v.webm')); assert.equal(F.box, 'webm'); assert.equal(F.video.codec, 'vp8'); assert.equal(F.video.samples.length, 60); assert.ok(F.video.samples[0].key && !F.video.samples[1].key); assert.equal(F.video.w, 640); assert.equal(F.audio.channels, 2); assert.equal(F.audio.rate, 48000); assert.ok(Math.abs(F.audio.samples.at(-1).t - 2) < 0.1); await assert.rejects(plainFilm(blobOf('v.webm'), { native: null }));
});
test('kesik dosya: yarım kalan son parça atılır, kalanı açılır; bozuk dosya söylenir', { skip: !ff }, async () => {
  const b = readFileSync(at('parcali.mp4')), p = await plainFilm(new Blob([b.subarray(0, Math.round(b.length * 0.8))]), { native: null }), f = await out(p, 'k.mp4'); strict(readFileSync(f)); assert.ok(+probe(f).format.duration > 1.5); for (const q of [new Blob([]), new Blob([new Uint8Array(500)]), new Blob([b.subarray(0, 60)])]) await assert.rejects(plainFilm(q, { native: null }), { name: 'BadFilm' }); const stop = new AbortController(); stop.abort(); await assert.rejects(plainFilm(blobOf('parcali.mp4'), { native: null, signal: stop.signal }), { name: 'AbortError' });
});
test('kare anları eşit aralıklı ızgaraya oturur, geriye gitmez', () => { assert.deepEqual(onGrid([5, 5.031, 5.069, 5.1, 5.2], 30), [0, 1, 2, 3, 6]); assert.deepEqual(onGrid([0, 0.001, 0.002], 30), [0, 1, 2]); assert.deepEqual([...ascOf(48000, 2)], [0x11, 0x90]); assert.deepEqual([...ascOf(44100, 2)], [0x12, 0x10]); });
test('kutunun rengi filmin kendi başlığından okunur: tam aralık yazan kaydedicinin filmi galeride soluk ya da koyu durmaz', async () => {
  const { avcColor } = await import('../src/core/mp4.js'); let bits = ''; const u = (v, n) => { bits += v.toString(2).padStart(n, '0'); }, ue = v => { const b = (v + 1).toString(2); bits += '0'.repeat(b.length - 1) + b; }, sps = (vui, profile = 66) => {
    bits = ''; u(0x67, 8); u(profile, 8); u(0, 8); u(31, 8); ue(0); if (profile === 100) { ue(1); ue(0); ue(0); u(0, 1); u(0, 1); } ue(0); ue(2); ue(1); u(0, 1); ue(79); ue(44); u(1, 1); u(1, 1); u(0, 1); u(vui ? 1 : 0, 1); if (vui) { u(0, 1); u(0, 1); u(1, 1); u(5, 3); u(vui[3], 1); u(1, 1); for (const c of vui.slice(0, 3)) u(c, 8); u(0, 1); } bits += '1'; while (bits.length % 8) bits += '0';
    const raw = bits.match(/.{8}/g).map(x => parseInt(x, 2)), out = []; let z = 0; for (const b of raw) { if (z >= 2 && b <= 3) { out.push(3); z = 0; } out.push(b); z = b ? 0 : z + 1; } return Uint8Array.of(1, profile, 0, 31, 0xff, 0xe1, out.length >> 8, out.length & 255, ...out); };
  assert.deepEqual(avcColor(sps([1, 13, 1, 1])), [1, 13, 1, 1]); assert.deepEqual(avcColor(sps([6, 1, 6, 0], 100)), [6, 1, 6, 0]); assert.equal(avcColor(sps(null)), null); assert.equal(avcColor(Uint8Array.of(1, 66, 0, 31, 0xff, 0xe1, 0, 3, 0x67, 66, 0)), null, 'yarım başlık');
});
