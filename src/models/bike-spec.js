/**
 * Bisiklet geometrisi: katalogdaki `geo` + buradaki stil tablosundan bütün eklem noktaları türetilir.
 * Hepsi araç çerçevesinde, süspansiyon boştayken; bisikletin düzlemi yz olduğu için eklemler [y, z] çiftidir.
 * Arka bağlantı gerçek bir dört çubuk mekanizmasıdır: P1 ana mil (kadro), P2 maşa ile üst kolun mafsalı,
 * P3 üst kol ile salıncak kolunun mafsalı, P4 salıncağın kadro mili, P5 amortisörün salıncak ucu, P6 kadro ucu.
 */
import { clamp } from '../core/math.js';
const D2R = Math.PI / 180;
export const PITCH = 0.0127; // zincir baklası
export const toothR = t => PITCH / (2 * Math.sin(Math.PI / t));

// Eklemler orta göbeğe (BB) göre [y, z]. st: sele borusu alt/üst ucu. lowers: çatal alt bacak rengi ('accent' | 'frame' | renk).
const STYLE = {
  marti: { cs: 0.425, bb: 0.3, head: 0.125, st: [[0.02, -0.006], [0.37, -0.113]], saddle: 0.52, saddleZ: -0.158, crank: 0.17, ring: 34, cogs: [28, 24, 21, 19, 17, 15, 13], gear: 3, hub: 0.0685, rise: 0.045, stem: 0.06, stanchion: 0.0155, legX: 0.064, lowers: '#2a2d31', tube: '#c9cdd1', weld: true, dt: [[0.09, 0.105], [0.27, 0.283]] },
  keci: { dj: true, cs: 0.392, bb: 0.312, head: 0.115, st: [[0.02, -0.006], [0.235, -0.068]], saddle: 0.415, saddleZ: -0.128, crank: 0.17, ring: 28, cogs: [14], gear: 0, single: true, hub: 0.0675, rise: 0.065, stem: 0.045, stanchion: 0.017, legX: 0.066, lowers: '#1b1c1f', weld: true, dt: [[0.06, 0.09], [0.2, 0.255]] },
  cakal: { dj: true, cs: 0.375, bb: 0.298, head: 0.11, st: [[0.02, -0.006], [0.2, -0.05]], saddle: 0.36, saddleZ: -0.1, crank: 0.17, ring: 28, cogs: [13], gear: 0, single: true, hub: 0.0675, rise: 0.13, stem: 0.045, stanchion: 0.016, legX: 0.064, lowers: '#1b1c1f', weld: true, dt: [[0.055, 0.085], [0.18, 0.235]] },
  taklaci: { cs: 0.405, bb: 0.33, head: 0.112, st: [[0.045, 0.03], [0.27, -0.035]], saddle: 0.45, saddleZ: -0.105, crank: 0.17, ring: 30, cogs: [14], gear: 0, single: true, hub: 0.0685, rise: 0.055, stem: 0.045, stanchion: 0.0175, legX: 0.067, lowers: '#17181b', weld: true,
    P1: [0.05, 0.026], P2d: [0.034, 0.046], P3: [0.197, -0.101], P4: [0.191, 0.03], P5: [0.296, 0.022], P6: [0.254, 0.24], dt: [[0.045, 0.11], [0.12, 0.19], [0.29, 0.31]], spring: '#fbf7ee' },
  poyraz: { cs: 0.44, bb: 0.342, head: 0.12, st: [[0.045, 0.03], [0.4, -0.06]], saddle: 0.6, saddleZ: -0.105, dropper: true, crank: 0.17, ring: 32, cogs: [50, 42, 36, 32, 28, 24, 21, 18, 15, 12, 10], gear: 6, hub: 0.076, rise: 0.035, stem: 0.045, stanchion: 0.019, legX: 0.069, lowers: '#17181b', weld: true,
    P1: [0.052, 0.026], P2d: [0.034, 0.046], P3: [0.253, -0.131], P4: [0.215, -0.013], P5: [0.276, 0.052], P6: [0.054, 0.074], dt: [[0.05, 0.115], [0.15, 0.2], [0.34, 0.335]], spring: '#f2c230' },
  kartal: { cs: 0.438, bb: 0.345, head: 0.118, st: [[0.045, 0.034], [0.345, -0.05]], saddle: 0.545, saddleZ: -0.082, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2, hub: 0.078, rise: 0.04, stem: 0.048, stanchion: 0.02, legX: 0.0745, lowers: '#17181b', weld: true,
    P1: [0.054, 0.028], P2d: [0.034, 0.046], P3: [0.231, -0.102], P4: [0.218, 0.087], P5: [0.303, 0.023], P6: [0.293, 0.25], dt: [[0.045, 0.115], [0.14, 0.2], [0.33, 0.33]], spring: '#17181a' },
  firtina: { cs: 0.452, bb: 0.35, head: 0.112, st: [[0.045, 0.034], [0.355, -0.052]], saddle: 0.565, saddleZ: -0.08, crank: 0.165, ring: 36, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2, hub: 0.079, rise: 0.025, stem: 0.05, stanchion: 0.02, legX: 0.0755, lowers: 'accent', weld: true,
    P1: [0.056, 0.026], P2d: [0.034, 0.046], P3: [0.289, -0.14], P4: [0.222, -0.015], P5: [0.276, 0.042], P6: [0.066, 0.084], dt: [[0.045, 0.12], [0.135, 0.21], [0.32, 0.345]], spring: '#ff8a1f' },
  ida: { cs: 0.448, bb: 0.35, head: 0.11, st: [[0.045, 0.036], [0.35, -0.05]], saddle: 0.565, saddleZ: -0.08, crank: 0.165, ring: 36, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2, hub: 0.079, rise: 0.025, stem: 0.05, stanchion: 0.02, legX: 0.0755, lowers: '#f3f1ea', weld: false, carbon: true,
    P1: [0.056, 0.03], P2d: [0.034, 0.046], P3: [0.262, -0.132], P4: [0.197, 0.088], P5: [0.299, 0.037], P6: [0.298, 0.261], dt: [[0.045, 0.12], [0.14, 0.21], [0.33, 0.345]], spring: '#1747a6' },
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
/** Kemikler: her hareketli parça bir kemik. */
export const BONE = { frame: 0, steer: 1, lowers: 2, wheelF: 3, wheelR: 4, arm: 5, stay: 6, rock: 7, shockA: 8, shockB: 9, spring: 10, crank: 11, pedalL: 12, pedalR: 13, leverL: 14, leverR: 15, cage: 16 };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ang = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]); // +z'den +y'ye doğru

/** Katalog bisikletinden ölçü seti. */
export function makeSpec(item) {
  const g = item.geo, s = STYLE[item.id] || STYLE[g.shock ? 'kartal' : 'marti'], R = g.wheelR, a = g.hta * D2R;
  const bb = [s.bb, -g.wheelbase / 2 + Math.sqrt(s.cs ** 2 - (R - s.bb) ** 2)], axleR = [R, -g.wheelbase / 2], axleF = [R, g.wheelbase / 2];
  const up = [Math.sin(a), -Math.cos(a)], fwd = [Math.cos(a), Math.sin(a)], rake = 0.046;
  const S0 = [axleF[0] - fwd[0] * rake, axleF[1] - fwd[1] * rake], a2c = R + g.travelF / up[0] + 0.048; // direksiyon ekseninin dingil hizası
  const along = (d, f = 0) => [S0[0] + up[0] * d + fwd[0] * f, S0[1] + up[1] * d + fwd[1] * f];
  const o = { ...s, id: item.id, name: item.name, geo: g, R, hta: a, bb, axleR, axleF, up, fwd, rake, S0, a2c, along, stOff: 0.034, dual: g.fork === 'dual', fs: !!g.shock,
    head0: along(a2c), head1: along(a2c + s.head), st: s.st.map(p => add(bb, p)), dt: s.dt.map(p => add(bb, p)), seat: [bb[0] + s.saddle, bb[1] + s.saddleZ], ringR: toothR(s.ring), cogR: toothR(s.cogs[s.gear]), chainX: 0.056 };
  if (o.fs) { for (const k of ['P1', 'P3', 'P4', 'P5', 'P6']) o[k] = add(bb, s[k]); o.P2 = add(axleR, s.P2d); o.link = linkConst(o); }
  // Rublenin yanal dizilimi: seçili dişli zincir hattına gelecek şekilde
  o.cogGap = s.cogs.length > 9 ? 0.0036 : 0.0042; o.cogX = i => o.chainX + (i - s.gear) * o.cogGap;
  // Arka aktarıcı makaraları (arka dingile göre)
  if (!s.single) { const big = toothR(s.cogs[0]); o.jockR = toothR(12); o.jock0 = [axleR[0] - Math.max(big * 0.72, o.cogR) - 0.034, axleR[1] + 0.012]; o.jock1 = [o.jock0[0] - (s.cogs.length > 9 ? 0.082 : 0.062), o.jock0[1] + 0.026]; }
  return o;
}

function linkConst(o) {
  const c = { L1: dist(o.P1, o.axleR), a1: ang(o.P1, o.axleR), d2: dist(o.P1, o.P2), a2: ang(o.P1, o.P2), L23: dist(o.P2, o.P3), a23: ang(o.P2, o.P3), r3: dist(o.P4, o.P3), a43: ang(o.P4, o.P3), r5: dist(o.P4, o.P5), a45: ang(o.P4, o.P5), S: dist(o.P5, o.P6), a65: ang(o.P6, o.P5) };
  const x = o.P4[1] - o.P2[1], y = o.P4[0] - o.P2[0]; c.side = Math.sign(x * (o.P3[0] - o.P2[0]) - y * (o.P3[1] - o.P2[1])); return c;
}
export const makeLinkState = () => ({ arm: 0, stay: 0, rock: 0, shock: 0, len: 0, axle: [0, 0], P2: [0, 0], P3: [0, 0], P5: [0, 0] });
/**
 * comp 0..1 için arka kinematik. Dönüş açıları x ekseni etrafında, boştaki konuma göredir (Rx: +y -> +z).
 * arm: alt maşa, stay: üst kol, rock: salıncak, shock: amortisör; len: amortisör boyu.
 */
export function solveLink(o, comp, r) {
  const c = o.link, rise = comp * o.geo.travelR;
  const s1 = clamp((c.L1 * Math.sin(c.a1) + rise) / c.L1, -1, 1), a1 = Math.PI - Math.asin(s1); // dingil milin gerisinde: açı 90..270
  const d1 = a1 - (c.a1 < 0 ? c.a1 + 2 * Math.PI : c.a1);
  r.axle[0] = o.P1[0] + c.L1 * Math.sin(a1); r.axle[1] = o.P1[1] + c.L1 * Math.cos(a1);
  r.P2[0] = o.P1[0] + c.d2 * Math.sin(c.a2 + d1); r.P2[1] = o.P1[1] + c.d2 * Math.cos(c.a2 + d1);
  const dy = o.P4[0] - r.P2[0], dz = o.P4[1] - r.P2[1], D = Math.hypot(dy, dz), q = (c.L23 ** 2 - c.r3 ** 2 + D * D) / (2 * D), h2 = c.L23 ** 2 - q * q, h = Math.sqrt(Math.max(0, h2)) * c.side;
  r.ok = h2 > 0; r.P3[0] = r.P2[0] + (dy * q + dz * h) / D; r.P3[1] = r.P2[1] + (dz * q - dy * h) / D;
  const a3 = ang(o.P4, r.P3) - c.a43; r.P5[0] = o.P4[0] + c.r5 * Math.sin(c.a45 + a3); r.P5[1] = o.P4[1] + c.r5 * Math.cos(c.a45 + a3);
  r.arm = -d1; r.stay = -(ang(r.P2, r.P3) - c.a23); r.rock = -a3; r.shock = -(ang(o.P6, r.P5) - c.a65); r.len = dist(r.P5, o.P6); return r;
}
