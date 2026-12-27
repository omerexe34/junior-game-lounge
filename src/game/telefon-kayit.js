/**
 * Telefonun video kaydı. Oyun her resmi çizdiğinde (stage.tap) çerçevenin içi küçük bir tuvale kopyalanır; tarayıcının kendi kaydedicisi onu oyunun sesiyle dosyaya yazar.
 * Mikrofon ve gerçek kamera kullanılmaz: resim oyunun tuvali, ses oyunun kendi karıştırıcısıdır. Dosya telefonda kalır.
 */
export const LONGEST = 30, VOICE = 256e3; // sn; sesin bit/sn'si
const G = globalThis, FPS = 30, SIZES = [[1920, 1080, 16e6], [1280, 720, 10e6]], SLOW = 22, SMALL = 'jf-kayit-kucuk', FULL = 1080, TALL = 860, QUICK = 19; // FULL: 1080p; çizilen resim en az TALL piksel boyundaysa ve oyun karelerini QUICK ms'de yetiştiriyorsa (yoksa büyütülmüş bulanık resim olurdu).
// SLOW: saniyede bundan az kare yazılan ya da oyunu yüzde 15'ten çok yavaşlatan kayıttan sonra 720p'ye geçilir, telefon bunu unutmaz. Daha küçüğü yoktur: filmin boyu oyunun görüntü ayarına bağlı değildir
/** H.264 + AAC, sonra H.264'ün taşındığı başka kaplar, sonra WebM: WhatsApp ve galeriler ilkini her yerde açar. */
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
/** Aynı kaplar 1080p için: H.264'ün düzeyi (4.0) boyla birlikte artar. */
const full = type => type.replace('avc1.42E01F', 'avc1.42E028');
/** Bu telefon kaydedebiliyorsa kabın türü, yoksa ''. */
export function videoType(Rec = G.MediaRecorder, canvas = G.HTMLCanvasElement) { if (!Rec?.isTypeSupported || !canvas?.prototype.captureStream) return ''; return TYPES.find(q => { try { return Rec.isTypeSupported(q); } catch { return false; } }) || ''; }

/** Ekranın içindeki 16:9 çerçeve: { x, y, w, h }, w ve h'nin birimiyle. out verilirse o doldurulur. */
export function frameOf(w, h, out = {}) { const wide = w * 9 >= h * 16; out.w = wide ? h * 16 / 9 : w; out.h = wide ? h : w * 9 / 16; out.x = (w - out.w) / 2; out.y = (h - out.h) / 2; return out; }

/** Tarayıcının yazdığı WebM'de süre yoktur, oynatıcılar sonunu bilemez. Başlığın Info bölümüne eklenir; tanınmayan dosya olduğu gibi döner. */
export async function withDuration(blob, ms) {
  if (!/webm/.test(blob.type)) return blob; const n = Math.min(blob.size, 4096), b = new Uint8Array(await blob.slice(0, n).arrayBuffer()); let i = 0; while (i < n - 12 && !(b[i] === 0x15 && b[i + 1] === 0x49 && b[i + 2] === 0xa9 && b[i + 3] === 0x66)) i++; if (i >= n - 12) return blob;
  const at = i + 4, len = Math.clz32(b[at]) - 23; if (len < 1 || len > 8) return blob; let size = b[at] & ((1 << (8 - len)) - 1); for (let k = 1; k < len; k++) size = size * 256 + b[at + k]; const body = at + len; if (body + size > n) return blob;
  for (let k = body; k < body + size - 10; k++) if (b[k] === 0x44 && b[k + 1] === 0x89) { const v = new DataView(b.buffer); if (b[k + 2] === 0x88) v.setFloat64(k + 3, ms); else if (b[k + 2] === 0x84) v.setFloat32(k + 3, ms); return new Blob([b, blob.slice(n)], { type: blob.type }); }
  const add = new Uint8Array(11 + 8), v = new DataView(add.buffer), total = size + 11; add[0] = 0x01; for (let k = 7, s = total; k > 0; k--) { add[k] = s & 255; s = Math.floor(s / 256); } add[8] = 0x44; add[9] = 0x89; add[10] = 0x88; v.setFloat64(11, ms); // boy sekiz baytla yazılır
  return new Blob([b.subarray(0, at), add, b.subarray(body), blob.slice(n)], { type: blob.type });
}

/** sizes: [en, boy, bit/sn] büyükten küçüğe; 1080p yalnız yeri ve gücü olan telefonda seçilir, yetişemezse bir daha denenmez. stamp(g, w, h, an): resmin üstüne yazılan (kask kamerasının hız satırı). sound(): { stream, close } ya da null. track: { start, shot(ms), stop(ms) } filmin izi (film-iz.js), çizilen HER resimde yazılır. done(kayıt | null): { blob, poster (tuval), ms, w, h, type, tape }. */
export function createRecorder({ sound, done, now = () => performance.now(), doc = G.document, sizes = SIZES, stamp = null, track = null }) {
  const type = videoType(), box = {}; const memo = f => { try { return f(G.localStorage); } catch { return null; /* depo kapalı */ } }; const last = sizes.length - 1, hd = Math.max(0, sizes.findIndex(s => s[1] < FULL)); let size = memo(d => d.getItem(SMALL)) === '1' ? last : hd, big = hd > 0 && !memo(d => d.getItem(SMALL)) && G.MediaRecorder?.isTypeSupported?.(full(type)) !== false, seenH = 0, cur = size, beat = 16, seen = 0, cv = null, g = null, poster = null, best = 0, rec = null, pic = null, mic = null, tape = null, parts = [], got = 0, room = 1 / 0, t0 = 0, due = 0, count = 0, ending = false, top = LONGEST, calm = 16;
  function free() { for (const q of rec?.stream.getTracks() || []) q.stop(); mic?.close(); rec = pic = mic = null; parts = []; ending = false; }
  const R = {
    type, get on() { return !!rec && !ending; }, get time() { return rec ? Math.min(top, (now() - t0) / 1000) : 0; }, get frames() { return count; }, /** Süren ya da son filmin boyu. */ get size() { return sizes[cur]; }, /** Bu süre (sn) ve albümde bu kadar yer (bayt) için hangi boyla çekilir: [en, boy, bit/sn]. 1080p yerin yarısından çoğunu almaz. */ fit(longest = LONGEST, space = 1 / 0) { return sizes[size === hd && big && seenH >= TALL && beat < QUICK && sizes[0][2] / 8 * longest < space / 2 ? 0 : size]; }, /** Oyunun son resimlerinin aralığı (ms). */ get beat() { return beat; },
    /** Çizilen her resimde: oyun kayıttan önce de zor yetişiyorsa ilk video küçük boyla çekilir. h: resmin boyu (piksel). */
    pace(h = 0) { seenH = h; const t = now(), d = t - seen; seen = t; if (d < 500) beat += (d - beat) * 0.04; },
    /** longest: en uzun süre (sn). left: albümde kalan yer. light: 1080p istenmez (arkada dönen film). space: filme ayrılan bayt; kodlayıcı istenenden çok yazarsa film dolmadan önce biter, çekilen elden gitmez. */
    start({ longest = LONGEST, space = 1 / 0, left = space, light = false } = {}) {
      if (!type || rec) return false; if (beat > 27) size = last; top = longest; const now1 = cur = light ? size : sizes.indexOf(R.fit(longest, left)), mime = sizes[now1][1] >= FULL ? full(type) : type; calm = beat; got = 0; room = space; const [w, h, bits] = sizes[now1]; if (!cv || cv.width !== w) { cv = doc.createElement('canvas'); cv.width = w; cv.height = h; g = cv.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'low'; }
      try {
        const stream = cv.captureStream(0); pic = stream.getVideoTracks()[0]; mic = sound?.() || null; for (const q of mic?.stream.getAudioTracks() || []) stream.addTrack(q);
        rec = new G.MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bits, audioBitsPerSecond: VOICE }); const mine = rec, bag = parts = []; mine.ondataavailable = e => { if (!e.data.size) return; bag.push(e.data); got += e.data.size; if (mine === rec && got + 2 * e.data.size > room) R.stop(); };
        mine.onerror = e => { console.warn('[kayıt]', e.error?.message); R.stop(); };
        mine.onstop = async () => { const ms = R.ms || (now() - t0), n = count, shot = poster, film = tape || track?.stop(ms) || null; tape = null; free(); const raw = bag.length ? new Blob(bag, { type: type.split(';')[0] }) : null; if ((n / ms * 1000 < SLOW || beat > Math.max(18, calm * 1.15)) && ms > 2500) { if (now1 < hd) big = false; else { size = last; big = false; } memo(d => d.setItem(SMALL, now1 < hd ? '0' : '1')); } if (!raw || n <= 3) film?.drop(); done(raw && n > 3 ? { blob: await withDuration(raw, ms), poster: shot, ms, w, h, type: raw.type, tape: film } : null); };
        mine.start(top > 60 ? 5000 : room < 1 / 0 ? 1000 : undefined); /* uzun film parça parça alınır: tarayıcı bellekte biriktirmez, yeri de böyle sayılır */ t0 = now(); track?.start(); tape = null; due = count = 0; R.ms = 0; poster = null; best = 0; return true;
      } catch (e) { console.warn('[kayıt] açılamadı', e.message); free(); return false; }
    },
    /** Oyunun az önce çizdiği resim: src tuvalinin (x, y, w, h) dikdörtgeni. Kendi hızı 30 kareyi geçerse aradakiler atlanır. score: izlenen çerçevede ne kadar büyük; albümdeki küçük resim onun en iyi göründüğü andır. */
    frame(src, x, y, w, h, score = 0) {
      if (!R.on) return; const t = now() - t0; if (t >= top * 1000) return R.stop(); track?.shot(t); if (t < due - 5) return; due = Math.max(due + 1000 / FPS, t); frameOf(w, h, box); g.drawImage(src, x + box.x, y + box.y, box.w, box.h, 0, 0, cv.width, cv.height); stamp?.(g, cv.width, cv.height, t); pic.requestFrame?.(); count++;
      if (!poster || score > best * 1.12) { best = score; if (!poster) { poster = doc.createElement('canvas'); poster.width = 640; poster.height = 360; } poster.getContext('2d').drawImage(cv, 0, 0, 640, 360); }
    },
    stop() { if (!rec || ending) return; ending = true; R.ms = now() - t0; tape = track?.stop(R.ms) || null; if (rec.state === 'inactive') return; /* kaydedici hatayla durdu: elindekini verip onstop'u kendisi çağırır */ try { rec.stop(); } catch { free(); done(null); } },
  };
  return R;
}
