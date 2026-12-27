import { MID_SCORE, gpuLevel, probeGpu } from './device.js';
/**
 * Görüntü kademesi: dünya ve model modülleri `quality` nesnesini okur. Kareyi ne zaman ve hangi netlikte çizeceğimize kademe değil, ölçü karar verir (tempo.js).
 * 'high' ayrı bir çizim yolu değildir: orta kademenin yolu (level: 'mid') daha keskin resim, daha sık çim ve daha ayrıntılı gölgeyle çizilir (rich: true). Eskiden masaüstünün ayrı yoluydu; telefonda bozuk görünür ve kasardı.
 * want: [60 karede, daha yavaşında] kare hızı seçilirken aranan netlik (milyon piksel), least: sürerken bunun altına inilmez. Yüksek seçen oyuncu keskinlik istemiştir: telefon yetişemezse resim bulanmaz, kare hızı bir basamak iner (eskiden High'da da 0,55 milyona, yani 720p'nin yarısına düşerdi).
 * quality = { level:'low'|'mid', lean (çok zayıf telefon), rich, name: seçilen kademe, shadows, shadowSize, dpr (üst sınır), px (çizilecek en çok piksel), foliage 0..1, far }
 */
export const LEVELS = {
  low: { shadows: false, shadowSize: 1024, dpr: 3, px: 1.2e6, foliage: 0.35, far: 420 }, // 1600x720 sınıfı
  mid: { shadows: true, shadowSize: 1024, dpr: 3, px: 1.2e6, want: [0.85, 0.85], least: 0.6, foliage: 0.65, far: 700 },
  high: { level: 'mid', rich: true, shadows: true, shadowSize: 1024, dpr: 3, px: 2.6e6, want: [1.35, 1.8], least: 1.25, foliage: 0.65, far: 700 }, // foliage: hazır dünya orta kademeninkidir, bitki sayısı değişmez
};
/** Kademenin çizim yolu: dünya paketi, dokular ve gölgelendiriciler buna göre seçilir. */
export const pathOf = level => LEVELS[level]?.level || level;
const G = globalThis;
export const TOUCH = !!(G.matchMedia?.('(pointer: coarse)').matches || (G.navigator?.maxTouchPoints > 1 && G.innerWidth < 1100));

/** Kademeyi seçen saf kural. d: { touch, name (ekran kartı), score (benchmark), memory (GB), cores } */
export function chooseLevel({ touch = false, name = '', score = null, memory = 8, cores = 8 } = {}) {
  let l = gpuLevel(name) ?? (score == null ? (cores >= 6 && memory >= 4 ? 'mid' : 'low') : score >= MID_SCORE ? (touch ? 'mid' : 'high') : 'low');
  if (touch && l === 'high') l = 'mid'; if (touch && l === 'mid' && (memory <= 2 || cores < 4)) l = 'low'; return l; // telefon kendiliğinden 'high' açılmaz
}
/** Aynı aygıtta ölçü yinelenmesin diye saklanan anahtar. Sondaki + / -: oyun sırasında yükseltildi / düşürüldü. */
const KEY_VERSION = 'v2|', bareKey = k => String(k || '').replace(/[+-]$/, ''), body = () => ({ memory: G.navigator?.deviceMemory || 8, cores: G.navigator?.hardwareConcurrency || 8 });
/** Belleği 2 GB ya da çekirdeği dörtten az telefon: oyunda en sade modeller, küçük dokular (models/bike.js, rider.js LEVEL). */
const lean = () => TOUCH && (body().memory <= 2 || body().cores < 4);
/** Ölçmeden bilinen kademe: ayar, önceki açılışın sonucu (kart aynıysa) ya da kartın adı. Bilinmiyorsa null. Sayfanın başındaki erken.js de aynı kararı bununla verir. */
export function knownLevel(setting, memo, name, touch = TOUCH) {
  if (LEVELS[setting]) return setting; if (LEVELS[memo?.level] && bareKey(memo.key) === KEY_VERSION + name) return memo.level; return gpuLevel(name) && chooseLevel({ touch, name, ...body() });
}

/**
 * setting: 'auto' | 'low' | 'mid' | 'high'. memo: { level, key } önceki açılışın sonucu; save(level, key) yenisini saklar.
 */
export function pickQuality(setting, { memo = null, save = null, touch = TOUCH, probe = probeGpu } = {}) {
  if (LEVELS[setting]) return { level: setting, name: setting, auto: false, lean: setting === 'low' && lean(), ...LEVELS[setting] };
  const seen = probe({ needScore: n => !knownLevel(setting, memo, n, touch) }), key = KEY_VERSION + seen.name, level = knownLevel(setting, memo, seen.name, touch) || chooseLevel({ touch, score: seen.score, ...body() });
  if (memo?.level !== level || bareKey(memo?.key) !== key) save?.(level, key); return { level, name: level, auto: true, gpu: seen.name, score: seen.score, lean: level === 'low' && lean(), ...LEVELS[level] };
}
/** Çizilebilecek en çok milyon piksel: ekranın kendi pikselleri ile kademenin sınırından küçüğü. px: ekran kartı çok güçlüyse daha yüksek sınır. */
export const mostPixels = (q, px = q.px, w = G.innerWidth || 1280, h = G.innerHeight || 720, device = G.devicePixelRatio || 1) => Math.min(px, w * h * Math.min(device, q.dpr) ** 2) / 1e6;
/** Sürerken en çok piksel, ekran kartı ölçülünce (bench.js { F, B }): gündüz bir karesi ROOMY ms'yi aşmayacak kadar. Güçlü telefon ekranın kendi piksellerine çıkar, sıcağa ve geceye yine yer kalır. memo: daha önce bir hıza yetişememiş telefonun (tries) ölçüsüne güvenilmez. */
const ROOMY = 9.5, SCREEN = 2.6e6;
export const ridePixels = (px, b, memo = null) => (b && !memo?.tries && b.B > 0 && b.F >= 0 ? Math.max(px, Math.min(SCREEN, (ROOMY - b.F) / b.B * 1e6)) : px);
/** Sakin yerlerde (başlık, dükkân, oyundaki telefonun kamerası) en çok piksel. Ne kadarına gerçekten çıkılacağına tempo karar verir (tempo.js, own). Tuval 4x yumuşatmayla milyon piksel başına 36 MB tutabilir: belleği az telefonda sınır düşüktür. */
export const roomPixels = (px, memory = body().memory) => Math.max(px, memory <= 2 ? 1.5e6 : memory <= 3 ? 2.2e6 : 3e6);
/** En az: kısa kenar 360 piksel, toplam 0,3 milyon. Altında yazı ve uzak patika okunmaz. */
export const leastPixels = (most, w = G.innerWidth || 1280, h = G.innerHeight || 720, least = 0.3) => Math.min(most, Math.max(least, 0.1296 * Math.max(w, h) / Math.max(1, Math.min(w, h))));

/**
 * Oyun sırasında toplanan kanıta göre açılış kademesi: { level, mark } ya da null. Düşürülen aygıt bir daha yükseltilmez (iki kademe arasında gidip gelmesin).
 * tally: pacer.tally (sn).
 */
export function judge(level, tally, key = '') {
  const w = tally.weak / Math.max(1, tally.time), s = tally.strong / Math.max(1, tally.time);
  if (level === 'mid' && tally.time > 60 && w > 0.5) return { level: 'low', key: bareKey(key) + '-' };
  if (level === 'low' && tally.time > 120 && s > 0.85 && !/-$/.test(key)) return { level: 'mid', key: bareKey(key) + '+' };
  return null;
}
