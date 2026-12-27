import { BONE } from './bike-spec.js';
import { simplify } from './simplify.js';

const WHEELS = [BONE.wheelF, BONE.wheelR], RIM = 0.8, INNER = 0.79, HUB = 0.4, TYRE = [20, 16, 10]; // RIM: yarıçapın bu katından dıştaki üçgenler lastiktir; INNER: kurulan lastiğin iç kenarı; HUB: sade düzeylerde tekerin ancak bu kadar içi (göbek, disk) kalır, jantın halkası çökünce tekere giren kirişler oluyordu; TYRE: düzeylerde lastiğin köşesi (köşe başına dört üçgen)
/** Bisiklet kemiklerinin önemi (sade düzeylerde). */
const HEAVY = Object.entries({ frame: 3, steer: 6, lowers: 5, wheelF: 0.6, wheelR: 0.6, arm: 3, stay: 3, rock: 0.8, shockA: 0.4, shockB: 0.2, spring: 0.3, crank: 0.8, pedalL: 0.6, pedalR: 0.6, leverL: 0.1, leverR: 0.1, cage: 0.4, seat: 3 }).reduce((L, [n, w]) => { L[BONE[n]] = w; return L; }, []);

const oct = (a, b, o) => { let z = 1 - Math.abs(a) - Math.abs(b); const t = Math.max(-z, 0); a += a >= 0 ? -t : t; b += b >= 0 ? -t : t; const l = Math.hypot(a, b, z) || 1; o[0] = a / l; o[1] = b / l; o[2] = z / l; return o; };
/**
 * Uzak ağın (far-model.js) ağır yarısı: bisikletle sürücünün lod 1 ağlarından ortak üçgen çorbası, sonra sadeleştirme. Yalnız dizilerle çalışır, işçide de (far-worker.js) koşar. Üreteç (core/slice.js).
 * parts: [bisiklet, sürücü] { p, n, m, uv, idx, main, scale, bone, weight }; to: sürücü kemiği -> uzak kemik; head: başın uzak kemiği; bikeBones: bisikletin kemik sayısı; targets: düzeylerin üçgeni.
 * Dönen: { pos, N, S (kemik, kemik, ağırlık), A (gölge) köşe başına; U (doku yeri, yan), tint (ağ x 256 + malzeme) üçgen başına; levels: simplify'ın dönüşü }.
 */
export function* boil({ parts, targets, to: TO, head, bikeBones: NB }) {
  const P = [], N = [], U = [], S = [], A = [], grp = [], heavy = [], I = [], tint = [], seen = new Map(), n3 = [0, 0, 0];
  for (const [q, { p, n, m, uv, idx, main, scale, bone, weight }] of parts.entries()) {
    const to = new Int32Array(p.length / 4).fill(-1), GRID = 4096, HALF = 2048;
    const add = v => { // aynı yerdeki köşeler birleşir: dikiş yerinden açılmasın
      let b0, b1 = 0, w = 1; if (q) { const j = v * 4; b0 = TO[bone[j]]; w = weight[j]; let w1 = 0; for (let i = 1; i < 4; i++) { const b = TO[bone[j + i]], x = weight[j + i]; if (b === b0) w += x; else if (x > w1) { b1 = b; w1 = x; } } w = w / (w + w1 || 1); if (w1 === 0) b1 = b0; } else b0 = b1 = m[v * 4 + 2] < NB ? m[v * 4 + 2] : 0;
      const j = v * 4, key = (((q ? 63 : b0) * GRID + Math.round(p[j] / 20) + HALF) * GRID + Math.round(p[j + 1] / 20) + HALF) * GRID + Math.round(p[j + 2] / 20) + HALF; oct(n[v * 2] / 32767, n[v * 2 + 1] / 32767, n3); let k = seen.get(key);
      if (k === undefined) { k = grp.length; seen.set(key, k); P.push(p[j] * scale, p[j + 1] * scale, p[j + 2] * scale); N.push(0, 0, 0); S.push(b0, b1, w); A.push(m[j + 1]); grp.push(q ? 99 : b0); heavy.push(q ? (b0 === head ? 5 : 1.6) : 1); } for (let i = 0; i < 3; i++) N[k * 3 + i] += n3[i]; return k;
    };
    for (let i = 0; i < main; i += 3) { for (let j = 0; j < 3; j++) { const v = idx[i + j]; if (to[v] < 0) to[v] = add(v); I.push(to[v]); } const v = idx[i], w = idx[i + 1], x = idx[i + 2]; tint.push(q * 256 + m[v * 4]); U.push((uv[v * 2] + uv[w * 2] + uv[x * 2]) / 196605, (uv[v * 2 + 1] + uv[w * 2 + 1] + uv[x * 2 + 1]) / 196605, n[v * 2] + n[w * 2] + n[x * 2]); if (i % 2400 === 2397) yield; }
  } yield;
  // İlk düzey bütün ağın sadesidir. Ötekiler onun lastiksiz hâlinden iner, lastik yuvarlak kurulur: çökertilen halka yedi köşeli kalıyor, lastik incelip kopuyordu. İnce parçaların (çatal, gidon, kadro) hatası ağır sayılır, yoksa önce onlar silinir
  const [whole] = yield* simplify({ P: Float32Array.from(P), I: Uint32Array.from(I), group: grp, tint, heavy, targets: targets.slice(0, 1) }), rest = [], tyres = [], levels = [whole], area = (a, b, c) => Math.hypot((P[b + 1] - P[a + 1]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c + 1] - P[a + 1]), P[b] - P[a], P[c] - P[a]);
  for (const bone of WHEELS) {
    let y0 = 9, y1 = -9, z0 = 9, z1 = -9, wide = 0; for (let v = 0; v < S.length / 3; v++) if (S[v * 3] === bone && grp[v] === bone) { y0 = Math.min(y0, P[v * 3 + 1]); y1 = Math.max(y1, P[v * 3 + 1]); z0 = Math.min(z0, P[v * 3 + 2]); z1 = Math.max(z1, P[v * 3 + 2]); } const y = (y0 + y1) / 2, z = (z0 + z1) / 2, r = (y1 - y0 + z1 - z0) / 4, far = v => Math.hypot(P[v * 3 + 1] - y, P[v * 3 + 2] - z);
    const mine = new Map(); let best = 0, coat = 0; for (const t of whole.left) { const v = [0, 1, 2].map(k => whole.I[t * 3 + k]); if (v.some(k => grp[k] !== bone || far(k) < r * RIM)) continue; const a = area(...v.map(k => k * 3)), n = (mine.get(tint[t]) || 0) + a; mine.set(tint[t], n); if (n > best) { best = n; coat = tint[t]; } for (const k of v) wide = Math.max(wide, Math.abs(P[k * 3])); } if (best) tyres.push({ bone, y, z, r, wide, coat, far });
  }
  for (const t of whole.left) { const v = [0, 1, 2].map(k => whole.I[t * 3 + k]), q = tyres.find(q => q.bone === grp[v[0]]); if (!q || v.every(k => q.far(k) < q.r * HUB)) rest.push(t); } yield;
  if (targets.length > 1) {
    const cut = yield* simplify({ P: Float32Array.from(P), I: Uint32Array.from(rest.flatMap(t => [whole.I[t * 3], whole.I[t * 3 + 1], whole.I[t * 3 + 2]])), group: grp, tint: rest.map(t => tint[t]), heavy: heavy.map((w, v) => (grp[v] < HEAVY.length ? HEAVY[grp[v]] : w)), targets: targets.slice(1).map((n, k) => n - tyres.length * TYRE[k] * 4) }); yield;
    cut.forEach(({ left, I: J }, k) => {
      const at = tint.length, idx = [], n = TYRE[k], out = left.map((_, i) => at + i); for (const t of left) { idx.push(J[t * 3], J[t * 3 + 1], J[t * 3 + 2]); tint.push(tint[rest[t]]); const u = rest[t] * 3; U.push(U[u], U[u + 1], U[u + 2]); }
      for (const q of tyres) { const o = P.length / 3; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); for (const [x, m] of [[-q.wide, INNER], [0, 1.012], [q.wide, INNER]]) { P.push(x, q.y + c * q.r * m, q.z + d * q.r * m); N.push(Math.sign(x), x ? c * 0.3 : c, x ? d * 0.3 : d); S.push(q.bone, q.bone, 1); A.push(255); } const e = o + i * 3, f = o + (i + 1) % n * 3; for (const t of [[e, f + 1, e + 1], [e, f, f + 1], [e + 1, f + 2, e + 2], [e + 1, f + 1, f + 2]]) { idx.push(...t); out.push(tint.length); tint.push(q.coat); U.push(0, 0, 0); } } }
      const all = new Uint32Array(tint.length * 3); all.set(idx, at * 3); levels.push({ left: out, I: all });
    });
  }
  return { pos: Float32Array.from(P), N: Float32Array.from(N), U: Float32Array.from(U), S: Float32Array.from(S), A: Uint8Array.from(A), tint: Uint16Array.from(tint), levels };
}
