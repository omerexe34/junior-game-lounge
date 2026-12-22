/** Kadro, arka maşa/üst kol/salıncak, helezon yaylı amortisör, sele. */
import * as THREE from 'three';
import { Sweep } from './bike-mesh.js';
import { BONE } from './bike-spec.js';
import { RECT } from './bike-decal.js';

export const X = (x, p) => [x, p[0], p[1]];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const YZ = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));
/** Bisiklet düzleminde levha: hat [z, y] noktaları, x0..x1 kalınlık. */
export const slab = (b, pts, x0, x1, o) => b.at(YZ, () => b.plate(pts, -x1, -x0, { bevel: 0.0015, ...o }));
/** Dairelerin [y, z, r] dışbükey zarfı; dövme plaka hatları için. Dönen noktalar [z, y]. */
export function hull(circles, n = 14) {
  const p = []; for (const [y, z, r] of circles) for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; p.push([z + r * Math.cos(a), y + r * Math.sin(a)]); }
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = [];
  for (const q of [p, [...p].reverse()]) { const s = h.length; for (const v of q) { while (h.length >= s + 2 && cr(h[h.length - 2], h[h.length - 1], v) <= 1e-12) h.pop(); h.push(v); } h.pop(); } return h;
}
export const circle = (y, z, r, n = 12) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return [z + r * Math.cos(a), y + r * Math.sin(a)]; });

/** Kadronun ana boruları; hem ayrıntılı hem uzak model bunları kullanır. */
export function frameSweeps(o) {
  const big = o.carbon ? 1.14 : 1, fs = o.fs, dj = !!o.dj, h = (d, f = 0) => o.along(o.a2c + d, f), r = {};
  const low = h(0.034), low2 = h(fs ? 0.018 : 0.028, fs ? -0.042 : -0.035), dtEnd = [o.bb[0] + 0.004, o.bb[1] + 0.012];
  r.dt = new Sweep([X(0, low), X(0, low2), X(0, o.dt[2] || mix(low2, o.dt[1], 0.5)), X(0, o.dt[1]), X(0, o.dt[0]), X(0, dtEnd)],
    fs ? [[0, 0.02 * big, 0.034 * big, 2.2], [0.12, 0.022 * big, 0.034 * big, 2.6], [0.45, 0.0265 * big, 0.026 * big, 3.2], [0.8, 0.031 * big, 0.0235 * big, 3.2], [1, 0.034, 0.02, 2.8]]
      : dj ? [[0, 0.0185, 0.027, 2.2], [0.25, 0.021, 0.023, 2.7], [0.7, 0.0225, 0.021, 2.7], [1, 0.027, 0.018, 2.3]] : [[0, 0.0175, 0.021, 2], [0.3, 0.0175, 0.0175, 2], [1, 0.0185, 0.017, 2]]);
  const [s0, s1] = o.st, tj = mix(s0, s1, fs ? 0.86 : dj ? 0.82 : 0.9), hi = h(o.head - (fs ? 0.034 : 0.03)), hi2 = h(o.head - (fs ? 0.052 : 0.036), fs ? -0.075 : -0.06), sag = { marti: 0.012, keci: 0.03, poyraz: 0.012, kartal: 0.035, firtina: 0.022, ida: 0.03, cakal: 0.028, taklaci: 0.04 }[o.id] ?? 0.02;
  const m = mix(hi2, tj, 0.55); r.tt = new Sweep([X(0, hi), X(0, hi2), X(0, [m[0] - sag, m[1]]), X(0, mix(m, tj, 0.6).map((v, i) => i ? v : v - sag * 0.55)), X(0, tj)],
    fs ? [[0, 0.019 * big, 0.027 * big, 2.2], [0.2, 0.0215 * big, 0.024 * big, 2.8], [0.6, 0.0225 * big, 0.0165 * big, 3], [1, 0.0165, 0.0165, 2.3]] : dj ? [[0, 0.0165, 0.021, 2.2], [0.5, 0.0185, 0.0155, 2.7], [1, 0.0145, 0.0145, 2.1]] : [[0, 0.0155, 0.0165, 2], [1, 0.0145, 0.0145, 2]]);
  const sr = fs ? 0.0178 : dj ? 0.0168 : 0.0158; r.st = new Sweep([X(0, s0), X(0, mix(s0, s1, 0.5)), X(0, s1)], [[0, sr * 1.1, sr * 1.12, 2.3], [0.3, sr, sr, 2], [1, sr, sr, 2]]); r.stR = sr; r.tj = tj; r.hi = hi;
  // Arka üçgen, sol taraf (sağ taraf aynası)
  const A = o.axleR, H = o.hub;
  if (fs) {
    const P1 = o.P1, P2 = o.P2, P3 = o.P3;
    r.cs = new Sweep([X(0.041, [P1[0] - 0.002, P1[1] - 0.004]), X(0.043, [mix(P1, A, 0.17)[0] - 0.012, mix(P1, A, 0.17)[1]]), X(0.049, [mix(P1, A, 0.45)[0] - 0.012, mix(P1, A, 0.45)[1]]), X(H + 0.003, [mix(P1, A, 0.8)[0] - 0.002, mix(P1, A, 0.8)[1]]), X(H + 0.005, [A[0], A[1] + 0.012])], [[0, 0.0075, 0.021, 3], [0.2, 0.008, 0.0165, 3], [0.6, 0.0085, 0.013, 2.8], [1, 0.006, 0.015, 2.6]]);
    r.ss = new Sweep([X(H + 0.0135, P2), X(H + 0.011, mix(P2, P3, 0.14)), X(0.066, mix(P2, P3, 0.42).map((v, i) => i ? v : v + 0.006)), X(0.0515, mix(P2, P3, 0.8)), X(0.0495, P3)], [[0, 0.0045, 0.011, 2.6], [0.15, 0.0065, 0.0085, 2.8], [0.7, 0.0075, 0.0105, 2.8], [1, 0.0048, 0.0125, 2.6]]);
  } else {
    const n = o.R - 0.02, e = mix(s0, s1, dj ? 0.8 : 0.86), a = f => mix(o.bb, A, f), g = f => mix(e, A, f);
    r.cs = new Sweep([X(0.026, a(0.04)), X(0.0385, a(0.17)), X(0.0425, a(0.38)), X(H - 0.002, a(0.82)), X(H + 0.003, a(0.985))], [[0, 0.0095, 0.0125, 2.3], [0.35, 0.0078, 0.0125, 2.5], [1, 0.0068, 0.0085, 2]]);
    r.ss = new Sweep([X(0.012, e), X(0.036, g(0.12)), X(0.041, g(0.3)), X(H - 0.006, g(0.8)), X(H + 0.003, g(0.975))], [[0, 0.0072, 0.0085, 2], [0.4, 0.0078, 0.0085, 2], [1, 0.006, 0.007, 2]]); r.bridge = n;
  }
  return r;
}

function coil(b, o, dir, r, wire, h0, h1, turns, seg = 72, rad = 6) {
  const T = new THREE.Vector3(...dir).normalize(), S = new THREE.Vector3(1, 0, 0), U = new THREE.Vector3().crossVectors(T, S), O = new THREE.Vector3(...o), P = new THREE.Vector3(), N = new THREE.Vector3(), R = new THREE.Vector3(); let prev;
  for (let i = 0; i <= seg; i++) {
    const f = i / seg, a = f * turns * Math.PI * 2, e = Math.min(1, Math.min(f, 1 - f) * turns / 0.9), h = wire + h0 + (h1 - h0 - 2 * wire) * (f < 0.5 ? f - (1 - e) * f * 0.6 : f + (1 - e) * (1 - f) * 0.6), row = []; R.copy(S).multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a));
    for (let j = 0; j <= rad; j++) { const q = j / rad * Math.PI * 2; N.copy(R).multiplyScalar(Math.cos(q)).addScaledVector(T, Math.sin(q)); P.copy(O).addScaledVector(T, h).addScaledVector(R, r).addScaledVector(N, wire); row.push(b.v(P, N)); }
    if (prev) for (let j = 0; j < rad; j++) b.q(prev[j], prev[j + 1], row[j + 1], row[j]); prev = row;
  }
}

/** Kadro grubu. C: {frame, accent, dark}. */
export function buildFrame(b, o, C, S) {
  const { dt, tt, st, cs, ss } = S, P = (hex, s = 'paint') => b.col(hex, s), up3 = X(0, o.up), h = d => X(0, o.along(o.a2c + d)), L = o.head, big = o.carbon ? 1.1 : 1;
  b.on(BONE.frame);
  // Boğaz borusu + göbekli uçlar
  P(C.frame).lathe([[0.0265 * big, 0], [0.0265 * big, 0.012], [0.0232 * big, 0.03], [0.0225 * big, L * 0.5], [0.0228 * big, L - 0.024], [0.0252 * big, L - 0.01], [0.0252 * big, L]], h(0), up3, 28);
  P(C.dark, 'anod').lathe([[0.0215, -0.0065], [0.0268, -0.005], [0.0268, 0]], h(0), up3, 28).lathe([[0.0258, 0], [0.0252, 0.005], [0.021, 0.0075], [0.017, 0.0075]], h(L), up3, 28);
  // Ana borular; alt borunun dibi vurgu renginde
  const cut = o.fs ? 0.8 : 0.84; P(C.frame).sweep(dt, 18, 22, { caps: false, t1: cut }); P(C.accent).sweep(dt, 5, 22, { t0: cut }); P(C.frame).sweep(tt, 14, 20, { caps: false }).sweep(st, 8, 18, { t0: 0, t1: 1 });
  const bw = o.fs ? 0.0405 : 0.0365; P(C.frame).lathe([[0, -bw], [0.0215, -bw], [0.0238, -bw + 0.004], [0.0238, bw - 0.004], [0.0215, bw], [0, bw]], X(0, o.bb), [1, 0, 0], 24);
  P(C.dark, 'anod').both(() => b.lathe([[0.0205, bw], [0.0205, bw + 0.006], [0.0125, bw + 0.0075]], X(0, o.bb), [1, 0, 0], 20));
  if (o.weld) {
    const W = { head: { o: h(0), d: up3, r: 0.0228 }, st: { o: X(0, o.st[0]), d: X(0, [o.st[1][0] - o.st[0][0], o.st[1][1] - o.st[0][1]]), r: S.stR }, bb: { o: X(0, o.bb), d: [1, 0, 0], r: 0.0238 } };
    P(C.frame); b.weld(dt, 0.1, -1, W.head).weld(tt, 0.1, -1, W.head).weld(tt, 0.95, 1, W.st).weld(st, 0.08, -1, W.bb);
    if (!o.fs) { b.weld(dt, 0.94, 1, W.bb); b.both(() => { b.weld(cs, 0.02, -1, W.bb, 0.0026, 24); b.weld(ss, 0.04, -1, W.st, 0.0024, 24); }); }
    // Boğaz köşe takviyesi: iki borunun arasında delikli levha
    const a = tt.at(0.1).P.clone(), a2 = tt.at(o.fs ? 0.34 : 0.3).P.clone(), d = dt.at(0.12).P.clone(), d2 = dt.at(o.fs ? 0.3 : 0.26).P.clone(), q = [[a.z, a.y], [a2.z, a2.y - 0.008], [(a2.z + d2.z) / 2 + 0.03, (a2.y + d2.y) / 2 + 0.012], [d2.z, d2.y + 0.012], [d.z, d.y]];
    if (o.id !== 'marti') { const c = q.reduce((s, p) => [s[0] + p[0] / 5, s[1] + p[1] / 5], [0, 0]); slab(b, q, -0.004, 0.004, { holes: [circle(c[1], c[0], o.fs ? 0.017 : 0.012, 14)], holeSides: true, bevel: 0.001 }); }
  }
  headBadge(b, o, C); decals(b, o, C, S); b.on(BONE.frame);
  seatPart(b, o, C);
  o.fs ? rearFS(b, o, C, S) : rearHT(b, o, C, S);
  // Kablo girişleri
  P(C.dark, 'plastic'); b.both(() => { const q = new THREE.Vector3(), n = new THREE.Vector3(); dt.normal(0.2, 0.25, n); dt.point(0.2, 0.25, -0.002, q); b.lathe([[0.0075, 0], [0.007, 0.0035], [0.0035, 0.005]], q.toArray(), n.toArray(), 12); });
}

function headBadge(b, o, C) {
  const p = o.along(o.a2c + o.head * 0.5, 0.0225 * (o.carbon ? 1.1 : 1)), f = X(0, o.fwd); b.col(C.accent, 'anod').lathe([[0.012, 0], [0.0115, 0.0018], [0, 0.0022]], X(0, p), f, 20);
  b.col('#f4f4f2', 'alu').lathe([[0.0062, 0.0021], [0.0058, 0.0032], [0, 0.0034]], X(0, p), f, 3);
}

function decals(b, o, C, S) {
  const { dt, tt, st, ss } = S, k = o.fs ? 0.62 : 0.8, HP = Math.PI; b.on(BONE.frame);
  const [a, z] = o.fs ? [0.19, 0.76] : [0.2, 0.8];
  b.col(C.text, 'paint'); b.sticker(dt, a, z, k, -k, RECT.name, 12, 5); b.sticker(dt, z, a, HP - k, HP + k, RECT.name, 12, 5);
  b.col(C.accent, 'paint'); b.sticker(tt, 0.16, 0.6, 0.5, -0.62, RECT.stripes, 10, 4); b.sticker(tt, 0.16, 0.6, HP - 0.5, HP + 0.62, RECT.stripes, 10, 4);
  b.col(C.text, 'paint'); b.sticker(tt, 0.66, 0.88, 0.6, -0.6, RECT.small, 8, 4); b.sticker(tt, 0.88, 0.66, HP - 0.6, HP + 0.6, RECT.small, 8, 4);
  const u = o.fs ? 0.66 : 0.7; b.col(C.accent, 'paint'); b.sticker(st, u, u - 0.24, 2.6, -2.6, RECT.solid, 1, 14); 
  b.on(o.fs ? BONE.stay : BONE.frame); b.col(C.accent, 'paint').both(() => b.sticker(ss, 0.62, 0.3, 0.9, -0.9, RECT.bars, 8, 4));
}

function seatPart(b, o, C) {
  const [s0, s1] = o.st, l = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]), u = [(s1[0] - s0[0]) / l, (s1[1] - s0[1]) / l], T = X(0, u), top = X(0, s1), sy = o.seat[0], sz = o.seat[1], cy = sy - 0.058, d = (cy - s1[0]) / u[0], cz = s1[1] + u[1] * d, r = o.dropper ? 0.0155 : 0.0148;
  b.col(C.accent, 'anod').lathe([[r, -0.002], [0.021, -0.002], [0.021, 0.011], [r, 0.013]], top, T, 20); b.box([0, s1[0] + 0.004, s1[1] - 0.023], [0.02, 0.011, 0.012], [Math.atan2(u[1], u[0]), 0, 0]); b.col('#c8ccd0', 'steel').bolt([0.01, s1[0] + 0.004, s1[1] - 0.024], [1, 0, 0], 0.004, 0.0025);
  if (o.dropper) { b.col('#1a1b1d', 'black').lathe([[r, 0], [r, d * 0.4], [0.0185, d * 0.42], [0.0185, d * 0.42 + 0.02], [0.013, d * 0.42 + 0.023]], top, T, 18); b.col('#2b2d30', 'chrome').lathe([[0.0125, d * 0.42], [0.0125, d]], top, T, 16); }
  else b.col('#1c1d20', 'black').lathe([[r, 0], [r, d]], top, T, 18);
  // Kelepçe, raylar, kabuk ve döşeme
  b.col('#26282b', 'alu').box([0, cy + 0.006, cz], [0.036, 0.016, 0.042], [-0.05, 0, 0]).box([0, cy + 0.0185, cz], [0.054, 0.008, 0.034], [-0.05, 0, 0]); b.col('#c8ccd0', 'steel').bolt([0, cy - 0.001, cz + 0.022], [0, -0.3, 1], 0.004);
  b.both(() => { const x = 0.0215, ry = cy + 0.0165; b.col('#b9bdc1', 'steel').sweep(new Sweep([[x + 0.004, sy - 0.022, sz - 0.092], [x, ry + 0.002, sz - 0.06], [x, ry, cz - 0.03], [x, ry, cz + 0.03], [x - 0.002, ry + 0.004, sz + 0.055], [x - 0.012, sy - 0.03, sz + 0.09]], 0.0036), 16, 6); });
  const Y = k => sy - 0.0185 + k, seat = new Sweep([[0, Y(0.006), sz - 0.128], [0, Y(0.003), sz - 0.09], [0, Y(-0.004), sz - 0.03], [0, Y(-0.002), sz + 0.05], [0, Y(-0.005), sz + 0.1], [0, Y(-0.013), sz + 0.13]], [[0, 0.036, 0.007, 2.4], [0.08, 0.06, 0.014, 2.6], [0.22, 0.068, 0.0175, 2.7], [0.42, 0.054, 0.0185, 2.6], [0.62, 0.029, 0.018, 2.5], [0.88, 0.021, 0.015, 2.3], [1, 0.012, 0.007, 2]]);
  b.col('#141517', [0.72, 0]).sweep(seat, 22, 16, { dome: 0.004 }); b.col('#0c0c0d', 'plastic').sweep(new Sweep([[0, sy - 0.033, sz - 0.11], [0, sy - 0.036, sz], [0, sy - 0.036, sz + 0.105]], [[0, 0.05, 0.004], [0.3, 0.054, 0.006, 3], [0.6, 0.026, 0.006, 3], [1, 0.013, 0.004]]), 12, 10);
  b.col(C.accent, 'paint'); b.sticker(seat, 0.04, 0.3, 1.15, 0.52, RECT.solid, 8, 2, 0.0007); b.sticker(seat, 0.04, 0.3, Math.PI - 0.52, Math.PI - 1.15, RECT.solid, 8, 2, 0.0007); b.col('#d8d8d4', 'paint'); b.sticker(seat, 0.09, 0.2, 1.95, 1.2, RECT.small, 3, 8, 0.0007);
}

/** Dropout levhası ve kalın mil. right: aktarıcı kulağı, left: kaliper kulağı. */
function dropouts(b, o, C, extra) {
  const A = o.axleR, H = o.hub; b.col(C.frame, 'paint');
  slab(b, hull([[A[0], A[1], 0.021], ...extra, [A[0] + 0.008, A[1] + 0.028, 0.013]]), H, H + 0.0085); // sol
  slab(b, hull([[A[0], A[1], 0.021], ...extra, [A[0] + 0.008, A[1] + 0.028, 0.013]]), -H - 0.0085, -H);
  if (!o.single) { b.col('#2a2c2f', 'alu'); slab(b, hull([[A[0] - 0.004, A[1], 0.013], [A[0] - 0.032, A[1] + 0.008, 0.0085]]), -H - 0.0135, -H - 0.0085); }
  b.col('#1b1c1e', 'anod').both(() => b.lathe([[0.0125, H + 0.0085], [0.0125, H + 0.012], [0.0095, H + 0.0145], [0.006, H + 0.0145], [0.0055, H + 0.009], [0, H + 0.009]], X(0, A), [1, 0, 0], 18));
}

function rearHT(b, o, C, S) {
  const { cs, ss } = S, A = o.axleR; b.on(BONE.frame).col(C.frame, 'paint').both(() => b.sweep(cs, 14, 12).sweep(ss, 16, 10)); dropouts(b, o, C, []);
  const at = (s, d) => { let t = 0.05; for (; t < 0.95; t += 0.01) { const p = s.at(t).P; if (Math.hypot(p.y - A[0], p.z - A[1]) < d) break; } return s.at(t).P.clone(); };
  b.col(C.frame, 'paint'); for (const s of [ss, cs]) { const p = at(s, o.R + (s === ss ? 0.022 : 0.03)); b.rod([-p.x, p.y, p.z], [p.x, p.y, p.z], 0.0065, 0.0065, 12); }
  if (o.single) { b.col('#c8ccd0', 'steel').both(() => { b.box([o.hub + 0.004, A[0] + 0.001, A[1] - 0.026], [0.011, 0.012, 0.007]); b.rod([o.hub + 0.004, A[0], A[1] - 0.036], [o.hub + 0.004, A[0], A[1] - 0.018], 0.0028, 0.0028, 8); }); }
}

function rearFS(b, o, C, S) {
  const { cs, ss, dt, st } = S, { P1, P2, P3, P4, P5, P6 } = o, A = o.axleR, pin = (p, w, r, hex = C.accent) => { b.col('#202225', 'anod').rod(X(-w, p), X(w, p), r * 0.62, r * 0.62, 9, false); b.col(hex, 'anod').both(() => b.lathe([[r, w - 0.0015], [r, w + 0.002], [r * 0.82, w + 0.0034], [r * 0.5, w + 0.0034], [0, w + 0.0008]], X(0, p), [1, 0, 0], 15)); };
  // Kadro: orta göbek dövmesi, mil yatakları, amortisör kulakları
  b.on(BONE.frame).col(C.frame, 'paint'); slab(b, hull([[...o.bb, 0.0225], [...P1, 0.0195], [o.st[0][0] + 0.012, o.st[0][1], 0.0175], [o.bb[0] + 0.03, o.bb[1] + 0.075, 0.014]], 20), -0.029, 0.029, { bevel: 0.005 });
  const boss = (p, r, w) => b.lathe([[r * 0.7, -w], [r, -w + 0.002], [r, w - 0.002], [r * 0.7, w]], X(0, p), [1, 0, 0], 20);
  boss(P1, 0.019, 0.032); boss(P4, 0.0185, 0.0335);
  const near = (s, p) => { let best = 9, t = 0; for (let k = 0; k <= 40; k++) { const q = s.at(k / 40).P, d = Math.hypot(q.y - p[0], q.z - p[1]); if (d < best) { best = d; t = k / 40; } } return t; };
  const onST = Math.abs(P4[1] - st.at(near(st, P4)).P.z) < 0.02;
  if (!onST) { // salıncak mili borular arasındaysa iki payandayla taşınır
    const a = mix(o.st[0], o.st[1], 0.62), c = [o.bb[0] + 0.045, o.bb[1] + 0.07]; const s1 = new Sweep([X(0, a), X(0, mix(a, P4, 0.5)), X(0, P4)], [[0, 0.0125, 0.0165, 2.6], [1, 0.0145, 0.0145, 2.6]]), s2 = new Sweep([X(0, c), X(0, mix(c, P4, 0.5)), X(0, P4)], [[0, 0.017, 0.0205, 2.8], [1, 0.0145, 0.0155, 2.6]]);
    b.sweep(s1, 5, 14, { caps: false }).sweep(s2, 7, 14, { caps: false }); if (o.weld) b.weld(s1, 0.2, -1, { o: X(0, o.st[0]), d: X(0, [o.st[1][0] - o.st[0][0], o.st[1][1] - o.st[0][1]]), r: S.stR }, 0.0026, 28).weld(s1, 0.8, 1, { o: X(0, P4), d: [1, 0, 0], r: 0.0185 }, 0.0026, 28).weld(s2, 0.8, 1, { o: X(0, P4), d: [1, 0, 0], r: 0.0185 }, 0.0026, 28);
  }
  { const t = near(dt, P6), a = dt.at(Math.max(0, t - 0.07)).P.clone(), c = dt.at(Math.min(1, t + 0.05)).P.clone(); b.both(() => slab(b, hull([[...P6, 0.0125], [a.y, a.z, 0.01], [c.y, c.z, 0.01]]), 0.0135, 0.0195)); }
  pin(P6, 0.0195, 0.0095, '#c8ccd0');
  // Alt maşa
  b.on(BONE.arm).col(C.frame, 'paint').both(() => b.sweep(cs, 15, 13)); slab(b, hull([[P1[0] - 0.004, P1[1] - 0.034, 0.012], [P1[0] - 0.012, P1[1] - 0.062, 0.008]]), -0.043, 0.043, { bevel: 0.003 });
  dropouts(b, o, C, [[...P2, 0.0135]]); pin(P1, 0.049, 0.0125); b.col('#101113', 'rubber'); { const g = new Sweep([[-0.0525, cs.at(0.3).P.y + 0.001, cs.at(0.3).P.z], [-0.0535 - 0.004, cs.at(0.5).P.y + 0.002, cs.at(0.5).P.z], [-o.hub - 0.004, cs.at(0.74).P.y + 0.003, cs.at(0.74).P.z]], [[0, 0.0045, 0.0165, 3], [1, 0.0055, 0.0145, 3]]); b.sweep(g, 8, 10); } // zincir koruma lastiği
  // Üst kol
  b.on(BONE.stay).col(C.frame, 'paint').both(() => b.sweep(ss, 14, 11)); pin(P2, o.hub + 0.0185, 0.0095);
  // Salıncak: işlenmiş çift levha
  b.on(BONE.rock).col(C.rock, 'anod'); b.both(() => { const A = 0.0362, Z = 0.0422, o2 = { bevel: 0.0014 }, w = mix(P4, P3, 0.5); // açık üçgen: iki kol + bağ
    slab(b, hull([[...P4, 0.0165], [...P3, 0.0118]], 18), A, Z, { ...o2, holes: [circle(w[0], w[1], 0.0065, 10)], holeSides: true }); slab(b, hull([[...P4, 0.0165], [...P5, 0.0118]], 18), A, Z, o2); slab(b, hull([[...P3, 0.0075], [...P5, 0.0075]], 12), A + 0.001, Z - 0.001, o2); });
  pin(P3, 0.0555, 0.0095); pin(P4, 0.0425, 0.0125); pin(P5, 0.0425, 0.0095, '#c8ccd0'); b.col('#2a2c30', 'alu').both(() => b.lathe([[0.0085, 0.0125], [0.0085, 0.036]], X(0, P5), [1, 0, 0], 12));
  shock(b, o, C);
}

/** Amortisör gövdesi hangi uca bağlı? Kısa üçgenlerde (P6 dipte) gövde salıncak tarafında durur. */
/** Yay tablalarının gövde ucundan ve şaft ucundan uzaklığı. */
export const SPRING = [0.056, 0.027];
export const shockEnds = o => (o.P6[0] < o.P5[0] ? [o.P5, o.P6] : [o.P6, o.P5]);
function shock(b, o, C) {
  const [E0, E1] = shockEnds(o), L = o.link.S, d = [(E1[0] - E0[0]) / L, (E1[1] - E0[1]) / L], D = X(0, d), O = X(0, E0); let n = [-d[1], d[0]]; if (n[0] + n[1] < 0) n = [-n[0], -n[1]];
  const eye = p => b.col('#1d1f22', 'alu').lathe([[0.0125, -0.0115], [0.0125, 0.0115]], X(0, p), [1, 0, 0], 18).both(() => b.lathe([[0.0125, 0.0115], [0.006, 0.0125], [0, 0.0125]], X(0, p), [1, 0, 0], 18));
  b.on(BONE.shockA); eye(E0); b.col('#1a1b1e', 'black').lathe([[0.012, 0.006], [0.0215, 0.013], [0.0215, 0.04], [0.0195, 0.0425], [0.0165, 0.044], [0.0165, L - 0.108]], O, D, 24);
  b.lathe([[0.0165, L - 0.108], [0.0178, L - 0.106], [0.0178, L - 0.099], [0.0065, L - 0.097]], O, D, 20);
  // Rezervuar (piggyback) ve ayar düğmeleri
  const off = 0.0425, at = (h, f) => X(0, [E0[0] + d[0] * h + n[0] * f, E0[1] + d[1] * h + n[1] * f]); b.lathe([[0, 0.002], [0.0125, 0.002], [0.0165, 0.006], [0.0165, 0.086], [0.0145, 0.09], [0, 0.091]], at(0, off), D, 22);
  b.col(C.spring, 'anod').lathe([[0.0168, 0.071], [0.0168, 0.077]], at(0, off), D, 22); b.col('#1a1b1e', 'black').at(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...D), new THREE.Vector3(1, 0, 0).cross(new THREE.Vector3(...D))).setPosition(...at(0.026, off / 2)), () => b.box([0, 0, 0], [0.022, 0.022, off], null, 0.003, 0.005));
  b.col('#2f7fd0', 'anod').lathe([[0.0062, 0], [0.0062, 0.006], [0.004, 0.0075], [0, 0.0075]], [0.0205, ...at(0.026, 0).slice(1)], [1, 0, 0], 12); b.col('#d0342c', 'anod').lathe([[0.006, 0], [0.006, 0.006], [0, 0.007]], at(0.003, off), X(0, [-d[0], -d[1]]), 12);
  const s0 = SPRING[0], s1 = L - SPRING[1]; b.col('#c8ccd0', 'alu').lathe([[0.017, s0 - 0.009], [0.0275, s0 - 0.008], [0.0275, s0 - 0.002], [0.0255, s0], [0.017, s0]], O, D, 24);
  b.on(BONE.shockB); eye(E1); b.col('#d9dde0', 'chrome').lathe([[0.0062, L * 0.42], [0.0062, L - 0.012]], O, D, 14); b.col('#c8ccd0', 'alu').lathe([[0.016, s1], [0.0275, s1], [0.0275, s1 + 0.005], [0.016, s1 + 0.009], [0.009, L - 0.009]], O, D, 24); b.col('#e0a526', 'plastic').lathe([[0.0065, s1 - 0.017], [0.012, s1 - 0.013], [0.0095, s1 - 0.007], [0.0125, s1]], O, D, 14);
  b.on(BONE.spring).col(C.spring, 'gloss'); coil(b, O, D, 0.0232, 0.0043, s0, s1, 6.2, 72, 6);
}
