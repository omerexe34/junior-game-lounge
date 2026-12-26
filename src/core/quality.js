import { MID_SCORE, gpuLevel, probeGpu } from './device.js';
/**
 * Görüntü kademesi: dünya ve model modülleri `quality` nesnesini okur. Kareyi ne zaman ve hangi netlikte çizeceğimize kademe değil, ölçü karar verir (tempo.js).
 * 'high' ayrı bir çizim yolu değildir: orta kademenin yolu (level: 'mid') daha keskin resim, daha sık çim ve daha ayrıntılı gölgeyle çizilir (rich: true). Eskiden masaüstünün ayrı yoluydu; telefonda bozuk görünür ve kasardı.
 * quality = { level:'low'|'mid', rich, name: seçilen kademe, shadows, shadowSize, dpr (üst sınır), px (çizilecek en çok piksel), foliage 0..1, far }
 */
export const LEVELS = {
  low: { shadows: false, shadowSize: 1024, dpr: 3, px: 1.2e6, foliage: 0.35, far: 420 }, // 1600x720 sınıfı
  mid: { shadows: true, shadowSize: 1024, dpr: 3, px: 1.2e6, foliage: 0.65, far: 700 },
  high: { level: 'mid', rich: true, shadows: true, shadowSize: 1024, dpr: 3, px: 2.6e6, foliage: 0.65, far: 700 }, // foliage: hazır dünya orta kademeninkidir, bitki sayısı değişmez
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
/** Ölçmeden bilinen kademe: ayar, önceki açılışın sonucu (kart aynıysa) ya da kartın adı. Bilinmiyorsa null. Sayfanın başındaki erken.js de aynı kararı bununla verir. */
export function knownLevel(setting, memo, name, touch = TOUCH) {
  if (LEVELS[setting]) return setting; if (LEVELS[memo?.level] && bareKey(memo.key) === KEY_VERSION + name) return memo.level; return gpuLevel(name) && chooseLevel({ touch, name, ...body() });
}

/**
 * setting: 'auto' | 'low' | 'mid' | 'high'. memo: { level, key } önceki açılışın sonucu; save(level, key) yenisini saklar.
 */
export function pickQuality(setting, { memo = null, save = null, touch = TOUCH, probe = probeGpu } = {}) {
  if (LEVELS[setting]) return { level: setting, name: setting, auto: false, ...LEVELS[setting] };
  const seen = probe({ needScore: n => !knownLevel(setting, memo, n, touch) }), key = KEY_VERSION + seen.name, level = knownLevel(setting, memo, seen.name, touch) || chooseLevel({ touch, score: seen.score, ...body() });
  if (memo?.level !== level || bareKey(memo?.key) !== key) save?.(level, key); return { level, name: level, auto: true, gpu: seen.name, score: seen.score, ...LEVELS[level] };
}
/** Çizilebilecek en çok milyon piksel: ekranın kendi pikselleri ile kademenin sınırından küçüğü. px: ekran kartı çok güçlüyse daha yüksek sınır. */
export const mostPixels = (q, px = q.px, w = G.innerWidth || 1280, h = G.innerHeight || 720, device = G.devicePixelRatio || 1) => Math.min(px, w * h * Math.min(device, q.dpr) ** 2) / 1e6;
/**
 * Sürerken çizilecek en çok piksel: ölçülen kartın bir kareyi HEAD ms içinde bitirdiği kadar, en çok 2,6 milyon (2400x1080'in kendisi). HEAD, 60 karenin yarısından azdır: ısınan telefonda da, gecede de sığar.
 * Yeri olmayan telefonda sınır kademenin kendi sınırı (px) kalır; oradaki netliği yine tempo seçer. b: bench.js { F, B }.
 */
const HEAD = 7; export const roomFor = (b, px) => { const mp = b?.B > 0 && b.F >= 0 ? (HEAD - b.F) / b.B * 1e6 : 0; return mp > px * 1.1 ? Math.min(2.6e6, mp) : px; };
/** En az: kısa kenar 360 piksel, toplam 0,3 milyon. Altında yazı ve uzak patika okunmaz. */
export const leastPixels = (most, w = G.innerWidth || 1280, h = G.innerHeight || 720) => Math.min(most, Math.max(0.3, 0.1296 * Math.max(w, h) / Math.max(1, Math.min(w, h))));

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
