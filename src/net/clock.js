import { PING, PONG, get32, put32 } from './codec.js';

const KEEP = 18, JUMP = 80, SLIP = 60; // en iyisi seçilen son ölçüm sayısı; saat bundan çok kaymışsa (ms) yumuşatılmadan düzeltilir; iki ölçüm yol sürelerinin açıklayamayacağı kadar ayrıysa saatlerden biri sıçramıştır

/**
 * Sunucunun saati. Her yanıt bir ölçümdür: yolun iki yanı eşit sayılır; en çabuk dönen yanıt en az yanılandır, o kullanılır.
 * Arada bir gelen küçük düzeltmeler dörtte bir payla işlenir ki öbür sürücüler ekranda sıçramasın.
 */
export function createClock(local = () => performance.now()) {
  let offset = 0, rtt = 0, ready = false, seen = [], exact = 0; // exact: bu kadar ölçüm yumuşatılmadan işlenir
  return {
    /** Yollanacak ölçüm iletisi. İlk saniyede üç dört kez, sonra birkaç saniyede bir. */
    ping() { const b = new Uint8Array(5); b[0] = PING; put32(b, 1, local()); return b; },
    /** Sunucunun yanıtı işlendiyse true. */
    pong(b) {
      if (b[0] !== PONG || b.length !== 13) return false; const now = local(), took = (now - get32(b, 1)) % 4294967296, trip = took < 0 ? took + 4294967296 : took; if (trip > 20000) return false;
      const m = { trip, offset: new DataView(b.buffer, b.byteOffset).getFloat64(5, true) + trip / 2 - now }; if (seen.some(s => Math.abs(s.offset - m.offset) > (s.trip + trip) / 2 + SLIP)) seen = []; // uyuyan telefonun saati durur: eski ölçümler artık yanlıştır
      seen.push(m); if (seen.length > KEEP) seen.shift();
      const best = seen.reduce((a, m) => (m.trip < a.trip ? m : a)), d = best.offset - offset; offset += !ready || exact > 0 || Math.abs(d) > JUMP ? d : d / 4; if (exact) exact--; rtt = best.trip; ready = true; return true;
    },
    /** Yarışın ışıkları yanmadan: sıradaki ölçümler düzeltmeyi bekletmesin, herkes aynı anda kalksın. */
    sharpen(n) { exact = n; },
    /** Yeniden bağlanınca: yol değişmiş olabilir, eski ölçümler atılır. */
    reset() { seen = []; ready = false; },
    now: () => local() + offset, get rtt() { return rtt; }, get ready() { return ready; },
  };
}
/**
 * Karenin saati. Karenin işi ekranın vuruşundan 0-10 ms sonra, her seferinde başka bir anda başlar, dünya ise düzgün adımla ilerler; sürücüler ölçülen saatle gösterilirse
 * yan yana gidilirken 5-10 cm titrer. Bu saat dünyanın adımıyla ilerler, gerçeğe yavaşça çekilir. now: ölçülen saat, step: dünyanın adımı (ms).
 */
export function createBeat() { let at = 0; return (now, step) => { const next = at + step, d = now - next; return at = Math.abs(d) > 100 ? now : next + d * (1 - Math.exp(-step / 500)); }; }
/** PING'in yanıtı (sunucu yazar). */
export function pong(ping, now) { const b = new Uint8Array(13); b.set(ping.subarray(0, 5)); b[0] = PONG; new DataView(b.buffer).setFloat64(5, now, true); return b; }

// Oyunun günü (world/environment.js): bir saat 300 saniyede geçer, karanlıkta (20:05-06:19) dört kat hızlı. Bütün gün 82 dakikadır.
const HOUR = 300e3, DAWN = 6.31, DUSK = 20.09, FAST = 4, WHOLE = (DUSK - DAWN) * HOUR + (24 - DUSK + DAWN) * HOUR / FAST;
/** Odanın saati: hour'da başlayan gün ms sonra kaçı gösterir. Herkes sunucunun saatiyle hesaplar, odadaki bütün telefonlarda güneş aynı yerdedir. */
export function hourAt(hour, ms) {
  let h = (hour % 24 + 24) % 24, left = Math.max(0, ms) % WHOLE; for (let i = 0; i < 5; i++) {
    const dark = h < DAWN || h >= DUSK, pace = dark ? HOUR / FAST : HOUR, end = dark ? (h < DAWN ? DAWN : DAWN + 24) : DUSK; if (left < (end - h) * pace) return (h + left / pace) % 24; left -= (end - h) * pace; h = end % 24;
  } return h;
}
