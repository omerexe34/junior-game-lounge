import { simplify } from './simplify.js';

const oct = (a, b, o) => { let z = 1 - Math.abs(a) - Math.abs(b); const t = Math.max(-z, 0); a += a >= 0 ? -t : t; b += b >= 0 ? -t : t; const l = Math.hypot(a, b, z) || 1; o[0] = a / l; o[1] = b / l; o[2] = z / l; return o; };
/**
 * Uzak ağın (far-model.js) ağır yarısı: bisikletle sürücünün lod 1 ağlarından ortak üçgen çorbası, sonra sadeleştirme. Yalnız dizilerle çalışır, işçide de (far-worker.js) koşar. Üreteç (core/slice.js).
 * parts: [bisiklet, sürücü] { p, n, m, uv, idx, main, scale, bone, weight }; to: sürücü kemiği -> uzak kemik; head: başın uzak kemiği; bikeBones: bisikletin kemik sayısı; hand: parmakları tutamacı kavramış elin kemikleri (core, side, arm: kol kemiklerinin sırası); targets: düzeylerin üçgeni.
 * Dönen: { pos, N, S (kemik, kemik, ağırlık), A (gölge) köşe başına; U (doku yeri, yan), tint (ağ x 256 + malzeme) üçgen başına; levels: simplify'ın dönüşü }.
 */
export function* boil({ parts, targets, to: TO, head, bikeBones: NB, hand, core: CORE, side: SIDE_N, arm: ARM }) {
  const P = [], N = [], U = [], S = [], A = [], grp = [], heavy = [], I = [], tint = [], seen = new Map(), n3 = [0, 0, 0], v3 = [0, 0, 0];
  for (const [q, { p, n, m, uv, idx, main, scale, bone, weight }] of parts.entries()) {
    const to = new Int32Array(p.length / 4).fill(-1), GRID = 4096, HALF = 2048;
    const add = v => { // aynı yerdeki köşeler birleşir: dikiş yerinden açılmasın
      let b0, b1 = 0, w = 1; if (q) { const j = v * 4; b0 = TO[bone[j]]; w = weight[j]; let w1 = 0; for (let i = 1; i < 4; i++) { const b = TO[bone[j + i]], x = weight[j + i]; if (b === b0) w += x; else if (x > w1) { b1 = b; w1 = x; } } w = w / (w + w1 || 1); if (w1 === 0) b1 = b0; } else b0 = b1 = m[v * 4 + 2] < NB ? m[v * 4 + 2] : 0;
      const j = v * 4, key = (((q ? 63 : b0) * GRID + Math.round(p[j] / 20) + HALF) * GRID + Math.round(p[j + 1] / 20) + HALF) * GRID + Math.round(p[j + 2] / 20) + HALF; oct(n[v * 2] / 32767, n[v * 2 + 1] / 32767, n3); let k = seen.get(key); v3[0] = p[j] * scale; v3[1] = p[j + 1] * scale; v3[2] = p[j + 2] * scale; if (q) curl(bone, weight, j);
      if (k === undefined) { k = grp.length; seen.set(key, k); P.push(...v3); N.push(0, 0, 0); S.push(b0, b1, w); A.push(m[j + 1]); grp.push(q ? 99 : b0); heavy.push(q ? (b0 === head ? 5 : 1.6) : 1); } for (let i = 0; i < 3; i++) N[k * 3 + i] += n3[i]; return k;
    };
    const curl = (S, K, j) => { // parmakları kapatır
      let on = 0; for (let i = 0; i < 4; i++) { const b = S[j + i] - CORE; if (b >= 0 && b % SIDE_N >= ARM && K[j + i]) on = 1; } if (!on) return; const [x, y, z] = v3, [e, f, g] = n3; let w = 0; v3.fill(0); n3.fill(0);
      for (let i = 0; i < 4; i++) { const k = K[j + i], M = S[j + i] * 16; if (!k) continue; w += k; for (let c = 0; c < 3; c++) { v3[c] += k * (hand[M + c] * x + hand[M + 4 + c] * y + hand[M + 8 + c] * z + hand[M + 12 + c]); n3[c] += k * (hand[M + c] * e + hand[M + 4 + c] * f + hand[M + 8 + c] * g); } } for (let c = 0; c < 3; c++) v3[c] /= w;
    };
    for (let i = 0; i < main; i += 3) { for (let j = 0; j < 3; j++) { const v = idx[i + j]; if (to[v] < 0) to[v] = add(v); I.push(to[v]); } const v = idx[i], w = idx[i + 1], x = idx[i + 2]; tint.push(q * 256 + m[v * 4]); U.push((uv[v * 2] + uv[w * 2] + uv[x * 2]) / 196605, (uv[v * 2 + 1] + uv[w * 2 + 1] + uv[x * 2 + 1]) / 196605, n[v * 2] + n[w * 2] + n[x * 2]); if (i % 2400 === 2397) yield; }
  } yield;
  const pos = Float32Array.from(P), levels = yield* simplify({ P: pos, I: Uint32Array.from(I), group: grp, tint, heavy, targets }); return { pos, N: Float32Array.from(N), U: Float32Array.from(U), S: Float32Array.from(S), A: Uint8Array.from(A), tint: Uint16Array.from(tint), levels };
}
