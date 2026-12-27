import { FAR_BONES } from '../models/lite-model.js';
import { BONE } from '../models/bike-spec.js';
import { bonesOf } from '../models/far-model.js';

/**
 * Seyrek hesaplanan duruşun arası: bir önceki duruştan yenisine her karede akan kemik satırları (far-model.js bonesOf biçimi, kemik başına 3x4).
 * Dönen parçalar akıtılmaz, döndürülür: teker, krank ve pedal her karede kendi açısından yeniden kurulur. Yoksa saniyede on duruşta teker sıçrar, ortadan akıtılırsa büzülür.
 */
const N = FAR_BONES * 12, TAU = Math.PI * 2, F = BONE.wheelF * 12, R = BONE.wheelR * 12, K = BONE.crank * 12, L = BONE.pedalL * 12, S = BONE.pedalR * 12;
/** Kemik satırlarını x ekseni çevresinde a kadar döndürür: from noktası to'ya gider ([y, z]). i: okunan, o: yazılan sıra. */
function turn(m, i, o, a, fy, fz, ty, tz) {
  const c = Math.cos(a), s = Math.sin(a), y = ty - c * fy + s * fz, z = tz - s * fy - c * fz;
  for (let r = 0; r < 12; r += 4) { const p = m[i + r + 1], q = m[i + r + 2]; m[o + r] = m[i + r]; m[o + r + 3] = m[i + r + 3] + p * y + q * z; m[o + r + 1] = p * c + q * s; m[o + r + 2] = q * c - p * s; }
}
export function createFlow() {
  const A = new Float32Array(N), B = new Float32Array(N), C = new Float32Array(N), was = { f: 0.001, r: 0.001, k: 0.001 }, to = { f: 0.001, r: 0.001, k: 0.001 }, now = { f: 0.001, r: 0.001, k: 0.001 }; let span = 0.001, o = null, set = false;
  return {
    /** Çizilecek satırlar. */ C, now, get posed() { return set; },
    /** Eskisi unutulsun: bir sonraki duruş olduğu gibi gösterilir. */ clear() { set = false; },
    /** Yeni duruş. turns: { f, r, k } ön teker, arka teker ve krankın açısı, by: son duruştan beri döndükleri (other-pose.js). gap: son duruştan beri geçen süre. */
    strike(pair, turns, by, gap) {
      bonesOf(pair, B); o = pair.bike.spec; turn(B, F, F, -turns.f, o.axleF[0], o.axleF[1], o.axleF[0], o.axleF[1]); turn(B, R, R, -turns.r, o.axleR[0], o.axleR[1], o.axleR[0], o.axleR[1]);
      if (set) { A.set(C); turn(A, F, F, -now.f, o.axleF[0], o.axleF[1], o.axleF[0], o.axleF[1]); turn(A, R, R, -now.r, o.axleR[0], o.axleR[1], o.axleR[0], o.axleR[1]); span = gap; } else { A.set(B); span = 0.001; }
      for (const n in to) { const a = set ? to[n] + by[n] : turns[n]; was[n] = set ? now[n] : a; to[n] = a; if (a > 1e3 || a < -1e3) { const w = Math.round(a / TAU) * TAU; was[n] -= w; to[n] -= w; } } set = true;
    },
    /** gap: duruştan bu yana geçen süre. Sırası gecikende beden durur, teker dönmeyi sürdürür. */
    flow(gap) {
      const e = gap / span, k = Math.min(1, e), t = Math.min(2.5, e); if (k === 1) C.set(B); else for (let i = 0; i < N; i++) C[i] = A[i] + (B[i] - A[i]) * k; if (span < 0.002) for (const n in now) now[n] = to[n]; else for (const n in now) now[n] = was[n] + (to[n] - was[n]) * t;
      const [by, bz] = o.bb, l = o.crank, c = now.k, y = Math.sin(c) * l, z = Math.cos(c) * l, a = 0.1 * Math.sin(c); turn(C, 0, K, c, by, bz, by, bz); turn(C, 0, L, a, by, bz + l, by - y, bz + z); turn(C, 0, S, a, by, bz - l, by + y, bz - z);
      turn(C, F, F, now.f, o.axleF[0], o.axleF[1], o.axleF[0], o.axleF[1]); turn(C, R, R, now.r, o.axleR[0], o.axleR[1], o.axleR[0], o.axleR[1]); return C;
    },
  };
}
