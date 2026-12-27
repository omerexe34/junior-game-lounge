import { annexB, avcColor, avcConfig, createMp4, lengthed, readFilm, reader, units } from '../core/mp4.js';

/**
 * Filmi her telefonun açtığı sıradan mp4'e çevirir: H.264, AAC, tek başlık, tam süreler (core/mp4.js). Albümde duran eski filmler (parçalı mp4, webm) de paylaşılırken ve kaydedilirken buradan geçer.
 * Resim zaten H.264 ise olduğu gibi taşınır: kalite düşmez, saniyeler sürmez. Değilse tarayıcının kodlayıcısıyla (WebCodecs) yeniden kodlanır. Ses AAC değilse çözülür ve AAC yapılır:
 * tarayıcının kodlayıcısı yoksa kabuğunki (JFNative.aacOpen, android Aac.java; her Android'de vardır).
 */
const G = globalThis, SCALE = 90000, SLICE = 0.5, AAC = { bits: 256000, delay: 2048 }, RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
export const stopped = () => Object.assign(new Error('vazgeçildi'), { name: 'AbortError' });
const check = s => { if (s?.aborted) throw stopped(); }, breath = () => new Promise(r => setTimeout(r)), b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8190) s += String.fromCharCode.apply(null, b.subarray(i, i + 8190)); return btoa(s); };
/** AAC-LC başlığı. */
export const ascOf = (rate, channels) => { const i = RATES.indexOf(rate); return Uint8Array.of(2 << 3 | i >> 1, (i & 1) << 7 | channels << 3); };
const bytesOf = c => { const b = new Uint8Array(c.byteLength); c.copyTo(b); return b; };

/** Art arda verilen sesi (düz Float32 kanallar) AAC karelerine çevirir. out(bayt): her kare. Kodlayıcı yoksa null. */
export async function createAac({ rate, channels, native = G.JFNative, out, Enc = G.AudioEncoder }) {
  const base = { rate, channels, asc: ascOf(rate, channels), delay: AAC.delay };
  if (Enc) try {
    const cfg = { codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: channels, bitrate: AAC.bits }; if ((await Enc.isConfigSupported(cfg)).supported) {
      let bad = null; const e = new Enc({ output(c, m) { const d = m?.decoderConfig?.description; if (d) base.asc = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)); out(bytesOf(c)); }, error(x) { bad = x; } }); e.configure(cfg); let at = 0;
      return Object.assign(base, { async feed(ch) { if (bad) throw bad; const n = ch[0].length, all = new Float32Array(n * channels); ch.forEach((c, i) => all.set(c, i * n)); const a = new G.AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: channels, timestamp: Math.round(at / rate * 1e6), data: all }); e.encode(a); a.close(); at += n; while (e.encodeQueueSize > 60 && !bad) await breath(); }, async end() { await e.flush(); e.close(); if (bad) throw bad; }, close() { try { e.close(); } catch { /* kapanmış */ } } });
    }
  } catch (x) { console.warn('[film] ses kodlayıcı', x?.message); }
  const id = native?.aacOpen?.(rate, channels, AAC.bits); if (!id) return null;
  const take = s => { if (s == null) throw new Error('ses kodlanamadı'); const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); for (let i = 0; i + 2 <= b.length;) { const n = b[i] << 8 | b[i + 1]; out(b.slice(i + 2, i + 2 + n)); i += 2 + n; } };
  return Object.assign(base, { async feed(ch) { const n = ch[0].length, s = new Int16Array(n * channels); for (let c = 0; c < channels; c++) for (let i = 0, a = ch[c]; i < n; i++) s[i * channels + c] = Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))); const b = new Uint8Array(s.buffer); for (let i = 0; i < b.length; i += 192000) take(native.aacPart(id, b64(b.subarray(i, i + 192000)))); await breath(); }, async end() { take(native.aacEnd(id)); }, close() { native.aacEnd?.(id); } });
}

/** H.264 kodlayıcısının ayarı: önce High, sonra Main, en son Baseline; önce telefonun kendi çipi. Hiçbiri yoksa null. */
export async function pickH264({ w, h, fps, bits, Enc = G.VideoEncoder }) {
  if (!Enc) return null; const mbs = Math.ceil(w / 16) * Math.ceil(h / 16) * fps, level = mbs <= 108000 ? '1f' : mbs <= 245760 ? '28' : mbs <= 522240 ? '2a' : mbs <= 983040 ? '33' : '34';
  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) for (const p of ['6400', '4d00', '42e0']) for (const more of [{ latencyMode: 'quality', bitrateMode: 'variable' }, {}]) { const c = { codec: `avc1.${p}${level}`, width: w, height: h, framerate: fps, bitrate: bits, avc: { format: 'avc' }, hardwareAcceleration, ...more }; try { if ((await Enc.isConfigSupported(c)).supported) return c; } catch { /* bilinmeyen ayar */ } }
  return null;
}
const SPACE = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }, CURVE = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 }, MATRIX = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };
export const colorOf = c => c?.matrix && MATRIX[c.matrix] ? [SPACE[c.primaries] || 1, CURVE[c.transfer] || 1, MATRIX[c.matrix], c.fullRange ? 1 : 0] : null;
/** Kodlayıcının başlığı (avcC) ve birimleri; Ek B yazan kodlayıcınınki de çevrilir. */
export function avcPiece(b, meta, was) {
  const d = meta?.decoderConfig?.description; let config = was; if (d) config = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
  if (annexB(b)) { const u = units(b); if (!config || annexB(config)) { const s = u.find(q => (q[0] & 31) === 7), p = u.find(q => (q[0] & 31) === 8); if (s && p) config = avcConfig(s, p); } b = lengthed(u); } return { b, config };
}

/** Çekim anları eşit aralıklı bir ızgaraya oturur: an, saniyede fps kareden kaçıncısı. */
export function onGrid(times, fps) { let last = -1; const t0 = times[0]; return times.map(t => (last = Math.max(last + 1, Math.round((t - t0) * fps)))); }

/** Filmin sesi AAC kareleri olarak: { rate, channels, asc, delay, start, frames }; ses yoksa null. t0: resmin ilk anı. */
export async function soundOf(blob, film, { t0 = 0, native, signal } = {}) {
  const A = film.audio; if (!A) return null; const L = A.samples, read = reader(blob, 1 << 18);
  if (A.codec === 'aac' && A.config?.length >= 2) { const frames = []; for (const s of L) { check(signal); frames.push((await read(s.o, s.n)).slice()); } const i = (A.config[0] & 7) << 1 | A.config[1] >> 7; return { rate: RATES[i] || A.rate, channels: A.config[1] >> 3 & 15 || A.channels || 2, asc: A.config, delay: 0, start: L[0].t - t0, frames }; }
  const rate = 48000, channels = 2, frames = [], aac = await createAac({ rate, channels, native, out: b => frames.push(b) }); if (!aac) throw Object.assign(new Error('AAC kodlayıcısı yok'), { name: 'NoAac' }); let pos = 0, line = Promise.resolve(), bad = null;
  /** Çözülen ses kendi anına konur: arada boşluk varsa sessizlik, taşan varsa kesilir. */
  const lay = (t, ch) => { line = line.then(async () => { let from = 0, want = Math.round((t - t0) * rate); if (want > pos + 480) { while (want > pos) { const n = Math.min(rate, want - pos), z = new Float32Array(n); await aac.feed([z, z]); pos += n; } } else if (want < pos - 480) from = Math.min(ch[0].length, pos - want); if (from < ch[0].length) { const q = from ? ch.map(c => c.subarray(from)) : ch; await aac.feed([q[0], q[1] || q[0]]); pos += q[0].length; } }).catch(e => { bad ||= e; }); };
  const Dec = G.AudioDecoder, cfg = { codec: A.codec, sampleRate: 48000, numberOfChannels: A.channels || 2, ...(A.config && { description: A.config }) };
  try {
    if (Dec && (await Dec.isConfigSupported(cfg).catch(() => null))?.supported) {
      const d = new Dec({ output(a) { const n = a.numberOfFrames, ch = []; for (let c = 0; c < Math.min(2, a.numberOfChannels); c++) { const f = new Float32Array(n); a.copyTo(f, { planeIndex: c, format: 'f32-planar' }); ch.push(f); } const t = a.timestamp / 1e6; a.close(); lay(t, ch); }, error(e) { bad ||= e; } }); d.configure(cfg);
      for (const s of L) { check(signal); if (bad) throw bad; d.decode(new G.EncodedAudioChunk({ type: 'key', timestamp: Math.round(s.t * 1e6), data: await read(s.o, s.n) })); while (d.decodeQueueSize > 40 && !bad) await breath(); } await d.flush(); d.close();
    } else { const C = new G.OfflineAudioContext(2, 1, rate), q = await C.decodeAudioData(await blob.arrayBuffer()), ch = [q.getChannelData(0), q.getChannelData(Math.min(1, q.numberOfChannels - 1))]; for (let i = 0; i < q.length; i += rate) { check(signal); lay(L[0].t + i / rate, ch.map(c => c.subarray(i, i + rate))); await line; } }
    await line; if (bad) throw bad; await aac.end();
  } catch (e) { aac.close?.(); throw e; }
  return { rate, channels, asc: aac.asc, delay: aac.delay, start: 0, frames };
}

/** Resmi sesle yarım saniyelik dilimlerle karıştırarak yazar. */
export function weave(mp4, sound) {
  let i = 0; const upTo = t => { if (sound) while (i < sound.frames.length && i * 1024 / sound.rate <= t) mp4.audio(sound.frames[i++]); };
  return { due: SLICE, video(b, key, frame, fps, span = 1) { const t = frame / fps; if (t >= this.due) { upTo(this.due); this.due += SLICE; } mp4.video(b, key, Math.round(frame * SCALE / fps), Math.round(span * SCALE / fps)); }, end(t) { if (sound) sound.frames.length = Math.min(sound.frames.length, Math.ceil((t + 0.1) * sound.rate / 1024) + 3); /* ses resimden uzun kalmaz */ upTo(1 / 0); return mp4.end(); } };
}

/**
 * blob → sıradan mp4. Zaten öyleyse kendisi döner. at: çekildiği an (ms). progress(0..1), signal: vazgeçme, mute: sesi bırak.
 * Atar: 'NoAac', 'NoH264' (bu tarayıcı yapamıyor; game/film-hazir.js ne yapılacağına bakar), 'BadFilm' (dosya okunmuyor), 'AbortError'.
 */
export async function plainFilm(blob, { at = Date.now(), native = G.JFNative, progress = () => {}, signal = null, mute = false } = {}) {
  const film = await readFilm(blob), V = film.video; if (mute) film.audio = null; check(signal); if (!V?.samples.length || !V.w) throw Object.assign(new Error('film okunamadı'), { name: 'BadFilm' }); if (film.plain && V.codec === 'avc' && (!film.audio || film.audio.codec === 'aac')) return blob;
  while (V.samples.length && !V.samples[0].key) V.samples.shift(); if (!V.samples.length) throw Object.assign(new Error('film okunamadı'), { name: 'BadFilm' });
  const L = V.samples, order = [...L].map(s => s.t).sort((a, b) => a - b), gaps = order.slice(1).map((t, i) => t - order[i]).sort((a, b) => a - b), fps = gaps.length && gaps[gaps.length >> 1] < 0.024 ? 60 : 30, seat = onGrid(order, fps), frameAt = new Map(order.map((t, i) => [t, seat[i]])), spanOf = f => { const i = seat.indexOf(f, Math.max(0, hint - 8)); hint = Math.max(0, i); return i + 1 < seat.length ? seat[i + 1] - f : 1; }; let hint = 0;
  const t0 = order[0], sound = await soundOf(blob, film, { t0, native, signal }), read = reader(blob, 1 << 22), total = L.length; let W = null, done = 0;
  const open = (w, h, avcC, color) => { W = weave(createMp4({ w, h, scale: SCALE, avcC, color, at, audio: sound }), sound); };
  if (V.codec === 'avc') {
    let config = V.config; for (const s of L) { check(signal); const p = avcPiece(await read(s.o, s.n), null, config); config = p.config; if (!config) throw Object.assign(new Error('H.264 başlığı yok'), { name: 'BadFilm' }); if (!W) { const c = avcColor(config); open(V.w, V.h, config, c && (c[2] !== 2 || c[3]) ? (c[2] === 2 ? [1, 1, 6, 1] : c) : V.color || [1, 1, 6, 0]); } const f = frameAt.get(s.t); W.video(p.b.slice(), s.key, f, fps, spanOf(f)); if (++done % 60 === 0) { progress(done / total); await breath(); } }
  } else {
    const w = V.w & ~1, h = V.h & ~1, cfg = await pickH264({ w, h, fps, bits: Math.max(8e6, Math.round(w * h * fps * 0.2)) }), Dec = G.VideoDecoder, dc = { codec: { vp8: 'vp8', vp9: 'vp09.00.51.08', av1: 'av01.0.12M.08' }[V.codec] || V.codec, codedWidth: V.w, codedHeight: V.h }; if (!cfg || !Dec || !(await Dec.isConfigSupported(dc).catch(() => null))?.supported) throw Object.assign(new Error('H.264 kodlayıcısı yok'), { name: 'NoH264' });
    let bad = null, config = null, n = 0; const e = new G.VideoEncoder({ output(c, m) { const p = avcPiece(bytesOf(c), m, config); config = p.config; if (!W) open(w, h, config, colorOf(m?.decoderConfig?.colorSpace) || [1, 1, 6, 0]); const f = Math.round(c.timestamp * fps / 1e6); W.video(p.b, c.type === 'key', f, fps, spanOf(f)); done++; }, error(x) { bad ||= x; } }); e.configure(cfg);
    const d = new Dec({ output(f) { const at2 = Math.round(seat[n] / fps * 1e6), q = new G.VideoFrame(f, { timestamp: at2 }); f.close(); if (!bad) e.encode(q, { keyFrame: n % fps === 0 }); n++; q.close(); }, error(x) { bad ||= x; } }); d.configure(dc);
    try { for (const s of L) { check(signal); d.decode(new G.EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.t * 1e6), data: await read(s.o, s.n) })); while ((d.decodeQueueSize > 8 || e.encodeQueueSize > 8) && !bad) { check(signal); await breath(); } if (bad) throw bad; progress(done / total); } await d.flush(); await e.flush(); if (bad) throw bad; } finally { for (const q of [d, e]) try { q.close(); } catch { /* kapanmış */ } }
  }
  progress(1); return W.end((seat[seat.length - 1] + 1) / fps);
}
