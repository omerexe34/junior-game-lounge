import { TAU, clamp } from '../core/math.js';

/**
 * Birlikte sürüşün ortak dili: oyun (src/net), sunucu (server/) ve sınamalar bu dosyayı okur. Bütün iletiler docs/ONLINE.md'de.
 * Saniyede on iki kez giden durum ikilidir, seyrek iletiler JSON yazısıdır. İkilinin ilk baytı türüdür; sayılar küçük uçludur (little endian).
 *   STATE   oyun -> sunucu   tür, bir ya da birkaç durum (eskiden yeniye, en çok PACK)
 *   STATES  sunucu -> oyun   tür, saat (4), sayı, sonra her durum için: sürücünün yeri (seat), durumu; bir sürücünün birkaç durumu art arda gelebilir
 *   PING    oyun -> sunucu   tür, oyunun saati (4)
 *   PONG    sunucu -> oyun   tür, oyunun saati (4), sunucunun saati (8, float64 ms)
 *   VOICE   oyun -> sunucu   tür, baş (alt iki bit çerçeve sayısı 1-3, START konuşma başladı, END bitti), ilk çerçevenin numarası (2), sonra her çerçeve için: boyu (2), Opus baytları
 *   VOICES  sunucu -> oyun   tür, konuşanın yeri (seat), gerisi VOICE'unki. Yalnız hello iletisinde voice diyen oyuna gider: eskisi bunu bilmez
 *   DOTS    sunucu -> oyun   açık şehrin haritası: tür, şehirde kaç kişi (2), nokta sayısı (2), sonra her nokta: sürücünün şehirdeki numarası, x, z (2'şer bayt; yer 25 cm adımla). Yalnız hello iletisinde city diyen oyuna gider
 * Biçim değişirse PROTOCOL artar: sunucu bilmediği sürümü "update" ile geri çevirir, o oyun yalnız başına sürmeye devam eder.
 */
export const PROTOCOL = 1, STATE = 1, STATES = 2, PING = 3, PONG = 4, VOICE = 5, VOICES = 6, DOTS = 7;
export const SEATS = 16, /** Açık şehirde bir telefona aynı anda tanıtılan en çok sürücü (server/src/city.js). */ BESIDE = 24, /** Haritadaki bir noktanın boyu (bayt). */ DOT = 6, /** Saniyede en çok durum. */ RATE = 12, /** Bir durumun boyu (bayt). */ SIZE = 26, HEAD = 6, /** Bir iletide en çok durum. */ PACK = 3;
/** Odanın havası: arada yağar, hep kuru, hep yağmurlu. */
export const RAINS = ['auto', 'dry', 'rain'];
/** Hazır sözler; iletide sırası gider, her oyuncu kendi dilinde okur: t(CALLS[i]). */
export const CALLS = ['Nice!', 'Follow me', 'Race?', 'Wait', 'Again!', 'Sorry'];

// Sıraları iletinin parçasıdır: yenisi sona eklenir, eskisinin yeri değişmez
export const MODES = ['ride', 'walk', 'crash'], TRICKS = [null, 'barspin', 'tailwhip', 'nohander', 'superman', 'cancan', 'nofoot', 'tabletop', 'xup', 'onehand', 'whip'], FLAGS = ['air', 'pedal', 'brake', 'stairs', 'skid', 'still'];
const VEL = 0.25, STEER = 1.6; // m/s adım; gidonun iki yana en büyük açısı (rad)

export const put16 = (b, o, v) => { b[o] = v; b[o + 1] = v >> 8; };
const put24 = (b, o, v) => { b[o] = v; b[o + 1] = v >> 8; b[o + 2] = v >> 16; };
export const put32 = (b, o, v) => { v |= 0; b[o] = v; b[o + 1] = v >> 8; b[o + 2] = v >> 16; b[o + 3] = v >> 24; };
const get16 = (b, o) => b[o] | b[o + 1] << 8, get24 = (b, o) => (b[o] << 8 | b[o + 1] << 16 | b[o + 2] << 24) >> 8, get8 = (b, o) => b[o] << 24 >> 24;
export const get32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const cm = v => clamp(Math.round(v * 100), -8388608, 8388607), small = (v, step) => clamp(Math.round(v / step), -127, 127), turn = a => Math.round(a / TAU * 65536), half = v => Math.round(clamp(v, 0, 1) * 15);
const angle = v => (v << 16 >> 16) / 65536 * TAU;

/**
 * Durumu yazar. s: { t, x, y, z, vx, vy, vz, yaw, pitch, lean, steer, crouch, manual, mode, trick, k, spin, compF, compR, air, pedal, brake, stairs, skid, still }.
 * t sunucu saati (ms); yaw pitch lean görünen bisikletin açıları; spin hareketin döndürdüğü parçanın açısı (barspin: gidon, tailwhip: kadro, tabletop: yatış, whip: arkanın savruluşu, + sola);
 * still: duruyorum, yeniden kımıldayana dek seyrek yazacağım (karşıdaki beni kopmuş sanmasın).
 */
export function writeState(s, b, o = 0) {
  put16(b, o, Math.round(s.t)); put24(b, o + 2, cm(s.x)); put24(b, o + 5, cm(s.y)); put24(b, o + 8, cm(s.z)); b[o + 11] = small(s.vx, VEL); b[o + 12] = small(s.vy, VEL); b[o + 13] = small(s.vz, VEL);
  put16(b, o + 14, turn(s.yaw)); put16(b, o + 16, turn(s.pitch)); put16(b, o + 18, turn(s.lean)); b[o + 20] = small(s.steer, STEER / 127); b[o + 21] = half(s.crouch) | half(s.manual) << 4;
  let f = Math.max(0, MODES.indexOf(s.mode)); for (let i = 0; i < FLAGS.length; i++) if (s[FLAGS[i]]) f |= 4 << i; b[o + 22] = f;
  b[o + 23] = Math.max(0, TRICKS.indexOf(s.trick ?? null)) | half(s.k || 0) << 4; b[o + 24] = turn(s.spin || 0) >> 8; b[o + 25] = half(s.compF) | half(s.compR) << 4; return o + SIZE;
}
/** Durumu out nesnesine okur. now: alıcının bildiği sunucu saati; durumun 16 bitlik saati buna en yakın ana açılır. */
export function readState(b, o, now, out = {}) {
  out.t = openTime(get16(b, o), now); out.x = get24(b, o + 2) / 100; out.y = get24(b, o + 5) / 100; out.z = get24(b, o + 8) / 100; out.vx = get8(b, o + 11) * VEL; out.vy = get8(b, o + 12) * VEL; out.vz = get8(b, o + 13) * VEL;
  out.yaw = angle(get16(b, o + 14)); out.pitch = angle(get16(b, o + 16)); out.lean = angle(get16(b, o + 18)); out.steer = get8(b, o + 20) / 127 * STEER; out.crouch = (b[o + 21] & 15) / 15; out.manual = (b[o + 21] >> 4) / 15;
  const f = b[o + 22]; out.mode = MODES[f & 3] || 'ride'; for (let i = 0; i < FLAGS.length; i++) out[FLAGS[i]] = !!(f & 4 << i);
  out.trick = TRICKS[b[o + 23] & 15] || null; out.k = (b[o + 23] >> 4) / 15; out.spin = get8(b, o + 24) / 128 * Math.PI; out.compF = (b[o + 25] & 15) / 15; out.compR = (b[o + 25] >> 4) / 15; return out;
}
/** 16 bitlik saat -> now'a en yakın tam an (ms). */
export const openTime = (t, now) => { const n = Math.round(now); return n - ((n - t) << 16 >> 16); };

/* ---- Ses: 60 ms'lik Opus çerçeveleri, üçü bir iletide (saniyede 5,6 ileti) ---- */
export const FRAME = 0.06, FRAMES = 3, START = 64, END = 128, /** Bir ses iletisinin en büyük boyu (bayt); 20 kbit/s'de olağanı 450. */ VOICE_MAX = 1000;
export function packVoice(seq, frames, flags = 0) {
  const b = new Uint8Array(frames.reduce((n, f) => n + 2 + f.length, 4)); b[0] = VOICE; b[1] = frames.length | flags; put16(b, 2, seq); let o = 4; for (const f of frames) { put16(b, o, f.length); b.set(f, o + 2); o += 2 + f.length; } return b;
}
/** Çerçeveleri gezer: each(numara, baytlar). o: başın yeri (VOICE'ta 1, VOICES'ta 2). Dönen: baş ya da ileti bozuksa -1 (o zaman each hiç çağrılmaz). */
export function eachFrame(b, o, each) {
  const f = b[o], n = f & 3; if (!n || f & 60 || b.length < o + 3) return -1; let p = o + 3; for (let i = 0; i < n; i++) { const l = p + 2 <= b.length ? get16(b, p) : 0; if (!l) return -1; p += 2 + l; } if (p !== b.length) return -1;
  if (each) for (let i = 0, q = o + 3, seq = get16(b, o + 1); i < n; i++) { const l = get16(b, q); each(seq + i & 65535, b.subarray(q + 2, q + 2 + l)); q += 2 + l; } return f;
}

/** STATES iletisini gezer: each(seat, konum) her durum için bir kez; durumu readState(b, konum, saat) okur. Dönen: sunucunun o anki saatinin alt 32 biti; ileti bozuksa -1. */
export function eachState(b, each) {
  const n = b[5]; if (b[0] !== STATES || b.length !== HEAD + n * (SIZE + 1)) return -1; for (let i = 0, o = HEAD; i < n; i++, o += SIZE + 1) each(b[o], o + 1); return get32(b, 1);
}

/** DOTS iletisini gezer: each(numara, x, z). Dönen: şehirde kaç kişi olduğu; ileti bozuksa -1. */
export function eachDot(b, each) {
  const n = b.length < 5 ? -1 : get16(b, 3); if (b[0] !== DOTS || b.length !== 5 + n * DOT) return -1; for (let i = 0, o = 5; i < n; i++, o += DOT) each(get16(b, o), (get16(b, o + 2) << 16 >> 16) / 4, (get16(b, o + 4) << 16 >> 16) / 4); return get16(b, 1);
}

/**
 * Bir hattın sunucuya yollanan tanımı: adı, altın süresi, kapılarının yeri (10 cm). Sunucu haritayı bilmez: inilebilecek en kısa süreyi buradan hesaplar,
 * dereceleri de tanımın özetine yazar. Böylece harita değişince sunucuyu yenilemek gerekmez; yolu değişen hattın listesi kendiliğinden baştan başlar.
 */
export const courseOf = race => ({ id: race.id, gold: +(race.times0 || race.times).gold.toFixed(1), pts: race.points.map(p => [+p.x.toFixed(1), +p.z.toFixed(1)]) });
