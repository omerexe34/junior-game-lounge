import * as THREE from 'three';
import { AT, GLSL_LAMP, GLSL_OUT, GLSL_PACK, GLSL_VERTEX_LIGHT, PK, SUN_TEX, glslSun } from './lite-glsl.js';
/**
 * Telefon yolunun arazisi. Masaüstünde piksel başına yapılan karışım (sekiz katman, üç gürültü ölçeği) burada yüklenirken bir kez hesaplanır:
 *  - zemin haritası: metre başına bir nokta, ortalama renk (karekök uzayında) + sert zemin payı (yol, patika, kaya)
 *  - köşe verisi: çevredeki yumuşak (ot, kum) ve sert katman ile renkleri; keskin yol kenarı bunlardan çizilir
 * Piksel: harita + çoğu yerde bir, geçişlerde iki ayrıntı okuması + güneş haritası.
 */
const G = 0, D = 1, S = 3, R = 4, CO = 6, AS = 7; // GROUND_LAYERS (materials.js) içindeki sıralar: ot, toprak, kum, kaya, parke, asfalt
/** Katmanların ortalama yüksekliği: karışımda çukur dolgu altta kalsın diye (masaüstündeki c.a'nın ortalaması). */
const LIFT = [0.42, 0.45, 0.45, 0.4, 0.5, 0.45, 0.6, 0.45], WHITE = [1, 1, 1];
const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v), step = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); }, byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);

/**
 * Bir noktanın rengi. Doğal geçişler masaüstündeki parçayla aynıdır (terrain.js): dik yerde kaya, çimde açılmış toprak, kıyıda kum, kuru ot tonu.
 * avg: katman başına ortalama renk (karekök), macro: 256² RGBA gürültü. Dönen işlev ağırlıkları (w) değiştirir ve sonucu out'a yazar.
 */
export function groundTint(avg, macro) {
  const M = macro.data, MS = macro.size, MM = MS - 1, C = avg.map(c => c.map(v => v * v)), out = { soft: [0, 0, 0], hard: [0, 0, 0], share: 0, top: D, sand: false };
  /** Gürültünün bir kanalı, iki doğrusal süzme ile. u, v: doku noktası biriminde. */
  const tap = (u, v, c) => { const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, a = (y & MM) * MS, b = ((y + 1) & MM) * MS, p = x & MM, q = (x + 1) & MM; return ((M[(a + p) * 4 + c] * (1 - fx) + M[(a + q) * 4 + c] * fx) * (1 - fy) + (M[(b + p) * 4 + c] * (1 - fx) + M[(b + q) * 4 + c] * fx) * fy) / 255; };
  return (w, tint, X, Z, h, ny, nz, shade) => {
    const bu = X * 0.0043 * MS, bv = Z * 0.0043 * MS, mu = X * 0.021 * MS, mv = Z * 0.021 * MS, fu = X * 0.11 * MS, fv = Z * 0.11 * MS, midR = tap(mu, mv, 0), fineG = tap(fu, fv, 1), m = midR * 0.55 + tap(bu, bv, 1) * 0.25 + fineG * 0.2, steep = 1 - ny;
    const rk = step(0.13, 0.27, steep + (m - 0.5) * 0.22); w[R] += (w[G] + w[D] * 0.75) * rk; w[G] *= 1 - rk; w[D] *= 1 - 0.75 * rk; const beach = step(2.6, 1.3, h + (m - 0.5) * 1.6); w[S] += w[G] * beach; w[G] *= 1 - beach;
    const bare = step(0.6, 0.74, tap(mu, mv, 2) * 0.6 + tap(fu, fv, 0) * 0.4) * 0.85; w[D] += w[G] * bare; w[G] *= 1 - bare; const cliff = step(0.34, 0.5, steep); for (let k = 0; k < 8; k++) w[k] *= 1 - cliff; w[R] += cliff;
    let fs = 0, fh = 0, top = 0, id = D, s0 = 0, s1 = 0, s2 = 0, h0 = 0, h1 = 0, h2 = 0;
    for (let k = 0; k < 8; k++) {
      const f = w[k] * w[k] * (0.12 + LIFT[k]), c = C[k]; if (f <= 0) continue;
      if (k === G || k === S) { fs += f; s0 += c[0] * f; s1 += c[1] * f; s2 += c[2] * f; } else { fh += f; h0 += c[0] * f; h1 += c[1] * f; h2 += c[2] * f; if (f > top) { top = f; id = k; } }
    }
    if (fs > 1e-5) { s0 /= fs; s1 /= fs; s2 /= fs; } else [s0, s1, s2] = C[G]; if (fh > 1e-5) { h0 /= fh; h1 /= fh; h2 /= fh; } else [h0, h1, h2] = C[D];
    const dry = step(0.2, 0.7, tap(bu, bv, 0) * 0.55 + tap(mu, mv, 1) * 0.45 + nz * 0.28), gk = fs > 1e-5 ? w[G] / (w[G] + w[S]) : 1, rock = id === R ? 1 : 0, v = (1 + ((midR - 0.5) * 0.34 + (fineG - 0.5) * 0.22) * (1 - 0.25 * (w[CO] + w[AS]))) * shade, o = out.soft, q = out.hard;
    o[0] = s0 * (1 + (-0.2 + 0.7 * dry) * gk) * v * tint[0]; o[1] = s1 * (1 + (-0.1 + 0.3 * dry) * gk) * v * tint[1]; o[2] = s2 * (1 + (-0.26 + 0.38 * dry) * gk) * v * tint[2];
    q[0] = h0 * (1 + 0.02 * rock) * v * tint[0]; q[1] = h1 * (1 - 0.13 * rock) * v * tint[1]; q[2] = h2 * (1 - 0.38 * rock) * v * tint[2];
    out.share = fh / Math.max(fs + fh, 1e-6); out.top = id; out.sand = w[S] > w[G]; return out;
  };
}

/**
 * hm: yükseklik haritası (2 m). idx: 1 m'lik W x H tür numaraları. kinds: [{ layer, tint: [r, g, b] }].
 * Dönen: { base (RGBA8), soft, hard (RGB8), kind (baskın sert katman, +8: kum) }; hepsi W x H.
 */
export function bakeGround({ hm, idx, W, H, kinds, avg, macro }) {
  const { nx, nz, data, cell } = hm, n = nx * nz, base = new Uint8Array(W * H * 4), soft = new Uint8Array(W * H * 3), hard = new Uint8Array(W * H * 3), kind = new Uint8Array(W * H), NY = new Float32Array(n), NZ = new Float32Array(n), low = blurHeights(hm);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = data[j * nx + Math.max(0, i - 1)] - data[j * nx + Math.min(nx - 1, i + 1)], b = data[Math.max(0, j - 1) * nx + i] - data[Math.min(nz - 1, j + 1) * nx + i], l = 1 / Math.hypot(a, 2 * cell, b); NY[j * nx + i] = 2 * cell * l; NZ[j * nx + i] = b * l;
  }
  const w = new Float32Array(8), KL = kinds.map(k => k.layer), KT = kinds.map(k => k.tint), GW = [14, 28, 14, 28, 87, 28, 14, 28, 14], tint = [1, 1, 1], ink = groundTint(avg, macro), kx = (nx - 1) / W, kz = (nz - 1) / H; // çekirdek toplamı 255
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, me = idx[o], xa = x ? -1 : 0, xb = x < W - 1 ? 1 : 0, ya = y ? -W : 0, yb = y < H - 1 ? W : 0; w.fill(0);
    if (idx[o + ya + xa] === me && idx[o + ya] === me && idx[o + ya + xb] === me && idx[o + xa] === me && idx[o + xb] === me && idx[o + yb + xa] === me && idx[o + yb] === me && idx[o + yb + xb] === me) { const t = KT[me]; w[KL[me]] = 1; tint[0] = t[0]; tint[1] = t[1]; tint[2] = t[2]; }
    else { // hafif bulanıklık: basamak basamak kenar olmasın
      tint[0] = tint[1] = tint[2] = 0; let c = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++, c++) { const k = idx[o + (q < 0 ? ya : q ? yb : 0) + (p < 0 ? xa : p ? xb : 0)], g = GW[c] / 255, t = KT[k]; w[KL[k]] += g; tint[0] += t[0] * g; tint[1] += t[1] * g; tint[2] += t[2] * g; }
    }
    const u = (x + 0.5) * kx, v = (y + 0.5) * kz, gx = Math.min(nx - 2, u | 0), gz = Math.min(nz - 2, v | 0), fx = u - gx, fz = v - gz, a = gz * nx + gx, wa = (1 - fx) * (1 - fz), wb = fx * (1 - fz), wc = (1 - fx) * fz, wd = fx * fz, b = a + 1, c = a + nx, d = c + 1;
    const h = data[a] * wa + data[b] * wb + data[c] * wc + data[d] * wd, hl = low[a] * wa + low[b] * wb + low[c] * wc + low[d] * wd, shade = 1 + Math.max(-0.16, Math.min(0.07, (h - hl) * 0.05)); // çukurlar biraz loş, sırtlar biraz açık
    const sx = (data[b] - data[a] + data[d] - data[c]) / 2, sz = (data[c] - data[a] + data[d] - data[b]) / 2, own = cell / Math.hypot(sx, cell, sz), ny = Math.max(own, NY[a] * wa + NY[b] * wb + NY[c] * wc + NY[d] * wd); // set kenarındaki düz kare, yumuşatılmış normal yüzünden kaya sanılmasın
    const q = ink(w, tint, hm.x0 + u * cell, hm.z0 + v * cell, h, ny, NZ[a] * wa + NZ[b] * wb + NZ[c] * wc + NZ[d] * wd, shade), k = q.share;
    for (let i = 0; i < 3; i++) { base[o * 4 + i] = byte(Math.sqrt(q.soft[i] + (q.hard[i] - q.soft[i]) * k)); soft[o * 3 + i] = byte(Math.sqrt(q.soft[i])); hard[o * 3 + i] = byte(Math.sqrt(q.hard[i])); } base[o * 4 + 3] = byte(k); kind[o] = q.top + (q.sand ? 8 : 0);
  }
  return { W, H, base, soft, hard, kind, ink };
}
/** Çevre ortalaması (yaklaşık 10 m): çukurları ve sırtları bulmak için. */
function blurHeights({ nx, nz, data }) {
  const a = Float32Array.from(data), b = new Float32Array(nx * nz), r = 3;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < nz; j++) { let s = 0; for (let k = -r; k <= r; k++) s += a[j * nx + Math.max(0, Math.min(nx - 1, k))]; for (let i = 0; i < nx; i++) { b[j * nx + i] = s / (2 * r + 1); s += a[j * nx + Math.min(nx - 1, i + r + 1)] - a[j * nx + Math.max(0, i - r)]; } }
    for (let i = 0; i < nx; i++) { let s = 0; for (let k = -r; k <= r; k++) s += b[Math.max(0, Math.min(nz - 1, k)) * nx + i]; for (let j = 0; j < nz; j++) { a[j * nx + i] = s / (2 * r + 1); s += b[Math.min(nz - 1, j + r + 1) * nx + i] - b[Math.max(0, j - r) * nx + i]; } }
  }
  return a;
}

/**
 * Izgara köşesi başına boya: { soft, hard (RGB8 renkler), share (sert zemin payı), lay (yumuşak katman), own (sert katman + 8 · kaplama yönü), wide }.
 * wide: çevresinde yumuşak katmanı değişmeyen köşe (ayrıntısı tam); ot-kum sınırında ayrıntı söner, geçiş çizgisi görünmez.
 */
export function vertexPaint(hm, bake) {
  const { nx, nz, data, cell } = hm, { W, H, soft, hard, base, kind } = bake, n = nx * nz, axis = new Uint8Array(n), F = 18; // F: karo başına toplam sayısı
  const out = { soft: new Uint8Array(n * 3), hard: new Uint8Array(n * 3), share: new Uint8Array(n), lay: new Uint8Array(n), own: new Uint8Array(n).fill(255), wide: new Uint8Array(n) }, { lay, own, wide } = out;
  // Köşenin çevresi 6x6 noktadır: köşeyi ortalayan 2x2'lik karo ve sekiz komşusu. Karo toplamları bir kez alınır (son üç satır yeter), köşe dokuzunu toplar.
  // karo: 0-2 yumuşak renk x pay, 3-5 sert renk x pay, 6 yumuşak pay, 7 sert pay, 8-15 katman oyu, 16 kum - ot, 17 nokta sayısı
  const rows = [0, 1, 2].map(() => new Float64Array((nx + 2) * F)), sum = new Float64Array(F), queue = new Int32Array(n); let tail = 0;
  const tiles = (r, j) => { // j. köşe satırının karoları; r'de her karo bir sağa kaydırılmış durur (kenar karoları boş)
    r.fill(0); const cy = j * 2; if (j < 0 || j >= nz) return;
    for (let y = Math.max(0, cy - 1); y <= cy && y < H; y++) for (let x = 0; x < W; x++) {
      const o = y * W + x, at = (((x + 1) >> 1) + 1) * F, q = base[o * 4 + 3] / 255, p = 1 - q, k = kind[o], a = o * 3;
      r[at] += soft[a] * p; r[at + 1] += soft[a + 1] * p; r[at + 2] += soft[a + 2] * p; r[at + 3] += hard[a] * q; r[at + 4] += hard[a + 1] * q; r[at + 5] += hard[a + 2] * q; r[at + 6] += p; r[at + 7] += q; r[at + 8 + (k & 7)] += q; r[at + 16] += k > 7 ? p : -p; r[at + 17]++;
    }
  };
  tiles(rows[1], -1); tiles(rows[2], 0);
  for (let j = 0; j < nz; j++) {
    const r0 = rows[1], r1 = rows[2], r2 = rows[0]; rows[0] = r0; rows[1] = r1; rows[2] = r2; tiles(r2, j + 1);
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, a = i * F, b = a + F, c = b + F, k3 = k * 3; for (let f = 0; f < F; f++) sum[f] = 0.15 * (r0[a + f] + r0[b + f] + r0[c + f] + r1[a + f] + r1[b + f] + r1[c + f] + r2[a + f] + r2[b + f] + r2[c + f]) + 3.85 * r1[b + f];
      const p = sum[6], q = sum[7], mid = (Math.min(H - 1, j * 2) * W + Math.min(W - 1, i * 2)) * 3; for (let f = 0; f < 3; f++) { out.soft[k3 + f] = p > 0.05 ? sum[f] / p : soft[mid + f]; out.hard[k3 + f] = q > 0.02 ? sum[3 + f] / q : hard[mid + f]; }
      out.share[k] = byte(r1[b + 7] / Math.max(r1[b + 17], 1)); lay[k] = sum[16] > 0 ? S : G;
      if (r0[a + 7] + r0[b + 7] + r0[c + 7] + r1[a + 7] + r1[b + 7] + r1[c + 7] + r2[a + 7] + r2[b + 7] + r2[c + 7] > 0.6) { let l = 1; for (let f = 2; f < 8; f++) if (sum[8 + f] > sum[8 + l]) l = f; own[k] = l; queue[tail++] = k; }
      const dx = data[j * nx + Math.max(0, i - 1)] - data[j * nx + Math.min(nx - 1, i + 1)], dz = data[Math.max(0, j - 1) * nx + i] - data[Math.min(nz - 1, j + 1) * nx + i], l = 0.5 * Math.sqrt(dx * dx + 4 * cell * cell + dz * dz), ax = Math.abs(dx), az = Math.abs(dz); axis[k] = Math.max(ax, az) > l ? (ax > az ? 1 : 2) : 0;
    }
  }
  for (let q = 0; q < tail; q++) { // sert zeminden uzak köşeler en yakın sert katmanı bilir
    const k = queue[q], i = k % nx, v = own[k]; if (i + 1 < nx && own[k + 1] === 255) { own[k + 1] = v; queue[tail++] = k + 1; } if (i && own[k - 1] === 255) { own[k - 1] = v; queue[tail++] = k - 1; } if (k + nx < n && own[k + nx] === 255) { own[k + nx] = v; queue[tail++] = k + nx; } if (k >= nx && own[k - nx] === 255) { own[k - nx] = v; queue[tail++] = k - nx; }
  }
  for (let k = 0; k < n; k++) { if (own[k] === 255) own[k] = D; if (own[k] === R) own[k] += 8 * axis[k]; }
  wide.fill(1); for (let k = 0; k < n; k++) { // komşularının hepsi aynı yumuşak katmandaysa geniş
    const i = k % nx, l = lay[k]; for (let q = -nx; q <= nx; q += nx) for (let p = -1; p <= 1; p++) { const o = k + q + p; if (o >= 0 && o < n && i + p >= 0 && i + p < nx && lay[o] !== l) { wide[k] = 0; p = q = nx + 1; } }
  }
  return out;
}

/**
 * Yakın ağın katmanlarını birbirine örer. Üçgenin son köşesi iki sert katman taşır (flat): çoğunluğun katmanı ve tek kalan köşeninki; köşedeki pay
 * (0 ya da 1) üçgen boyunca kayar. Böylece her kenarın iki yanı aynı karışımı görür ve pikselde en çok iki sert katman okunur.
 * Dik üçgen (set, şev) yandan, düz üçgen üstten kaplanır; tersi olsa doku çizgi çizgi uzardı. Aradaki eğimlerde kaya köşe başına bilinen yönden kaplıdır, yön yumuşak geçer.
 * P, N, V, I: ağ dizileri (V: ızgara sırası); I'nın ilk count öğesi değişir, gereken köşeler kopyalanır. Dönen: köşe başına [yumuşak, taban, tek, pay].
 */
export function knitLayers(P, N, V, I, count, { own, share, lay }) {
  const A = V.map(v => lay[v]), B = V.map(v => own[v]), C = B.slice(), T = new Array(V.length).fill(0), made = new Map();
  for (let i = 0; i < count; i += 3) {
    let a = I[i], b = I[i + 1], c = I[i + 2]; const x = own[V[a]], y = own[V[b]], z = own[V[c]], hard = share[V[a]] | share[V[b]] | share[V[c]], odd = hard && (x !== y || y !== z), f = lean(P, a, b, c); if (!odd && (!f || (f < 0 && z < 8))) continue;
    if (odd) { if (y === z) [a, b, c] = [b, c, a]; else if (x === z) [a, b, c] = [c, a, b]; }
    const side = o => (f < 0 ? o & 7 : f && o < 8 ? o + 8 * f : o), s = side(lay[V[c]]), p = side(own[V[a]]), r = side(own[V[c]]), key = (((c * 32 + s) * 32 + p) * 32 + r) * 2 + (odd ? 1 : 0); let q = made.get(key);
    if (q === undefined) { made.set(key, q = V.length); P.push(P[c * 3], P[c * 3 + 1], P[c * 3 + 2]); N.push(N[c * 4], N[c * 4 + 1], N[c * 4 + 2], 0); V.push(V[c]); A.push(s); B.push(p); C.push(r); T.push(odd ? 1 : 0); }
    I[i] = a; I[i + 1] = b; I[i + 2] = q;
  }
  return [A, B, C, T];
}
/** Üçgenin eğimi: 50 dereceden dikse kaplanacağı yan (1 x yönü, 2 z yönü), 25 dereceden yatıksa -1, arada 0. */
function lean(P, a, b, c) {
  a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const l = x * x + y * y + z * z; return y * y > 0.82 * l ? -1 : y * y > 0.41 * l ? 0 : Math.abs(x) > Math.abs(z) ? 1 : 2;
}
/** aLay köşe verisi: yumuşak katman, taban ve tek sert katman, bayraklar (1: tek kalan köşe, 2: yumuşak ayrıntı, 4: sert ayrıntı). */
export const layBytes = (soft, base, odd, t, wa, wb) => [soft, base, odd, t + 2 * wa + 4 * wb];

/** Oynanan alanın dışındaki tepelerin köşe boyası: renk haritadan değil köşeden gelir (aHard.a = 1). P, N: xyz dizileri. */
export function outsidePaint(P, N, ink) {
  const n = P.length / 3, soft = new Uint8Array(n * 4), hard = new Uint8Array(n * 4), lay = new Uint8Array(n * 4), w = new Float32Array(8);
  for (let i = 0; i < n; i++) {
    w.fill(0); w[G] = 1; const q = ink(w, WHITE, P[i * 3], P[i * 3 + 2], P[i * 3 + 1], N[i * 3 + 1], N[i * 3 + 2], 1); for (let k = 0; k < 3; k++) { soft[i * 4 + k] = byte(Math.sqrt(q.soft[k])); hard[i * 4 + k] = byte(Math.sqrt(q.hard[k])); }
    soft[i * 4 + 3] = byte(q.share); hard[i * 4 + 3] = 255; lay.set(layBytes(G, R, R, 0, 1, 1), i * 4);
  }
  return { soft, hard, lay };
}

const VERT = /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 normal; in vec4 aLay; in vec4 aSoft; in vec4 aHard; // aSoft.a: sert zemin payı, aHard.a: 1 ise oynanan alanın dışı (renk köşeden)
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition; uniform sampler2D uMacro;
${GLSL_PACK}
out highp vec3 vP, vSunN, vSunF; flat out highp vec3 vL; out mediump vec4 vFog, vS, vLit, vEdge, vAmb; out mediump vec3 vSoft, vHard, vW;
${GLSL_VERTEX_LIGHT}
void main() {
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); vec3 N = normalize( normal.xyz ), L = uPk[ ${AT.sun} ].xyz, d = position - cameraPosition; float dist = length( d );
  int f = int( aLay.w + .5 ); vL = aLay.xyz; vW = vec3( float( f & 1 ), float( ( f >> 1 ) & 1 ), float( ( f >> 2 ) & 1 ) );
  vS = vec4( dot( N, L ), L.xz * N.y, mix( 7., 1.4, smoothstep( 8., 50., dist ) ) ); // güneş açısı, üstten kaplanan katmanın teğet ışığı, yol kenarının keskinliği
  vLit = vec4( L.zy, L.xy ); // yandan kaplanan kayanın teğet ışığı (x ve z yönü)
  vec4 m = textureLod( uMacro, position.xz * .021, 0. ); float swash = .32 + .16 * sin( uPk[ ${AT.flat} ].w * .55 + m.r * 16. );
  vEdge = vec4( position.y - swash, aHard.a, aSoft.a, 1. - smoothstep( 40., 90., dist ) ); // ıslaklık yüksekliği, alan dışı, sert pay, köşe rengi yalnız yakında
  vAmb = vec4( pkAmbient( N ), pkSheen( N, d ) ); vSoft = aSoft.rgb; vHard = aHard.rgb; vFog = pkFog( d ); vP = position; pkSunAt( position, N, vSunN, vSunF, false );
}`;
const FRAG = mid => /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet; uniform sampler2D uGround, uMacro; uniform highp vec4 uLay[ 8 ]; uniform highp vec4 uGroundBox;
in highp vec3 vP, vSunN, vSunF; flat in highp vec3 vL; in vec4 vFog, vS, vLit, vEdge, vAmb; in vec3 vSoft, vHard, vW; out vec4 outColor;
${glslSun(mid)}
${GLSL_LAMP}
${GLSL_OUT}
void main() {
  vec4 b = texture( uGround, ( vP.xz - uGroundBox.xy ) * uGroundBox.zw ); float a = mix( b.a, vEdge.z, vEdge.y ), k = clamp( ( a - .5 ) * vS.w + .5, 0., 1. ), t = k * smoothstep( .15, .85, vW.x );
  // Ağırlığı olan katman okunur: çoğu pikselde bir, geçişlerde iki. Doku yeri dallanmadan önce hesaplanır; dalın sınırında katkı zaten sıfıra yakındır
  int la = int( vL.x + .5 ), lb = int( vL.y + .5 ), lc = int( vL.z + .5 ), xa = la >> 3, xb = lb >> 3, xc = lc >> 3; la &= 7; lb &= 7; lc &= 7; mediump vec4 A = uLay[ la ], B = uLay[ lb ], C = uLay[ lc ]; vec3 w = vec3( 1. - k, k - t, t ), o = vec3( 0. );
  highp vec2 ua = ( xa == 0 ? vP.xz : xa == 1 ? vP.zy : vP.xy ) * uLay[ la ].x, ub = ( xb == 0 ? vP.xz : xb == 1 ? vP.zy : vP.xy ) * uLay[ lb ].x, uc = ( xc == 0 ? vP.xz : xc == 1 ? vP.zy : vP.xy ) * uLay[ lc ].x;
  if ( w.x > .02 ) { vec4 p = texture( uDet, vec3( ua, float( la ) ) ); float h = p.r * A.y, f = w.x * w.x * ( .1 + h ); o += vec3( mix( 1., h, vW.y ), dot( p.ba - .5, xa == 0 ? vS.yz : xa == 1 ? vLit.xy : vLit.zw ) * A.z * vW.y, 1. ) * f; }
  if ( w.y > .02 ) { vec4 p = texture( uDet, vec3( ub, float( lb ) ) ); float h = p.r * B.y, f = w.y * w.y * ( .1 + h ); o += vec3( mix( 1., h, vW.z ), dot( p.ba - .5, xb == 0 ? vS.yz : xb == 1 ? vLit.xy : vLit.zw ) * B.z * vW.z, 1. ) * f; }
  if ( w.z > .02 ) { vec4 p = texture( uDet, vec3( uc, float( lc ) ) ); float h = p.r * C.y, f = w.z * w.z * ( .1 + h ); o += vec3( mix( 1., h, vW.z ), dot( p.ba - .5, xc == 0 ? vS.yz : xc == 1 ? vLit.xy : vLit.zw ) * C.z * vW.z, 1. ) * f; }
  o.xy /= max( o.z, 1e-3 ); vec3 g = mix( b.rgb, mix( vSoft, vHard, k ), min( min( 1., a * ( 1. - a ) * 8. ) * vEdge.w + vEdge.y, 1. ) ) * o.x; g *= g;
  if ( vEdge.y > .5 ) { vec4 m = texture( uMacro, vP.xz * .0121 ); g *= 1. + ( m.r - .5 ) * vec3( 1., .62, .5 ) + ( m.g - .5 ) * .4; } // oynanan alanın dışında köşeler seyrek: öbek öbek ton burada verilir
  float wet = smoothstep( .28, - .12, vEdge.x ); g *= mix( vec3( 1. ), vec3( .6, .58, .56 ), wet );
  float s = pkSun( vSunN, vSunF ); vec3 li = vAmb.rgb + uPk[ ${AT.light} ].rgb * ( max( vS.x + o.y, 0. ) * s ); if ( uPk[ ${AT.sun} ].w > .01 ) li += pkLamp( vP, 1. );
  outColor = vec4( pkOut( g * li + uPk[ ${AT.light} ].rgb * ( vAmb.a * s * o.x * o.x ) + uPk[ ${AT.amb} ].w + wet * .07 * uPk[ ${AT.horizon} ].rgb ) * vFog.a + vFog.rgb, 1. );
}`;

/** ground: mats.ground (materials.js createLite). bake: bakeGround çıktısı. */
export function groundMaterial({ ground, shared, bake, box }) {
  const t = new THREE.DataTexture(bake.base, bake.W, bake.H); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; if (ground.phone === 'mid') t.anisotropy = 2;
  const mid = ground.phone === 'mid'; shared.uGround.value = t; shared.uGroundBox.value.set(...box);
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, name: 'arazi', vertexShader: VERT, fragmentShader: FRAG(mid),
    uniforms: {
      uPk: { value: PK }, uSunT: { value: SUN_TEX }, uDet: { value: ground.detail }, uGround: shared.uGround, uGroundBox: shared.uGroundBox, uMacro: shared.uMacro, uLamps: shared.uLamps,
      uLay: { value: ground.layers.map(l => new THREE.Vector4(l.scale, 1 / l.mean, l.n * 2.3, 0)) },
    },
  });
}
