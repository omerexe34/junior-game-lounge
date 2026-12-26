import { lerp, noise2, rng, smooth } from '../core/math.js';
import { createMasonry, YOL } from './town-masonry.js';
import { exportTransfers } from './town.js';
import { linear } from './tint.js';
import { keep } from './pismis.js';
import { arrow, bust, obelisk, openCase, statue, swing } from './kit-macka.js';
import { OTURAK, PARK, POSES } from './crowd-looks.js';
import { MACKA_TRANSFERS } from './macka-data.js';
import { ALT, AXIS, CEP, FOOT_Z, GIRIS, KAPI, KENAR, MACKA_HOUSES, MACKA_ROADS, MEYDAN, PARTS, RAMPA, STREET, UST, bankY, edges, mackaPlan, surfY } from './macka-plan.js';
/**
 * Maçka parkı, yukarıdan aşağı tek eksen: apartmanlı sokak, kapı ve rampa, yuvarlak meydan, 3-1-3 kızıl tuğla merdiven, aralarında banklı teraslar, dipte ağaçlı gezinti yolu.
 * Mevsim sonbahar: altın sarısı seyrek ağaçlar, yerde yaprak, dipte koyu çit. Ölçüler macka-plan.js'ten gelir. Her parça hem çizilir (batch) hem çarpışır (ground).
 */
export const plan = mackaPlan;
/** Parkın göğü fotoğraflardaki gibi iri bulutludur; yaklaşırken 60 m'de dolar. */
export const skyAt = p => smooth(95, 35, Math.hypot(p.x - AXIS, Math.max(0, Math.abs(p.z - 115) - 65)));
const TUGLA = 'tugla', PI = Math.PI, HEP = 'hep';
/** Çalgıcıların cebi: yolun batı kıyısında [z0, z1]. */
const SAHNE = [168.7, 172.5];
/** Tuğla dokusunun üstüne binen tonlar (doğrusal çarpan). Basamakta her sıra düz şeritlerdir: açık yüz ve dik tuğladan açık burun, altında ince kara gölge, koyu kızıl alın; enine leke yoktur, yoksa uzaktan çizgiler birbirine karışır. */
const YUZ = [1.12, 1.58, 1.46], BURUN = [1.3, 1.46, 1.36], ALIN = [1.02, 1.08, 1.0], DIP = [0.05, 0.04, 0.04], YOSUN = [0.76, 1.2, 0.68], KUL = [0.72, 1.16, 1.3], BASLIK = [1.36, 1.36, 1.1];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), mul = (a, k) => a.map(v => v * k);

/** hot: pişmiş dünya (pismis.js); verilirse geometri ve oyun verisi hazırdır. */
export function build(ctx, hot = null) {
  if (hot) return hot['veri-macka']; const { batch, ground, kit } = ctx, M = createMasonry(ctx), R = rng(4801);
  const quad = (a, b, c, d, uv, tones) => batch.quad(a, b, c, d, TUGLA, '#fff', uv, false, tones);
  /** Yatay ya da z boyunca eğimli tuğla zemin. E(z): iç kenarlar. Kenarlara doğru yosun, ortada ayak ve teker izi açar; bant: enine giden gri sıra [z0, z1]. */
  function pave(E, z0, z1, ya, yb, { step = 2, off = 0.004, bant = null } = {}) {
    const U = [0, 0.035, 0.11, 0.3, 0.5, 0.7, 0.89, 0.965, 1], zs = [z0]; for (let z = z0; z < z1 - 0.01;) { let n = Math.min(z + step, z1); if (z1 - n < step * 0.4) n = z1; if (bant) for (const b of bant) if (z < b - 0.01 && n > b) n = b; zs.push(n); z = n; }
    const h = z => lerp(ya, yb, (z - z0) / (z1 - z0)) + off, tone = (x, z, e, gri) => { const n = noise2(x * 0.55 + 7, z * 0.55), m = noise2(x * 0.17 + 31, z * 0.17); return mul(mix(gri ? KUL : YUZ, YOSUN, 0.7 * (1 - smooth(0, 1, e)) * (0.3 + n) + 0.16 * smooth(0.6, 0.85, m)), 0.9 + n * 0.16); };
    for (let j = 1; j < zs.length; j++) { const a = zs[j - 1], b = zs[j], A = E(a), B = E(b), gri = bant && a >= bant[0] - 0.01 && b <= bant[1] + 0.01, P = (q, F, u) => [lerp(F[0], F[1], u), h(q), q], t = (p, F) => tone(p[0], p[2], Math.min(p[0] - F[0], F[1] - p[0]), gri); for (let i = 1; i < U.length; i++) { const p = P(b, B, U[i - 1]), q = P(b, B, U[i]), r = P(a, A, U[i]), s = P(a, A, U[i - 1]); quad(p, q, r, s, [p, q, r, s].flatMap(v => [v[2], v[0]]), [...t(p, B), ...t(q, B), ...t(r, A), ...t(s, A)]); } }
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
    if (p.steps) flight({ ...p, x0, x1 }); else { slab(x0, x1, p.z0, p.z1, p.yTop, p.yBot); pave(E, p.z0, p.z1, p.yTop, p.yBot); }
    if (/^m\d$/.test(p.id)) { for (const x of [a + KENAR / 2, b - KENAR / 2]) cheek(x, p.z0, p.z1, p.yTop, p.yBot, p.yBot - 0.9); continue; }
    const h = z => lerp(p.yTop, p.yBot, (z - p.z0) / p.len), run = (x, z0, z1) => z1 - z0 > 0.1 && curb([x, z0, h(z0)], [x, z1, h(z1)]);
    for (const s of [0, 1]) { const x = s ? b - KENAR / 2 : a + KENAR / 2; let z = p.z0; for (const [z0, z1] of [...CEP.filter(c => c[0] === s).map(c => [c[1] - 1.2, c[1] + 1.2]), ...(s ? [] : [GIRIS, SAHNE])].filter(c => c[0] > p.z0 && c[1] < p.z1).sort((m, n) => m[0] - n[0])) { run(x, z, z0); z = z1; if (z0 === GIRIS[0]) continue; cep(x + (s ? -0.2 : 0.2), x + (s ? 1.45 : -1.45), z0, z1, h(z0) + 0.08, h(z1) + 0.08); } run(x, z, p.z1); }
  }
  /** Bankın tuğla cebi: çimden biraz yüksek, yolla aynı eğimde; yola bakan ucu dik tuğla dizilidir. xi yola, xo çimene bakan kenar. */
  function cep(xi, xo, z0, z1, ya, yb) {
    const a = Math.min(xi, xo), b = Math.max(xi, xo), T = mul(YUZ, 0.8), t = [...mul(T, 0.6), ...mul(T, 0.6), ...T, ...T], p = [[xi, z1, yb], [xi, z0, ya]]; slab(a, b, z0, z1, ya, yb); pave(() => [a, b], z0, z1, ya, yb);
    if (xi < xo) p.reverse(); quad(...[[p[0], -0.12], [p[1], -0.12], [p[1], 0.004], [p[0], 0.004]].map(([[x, z, y], d]) => [x, y + d, z]), [0, 0, 0.12, 0, 0.12, z1 - z0, 0, z1 - z0], t);
    for (const [z, y, q] of [[z1, yb, 1], [z0, ya, -1]]) { const l = q > 0 ? a : b, m = q > 0 ? b : a; quad([l, y - 0.12, z], [m, y - 0.12, z], [m, y + 0.004, z], [l, y + 0.004, z], [0, 0, 1.6, 0, 1.6, 0.12, 0, 0.12], t); }
  }
  /** Üst sokaktan inen kapı: 5,7 m'lik eski rampa, yanında kenarı kırık on alçak basamak, iki yanda kızıl duvar ve siyah parmaklık. */
  function gate(p) {
    const [xa, xb] = RAMPA, x1 = KAPI[1] - KENAR; slab(xa, xb, p.z0, p.z1, p.yTop, p.yBot); pave(() => [xa, xb], p.z0, p.z1, p.yTop, p.yBot, { step: 1.6 });
    const n = 10; flight({ x0: xb, x1, z0: p.z0, z1: p.z1, yTop: p.yTop, yBot: p.yBot, steps: n, rise: (p.yTop - p.yBot) / n, run: p.len / n });
    // Rampa ile basamağın birleştiği kırık kenar: basamakların rampadan taşan yanı, dibinde yosun, yer yer kopuk tuğla
    for (let j = 0; j < n; j++) { const za = p.z0 + j, zb = za + 1.02, y = p.yTop - j * 0.15, D = mul(ALIN, 0.34), A = mul(YOSUN, 0.35); quad([xb, surfY(za) - 0.02, za], [xb, surfY(zb) - 0.02, zb], [xb, y, zb], [xb, y, za], [za, 0, zb, 0, zb, 0.09, za, 0.02], [...A, ...A, ...D, ...D]); if (R.chance(0.6)) { const z = za + R.range(0.25, 0.8); batch.box({ x: xb + 0.05, z, w: 0.16, d: R.range(0.12, 0.3), y0: y - 0.05, y1: y + 0.006, mat: TUGLA, color: '#6e5a50' }); } }
    for (const [x, s] of [[KAPI[0] + KENAR / 2, -1], [KAPI[1] - KENAR / 2, 1]]) { M.slopedWall({ x, z: (p.z0 + p.z1) / 2, yaw: 0, w: KENAR, d: p.len, y0: p.yBot - 1.4, ya: p.yTop + 0.42, yb: p.yBot + 0.42, mat: 'plaster', color: '#b9583f', cap: false }); for (let k = 0; k < 4; k++) { const a = p.z0 + 0.3 + k * 2.4; kit.railing({ from: [x + s * 0.1, surfY(a) + 0.42, a], to: [x + s * 0.1, surfY(a + 2.4) + 0.42, a + 2.4], h: 0.85, color: '#1f2224' }); } }
    // Sokak boyunca alçak kiremit rengi duvar, kapıda kesilir
    for (const [x0, x2] of [[STREET.x0 + 1, KAPI[0]], [KAPI[1], STREET.x1 - 1]]) for (let x = x0; x < x2 - 0.1; x += 8) { const e = Math.min(x + 8, x2); M.flatWall(x, STREET.z1 + 0.2, e, STREET.z1 + 0.2, STREET.y - 1.4, STREET.y + 0.85, { t: 0.32, mat: 'plaster', color: '#bd5f45', cap: '#e0b39d' }); }
    for (const x of [KAPI[0] + 0.1, KAPI[1] - 0.1]) batch.box({ x, z: STREET.z1 + 0.25, w: 0.62, d: 0.62, y0: STREET.y - 1, y1: STREET.y + 1.25, mat: 'plaster', color: '#b9583f', top: 'plaster', topColor: '#e0b39d' }), ground.addBox({ x, z: STREET.z1 + 0.25, w: 0.62, d: 0.62, y0: STREET.y - 1, y1: STREET.y + 1.25, yaw: 0, mat: 'stone' });
  }
  /** Yuvarlak meydan: çember kenar, enine gri sıra; taş 2 m'lik şeritlerle çarpışır, kenarda arazinin kendisi taşır. */
  function plaza(p) {
    const E = z => { const [a, b] = edges(Math.min(z, p.z1 - 0.01)); return [Math.max(a, 175) + 0.2, b - 0.2]; }, h = z => lerp(p.yTop, p.yBot, (z - p.z0) / p.len); pave(E, p.z0, p.z1, p.yTop, p.yBot, { step: 1.25, bant: [79.4, 80.7] });
    for (let z = p.z0; z < p.z1; z += 1) { const a = E(z), b = E(z + 1); slab(Math.max(a[0], b[0]), Math.min(a[1], b[1]), z, z + 1, h(z), h(z + 1)); }
    for (let z = p.z0; z < p.z1; z += 1.25) { const q = Math.min(z + 1.25, p.z1), a = E(z), b = E(q); for (const s of [0, 1]) curb([a[s], z, h(z)], [b[s], q, h(q)]); } for (const [x, e] of [[KAPI[0], 0], [KAPI[1], 1]]) curb([x, p.z0, h(p.z0)], [E(p.z0)[e], p.z0 + 0.01, h(p.z0)]);
  }
  // Son iki kolun genişlediği ve yolun yeniden daraldığı köşe: çalılı tarh, üst kolun yan duvarını bitirir
  for (const [z, d] of [[PARTS.find(q => q.e === ALT).z0, -0.55], [FOOT_Z - 30, 0.55]]) { const y = surfY(z), o = { x: (UST[1] + ALT[1]) / 2, z: z + d, w: ALT[1] - UST[1], d: 1.1, y0: y - 1, y1: y + 0.46 }; ground.addBox({ ...o, yaw: 0, mat: 'stone' }); batch.box({ ...o, mat: TUGLA, color: '#e2cdc2', top: 'grass' }); for (let i = 0; i < 2; i++) kit.tree({ kind: 'taflan', x: UST[1] + 0.55 + i * 0.9, y: y + 0.4, z: z + d, s: 0.75, seed: i + (z | 0) }); }
  // Dipte, çıkarken sağda bordür boyunca oluk: koyu, nemli, içinde yosun ve yaprak
  batch.band = HEP; for (let z = 146.4; z < FOOT_Z - 1; z += 3) { const x = edges(z + 0.1)[1] - KENAR - 0.72, y = q => surfY(q) + 0.009, e = Math.min(z + 3, FOOT_Z - 0.4), s = (a, b, c, d) => batch.quad([x + a, y(e), e], [x + b, y(e), e], [x + b, y(z), z], [x + a, y(z), z], 'concrete', '#fff', null, false, [...c, ...d, ...d, ...c]); s(0, 0.12, [0.45, 0.4, 0.33], [0.13, 0.11, 0.08]); s(0.12, 0.38, [0.13, 0.11, 0.08], [0.17, 0.15, 0.09]); s(0.38, 0.5, [0.17, 0.15, 0.09], [0.42, 0.42, 0.28]); } batch.band = null;
  const seyirci = []; streets(); green(); things();
  const at = (x, z, top = 40) => ground.height(x, z, top), transfers = exportTransfers(ground, MACKA_TRANSFERS), spot = (x, z, yaw) => ({ x, y: at(x, z, STREET.y + 1), z, yaw });
  const gateAt = (z, w = 6) => ({ x: AXIS, y: at(AXIS, z, surfY(z) + 1.6), z, yaw: 0, w });
  const walk = L => L.map(([x, z]) => ({ x, y: at(x, z, surfY(z) + 0.5), z }));
  return keep('veri-macka', {
    transfers, places: { macka: { ...spot(AXIS, 47, 0), name: 'Maçka' } }, shuttleStops: [{ id: 'macka', name: 'Maçka', ...spot(AXIS + 6, 47, -PI / 2) }],
    races: [{ id: 'macka', name: 'Maçka', desc: 'Three, one, three, all in one line', points: [gateAt(53), gateAt(72, 8), gateAt(110), gateAt(128), gateAt(156), gateAt(174, 7)], times: { gold: 13, silver: 15.5, bronze: 20 } }],
    scoreZones: [], deliveries: [], zones: [{ name: 'Maçka', x: AXIS, z: 74, r: 36 }, { name: 'Maçka', x: AXIS, z: 142, r: 42 }], carPaths: [],
    walkPaths: [walk([[192.7, 105.6], [192.7, 112.4]]), walk([[185.2, 124], [185.2, 131]]), walk([[193.2, 151], [193.2, 178], [185, 178.4], [185, 170]]), walk([[177.8, 72], [181, 79], [182.4, 81.6]])],
    seyirci, simit: [[181.6, 76, 0.9], [198.6, 109.4, 0.9], [179.6, 127.6, 0.9], [201.4, 169, 0.9]].map(([x, z, up]) => ({ x, y: at(x, z) + up, z })),
  });

  // ------------------------------------------------------------------------------------------ yukarıdaki sokak
  function streets() {
    for (const { pts, w, mat } of MACKA_ROADS) for (let s = 0; s < pts.length - 1; s += 6) M.ribbon(pts, s, Math.min(s + 6, pts.length - 1), w, mat);
    const S = STREET, walk = (x0, x1, z0, z1) => { for (let x = x0; x < x1; x += 8) { const b = Math.min(x + 8, x1), y = S.y + 0.03; batch.quad([x, y, z1], [b, y, z1], [b, y, z0], [x, y, z0], 'slab', '#cfcbc0'); batch.quad([x, y - 0.12, z1], [b, y - 0.12, z1], [b, y, z1], [x, y, z1], 'marble', '#c9c4b8'); batch.quad([b, y - 0.12, z0], [x, y - 0.12, z0], [x, y, z0], [b, y, z0], 'marble', '#c9c4b8'); } };
    walk(S.x0, S.x1, 41, 43); walk(S.x0, KAPI[0], 49.8, S.z1); walk(KAPI[1], S.x1, 49.8, S.z1); pave(() => [KAPI[0] + 0.3, KAPI[1] - 0.3], 49.7, S.z1, S.y, S.y, { off: 0.03 }); // kapıda kaldırım kesilir, tuğla yola kadar gelir
    MACKA_HOUSES.forEach(({ x: cx, z, w, d, floors, wall, trim, shop }, i) => {
      kit.house({ x: cx, z, w, d, y: S.y, floors, roof: 'flat', yaw: 0, seed: 610 + i * 7, wall: 'plaster', color: wall, tone: { wall, shut: '#8d9390', door: '#4a3a30', trim, base: '#a39d90' }, foundation: 1.5, balcony: i !== 2, cumba: false, plain: ['back'], props: true, shop: shop && { sign: shop, awning: i === 3 ? '#2f6350' : '#b3262c' } });
      if (i === 2) { bay(cx + 1.6, 40.8, S.y + 3.1, floors - 1, wall, trim, i); for (const x of [cx - 4.9, cx + 5.3]) kit.awning({ x, y: S.y + 5.6, z: 40.86, yaw: 0, w: 2.1, depth: 0.8, color: '#b3262c', wall: true }); }
    });
    for (const lx of [158, 178, 200, 221]) kit.lamp({ x: lx, y: S.y, z: 50.4, yaw: PI });
    for (const [cx, k, q] of [[160.6, 'hatch', 1], [168, 'sahin', 1], [209, 'hatch', 1], [216.4, 'kamyonet', 1]]) kit.car({ x: cx, y: S.y, z: 44.1, yaw: q * PI / 2, kind: k, seed: cx | 0 });
    kit.streetSign({ x: KAPI[0] - 0.9, y: S.y, z: 51.2, yaw: PI, text: 'Maçka', w: 1.3 }); kit.streetSign({ x: UST[0] - 1.1, y: bankY(UST[0] - 1.1, 159, 0), z: 159, yaw: -PI / 2, text: 'Maçka', w: 1.3 });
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
    const g = (x, z) => ground.terrainY(x, z), dar = z => /teras|gezinti|m[12]son/.test(PARTS.find(p => z < p.z1)?.id), tree = (kind, x, z, s = 1, o = {}) => { const seed = Math.round(x * 7 + z * 3); if (kind !== 'cit' && dar(z)) x += x > 177 && x < 184 ? 1.6 : x > 194 && x < 202 ? -1.6 : 0; /* teras boyunca ağaçlar yola sokulur, dalları üstünde buluşur */ kit.tree({ kind, x, y: g(x, z) - 0.05, z, s, seed, ...o }); };
    // Budanmış çit: bankların ve yolun hemen arkasında, iki yanda; sahil yolunun ağzında ve merdivenin çimenli yanında yok
    const fence = (s, z0, z1, off = 0.75, k = 1.1) => { for (let z = z0; z < z1; z += 1.7) { const q = edges(z)[s ? 1 : 0], n = edges(z + 1)[s ? 1 : 0]; if (dar(z)) off = 1.6; // bankların arkası
      tree('cit', q + (s ? off : -off), z, k, { yaw: PI / 2 + Math.atan2(q - n, 1) + R.range(-0.05, 0.05) }); } };
    fence(1, 75, 87); fence(0, 76, 87); fence(1, 100.5, 114); fence(0, 100.5, 114); fence(1, 119, 132.5); fence(0, 119, 132.5); fence(1, 134, 158.5, 0.8, 1.25); fence(1, 165, 172); fence(1, 177, 181); fence(0, 147, 159); fence(0, 169, 181); fence(1, 88, 99, 0.8); fence(0, 52.8, 61.6, 0.7); fence(1, 52.8, 61.6, 0.7);
    for (let x = 151; x < 231; x += 1.8) if (x < KAPI[0] - 2 || x > KAPI[1] + 2) kit.tree({ kind: 'cit', x, y: STREET.y - 0.45, z: 53, s: 1.05, yaw: R.range(-0.05, 0.05), seed: x | 0 });
    // Kenardan sarkan iri çalılar; sağda (çıkarken) sık, resimdeki gibi basamağın üstüne taşar
    for (const [x, z, s] of [[195.7, 90.2, 1.9], [195.7, 97, 1.6], [196, 116.6, 2], [197.4, 134.6, 2.2], [198, 138, 2.6], [197.6, 141.8, 2.2], [198, 145.6, 2.5], [198, 151, 2.1], [181.4, 91.6, 1.8], [182, 97, 1.5], [181.8, 117.2, 1.6], [179.6, 137, 1.9], [180, 143.6, 1.4], [199.6, 178, 2.2], [179.6, 178, 2.3]]) tree('taflan', x, z, s);
    // Kapının ve meydanın budanmış mazıları, manolyalar
    for (const [x, z, s] of [[183.2, 56.4, 1], [181.6, 60.8, 1.12], [178.8, 58.6, 1], [198.4, 60, 1.05], [201.6, 60.6, 1.18], [205.4, 60.8, 1], [207.4, 73, 1.1], [172.2, 72, 1.1], [172.6, 78.4, 1]]) tree('mazi', x, z, s);
    for (const [x, z, s] of [[203.6, 64.6, 1.05], [208, 80, 1.1], [174.4, 87, 1], [174.6, 97, 1.1], [202.6, 101.5, 1], [176.4, 126, 1], [178.4, 141.4, 1.25], [201.6, 139.4, 1.1], [202.6, 173, 1.1], [175.6, 172, 1]]) tree('manolya', x, z, s);
    tree('ulu', 196.6, 93.6, 1); tree('kubbe', 202.4, 78.6, 1.1); tree('kubbe', 175.4, 82.6, 0.95);
    // Altın ağaçlar: yolun iki yanında 5-7 m arayla, renkleri karışık; aralarında yaprağını dökmüş uzunlar
    const C = ['#f3dc84', '#efc868', '#dfe08e', '#bccb7c', '#d9a578', '#f0e6a0', '#a9bd74'], gold = (x, z, s, c = R.int(0, 6)) => tree('guz', x, z, s, { color: C[c] }), thin = (x, z, s = 1) => tree('dokuk', x, z, s, { color: C[R.pick([1, 4, 0, 3])] });
    for (const [x, z, s, c] of [[170, 62.5, 1.05, 3], [204.6, 57.4, 1.1, 0], [198.4, 54.6, 0.85, 1], [178, 91.8, 1.05, 1], [200.8, 97, 1, 0], [200.6, 111.6, 1.15, 5], [179.6, 112.6, 1.1, 0], [199.6, 121.4, 1.05, 0], [178.8, 122.6, 1.1, 2], [200.8, 131, 1.1, 1], [179.8, 131.6, 1, 0], [200.8, 156.4, 1.1, 1], [201, 164, 1.2, 0], [180.6, 176.8, 1.1, 5], [199.4, 180.8, 1.15, 2]]) gold(x, z, s * 1.12, c);
    for (const [x, z, s] of [[178.6, 105.4, 1.1], [176.6, 149.6, 1.2], [178, 157, 1.15], [180, 173.4, 1.15], [181, 54.6, 0.8], [173.6, 66, 1], [206, 69, 1.05], [199.2, 105.4, 1], [180.4, 99.4, 0.95], [198.6, 127, 1.05], [181, 119.6, 0.95], [178.6, 134.4, 1.1], [199.8, 143.4, 1.15], [200.4, 149, 1.1], [180.2, 152.4, 1.15], [198.6, 153.6, 0.95], [201, 176.6, 1]]) thin(x, z, s);
    // İkinci sıra, vadinin sırtında: ötesini saklar. Altın, koyu yeşil ve kozalaklı karışık
    for (let z = 60; z < 182; z += 6.4) for (const e of [-1, 1]) { const q = edges(z), x = e < 0 ? Math.min(q[0], 182) - R.range(13, 17) : Math.max(q[1], 196) + R.range(11, 15), z1 = z + R.range(-1.6, 1.6), k = R(); if (z > 158 && z < 172 && e < 0) continue; k < 0.62 ? gold(x, z1, R.range(1.1, 1.4)) : k < 0.8 ? tree('manolya', x, z1, R.range(1.15, 1.4)) : tree('pine', x, z1, R.range(1.2, 1.5)); if (R.chance(0.55)) gold(x + e * R.range(6, 9), z1 + 3, R.range(1.05, 1.25)); else tree('pine', x + e * R.range(6, 9), z1 + 3, R.range(1.3, 1.6)); if (R.chance(0.6)) tree('taflan', x - e * R.range(2, 4), z1 + 2, R.range(1.8, 2.6)); }
    // Yolun sonu: yüksek bir perde, hepsi kumun üstünde (z 192'den ötesi denizdir). Tepesi yukarıdaki meydandan bakanın ufkuna değer, deniz yalnız aralarından ışır
    for (const [x, z, s] of [[186.2, 190.8, 1.5], [192.8, 191, 1.6], [177.6, 190.4, 1.45], [201.6, 190.8, 1.5]]) tree('kubbe', x, z, s);
    for (let i = 0; i < 17; i++) tree(i % 4 === 1 ? 'taflan' : 'manolya', 169 + i * 2.4, 185 + (i % 2) * 2, i % 4 === 1 ? 2.6 : 0.56 + (i * 7 % 5) * 0.05); // dipteki alçak yeşil: gövdelerin arasından deniz değil park görünür, üstünden altın taçlar ışır
    // Doğudaki boş çayır: seyrek ağaçlar ve çalı sınırı
    for (const [x, z, k, s] of [[222, 66, 'pine', 1.5], [228, 78, 'guz', 1.3], [221, 90, 'manolya', 1.4], [230, 99, 'pine', 1.6], [223, 111, 'guz', 1.25], [231, 121, 'manolya', 1.4], [224, 134, 'pine', 1.5], [230, 146, 'guz', 1.3], [222, 157, 'manolya', 1.4], [229, 169, 'pine', 1.5]]) tree(k, x, z, s, k === 'guz' ? { color: C[(x + z) % 7 | 0] } : {});
   
    for (const [x, z, s, c] of [[183.4, 187.8, 1.3, 0], [194.6, 188.4, 1.35, 5], [189.4, 190.8, 1.7, 1], [180.4, 187, 1.5, 1], [197.4, 190.8, 1.7, 3], [177.4, 184.6, 1.3, 1], [201, 185.4, 1.3, 0], [172, 180, 1.2, 3], [207, 181, 1.2, 1]]) gold(x, z, s * (z > 190 ? 1.05 : 0.85), c);
    for (let i = 0; i < 9; i++) gold(172 + i * 4.2, 188.6 + (i % 2) * 1.6, 0.62 + (i * 5 % 4) * 0.05, [0, 1, 5, 2, 0, 4, 5][i % 7]); // alçak altın taçlar: göz hizasında deniz yerine sarı yaprak
    // Evlerin önü: koyu yuvarlaklar alt iki katı örter, aralarında çıplak ve altın uzunlar
    for (const [x, z, k, s] of [[178, 55.4, 'manolya', 1.05], [173, 56.4, 'manolya', 1.2], [167.4, 55.6, 'manolya', 1], [201.4, 55.8, 'manolya', 1.1], [208, 56, 'manolya', 1.2], [214, 55.6, 'pine', 1.2], [161, 56, 'pine', 1.4]]) tree(k, x, z, s); thin(183.4, 55, 1.15); thin(176, 57.6, 1.2); gold(199, 57.6, 1.3, 0);
    lawns(); leaves();
  }
  /** Banklar, çöp kutuları, heykel, büstler, bayraklar, salıncak, çalgıcılar. Oturanlar seyirci listesine yazılır: yaklaşınca canlanır (life-fans.js). */
  function things() {
    const top = (x, z) => ground.height(x, z, surfY(z) + 1), put = (x, z, yaw = 0) => ({ x, y: top(x, z), z, yaw }), W = PI / 2, B = [UST[0] - 0.35, UST[1] + 0.35];
    const fan = (o, tip) => seyirci.push({ ...o, s: 1, tip, i: kit.fan({ ...o, s: 1, tip }) }), seated = (l, a) => POSES.findIndex(p => p[0] === l && p[1] === a);
    /** Bank ve üstünde oturanlar. s: 0 batı, 1 doğu kıyısı; who: [bankın ortasından kendi soluna kayma, duruş]. */
    const bench = (s, z, ...who) => { const o = put(B[s], z, s ? -W : W); kit.bench({ ...o, kind: 'park' }); for (const [d, tip] of who) fan({ x: o.x, y: o.y + 0.45 - OTURAK, z: z + (s ? d : -d), yaw: o.yaw }, tip); };
    bench(1, 103.6, [-0.42, PARK.sohbet], [0.42, PARK.sohbetS]); bench(1, 107.6); bench(1, 111.4, [0.2, PARK.telefonla]); bench(0, 104.4, [0.3, PARK.oku]); bench(0, 108.4, [-0.3, PARK.saril], [0.3, PARK.yaslan]); bench(0, 112.2);
    bench(1, 122.2, [0.1, PARK.arkalan]); bench(1, 126.4, [0.3, seated(12, 'otur3')]); bench(1, 130.4); bench(0, 122.9, [-0.3, seated(8, 'otur2')]); bench(0, 127); bench(0, 131);
    bench(1, 153.4); bench(1, 157.2, [0.3, PARK.oku]); bench(1, 175.6, [-0.4, PARK.telefonla]); bench(0, 153.4); bench(0, 157, [0.2, PARK.arkalan]); bench(0, 176.4);
    for (const [x, z] of [[B[1], 105.6], [B[0], 110.3], [B[1], 124.3], [B[0], 125], [B[1], 155.3], [B[0], 173.6]]) kit.bin(put(x, z));
    const lawn = (x, z, yaw = 0) => ({ x, y: ground.terrainY(x, z), z, yaw }), rim = (z, s, d) => { const q = edges(z); return lawn(q[s] + (s ? d : -d), z); };
    kit.sculpt({ x: 182.6, y: surfY(66), z: 66, yaw: 0.5 }, obelisk);
    // Kapının yanından başlayan dizi: ak kaide üstünde tunç başlar, aralarında bayrak direkleri
    for (let i = 0; i < 4; i++) { const x = 198 + i * 2.5, z = 64.4 + i * i * 0.55, o = { x, y: (Math.abs(x - AXIS) < edges(z)[1] - AXIS ? surfY(z) : ground.terrainY(x, z)) - 0.02, z }; kit.sculpt({ ...o, yaw: -0.25 - i * 0.12 }, bust(i)); if (i < 3) { const f = { x: x + 1.2, y: o.y, z: z - 0.5 }; kit.mast({ ...f, h: 5.4, color: '#e9e7e0' }); kit.flag({ ...f, y: f.y + 4.7, h: 0.8, pole: false, s: 0.62, yaw: 0.5, color: ['#c8302a', '#f0bd3a', '#e9e2d0'][i] }); } }
    for (const [x, z, k] of [[199.4, 66.4, 0], [201, 70.6, 1], [200.4, 74, 0]]) kit.tree({ kind: 'lavender', ...lawn(x, z), s: 0.8, seed: k + 3 });
    kit.sculpt(lawn(196.6, 171.6, -W * 0.85), statue); kit.sculpt(lawn(201.2, 107.4, 0.5), swing); kit.sculpt(lawn(195.2, 101.4, -0.2), arrow);
    // Çalgıcılar: yolun batı kıyısında, sırtları çite dönük
    const mz = (SAHNE[0] + SAHNE[1]) / 2, mx = UST[0] - 0.2; for (const [d, k, tip] of [[-1.25, 0, PARK.trompet], [0, 0.25, PARK.saks], [1.25, 0, PARK.gitar]]) fan(put(mx + k, mz + d, W - d * 0.18), tip);
    kit.sculpt(put(mx + 1.5, mz + 0.1, W), openCase); kit.barrel({ ...put(mx - 0.35, mz - 2.4), s: 0.85 }); fan(put(UST[1] - 0.9, 159.4, 0.3), PARK.puset);
    for (const [x, z, yaw] of [[182.6, 101.6, W], [195.4, 115, -W], [195.4, 133, -W], [182.6, 158.6, W], [195.4, 162.4, -W], [174.6, 69, W], [203.4, 76.4, -W]]) kit.lamp({ ...lawn(x, z), yaw });
  }
  /** Bakımlı çim: arazinin üstünde ince örtü; vadinin sırtına doğru kendi otuna karışır. */
  function lawns() {
    for (const e of [-1, 1]) for (let j = 0; j < 9; j++) {
      const P = [], U = [], C = [], I = [], z0 = 56 + j * 14, nz = 7, nx = 8; for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) { const z = z0 + r * 2, q = edges(Math.min(z, FOOT_Z - 0.1)), x = (e < 0 ? q[0] - c * 2 : q[1] + c * 2), n = noise2(x * 0.13, z * 0.13), y = noise2(x * 0.4 + 9, z * 0.4), k = smooth(5, 8, c) * 0.4; P.push(x, ground.terrainY(x, z) + 0.035, z); U.push(x, z); C.push(...mul(mix([0.82, 1.2, 0.58], [1.25, 1.05, 0.5], k + 0.35 * smooth(0.55, 0.85, y)), 0.86 + n * 0.4)); if (r && c) { const a = (r - 1) * (nx + 1) + c - 1, b = a + 1, d = a + nx + 1, f = d + 1; e < 0 ? I.push(a, b, d, b, f, d) : I.push(a, d, b, b, d, f); } }
      if (e < 0 && z0 + 14 > GIRIS[0] - 1 && z0 < GIRIS[1] + 1) { const K = []; for (let t = 0; t < I.length; t += 3) { const v = I[t] * 3, z = P[v + 2]; if (z < GIRIS[0] - 1 || z > GIRIS[1] + 1) K.push(I[t], I[t + 1], I[t + 2]); } I.length = 0; I.push(...K); } // sahil yolunun üstüne çim serilmez
      batch.surface(P, I, U, 'grass', '#fff', C); ground.addCover(P, I);
    }
  }
  /** Dökülmüş yapraklar ve derzden çıkan ot: tuğlanın üstünde birer küçük yüz. Kıyılarda sık, ortada seyrek. */
  function leaves() {
    const T = ['#f5cf62', '#e3b24a', '#cfc566', '#b0743c', '#8a5c3c', '#ead27e'].map(c => linear(c)), ot = linear('#7a9a44');
    for (let i = 0; i < 5200; i++) {
      const z = R.range(53, FOOT_Z - 0.5), [a, b] = edges(z), side = R.chance(0.5), u = R.chance(0.5) ? R.range(0.1, 1.7) : R.range(0.6, (b - a) / 2), x = side ? a + KENAR + u : b - KENAR - u, p = PARTS.find(q => z >= q.z0 && z < q.z1); if (!p || (p.id === 'kapi' && x > RAMPA[1] - 0.3)) continue; const y = p.steps ? p.yTop - Math.floor((z - p.z0) / p.run) * p.rise : surfY(z);
      if (i % 24 === 4) { const h = R.range(0.06, 0.15), t = mul(ot, R.range(0.8, 1.25)), e = side ? a + KENAR + 0.05 : b - KENAR - 0.05; for (let k = 0; k < 3; k++) { const s = R.range(0, PI), c = Math.cos(s) * 0.07, d = Math.sin(s) * 0.07, ox = (R() - 0.3) * 0.18 * (side ? 1 : -1), oz = R() * 0.2 - (p.steps ? 0.1 : 0); for (const q of [1, -1]) batch.quad([e + ox - c * q, y, z + oz - d * q], [e + ox + c * q, y, z + oz + d * q], [e + ox + c * q * 1.5 + 0.02, y + h, z + oz + d * q * 1.4], [e + ox - c * q * 0.6, y + h * 0.8, z + oz - d * q * 0.6], 'paint', '#fff', [0, 0, 1, 0, 1, 1, 0, 1], false, [...mul(t, 0.55), ...mul(t, 0.55), ...t, ...t]); } continue; }
      const s = R.range(0.035, 0.075), w = R() * 6.3, c = Math.cos(w) * s, d = Math.sin(w) * s, h = y + 0.014, t = mul(R.pick(T), R.range(0.75, 1.1)); batch.quad([x - c, h, z + d], [x + d * 0.7, h + 0.02, z + c * 0.7], [x + c, h, z - d], [x - d * 0.6, h + 0.012, z - c * 0.6], 'paint', '#fff', [0, 0, 1, 0, 1, 1, 0, 1], false, [...t, ...t, ...t, ...t]);
    }
  }
}
