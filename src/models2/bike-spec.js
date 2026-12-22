/**
 * Bisiklet geometrisi: katalogdaki `geo` + buradaki stil tablosundan bütün eklem noktaları türetilir.
 * Hepsi araç çerçevesinde, süspansiyon boştayken; bisikletin düzlemi yz olduğu için eklemler [y, z] çiftidir.
 *
 * Arka süspansiyon genel bir dört çubuk mekanizmasıdır:
 *   P1 kadro - alt kol, P2 alt kol - üst parça, P3 üst parça - salıncak, P4 salıncak - kadro, P5 amortisörün hareketli ucu, P6 kadro ucu.
 *   axleOn 'stay': dingil üst parçada (Horst mafsalı ya da çift kısa kollu VPP), 'arm': dingil alt kolda (tek mil).
 *   shockOn 'rock': amortisörü salıncak iter, 'arm': alt kol iter.
 * Python tarafı (tools/models) aynı noktaları tools/models/spec.mjs üzerinden okur; modeller bu yüzden eklemlere tam oturur.
 */
import { clamp } from '../core/math.js';
const D2R = Math.PI / 180;
export const PITCH = 0.0127; // zincir baklası
export const toothR = t => PITCH / (2 * Math.sin(Math.PI / t));

/** Çatal gövdeleri. r: iç boru yarıçapı, legX/legZ: ayakların yanal ve direksiyon ekseninden ileri konumu, rake: dingil ofseti, hub: göbek yarı genişliği. */
export const FORKS = {
  dh40: { r: 0.020, legX: 0.0785, legZ: 0.030, rake: 0.052, hub: 0.055, gap: 0.022, dual: true },
  dh38: { r: 0.019, legX: 0.0775, legZ: 0.028, rake: 0.050, hub: 0.055, gap: 0.024, dual: true },
  en38: { r: 0.019, legX: 0.0705, legZ: 0.020, rake: 0.046, hub: 0.055, gap: 0.030 },
  tr36: { r: 0.018, legX: 0.0690, legZ: 0.019, rake: 0.046, hub: 0.055, gap: 0.030 },
  dj34: { r: 0.017, legX: 0.0655, legZ: 0.018, rake: 0.044, hub: 0.050, gap: 0.034 },
  xc32: { r: 0.016, legX: 0.0635, legZ: 0.015, rake: 0.044, hub: 0.050, gap: 0.034 },
};
/** Amortisörler: tür, yay var mı. */
const S = {
  // Eklemler orta göbeğe (BB) göre [y, z]; P2d arka dingile göredir.
  firtina: { cs: 0.445, bb: 0.345, head: 0.110, fork: 'dh40', shock: 'coil', st: [[0.05, 0.045], [0.30, -0.03], [0.42, -0.066]], seat: [0.575, -0.085], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.045, 0.022], P2d: [-0.012, 0.05], P3: [0.2626, -0.1665], P4: [0.2783, -0.0068], P5: [0.3377, 0.0468], P6: [0.0929, 0.0506] },
  ida: { cs: 0.450, bb: 0.350, head: 0.105, fork: 'dh40', shock: 'coil', carbon: true, st: [[0.05, 0.022], [0.25, -0.019], [0.43, -0.056]], seat: [0.57, -0.085], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.0635, 0.0344], P2: [0.0193, -0.054], P3: [0.2998, -0.178], P4: [0.2806, -0.0353], P5: [0.3328, 0.0178], P6: [0.093, 0.0676] },
  kartal: { cs: 0.436, bb: 0.345, head: 0.110, fork: 'dh38', shock: 'coil', st: [[0.05, 0.045], [0.28, -0.025], [0.40, -0.055]], seat: [0.55, -0.08], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.05, 0.02], P2d: [-0.012, 0.048], P3: [0.2412, -0.1601], P4: [0.2112, 0.0588], P5: [0.3105, 0.0086], P6: [0.3201, 0.2484] },
  sahin: { cs: 0.436, bb: 0.345, head: 0.120, fork: 'en38', shock: 'coil', st: [[0.05, 0.03], [0.30, -0.045], [0.43, -0.075]], seat: [0.58, -0.10], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [50, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6,
    P1: [0.045, 0.018], P2d: [-0.012, 0.048], P3: [0.2729, -0.1641], P4: [0.2651, -0.0072], P5: [0.3430, -0.0042], P6: [0.1895, 0.1694] },
  poyraz: { cs: 0.437, bb: 0.345, head: 0.115, fork: 'en38', shock: 'air', dropper: true, st: [[0.05, 0.02], [0.30, -0.045], [0.45, -0.08]], seat: [0.66, -0.135], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6,
    P1: [0.045, 0.018], P2d: [-0.012, 0.048], P3: [0.3092, -0.1678], P4: [0.2799, 0.0303], P5: [0.3621, -0.0185], P6: [0.3948, 0.1942] },
  kackar: { cs: 0.440, bb: 0.348, head: 0.115, fork: 'en38', shock: 'air', carbon: true, dropper: true, st: [[0.143, -0.0046], [0.30, -0.0457], [0.45, -0.085]], seat: [0.66, -0.14], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6, shockOn: 'arm',
    P1: [0.0487, -0.0079], P2: [0.0133, -0.0699], P3: [0.2918, -0.1745], P4: [0.2655, -0.0448], P5: [0.0626, -0.0683], P6: [0.1668, 0.1367] },
  taklaci: { cs: 0.408, bb: 0.330, head: 0.115, fork: 'dj34', shock: 'air', axleOn: 'arm', st: [[0.05, 0.0125], [0.22, -0.03], [0.338, -0.0595]], seat: [0.43, -0.12], hub: 0.0675, chainX: 0.052, crank: 0.17, ring: 30, cogs: [14], gear: 0,
    P1: [0.055, 0.015], P2d: [0.045, 0.045], P3: [0.2573, -0.1274], P4: [0.1746, 0.0305], P5: [0.2883, -0.0082], P6: [0.3522, 0.1626] },
  marti: { cs: 0.432, bb: 0.305, head: 0.120, fork: 'xc32', st: [[0, 0], [0.43, -0.12]], seat: [0.60, -0.155], hub: 0.0675, chainX: 0.050, crank: 0.17, ring: 32, cogs: [34, 30, 26, 23, 20, 17, 15, 13, 11], gear: 5 },
  yoruk: { cs: 0.430, bb: 0.318, head: 0.115, fork: 'tr36', dropper: true, st: [[0, 0], [0.42, -0.11]], seat: [0.62, -0.165], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6 },
  keci: { cs: 0.388, bb: 0.318, head: 0.110, fork: 'dj34', st: [[0, 0.0064], [0.25, -0.07]], seat: [0.41, -0.105], hub: 0.0675, chainX: 0.050, crank: 0.17, ring: 28, cogs: [13], gear: 0 },
  cakal: { cs: 0.370, bb: 0.300, head: 0.105, fork: 'dj34', st: [[0, 0.0078], [0.215, -0.06]], seat: [0.33, -0.082], hub: 0.0675, chainX: 0.050, crank: 0.17, ring: 25, cogs: [11], gear: 0 },
};
/** Gerçek ölçüler: katalogdaki geo'ya eklenir. wheelRr: arka teker farklıysa (mullet). */
export const GEO = {
  firtina: { wheelR: 0.370, wheelRr: 0.352, wheelbase: 1.285, hta: 63, travelF: 0.203, travelR: 0.200, fork: 'dual', shock: true, bars: 0.80, rise: 0.020, stem: 0.05 },
  ida: { wheelR: 0.370, wheelbase: 1.275, hta: 63, travelF: 0.203, travelR: 0.208, fork: 'dual', shock: true, bars: 0.80, rise: 0.020, stem: 0.05 },
  kartal: { wheelR: 0.352, wheelbase: 1.235, hta: 63.5, travelF: 0.200, travelR: 0.190, fork: 'dual', shock: true, bars: 0.80, rise: 0.030, stem: 0.05 },
  sahin: { wheelR: 0.352, wheelbase: 1.245, hta: 63.8, travelF: 0.180, travelR: 0.180, fork: 'single', shock: true, bars: 0.80, rise: 0.035, stem: 0.04 },
  poyraz: { wheelR: 0.370, wheelRr: 0.352, wheelbase: 1.250, hta: 64, travelF: 0.170, travelR: 0.160, fork: 'single', shock: true, bars: 0.80, rise: 0.025, stem: 0.04 },
  kackar: { wheelR: 0.370, wheelRr: 0.352, wheelbase: 1.262, hta: 63.8, travelF: 0.170, travelR: 0.165, fork: 'single', shock: true, bars: 0.80, rise: 0.025, stem: 0.04 },
  taklaci: { wheelR: 0.338, wheelbase: 1.100, hta: 68.5, travelF: 0.100, travelR: 0.100, fork: 'single', shock: true, bars: 0.77, rise: 0.060, stem: 0.04 },
  marti: { wheelR: 0.352, wheelbase: 1.150, hta: 67, travelF: 0.120, travelR: 0, fork: 'single', shock: false, bars: 0.74, rise: 0.020, stem: 0.05 },
  yoruk: { wheelR: 0.370, wheelbase: 1.215, hta: 64.5, travelF: 0.150, travelR: 0, fork: 'single', shock: false, bars: 0.79, rise: 0.030, stem: 0.04 },
  keci: { wheelR: 0.338, wheelbase: 1.060, hta: 69, travelF: 0.100, travelR: 0, fork: 'single', shock: false, bars: 0.76, rise: 0.070, stem: 0.04 },
  cakal: { wheelR: 0.310, wheelbase: 0.990, hta: 70.5, travelF: 0.080, travelR: 0, fork: 'single', shock: false, bars: 0.74, rise: 0.090, stem: 0.04 },
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1]], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ang = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]), wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); // +z'den +y'ye doğru
/** Kemikler: her hareketli parça bir kemik. */
export const BONE = { frame: 0, steer: 1, lowers: 2, wheelF: 3, wheelR: 4, arm: 5, stay: 6, rock: 7, shockA: 8, shockB: 9, spring: 10, crank: 11, pedalL: 12, pedalR: 13, leverL: 14, leverR: 15, cage: 16 };

/** Katalog bisikletinden ölçü seti. */
export function makeSpec(item) {
  const g = { ...item.geo, ...GEO[item.id] }, s = S[item.id] || S[g.shock ? 'kartal' : 'marti'], F = FORKS[s.fork], R = g.wheelR, Rr = g.wheelRr || R, a = g.hta * D2R;
  const bb = [s.bb, -g.wheelbase / 2 + Math.sqrt(s.cs ** 2 - (Rr - s.bb) ** 2)], axleR = [Rr, -g.wheelbase / 2], axleF = [R, g.wheelbase / 2];
  const up = [Math.sin(a), -Math.cos(a)], fwd = [Math.cos(a), Math.sin(a)], S0 = [axleF[0] - fwd[0] * F.rake, axleF[1] - fwd[1] * F.rake], a2c = R + g.travelF / up[0] + F.gap; // direksiyon ekseninin dingil hizası
  const along = (d, f = 0) => [S0[0] + up[0] * d + fwd[0] * f, S0[1] + up[1] * d + fwd[1] * f];
  const o = { ...s, id: item.id, name: item.name, geo: g, forkId: s.fork, fork: F, shockId: s.shock || null, R, Rr, hta: a, bb, axleR, axleF, up, fwd, rake: F.rake, S0, a2c, along, legX: F.legX, legZ: F.legZ, stanchion: F.r, dual: !!F.dual, fs: !!g.shock, single: s.cogs.length === 1,
    head0: along(a2c), head1: along(a2c + s.head), st: s.st.map(p => add(bb, p)), seat: add(bb, s.seat), ringR: toothR(s.ring), cogR: toothR(s.cogs[s.gear]), axleOn: s.axleOn || 'stay', shockOn: s.shockOn || 'rock' };
  if (o.fs) { for (const k of ['P1', 'P3', 'P4', 'P5', 'P6']) o[k] = add(bb, s[k]); o.P2 = s.P2d ? add(axleR, s.P2d) : add(bb, s.P2); o.link = linkConst(o); }
  // Dişlilerin yanal dizilimi: seçili dişli zincir hattına gelecek şekilde
  o.cogGap = s.cogs.length > 9 ? 0.0037 : 0.0044; o.cogX = i => o.chainX + (i - s.gear) * o.cogGap;
  // Arka aktarıcı makaraları (arka dingile göre)
  if (!o.single) { const big = toothR(s.cogs[0]), long = s.cogs.length > 9; o.jockR = toothR(long ? 13 : 12); o.jock0 = [axleR[0] - Math.max(big * 0.72, o.cogR) - 0.034, axleR[1] + 0.014]; o.jock1 = [o.jock0[0] - (long ? 0.09 : 0.062), o.jock0[1] + 0.028]; }
  return o;
}

const STEPS = 32;
function linkConst(o) {
  const { P1, P2, P3, P4, P5, P6 } = o, c = { L12: dist(P1, P2), a12: ang(P1, P2), L23: dist(P2, P3), a23: ang(P2, P3), r3: dist(P4, P3), a43: ang(P4, P3), S: dist(P5, P6), a65: ang(P6, P5), side: 1, arm: new Float64Array(STEPS + 1) };
  c.side = Math.sign((P4[1] - P2[1]) * (P3[0] - P2[0]) - (P4[0] - P2[0]) * (P3[1] - P2[1]));
  const body = o.axleOn === 'arm' ? [P1, c.a12] : [P2, c.a23], sh = o.shockOn === 'arm' ? P1 : P4; c.rA = dist(body[0], o.axleR); c.aA = ang(body[0], o.axleR); c.r5 = dist(sh, P5); c.a5 = ang(sh, P5);
  // Teker yolu -> kol açısı tablosu: dingil yükselişi her adımda tam oturur
  const r = makeLinkState(); solveArm(o, c, 0.01, r); const dir = r.axle[0] > o.axleR[0] ? 1 : -1; let d = 0;
  for (let i = 1; i <= STEPS; i++) {
    const y = o.axleR[0] + o.geo.travelR * i / STEPS; let lo = d, hi = d; do { hi += dir * 0.02; solveArm(o, c, hi, r); } while (r.ok && r.axle[0] < y && Math.abs(hi) < 3);
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; solveArm(o, c, m, r); if (r.ok && r.axle[0] < y) lo = m; else hi = m; } c.arm[i] = d = (lo + hi) / 2;
  }
  return c;
}
export const makeLinkState = () => ({ arm: 0, stay: 0, rock: 0, shock: 0, len: 0, ok: true, axle: [0, 0], P2: [0, 0], P3: [0, 0], P5: [0, 0] });
const at = (out, p, r, a) => { out[0] = p[0] + r * Math.sin(a); out[1] = p[1] + r * Math.cos(a); return out; };
/** Alt kol d kadar dönünce (+: +z'den +y'ye) bütün mafsallar. */
function solveArm(o, c, d, r) {
  at(r.P2, o.P1, c.L12, c.a12 + d); const dy = o.P4[0] - r.P2[0], dz = o.P4[1] - r.P2[1], D = Math.hypot(dy, dz), q = (c.L23 ** 2 - c.r3 ** 2 + D * D) / (2 * D), h2 = c.L23 ** 2 - q * q, h = Math.sqrt(Math.max(0, h2)) * c.side;
  r.ok = h2 > 0; r.P3[0] = r.P2[0] + (dy * q + dz * h) / D; r.P3[1] = r.P2[1] + (dz * q - dy * h) / D; const stay = wrap(ang(r.P2, r.P3) - c.a23), rock = wrap(ang(o.P4, r.P3) - c.a43);
  if (o.axleOn === 'arm') at(r.axle, o.P1, c.rA, c.aA + d); else at(r.axle, r.P2, c.rA, c.aA + stay);
  if (o.shockOn === 'arm') at(r.P5, o.P1, c.r5, c.a5 + d); else at(r.P5, o.P4, c.r5, c.a5 + rock);
  r.arm = -d; r.stay = -stay; r.rock = -rock; r.shock = -wrap(ang(o.P6, r.P5) - c.a65); r.len = dist(r.P5, o.P6); return r;
}
/**
 * comp 0..1 için arka kinematik. Dönüş açıları x ekseni etrafında, boştaki konuma göredir (Rx: +y -> +z).
 * arm: alt kol, stay: üst parça, rock: salıncak, shock: amortisör; len: amortisör boyu.
 */
export function solveLink(o, comp, r) { const f = clamp(comp, 0, 1) * STEPS, i = Math.min(STEPS - 1, f | 0), T = o.link.arm; return solveArm(o, o.link, T[i] + (T[i + 1] - T[i]) * (f - i), r); }
