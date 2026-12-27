import { lerp, noise2, rng, smooth } from '../core/math.js';
import { bolge, pankartlar } from './reklam-plan.js';
import { createMasonry, YOL } from './town-masonry.js';
import { exportTransfers } from './town.js';
import { linear } from './tint.js';
import { keep } from './pismis.js';
import { arrow, bust, obelisk, openCase, statue, swing } from './kit-macka.js';
import { OTURAK, PARK, POSES } from './crowd-looks.js';
import { MACKA_TRANSFERS } from './macka-data.js';
import { ALT, AXIS, CEP, FOOT_Z, GIRIS, KAPI, KENAR, MACKA_HOUSES, MACKA_ROADS, PARTS, RAMPA, STREET, UST, edges, mackaPlan, offRoad, part, surfY } from './macka-plan.js';
/**
 * Maçka parkı, yukarıdan aşağı tek eksen: apartmanlı sokak, kapı ve rampa, yuvarlak meydan, 3-1-3 kızıl tuğla merdiven, aralarında banklı teraslar, dipte ağaçlı gezinti yolu.
 * Mevsim sonbahar: altın sarısı seyrek ağaçlar, yerde yaprak, dipte koyu çit. Ölçüler macka-plan.js'ten gelir. Her parça hem çizilir (batch) hem çarpışır (ground).
 */
export const plan = mackaPlan;
/** Parkın göğü fotoğraflardaki gibi iri bulutludur; yaklaşırken 60 m'de dolar. */
export const skyAt = p => smooth(80, 25, Math.hypot(p.x - AXIS, Math.max(0, Math.abs(p.z - 70) - 110)));
/** Vadinin içindeyken iki yandaki şehir ve taş ocağı ağaçların ardında kalır: daha erken sadeleşir (lod-tiles.js LOD). */
export const icinde = (p, L) => { L.dis = 1 + 1.6 * smooth(12, 7, Math.abs(p.x - AXIS)) * smooth(STREET.z1, STREET.z1 + 26, p.z) * smooth(FOOT_Z + 8, FOOT_Z - 6, p.z); L.x0 = 117; L.x1 = 161; L.z0 = STREET.z0 - 14; };
const TUGLA = 'tugla', PI = Math.PI, HEP = 'hep';
/** Çalgıcıların cebi: yolun batı kıyısında [z0, z1]. */
const SAHNE = [150.2, 154];
/** Tuğla dokusunun üstüne binen tonlar (doğrusal çarpan). Basamakta her sıra düz şeritlerdir: açık yüz ve dik tuğladan açık burun, altında ince kara gölge, koyu kızıl alın; enine leke yoktur, yoksa uzaktan çizgiler birbirine karışır. */
const YUZ = [1.12, 1.58, 1.46], BURUN = [1.3, 1.46, 1.36], ALIN = [1.02, 1.08, 1.0], DIP = [0.05, 0.04, 0.04], YOSUN = [0.76, 1.2, 0.68], KUL = [0.72, 1.16, 1.3], BASLIK = [1.36, 1.36, 1.1];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), mul = (a, k) => a.map(v => v * k);

/** hot: pişmiş dünya (pismis.js); verilirse geometri ve oyun verisi hazırdır. */
export function build(ctx, hot = null) {
  if (hot) return hot['veri-macka']; const { batch, ground, kit } = ctx, M = createMasonry(ctx), R = rng(4801);
  const quad = (a, b, c, d, uv, tones) => batch.quad(a, b, c, d, TUGLA, '#fff', uv, false, tones);
  /** Yatay ya da z boyunca eğimli tuğla zemin. E(z): iç kenarlar. Kenarlara doğru yosun, ortada ayak ve teker izi açar; bant: enine giden gri sıralar [z0, z1, ...]; uzun terasta gözün hızı okuduğu çizgilerdir. */
  function pave(E, z0, z1, ya, yb, { step = 2, off = 0.004, bant = null } = {}) {
    const U = [0, 0.035, 0.11, 0.3, 0.5, 0.7, 0.89, 0.965, 1], zs = [z0]; for (let z = z0; z < z1 - 0.01;) { let n = Math.min(z + step, z1); if (z1 - n < step * 0.4) n = z1; if (bant) for (const b of bant) if (z < b - 0.01 && n > b) n = b; zs.push(n); z = n; }
    const h = z => lerp(ya, yb, (z - z0) / (z1 - z0)) + off, tone = (x, z, e, gri) => { const n = noise2(x * 0.55 + 7, z * 0.55), m = noise2(x * 0.17 + 31, z * 0.17); return mul(mix(gri ? KUL : YUZ, YOSUN, 0.7 * (1 - smooth(0, 1, e)) * (0.3 + n) + 0.16 * smooth(0.6, 0.85, m)), 0.9 + n * 0.16); };
    for (let j = 1; j < zs.length; j++) { const a = zs[j - 1], b = zs[j], A = E(a), B = E(b), gri = bant && bant.some((q, i) => i % 2 === 0 && a >= q - 0.01 && b <= bant[i + 1] + 0.01), P = (q, F, u) => [lerp(F[0], F[1], u), h(q), q], t = (p, F) => tone(p[0], p[2], Math.min(p[0] - F[0], F[1] - p[0]), gri); for (let i = 1; i < U.length; i++) { const p = P(b, B, U[i - 1]), q = P(b, B, U[i]), r = P(a, A, U[i]), s = P(a, A, U[i - 1]); quad(p, q, r, s, [p, q, r, s].flatMap(v => [v[2], v[0]]), [...t(p, B), ...t(q, B), ...t(r, A), ...t(s, A)]); } }
  }
  /** Bir kol: her basamakta açık yatık parke, dik tuğladan aşınmış koyu yuvarlak burun, içeride duran koyu alın. Yosun yalnız iki köşede. */
  function flight({ x0, x1, z0, z1, yTop, yBot, steps, rise, run }) {
    const W = x1 - x0, B = 0.09, xs = [0, 0.32, W - 0.32, W]; batch.band = HEP;
    for (let j = 0; j < steps; j++) {
      const y = yTop - j * rise, za = z0 + j * run, zb = za + run, lo = y - rise, k = 0.96 + R() * 0.08;
      for (let i = 1; i < 4; i++) {
        const a = x0 + xs[i - 1], b = x0 + xs[i], ma = i === 1 ? 0.8 : 0, mb = i === 3 ? 0.8 : 0, c = (T, m) => mul(mix(T, mul(YOSUN, T[1]), m), k), F = (h0, q0, h1, q1, u0, u1, T0, T1, d = 0) => quad([a, h0, q0], [b, h0, q0], [b, h1, q1], [a, h1, q1], [u0, a + d, u0, b + d, u1, b + d, u1, a + d], [...c(T0, ma), ...c(T0, mb), ...c(T1, mb), ...c(T1, ma)]);
        // Burnun arkasındaki derz koyudur: yukarıdan inen de her basamağın kenarını okur
        F(y, zb - B, y, za - 0.02, zb - B, za - 0.02, mul(YUZ, 0.55), YUZ);
        F(y - 0.012, zb + 0.026, y, zb - B, 0.115, 0.005, BURUN, BURUN, j * 0.31);
        F(y - 0.042, zb + 0.022, y - 0.012, zb + 0.026, 0.05, 0.09, mul(BURUN, 0.8), mul(BURUN, 1.05), j * 0.31);
        F(y - 0.066, zb + 0.002, y - 0.042, zb + 0.022, 0.02, 0.04, DIP, DIP);
        // Alın aydınlıktır, koyu olan burnun altındaki gölge çizgisidir: aşağıdan bakınca basamak basamak okunur, koyu tek bir yokuş olmaz
        for (const [h0, h1, e0, e1] of [[lo - 0.002, y - 0.092, 0.86, 1], [y - 0.092, y - 0.062, 1, 0.16]]) quad([a, h0, zb], [b, h0, zb], [b, h1, zb], [a, h1, zb], [a + j * 0.37, (h0 - lo) * 1.1, b + j * 0.37, (h0 - lo) * 1.1, b + j * 0.37, (h1 - lo) * 1.1, a + j * 0.37, (h1 - lo) * 1.1], [...c(mul(ALIN, e0), ma), ...c(mul(ALIN, e0), mb), ...c(mul(ALIN, e1), mb), ...c(mul(ALIN, e1), ma)]);
      }
    }
    batch.band = null; ground.addStairs({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: W + 0.1, d: z1 - z0, y0: yBot - 1.2, yLow: yBot, yHigh: yTop, steps, yaw: PI, mat: 'stone', tag: YOL });
  }
  /** Merdivenin yan duvarı: basamaklarla inen kızıl tuğla, üstünde iri, yuvarlak tuğla başlık. */
  function cheek(x, z0, z1, ya, yb, low) {
    M.slopedWall({ x, z: (z0 + z1) / 2, yaw: 0, w: KENAR, d: z1 - z0, y0: low, ya: ya + 0.3, yb: yb + 0.3, mat: TUGLA, color: '#e2cdc2', cap: false });
    const P = [[-0.3, 0.2], [-0.3, 0.33], [-0.17, 0.43], [0.17, 0.43], [0.3, 0.33], [0.3, 0.2]], L = z1 - z0, K = [0.5, 0.82, 1.06, 1.06, 0.82, 0.5]; let u = 0; for (let i = 1; i < P.length; i++) { const [a, h] = P[i - 1], [b, g] = P[i], v = u + Math.hypot(b - a, g - h), T = mul(BASLIK, K[i - 1]), Q = mul(BASLIK, K[i]); quad([x + a, yb + h, z1], [x + b, yb + g, z1], [x + b, ya + g, z0], [x + a, ya + h, z0], [u, L, v, L, v, 0, u, 0], [...T, ...Q, ...Q, ...T]); u = v; }
    for (const [z, y, s] of [[z1, yb, 1], [z0, ya, -1]]) { const q = P.map(([a, h]) => [x + a * s, y + h, z + 0.002 * s]), T = mul(BASLIK, 0.7), t = [...T, ...T, ...T, ...T]; quad(q[0], q[5], q[4], q[1], [0, 0, 0.6, 0, 0.6, 0.13, 0, 0.13], t); quad(q[1], q[4], q[3], q[2], [0, 0, 0.6, 0, 0.5, 0.1, 0.1, 0.1], t); }
  }
  /** Alçak taş bordür, z boyunca eğimli; meydanda çokgenin bir kenarı. */
  const curb = ([xa, za, ya], [xb, zb, yb], o = {}) => M.slopedWall({ x: (xa + xb) / 2, z: (za + zb) / 2, yaw: Math.atan2(xb - xa, zb - za), w: 0.26, d: Math.hypot(xb - xa, zb - za), y0: Math.min(ya, yb) - 0.5, ya: ya + 0.15, yb: yb + 0.15, mat: 'concrete', color: '#c2b6a6', cap: false, ...o });
  const slab = (x0, x1, z0, z1, ya, yb) => { const o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0: Math.min(ya, yb) - 1.2, yaw: 0, mat: 'stone', tag: YOL }; if (Math.abs(ya - yb) < 1e-4) ground.addBox({ ...o, y1: ya }); else ground.addProfile({ ...o, ys: [ya, yb] }); };

  for (const p of PARTS) {
    const [a, b] = p.e, x0 = a + KENAR, x1 = b - KENAR, E = () => [x0, x1];
    if (p.id === 'kapi') { gate(p); continue; } if (p.id === 'meydan') { plaza(p); continue; }
    if (p.steps) flight({ ...p, x0, x1 }); else { slab(x0, x1, p.z0, p.z1, p.yTop, p.yBot); pave(E, p.z0, p.z1, p.yTop, p.yBot, { bant: p.len > 20 ? [0.3, 0.66].flatMap(u => [p.z0 + u * p.len, p.z0 + u * p.len + 0.9]) : null }); }
    if (/^m\d$/.test(p.id)) { for (const x of [a + KENAR / 2, b - KENAR / 2]) cheek(x, p.z0, p.z1, p.yTop, p.yBot, p.yBot - 0.9); continue; }
    const h = z => lerp(p.yTop, p.yBot, (z - p.z0) / p.len), run = (x, z0, z1) => z1 - z0 > 0.1 && curb([x, z0, h(z0)], [x, z1, h(z1)]);
    for (const s of [0, 1]) { const x = s ? b - KENAR / 2 : a + KENAR / 2; let z = p.z0; for (const [z0, z1] of [...CEP.filter(c => c[0] === s).map(c => [c[1] - 1.2, c[1] + 1.2]), ...(s ? [] : [...GIRIS, SAHNE])].filter(c => c[0] > p.z0 && c[1] < p.z1).sort((m, n) => m[0] - n[0])) { run(x, z, z0); z = z1; if (GIRIS.some(g => g[0] === z0)) continue; cep(x + (s ? -0.2 : 0.2), x + (s ? 1.45 : -1.45), z0, z1, h(z0) + 0.08, h(z1) + 0.08); } run(x, z, p.z1); }
  }
  /** Bankın tuğla cebi: çimden biraz yüksek, yolla aynı eğimde; yola bakan ucu dik tuğla dizilidir. xi yola, xo çimene bakan kenar. */
  function cep(xi, xo, z0, z1, ya, yb) {
    const a = Math.min(xi, xo), b = Math.max(xi, xo), T = mul(YUZ, 0.8), t = [...mul(T, 0.6), ...mul(T, 0.6), ...T, ...T], p = [[xi, z1, yb], [xi, z0, ya]]; slab(a, b, z0, z1, ya, yb); pave(() => [a, b], z0, z1, ya, yb);
    if (xi < xo) p.reverse(); quad(...[[p[0], -0.12], [p[1], -0.12], [p[1], 0.004], [p[0], 0.004]].map(([[x, z, y], d]) => [x, y + d, z]), [0, 0, 0.12, 0, 0.12, z1 - z0, 0, z1 - z0], t);
    for (const [z, y, q] of [[z1, yb, 1], [z0, ya, -1]]) { const l = q > 0 ? a : b, m = q > 0 ? b : a; quad([l, y - 0.12, z], [m, y - 0.12, z], [m, y + 0.004, z], [l, y + 0.004, z], [0, 0, 1.6, 0, 1.6, 0.12, 0, 0.12], t); }
  }
  /** Üst sokaktan inen kapı: 5,7 m'lik eski rampa, yanında kenarı kırık alçak basamaklar, iki yanda kızıl duvar ve siyah parmaklık. */
  function gate(p) {
    const [xa, xb] = RAMPA, x1 = KAPI[1] - KENAR; slab(xa, xb, p.z0, p.z1, p.yTop, p.yBot); pave(() => [xa, xb], p.z0, p.z1, p.yTop, p.yBot, { step: 1.6 });
    const n = Math.round((p.yTop - p.yBot) / 0.15), adim = p.len / n; flight({ x0: xb, x1, z0: p.z0, z1: p.z1, yTop: p.yTop, yBot: p.yBot, steps: n, rise: (p.yTop - p.yBot) / n, run: adim });
    // Rampa ile basamağın birleştiği kırık kenar: basamakların rampadan taşan yanı, dibinde yosun, yer yer kopuk tuğla
    for (let j = 0; j < n; j++) { const za = p.z0 + j * adim, zb = za + adim + 0.02, y = p.yTop - j * 0.15, D = mul(ALIN, 0.34), A = mul(YOSUN, 0.35); quad([xb, surfY(za) - 0.02, za], [xb, surfY(zb) - 0.02, zb], [xb, y, zb], [xb, y, za], [za, 0, zb, 0, zb, 0.09, za, 0.02], [...A, ...A, ...D, ...D]); if (R.chance(0.6)) { const z = za + R.range(0.2, 0.7) * adim; batch.box({ x: xb + 0.05, z, w: 0.16, d: R.range(0.12, 0.3), y0: y - 0.05, y1: y + 0.006, mat: TUGLA, color: '#6e5a50' }); } }
    for (const [x, s] of [[KAPI[0] + KENAR / 2, -1], [KAPI[1] - KENAR / 2, 1]]) { M.slopedWall({ x, z: (p.z0 + p.z1) / 2, yaw: 0, w: KENAR, d: p.len, y0: p.yBot - 1.4, ya: p.yTop + 0.42, yb: p.yBot + 0.42, mat: 'plaster', color: '#b9583f', cap: false }); for (let a = p.z0 + 0.3; a < p.z1 - 2.4; a += 2.4) { kit.railing({ from: [x + s * 0.1, surfY(a) + 0.42, a], to: [x + s * 0.1, surfY(a + 2.4) + 0.42, a + 2.4], h: 0.85, color: '#1f2224' }); } }
    // Sokak boyunca alçak kiremit rengi duvar, kapıda kesilir
    for (const [x0, x2] of [[129, KAPI[0]], [KAPI[1], STREET.x1 - 1]]) for (let x = x0; x < x2 - 0.1; x += 8) { const e = Math.min(x + 8, x2); M.flatWall(x, STREET.z1 + 0.2, e, STREET.z1 + 0.2, STREET.y - 1.4, STREET.y + 0.85, { t: 0.32, mat: 'plaster', color: '#bd5f45', cap: '#e0b39d' }); }
    for (const x of [KAPI[0] + 0.1, KAPI[1] - 0.1]) batch.box({ x, z: STREET.z1 + 0.25, w: 0.62, d: 0.62, y0: STREET.y - 1, y1: STREET.y + 1.25, mat: 'plaster', color: '#b9583f', top: 'plaster', topColor: '#e0b39d' }), ground.addBox({ x, z: STREET.z1 + 0.25, w: 0.62, d: 0.62, y0: STREET.y - 1, y1: STREET.y + 1.25, yaw: 0, mat: 'stone' });
  }
  /** Yuvarlak meydan: çember kenar, enine gri sıra; taş 2 m'lik şeritlerle çarpışır, kenarda arazinin kendisi taşır. */
  function plaza(p) {
    const E = z => { const [a, b] = edges(Math.min(z, p.z1 - 0.01)); return [a + 0.2, b - 0.2]; }, h = z => lerp(p.yTop, p.yBot, (z - p.z0) / p.len); pave(E, p.z0, p.z1, p.yTop, p.yBot, { step: 1.25, bant: [p.z0 + p.len * 0.7, p.z0 + p.len * 0.7 + 1.3] });
    for (let z = p.z0; z < p.z1; z += 1) { const a = E(z), b = E(z + 1); slab(Math.max(a[0], b[0]), Math.min(a[1], b[1]), z, z + 1, h(z), h(z + 1)); }
    for (let z = p.z0; z < p.z1; z += 1.25) { const q = Math.min(z + 1.25, p.z1), a = E(z), b = E(q); for (const s of [0, 1]) curb([a[s], z, h(z)], [b[s], q, h(q)]); } for (const [x, e] of [[KAPI[0], 0], [KAPI[1], 1]]) curb([x, p.z0, h(p.z0)], [E(p.z0)[e], p.z0 + 0.01, h(p.z0)]);
  }
  // Son iki kolun genişlediği ve yolun yeniden daraldığı köşe: çalılı tarh, üst kolun yan duvarını bitirir
  for (const [z, d] of [[PARTS.find(q => q.e === ALT).z0, -0.55], [part('gezinti').z0, 0.55]]) { const y = surfY(z), o = { x: (UST[1] + ALT[1]) / 2, z: z + d, w: ALT[1] - UST[1], d: 1.1, y0: y - 1, y1: y + 0.46 }; ground.addBox({ ...o, yaw: 0, mat: 'stone' }); batch.box({ ...o, mat: TUGLA, color: '#e2cdc2', top: 'grass' }); for (let i = 0; i < 2; i++) kit.tree({ kind: 'taflan', x: UST[1] + 0.55 + i * 0.9, y: y + 0.4, z: z + d, s: 0.75, seed: i + (z | 0) }); }
  // Dipte, çıkarken sağda bordür boyunca oluk: koyu, nemli, içinde yosun ve yaprak
  batch.band = HEP; for (let z = part('m3son').z0 + 0.4; z < FOOT_Z - 1; z += 3) { const x = edges(z + 0.1)[1] - KENAR - 0.72, y = q => surfY(q) + 0.009, e = Math.min(z + 3, FOOT_Z - 0.4), s = (a, b, c, d) => batch.quad([x + a, y(e), e], [x + b, y(e), e], [x + b, y(z), z], [x + a, y(z), z], 'concrete', '#fff', null, false, [...c, ...d, ...d, ...c]); s(0, 0.12, [0.45, 0.4, 0.33], [0.13, 0.11, 0.08]); s(0.12, 0.38, [0.13, 0.11, 0.08], [0.17, 0.15, 0.09]); s(0.38, 0.5, [0.17, 0.15, 0.09], [0.42, 0.42, 0.28]); } batch.band = null;
  const seyirci = []; streets(); green(); things();
  const at = (x, z, top = 40) => ground.height(x, z, top), transfers = exportTransfers(ground, MACKA_TRANSFERS), spot = (x, z, yaw) => ({ x, y: at(x, z, STREET.y + 1), z, yaw });
  const gateAt = (z, w = 6) => ({ x: AXIS, y: at(AXIS, z, surfY(z) + 1.6), z, yaw: 0, w });
  const walk = L => L.map(([x, z]) => ({ x, y: at(x, z, surfY(z) + 0.5), z }));
  const T1 = part('teras'), T2 = part('teras', 1), G = part('gezinti'), M0 = part('meydan'), zAt = (p, u) => p.z0 + u * p.len;
  const { bezler } = pankartlar({ ground, sec: bolge('macka'), uygun: (x, z) => { const [a, b] = edges(z); return (x < a - 0.15 || x > b + 0.15) && offRoad(x, z) > 3.2; } }); // tuğlanın üstüne hiçbir şey konmaz
  return keep('veri-macka', {
    bezler,
    transfers, places: { macka: { ...spot(AXIS + 0.4, -44, 0), name: 'Maçka' } }, shuttleStops: [{ id: 'macka', name: 'Maçka', ...spot(AXIS + 6, -44, -PI / 2) }],
    races: [{ id: 'macka', name: 'Maçka', desc: 'Three, one, three, all in one line', points: [gateAt(STREET.z1 + 1), gateAt(zAt(M0, 0.4), 8), gateAt(zAt(T1, 0.55)), gateAt(zAt(T2, 0.6)), gateAt(zAt(G, 0.1)), gateAt(zAt(G, 0.8), 7)], times: { gold: 20.5, silver: 24, bronze: 31 } }],
    scoreZones: [], deliveries: [], zones: [{ name: 'Maçka', x: AXIS, z: 0, r: 40 }, { name: 'Maçka', x: AXIS, z: 75, r: 40 }, { name: 'Maçka', x: AXIS, z: 146, r: 40 }], carPaths: [],
    walkPaths: [walk([[AXIS + 3.7, zAt(T1, 0.1)], [AXIS + 3.7, zAt(T1, 0.7)]]), walk([[AXIS - 3.8, zAt(T2, 0.15)], [AXIS - 3.8, zAt(T2, 0.8)]]), walk([[AXIS + 4.1, zAt(G, 0.05)], [AXIS + 4.1, zAt(G, 0.95)], [AXIS - 3.9, zAt(G, 0.95)], [AXIS - 3.9, zAt(G, 0.45)]]), walk([[AXIS - 9, zAt(M0, 0.35)], [AXIS - 8, zAt(M0, 0.7)]])],
    seyirci, simit: [[AXIS - 9, zAt(M0, 0.6)], [AXIS + 7.4, zAt(T1, 0.55)], [AXIS - 7.4, zAt(T2, 0.55)], [AXIS + 7.4, zAt(G, 0.6)]].map(([x, z]) => ({ x, y: at(x, z) + 0.9, z })),
  });

  // ------------------------------------------------------------------------------------------ yukarıdaki sokak
  function streets() {
    for (const { pts, w, mat } of MACKA_ROADS) for (let s = 0; s < pts.length - 1; s += 6) M.ribbon(pts, s, Math.min(s + 6, pts.length - 1), w, mat);
    const S = STREET, walk = (x0, x1, z0, z1) => { for (let x = x0; x < x1; x += 8) { const b = Math.min(x + 8, x1), y = S.y + 0.03; batch.quad([x, y, z1], [b, y, z1], [b, y, z0], [x, y, z0], 'slab', '#cfcbc0'); batch.quad([x, y - 0.12, z1], [b, y - 0.12, z1], [b, y, z1], [x, y, z1], 'marble', '#c9c4b8'); batch.quad([b, y - 0.12, z0], [x, y - 0.12, z0], [x, y, z0], [b, y, z0], 'marble', '#c9c4b8'); } };
    walk(S.x0 + 1, S.x1 - 2, S.z0, S.axis - 3.2); walk(130, KAPI[0], S.axis + 3.2, S.z1); walk(KAPI[1], S.x1 - 1, S.axis + 3.2, S.z1); pave(() => [KAPI[0] + 0.3, KAPI[1] - 0.3], S.axis + 3.2, S.z1, S.y, S.y, { off: 0.03 }); // kapıda kaldırım kesilir, tuğla yola kadar gelir
    MACKA_HOUSES.forEach(({ x: cx, z, w, d, floors, wall, trim, shop }, i) => {
      kit.house({ x: cx, z, w, d, y: S.y, floors, roof: 'flat', yaw: 0, seed: 610 + i * 7, wall: 'plaster', color: wall, tone: { wall, shut: '#8d9390', door: '#4a3a30', trim, base: '#a39d90' }, foundation: 1.5, balcony: i !== 1, cumba: false, plain: ['back'], props: true, shop: shop && { sign: shop, awning: '#b3262c' } });
      if (i === 1) { bay(cx + 1.6, S.z0 - 0.2, S.y + 3.1, floors - 1, wall, trim, i); for (const x of [cx - 4.6, cx + 5]) kit.awning({ x, y: S.y + 5.6, z: S.z0 - 0.14, yaw: 0, w: 2.1, depth: 0.8, color: '#b3262c', wall: true }); }
    });
    for (const lx of [131.4, 148]) kit.lamp({ x: lx, y: S.y, z: S.z1 - 0.7, yaw: PI });
    kit.car({ x: 126, y: S.y, z: S.axis - 2.2, yaw: PI / 2, kind: 'hatch', seed: 160 });
    kit.streetSign({ x: KAPI[0] - 0.9, y: S.y, z: S.z1 - 0.8, yaw: PI, text: 'Maçka', w: 1.3 }); for (const [z] of GIRIS) kit.streetSign({ x: UST[0] - 1.1, y: ground.terrainY(UST[0] - 1.1, z - 1.2), z: z - 1.2, yaw: -PI / 2, text: 'Maçka', w: 1.3 });
  }
  /** Yarım yuvarlak çıkma: her katta düz sıva korkuluk, üstünde şerit pencere, ince kat silmesi. */
  function bay(x, z, y, floors, wall, trim, seed) {
    const r = 1.9, n = 8, P = (k, q) => { const a = PI * (k / n); return [x - Math.cos(a) * q, z - 0.1 + Math.sin(a) * q * 0.78]; }, ring = (y0, y1, q, mat, c, f = null) => { for (let k = 0; k < n; k++) { const [ax, az] = P(k, q), [bx, bz] = P(k + 1, q); batch.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], mat, f ? f(k) : c, [k * 0.7, y0, k * 0.7 + 0.7, y0, k * 0.7 + 0.7, y1, k * 0.7, y1]); } };
    const lid = (h, q, c, up) => { for (let k = 0; k < n; k++) { const a = P(k, q), b = P(k + 1, q); up ? batch.quad([a[0], h, a[1]], [b[0], h, b[1]], [x, h, z - 0.2], [x, h, z - 0.2], 'plaster', c, [0, 0, 1, 0, 1, 1, 0, 1]) : batch.quad([b[0], h, b[1]], [a[0], h, a[1]], [x, h, z - 0.2], [x, h, z - 0.2], 'plaster', c, [0, 0, 1, 0, 1, 1, 0, 1]); } };
    lid(y - 0.14, r + 0.08, trim, false); for (let f = 0; f < floors; f++) { const b = y + f * 3; ring(b - 0.14, b + 0.1, r + 0.08, 'marble', trim); ring(b + 0.1, b + 0.95, r, 'plaster', wall); ring(b + 0.95, b + 1.02, r + 0.05, 'marble', '#f1eee6'); ring(b + 1.02, b + 2.4, r - 0.07, 'paint', '', k => ['#3c4a52', '#55666e', '#46545b', '#6d7d83'][(k * 3 + f * 5 + seed) % 4]); ring(b + 2.4, b + 2.86, r, 'plaster', wall); for (let k = 0; k <= n; k++) { const [ax, az] = P(k, r - 0.02); batch.box({ x: ax, z: az, w: 0.09, d: 0.09, y0: b + 1.02, y1: b + 2.4, mat: 'paint', color: '#eeece4', top: false }); } }
    ring(y + floors * 3 - 0.14, y + floors * 3 + 0.12, r + 0.1, 'marble', trim); lid(y + floors * 3 + 0.12, r + 0.1, trim, true); ground.addBox({ x, z: z + 0.6, w: 3.2, d: 1.6, y0: y - 0.14, y1: y + floors * 3, mat: 'stone' });
  }


  // ------------------------------------------------------------------------------------------ yeşil
  function green() {
    const C = ['#f3dc84', '#efc868', '#dfe08e', '#bccb7c', '#d9a578', '#f0e6a0', '#a9bd74'];
    const tree = (kind, x, z, s = 1, o = {}) => { if (kind !== 'cit' && offRoad(x, z) < 3.2) return; kit.tree({ kind, x, y: ground.terrainY(x, z) - 0.05, z, s, seed: Math.round(x * 7 + z * 3), ...o }); }, by = (s, z, d) => edges(z)[s] + (s ? d : -d);
    const gold = (s, z, d, k, c = R.int(0, 6)) => tree('guz', by(s, z, d), z, k, { color: C[c] }), thin = (s, z, d, k = 1) => tree('dokuk', by(s, z, d), z, k, { color: C[R.pick([1, 4, 0, 3])] });
    const M0 = part('meydan'), K0 = part('kapi'), G = part('gezinti'), acik = z => GIRIS.some(g => z > g[0] - 1.6 && z < g[1] + 1.2);
    // Budanmış çit: yolun hemen arkasında, bankların yanında onların arkasında, iki yanda; yan yolların ağzında yok
    for (const s of [0, 1]) for (let z = K0.z0 + 0.8; z < FOOT_Z - 1; z += 2.05) {
      const p = PARTS.find(q => z < q.z1); if (!s && acik(z)) continue; if (p === M0 && z > M0.z0 + 4 && z < M0.z1 - 9) continue; // meydanın yanları açık çimendir
      const off = p === K0 ? 0.7 : /teras|gezinti|m[12]son/.test(p.id) ? 1.9 : 0.85, q = edges(z)[s], n = edges(z + 1)[s]; tree('cit', q + (s ? off : -off), z, p.id === 'm3' ? 1.3 : 1.2, { yaw: PI / 2 + Math.atan2(q - n, 1) + R.range(-0.05, 0.05) });
    }
    for (let x = 131; x < STREET.x1 - 1; x += 1.8) if (x < KAPI[0] - 1.4 || x > KAPI[1] + 1.4) kit.tree({ kind: 'cit', x, y: STREET.y - 0.45, z: STREET.z1 + 1, s: 1.05, yaw: R.range(-0.05, 0.05), seed: x | 0 });
    // Kolların yanında bordürden sarkan iri parlak çalılar; doğuda sık
    for (const p of PARTS) if (/^m\d$/.test(p.id) && p.steps) { const z = (p.z0 + p.z1) / 2; tree('taflan', by(1, z, 1.7), z + R.range(-0.6, 0.6), R.range(1.7, 2.4)); tree('taflan', by(0, z, 2), z + R.range(-1, 1), R.range(1.4, 1.9)); if (p.id === 'm3') tree('taflan', by(1, z, 1.5), z + 3, 2.1); }
    // Çitin önünde yer yer sarı çiçekli katırtırnağı: koyu yeşilin arasında ışık
    for (const s of [0, 1]) for (let z = part('teras').z0 + 6 + s * 7; z < FOOT_Z - 4; z += 14.5) { const p = PARTS.find(q => z < q.z1); if ((s || !acik(z)) && !CEP.some(c => c[0] === s && Math.abs(c[1] - z) < 2.6)) tree('katir', by(s, z, /^m\d$/.test(p.id) ? 2.2 : 1.25), z, R.range(0.75, 1)); }
    // Kapının iki yanı ve meydan: budanmış maziler, koyu manolyalar; ilk dudağın iki yanında ulu ağaç ve yüksek kubbe
    for (const [u, d] of [[0.2, 2.6], [0.45, 2.2], [0.7, 2.8], [0.95, 2.4]]) for (const s of [0, 1]) tree('mazi', by(s, K0.z0 + u * K0.len, d + s * 0.4), K0.z0 + u * K0.len, 1 + 0.2 * R());
    for (const [s, u, d] of [[1, 0.3, 2.2], [1, 0.72, 2.6], [0, 0.32, 2.4], [0, 0.66, 2.2]]) tree('mazi', by(s, M0.z0 + u * M0.len, d), M0.z0 + u * M0.len, 1.1);
    tree('ulu', by(1, M0.z1 + 5, 3), M0.z1 + 5, 1); tree('kubbe', by(0, M0.z1 - 3, 5), M0.z1 - 3, 1.05); tree('kubbe', by(1, M0.z1 - 8, 3.6), M0.z1 - 8, 1.05);
    // Kemer: teraslarda karşılıklı duran yüksek altın ağaçlar. Taçları yolun üstünde buluşur; yukarıdan bakanın ufku onların arkasında kalır: eksenin sonunda deniz ve ada değil yaprak vardır. Bankların cebine ve yan yolun ağzına gelmez
    const KEMER = [[1, 50.2, 1.45, 0], [0, 52.3, 1.5, 1], [0, 58.2, 1.4, 5], [1, 59.2, 1.5, 3], [1, 90.2, 1.45, 1], [0, 93, 1.5, 0], [1, 99.2, 1.5, 2], [0, 101.8, 1.45, 5], [1, 155, 1.35, 1], [0, 157, 1.4, 0]];
    for (const [s, z, k, c] of KEMER) tree('guz', by(s, z, 1.4), z, k, { color: C[c] });
    // Altın ağaçlar ve yaprağını dökmüş uzunlar: yolun iki yanında 6-7 m arayla, kemerin ağacı olan yerde yok
    { let k = 0; for (let z = M0.z0 - 14; z < FOOT_Z - 2; z += 6.2, k++) for (const s of [0, 1]) { const q = z + (s ? 3 : 0) + R.range(-0.8, 0.8), p = PARTS.find(p => q < p.z1); if (!p || (p === M0 && q > M0.z0 + 6)) continue; if (KEMER.some(e => e[0] === s && Math.abs(e[1] - q) < 3.4)) { R(); R(); continue; } const kol = /^m\d$/.test(p.id), d = kol ? R.range(3.4, 4.6) : R.range(2.7, 3.6); if ((k + s) % 5 === 3) tree('manolya', by(s, q, d + 1), q, R.range(1, 1.15)); else if ((k + s) % 2 || (s && kol)) thin(s, q, d, R.range(0.98, 1.2)); else gold(s, q, d, R.range(1.12, 1.3), [0, 1, 5, 0, 2, 1, 3][(k * 2 + s) % 7]); } }
    // İkinci sıra, vadinin sırtında: ötesini saklar. Altın, koyu yeşil ve kozalaklı karışık; doğuda üçüncü sıra taş ocağını örter
    for (let z = STREET.z1 + 5; z < 182; z += 9) for (const s of [0, 1]) {
      const q = z + R.range(-1.6, 1.6), d = (Math.abs(q) < 14 ? 4 : 9) + R.range(0, 3), k = R(); k < 0.6 ? gold(s, q, d, R.range(1.15, 1.45)) : k < 0.8 ? tree('manolya', by(s, q, d), q, R.range(1.15, 1.4)) : tree('pine', by(s, q, d), q, R.range(1.2, 1.5));
      const x = s ? R.range(156, 159) : R.range(119, 122); if (Math.abs(x - by(s, q, d)) > 3 && R.chance(0.8)) R.chance(0.5) ? tree('guz', x, q + 3, R.range(1.05, 1.3), { color: C[R.int(0, 6)] }) : tree('pine', x, q + 3, R.range(1.3, 1.6)); if (R.chance(0.6)) tree('taflan', by(s, q + 2, R.range(5.5, 7.5)), q + 2, R.range(1.8, 2.6));
    }
    // Çitin ardında koyu yeşil ile alçak altın taçların sırası: gövdelerin arasından deniz ve boş yamaç değil bahçe görünür
    for (const s of [0, 1]) for (let z = part('m1').z0 - 5, k = 0; z < G.z0 + 26; z += 5, k++) { const q = z + R.range(-0.5, 0.5), d = R.range(6, 7.2); k % 3 === 2 ? tree('taflan', by(s, q, d), q, R.range(2.4, 2.9)) : k % 3 === 1 ? tree('guz', by(s, q, d - 2.2), q, R.range(0.56, 0.7), { color: C[(k * 5 + s) % 7] }) : tree('manolya', by(s, q, d), q, R.range(0.72, 0.88)); }
    // Yolun sonu: yüksek bir perde, hepsi kumun üstünde (z 192'den ötesi denizdir). Ortadaki altınlar 23 m'dir: iki terasta duranın ufku tepelerinin altında kalır, deniz yalnız yaprakların arasından ışır
    for (const [dx, z, s] of [[-3, 190.6, 1.5], [3.8, 190.8, 1.6], [-10, 190, 1.4], [12.6, 190.6, 1.5]]) tree('kubbe', AXIS + dx, z, s);
    for (let i = 0; i < 14; i++) tree(i % 4 === 1 ? 'taflan' : 'manolya', AXIS - 12 + i * 2.4, 184.6 + (i % 2) * 2, i % 4 === 1 ? 2.6 : 0.56 + (i * 7 % 5) * 0.05); // dipteki alçak yeşil: gövdelerin arasından deniz değil park görünür, üstünden altın taçlar ışır
    for (const [dx, z, s, c] of [[-6.2, 190.2, 2.05, 0], [5.4, 190.8, 2, 5], [-0.6, 190.6, 2.15, 1], [11, 190.4, 2.1, 3], [-12, 189.8, 2, 1], [16.4, 189, 1.8, 0], [-17, 188.6, 1.8, 5]]) tree('guz', AXIS + dx, z, s, { color: C[c] });
    for (const [x, z, k] of [[152.4, 141, 1.45], [155.6, 148, 1.6], [152.8, 155.5, 1.5], [156, 163, 1.6], [153, 171, 1.5], [156.4, 178.5, 1.6], [151.4, 180.5, 1.35]]) tree('pine', x, z, k); // doğu sırtı: alt terastan bakanın solundaki turkuaz boşluğu koyu yeşil kapar
    for (let i = 0; i < 8; i++) tree('guz', AXIS - 11 + i * 3.9, 188.6 + (i % 2) * 1.6, 0.62 + (i * 5 % 4) * 0.05, { color: C[[0, 1, 5, 2, 0, 4, 5][i % 7]] }); // alçak altın taçlar: göz hizasında deniz yerine sarı yaprak
    lawns(); leaves();
  }
  /** Banklar, çöp kutuları, heykel, büstler, bayraklar, salıncak, çalgıcılar. Oturanlar seyirci listesine yazılır: yaklaşınca canlanır (life-fans.js). */
  function things() {
    const top = (x, z) => ground.height(x, z, surfY(z) + 1), put = (x, z, yaw = 0) => ({ x, y: top(x, z), z, yaw }), W = PI / 2, B = [UST[0] - 0.35, UST[1] + 0.35], zAt = (p, u) => p.z0 + u * p.len;
    const fan = (o, tip) => seyirci.push({ ...o, s: 1, tip, i: kit.fan({ ...o, s: 1, tip }) }), seated = (l, a) => POSES.findIndex(p => p[0] === l && p[1] === a);
    /** Banklar CEP sırasıyla; kim: [bankın ortasından kendi soluna kayma, duruş]. Çoğu boştur. */
    const kim = { 0: [[-0.42, PARK.sohbet], [0.42, PARK.sohbetS]], 2: [[0.2, PARK.telefonla]], 3: [[0.3, PARK.oku]], 4: [[-0.3, PARK.saril], [0.3, PARK.yaslan]], 6: [[0.1, PARK.arkalan]], 7: [[0.3, seated(12, 'otur3')]], 9: [[-0.3, seated(8, 'otur2')]], 12: [[0.3, PARK.oku]], 14: [[0.2, PARK.arkalan]], 16: [[-0.4, PARK.telefonla]] };
    CEP.forEach(([s, z], i) => { const o = put(B[s], z, s ? -W : W); kit.bench({ ...o, kind: 'park' }); if (i % 3 === 1) kit.bin(put(B[s], z + 1.7)); for (const [d, tip] of kim[i] || []) fan({ x: o.x, y: o.y + 0.45 - OTURAK, z: z + (s ? d : -d), yaw: o.yaw }, tip); });
    const lawn = (x, z, yaw = 0) => ({ x, y: ground.terrainY(x, z), z, yaw }), M0 = part('meydan'), T1 = part('teras'), T2 = part('teras', 1), G = part('gezinti');
    { const z = zAt(M0, 0.16); kit.sculpt({ x: edges(z)[0] + 1.6, y: surfY(z), z, yaw: 0.5 }, obelisk); }
    // Kapının yanından başlayan dizi: ak kaide üstünde tunç başlar, aralarında bayrak direkleri
    for (let i = 0; i < 4; i++) { const z = zAt(M0, 0.09) + 0.6 + i * i * 0.75, x = edges(z)[1] - 0.9, o = { x, y: surfY(z) - 0.02, z }; kit.sculpt({ ...o, yaw: -0.25 - i * 0.12 }, bust(i)); if (i < 3) { const f = lawn(x + 2.2, z - 0.4); kit.mast({ ...f, h: 5.4, color: '#e9e7e0' }); kit.flag({ ...f, y: f.y + 4.7, h: 0.8, pole: false, s: 0.62, yaw: 0.5, color: ['#c8302a', '#f0bd3a', '#e9e2d0'][i] }); } }
    for (const [u, k] of [[0.35, 0], [0.5, 1], [0.62, 0]]) { const z = zAt(M0, u); kit.tree({ kind: 'lavender', ...lawn(edges(z)[1] + 1.2, z), s: 0.8, seed: k + 3 }); }
    kit.sculpt(lawn(AXIS + 7.4, zAt(G, 0.42), -W * 0.85), statue); kit.sculpt(lawn(AXIS + 11, zAt(T1, 0.62), 0.5), swing); kit.sculpt(lawn(AXIS + 6.1, zAt(T1, 0.03), -0.2), arrow); kit.sculpt(lawn(AXIS + 6.1, zAt(T2, 0.02), -0.2), arrow);
    // Çalgıcılar: yolun batı kıyısında, sırtları çite dönük
    const mz = (SAHNE[0] + SAHNE[1]) / 2, mx = UST[0] - 0.2; for (const [d, k, tip] of [[-1.25, 0, PARK.trompet], [0, 0.25, PARK.saks], [1.25, 0, PARK.gitar]]) fan(put(mx + k, mz + d, W - d * 0.18), tip);
    kit.sculpt(put(mx + 1.5, mz + 0.1, W), openCase); kit.barrel({ ...put(mx - 0.35, mz - 2.4), s: 0.85 }); fan(put(UST[1] - 0.9, zAt(G, 0.36), 0.3), PARK.puset);
    // Fenerler: her terasın iki ucunda bir, yolun iki yanında dönüşümlü
    [[M0, 0.4], [M0, 0.75], [T1, 0.02], [T1, 0.9], [T2, 0.03], [T2, 0.5], [T2, 0.97], [G, 0.03], [G, 0.4], [G, 0.8]].forEach(([p, u], i) => { const z = zAt(p, u), s = i % 2, x = edges(z)[s] + (s ? 1 : -1) * 1.1; kit.lamp({ ...lawn(x, z), yaw: s ? -W : W }); });
  }
  /** Bakımlı çim: arazinin üstünde ince örtü; vadinin sırtına doğru kendi otuna karışır. */
  function lawns() {
    for (const e of [-1, 1]) for (let z0 = STREET.z1 + 2; z0 < 184; z0 += 14) {
      const P = [], U = [], C = [], I = [], nz = Math.min(7, Math.floor((186 - z0) / 2)), nx = 7; for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) { const z = z0 + r * 2, q = edges(Math.min(z, FOOT_Z - 0.1)), x = (e < 0 ? q[0] - c * 2 : q[1] + c * 2), n = noise2(x * 0.13, z * 0.13), y = noise2(x * 0.4 + 9, z * 0.4), k = smooth(4, 7, c) * 0.4; P.push(x, ground.terrainY(x, z) + 0.035, z); U.push(x, z); C.push(...mul(mix([0.82, 1.2, 0.58], [1.25, 1.05, 0.5], k + 0.35 * smooth(0.55, 0.85, y)), 0.86 + n * 0.4)); if (r && c) { const a = (r - 1) * (nx + 1) + c - 1, b = a + 1, d = a + nx + 1, f = d + 1; if (e < 0 && offRoad(x + 1, z - 1) < 3.6) continue; /* yan yolun üstüne çim serilmez */ e < 0 ? I.push(a, b, d, b, f, d) : I.push(a, d, b, b, d, f); } }
      if (I.length) { batch.surface(P, I, U, 'grass', '#fff', C); ground.addCover(P, I); }
    }
  }
  /** Dökülmüş yapraklar ve derzden çıkan ot: tuğlanın üstünde birer küçük yüz. Kıyılarda sık, ortada seyrek. */
  function leaves() {
    const T = ['#f5cf62', '#e3b24a', '#cfc566', '#b0743c', '#8a5c3c', '#ead27e'].map(c => linear(c)), ot = linear('#7a9a44');
    for (let i = 0; i < 9500; i++) {
      const z = R.range(STREET.z1 + 1, FOOT_Z - 0.5), [a, b] = edges(z), side = R.chance(0.5), u = R.chance(0.66) ? 0.08 + 1.7 * R() ** 2 : R.range(0.6, (b - a) / 2), x = side ? a + KENAR + u : b - KENAR - u, p = PARTS.find(q => z >= q.z0 && z < q.z1); if (!p || (p.id === 'kapi' && x > RAMPA[1] - 0.3)) continue; const y = p.steps ? p.yTop - Math.floor((z - p.z0) / p.run) * p.rise : surfY(z);
      if (i % 34 === 4) { const h = R.range(0.06, 0.15), t = mul(ot, R.range(0.8, 1.25)), e = side ? a + KENAR + 0.05 : b - KENAR - 0.05; for (let k = 0; k < 3; k++) { const s = R.range(0, PI), c = Math.cos(s) * 0.07, d = Math.sin(s) * 0.07, ox = (R() - 0.3) * 0.18 * (side ? 1 : -1), oz = R() * 0.2 - (p.steps ? 0.1 : 0); for (const q of [1, -1]) batch.quad([e + ox - c * q, y, z + oz - d * q], [e + ox + c * q, y, z + oz + d * q], [e + ox + c * q * 1.5 + 0.02, y + h, z + oz + d * q * 1.4], [e + ox - c * q * 0.6, y + h * 0.8, z + oz - d * q * 0.6], 'paint', '#fff', [0, 0, 1, 0, 1, 1, 0, 1], false, [...mul(t, 0.55), ...mul(t, 0.55), ...t, ...t]); } continue; }
      const s = R.range(0.034, 0.066), w = R() * 6.3, c = Math.cos(w) * s, d = Math.sin(w) * s, h = y + 0.014, t = mul(R.pick(T), R.range(0.75, 1.1)); batch.quad([x - c, h, z + d], [x + d * 0.7, h + 0.02, z + c * 0.7], [x + c, h, z - d], [x - d * 0.6, h + 0.012, z - c * 0.6], 'paint', '#fff', [0, 0, 1, 0, 1, 1, 0, 1], false, [...t, ...t, ...t, ...t]);
    }
  }
}
