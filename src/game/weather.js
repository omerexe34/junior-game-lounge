import { clamp, sat, smooth } from '../core/math.js';
/**
 * Hava. Çoğunlukla açıktır; arada bulut toplanır, iki üç dakikalık bir sağanak geçer, yer iki dakikada kurur. Takvim saatin işlevidir: odadaki herkes sunucunun saatiyle
 * hesaplar, ayrı bir ileti gitmez. Tek başına sürerken saat, oyuncunun toplam sürüş süresidir (store stats.time): yeni oyuncu ilk altı dakikayı hep kuru yolda geçirir.
 */
const MIN = 60e3, SLOT = 17 * MIN; // her dilimde bir sağanak
/** Bulutun yağmurdan ne kadar önce toplandığı, yerin ne kadar sürede ıslandığı ve kuruduğu (ms). */
const GATHER = 55e3, SOAK = 35e3, DRY = 2 * MIN, CLEAR = 60e3;
const hash = k => { let h = Math.imul(k | 0, 374761393) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** k. dilimin sağanağı: yağmurun başı ve sonu (ms), gücü. Kuruması da aynı dilimde biter. */
export function shower(k, o = {}) { const long = (2 + 1.8 * hash(k * 3 + 1)) * MIN, first = 6 * MIN, last = SLOT - long - DRY - 30e3; o.from = k * SLOT + first + (last - first) * hash(k * 3); o.to = o.from + long; o.power = 0.65 + 0.35 * hash(k * 3 + 2); return o; }
const _s = {};
/** ms anındaki hava: cloud göğün kapalılığı, rain yağış, wet yerin ıslaklığı; hepsi 0..1. */
export function weatherAt(ms, o = {}) {
  const k = Math.floor(ms / SLOT), s = _s.k === k ? _s : shower(k, _s), t = ms; s.k = k; /* yağmurun yeri dilim boyunca değişmez */ if (t < s.from - GATHER || t > s.to + DRY) { o.cloud = o.rain = o.wet = 0; return o; }
  o.cloud = smooth(s.from - GATHER, s.from, t) * (1 - smooth(s.to, s.to + CLEAR, t)); o.rain = s.power * smooth(s.from, s.from + 15e3, t) * (1 - smooth(s.to - 20e3, s.to, t));
  o.wet = t < s.to ? smooth(s.from, s.from + SOAK, t) : 1 - (t - s.to) / DRY; return o;
}

/** Islak yolda kalan tutunma payı. Taş ve asfalt dörtte birini, toprak, ot ve tahta üçte birini yitirir. */
const SLIPPERY = { wood: 0.65, dirt: 0.67, trail: 0.68, grass: 0.65, metal: 0.6, tile: 0.68, gravel: 0.85, sand: 1, rock: 0.72 }, STONE = 0.76;
/** Düzeyin payı: kolayda ıslak yol duyulur ama oyunu zorlaştırmaz. */
const SHARE = { kolay: 0.45, normal: 0.75, pro: 1 };
/** Tutunma çarpanı. wet: ıslaklık 0..1, level: sürüş yardımı, tyre: lastiğin ıslakta geri kazandığı pay 0..1 (data/parts.js wet). */
export const wetGrip = (mat, wet, level = 'pro', tyre = 0) => (wet > 0 ? 1 - (1 - (SLIPPERY[mat] || STONE)) * wet * (SHARE[level] ?? 1) * (1 - 0.5 * tyre) : 1);

/**
 * mode(): ayar, 'auto' | 'sunny' | 'rain'. clock(): takvimin saati (ms); odada sunucununki. shared(): odadaysak odanın havası ('auto' | 'dry' | 'rain', sahibi seçer; oyuncunun ayarı geçmez, herkes aynı havadadır), değilsek boş.
 * Değerler hedefe yumuşak gider: ayar değişince gök bir anda kararmaz. dry: başlık filmi, hep açık.
 */
export function createWeather({ mode, clock, shared = () => '' }) {
  const to = { cloud: 0, rain: 0, wet: 0 }, W = { cloud: 0, rain: 0, wet: 0, set: false, update: null }, near = (a, b, step) => a + clamp(b - a, -step, step);
  W.update = (dt, dry = false) => {
    const m = shared() || mode(); if (dry || m === 'sunny' || m === 'dry') to.cloud = to.rain = to.wet = 0; else if (m === 'rain') { to.cloud = to.wet = 1; to.rain = 0.9; } else weatherAt(clock(), to);
    if (!W.set || dry) { W.set = !dry; W.cloud = to.cloud; W.rain = to.rain; W.wet = to.wet; return W; } // başlıktan çıkışta perde kapalıdır: hava yerinde başlar
    W.cloud = near(W.cloud, to.cloud, dt / 14); W.rain = near(W.rain, W.cloud > 0.6 || !to.rain ? to.rain : 0, dt / 6); W.wet = near(W.wet, to.wet, dt / (to.wet > W.wet ? 12 : 20)); return W;
  };
  return W;
}
