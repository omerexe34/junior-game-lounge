/**
 * Görüntü kademesi ve kare temposu. Dünya ve model modülleri `quality` nesnesini okur; kareyi ne zaman çizeceğimize `pacer` karar verir.
 * quality = { level:'low'|'mid'|'high', shadows, shadowSize, dpr, foliage 0..1, far }
 */
export const LEVELS = {
  low: { shadows: false, shadowSize: 1024, dpr: 1, foliage: 0.35, far: 420 },
  mid: { shadows: true, shadowSize: 1024, dpr: 1.5, foliage: 0.65, far: 700 },
  high: { shadows: true, shadowSize: 2048, dpr: 2, foliage: 1, far: 1100 },
};
export const TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 1100;

/** setting: 'auto' | 'low' | 'mid' | 'high' */
export function pickQuality(setting) {
  const strong = devicePixelRatio > 1 && (navigator.hardwareConcurrency || 4) >= 6;
  const level = LEVELS[setting] ? setting : TOUCH ? (strong ? 'mid' : 'low') : 'high';
  return { level, ...LEVELS[level] };
}

/**
 * Kare temposu ve uyarlanır çözünürlük. begin(t): rAF zamanı; bu karede çizilecekse geçen süreyi (sn), atlanacaksa 0 döner.
 * resize(dpr): çözünürlük değişince çağrılır.
 */
export function createPacer({ quality, resize }) {
  let last = 0, slow = 0, roof = 9, frames = 0, sum = 0;
  const S = {
    fps: 60, dpr: Math.min(devicePixelRatio || 1, quality.dpr),
    begin(t) { const raw = Math.min(0.25, (t - last) / 1000 || 0.016); last = t; S.raw = raw; return Math.min(raw, 0.05); },
    end() {
      frames++; sum += S.raw; if (sum <= 2) return;
      S.fps = frames / sum; frames = sum = 0;
      const max = Math.min(devicePixelRatio || 1, quality.dpr, roof);
      if (S.fps < 40 && S.dpr > 0.65) { if (++slow > 1) { roof = S.dpr * 0.95; /* yetişemediği çözünürlüğe geri tırmanmaz */ S.dpr = Math.max(0.65, S.dpr * 0.85); slow = 0; resize(S.dpr); } }
      else if (S.fps > 57 && S.dpr < max && --slow < -6) { S.dpr = Math.min(max, S.dpr * 1.1); slow = 0; resize(S.dpr); }
    },
    /** Oyuncu kademeyi değiştirdi. */
    reset() { S.dpr = Math.min(devicePixelRatio || 1, quality.dpr); roof = 9; slow = 0; resize(S.dpr); },
  };
  return S;
}
