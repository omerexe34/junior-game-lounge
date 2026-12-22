/** NPC bisikleti: aynı ölçü ve kemikler, sade parçalar (≤ 4 bin üçgen), tek malzeme. */
import * as THREE from 'three';
import { Sweep } from './bike-mesh.js';
import { BONE } from './bike-spec.js';
import { SPRING, X, hull, mix, shockEnds, slab } from './bike-frame.js';
import { barCurve, forkMatrix } from './bike-parts.js';
const TAU = Math.PI * 2, AX = [1, 0, 0];

export function buildFar(b, o, C, S, { tire, rim, brake }) {
  const paint = [0.34, 0.12], h = d => X(0, o.along(o.a2c + d)), up = X(0, o.up), rod = (a, c, r, n = 6) => b.rod(a, c, r, r, n, false);
  // Kadro
  b.on(BONE.frame).col(C.frame, paint).lathe([[0, 0], [0.026, 0], [0.023, 0.03], [0.025, o.head], [0, o.head]], h(0), up, 10); b.sweep(S.dt, 6, 8, { caps: false }).sweep(S.tt, 6, 8, { caps: false }).sweep(S.st, 3, 8); b.lathe([[0, -0.038], [0.024, -0.038], [0.024, 0.038], [0, 0.038]], X(0, o.bb), AX, 8);
  const [s0, s1] = o.st, sy = o.seat[0], sz = o.seat[1]; b.col('#1a1b1d', 'black'); rod(X(0, s1), [0, sy - 0.04, s1[1] + (s1[1] - s0[1]) / (s1[0] - s0[0]) * (sy - 0.04 - s1[0])], 0.0145);
  b.col('#141517', 'rubber').sweep(new Sweep([[0, sy - 0.014, sz - 0.128], [0, sy - 0.02, sz - 0.03], [0, sy - 0.022, sz + 0.1], [0, sy - 0.03, sz + 0.13]], [[0, 0.045, 0.01], [0.2, 0.066, 0.017, 2.6], [0.6, 0.029, 0.017], [1, 0.012, 0.007]]), 6, 8);
  b.on(o.fs ? BONE.arm : BONE.frame).col(C.frame, paint).both(() => b.sweep(S.cs, 4, 6)); b.on(o.fs ? BONE.stay : BONE.frame).both(() => b.sweep(S.ss, 4, 6));
  if (o.fs) {
    const { P3, P4, P5 } = o; b.on(BONE.rock).col(C.rock, 'anod').both(() => slab(b, hull([[...P3, 0.0125], [...P4, 0.015], [...P5, 0.0125]], 6), 0.036, 0.042, { bevel: 0 }));
    const [E0, E1] = shockEnds(o), L = o.link.S, d = [(E1[0] - E0[0]) / L, (E1[1] - E0[1]) / L], at = t => X(0, [E0[0] + d[0] * t, E0[1] + d[1] * t]); b.on(BONE.shockA).col('#1a1b1e', 'black'); b.rod(at(0), at(L - 0.1), 0.0205, 0.0165, 6); b.on(BONE.shockB); b.col('#d9dde0', 'steel'); rod(at(L * 0.45), at(L), 0.007, 5); b.on(BONE.spring).col(C.spring, 'gloss'); b.rod(at(SPRING[0]), at(L - SPRING[1]), 0.026, 0.026, 8);
    if (Math.abs(P4[1] - s0[1]) > 0.04) { b.on(BONE.frame).col(C.frame, paint); rod(X(0, mix(s0, s1, 0.62)), X(0, P4), 0.014); rod(X(0, [o.bb[0] + 0.045, o.bb[1] + 0.07]), X(0, P4), 0.016); }
  }
  // Çatal ve gidon
  b.at(forkMatrix(o), () => {
    const r = o.stanchion, f = o.stOff, top = o.a2c + o.head, seal = o.a2c - 0.044 - o.geo.travelF / o.up[0], B = barCurve(o); b.on(BONE.steer).col(C.tube, [0.22, 0.75]).both(() => b.rod([o.legX, seal - 0.02, f], [o.legX, o.dual ? top + 0.036 : o.a2c - 0.01, f], r, r, 7));
    b.col(C.crown, 'anod'); for (const y of o.dual ? [o.a2c - 0.019, top + 0.014] : [o.a2c - 0.02]) b.box([0, y, f * 0.6], [o.legX * 2 + 0.045, 0.028, 0.045], null, 0, 0.006); b.box([0, B.y, B.z / 2], [0.046, 0.036, B.z + 0.03], null, 0, 0.004);
    b.col(C.bar, C.barSurf).sweep(new Sweep(B.pts, 0.0125, { ref: [0, 1, 0] }), 14, 5); b.col(C.grip, 'rubber').both(() => b.lathe([[0.0165, 0], [0.0165, 0.141], [0, 0.141]], B.g0, B.dir, 7)); b.col(brake.color, 'anod').both(() => b.box([B.g0[0] - 0.05, B.g0[1] - 0.006, B.g0[2] + 0.028], [0.06, 0.014, 0.016], null, 0, 0));
    b.on(BONE.lowers).col(C.lowers, paint).both(() => { b.rod([o.legX, -0.025, f], [o.legX, seal, f], r + 0.001, r + 0.0065, 7); b.box([o.legX - 0.004, 0, o.rake - 0.004], [0.02, 0.045, 0.04], null, 0, 0.006); }); b.sweep(new Sweep([[o.legX, seal - 0.03, f + 0.016], [0, o.R + 0.018, o.rake + 0.05], [-o.legX, seal - 0.03, f + 0.016]], 0.009, { ref: [0, 0, 1] }), 6, 5);
  });
  // Tekerler
  for (const front of [true, false]) {
    const O = X(0, front ? o.axleF : o.axleR), R = o.R, lip = R - 0.056, w = 0.027 + 0.0045 * tire.knob, tan = tire.wall !== '#1a1a1a', hw = front ? o.legX - 0.0145 : o.hub; b.on(front ? BONE.wheelF : BONE.wheelR);
    b.col('#141414', 'rubber').lathe([[R - 0.022, -w], [R - 0.005, -w * 0.72], [R, 0], [R - 0.005, w * 0.72], [R - 0.022, w]], O, AX, 28, { crease: 1.4 }); b.col(tan ? tire.wall : '#1b1b1b', 'rubber').lathe([[lip, -0.014], [R - 0.022, -w]], O, AX, 28).lathe([[R - 0.022, w], [lip, 0.014]], O, AX, 28);
    b.col(rim.color, [0.36, 0.45]).lathe([[lip, -0.0165], [lip - 0.024, -0.008], [lip - 0.024, 0.008], [lip, 0.0165]].reverse(), O, AX, 28); b.col(C.hub, 'anod').lathe([[0.014, -hw], [0.026, -0.024], [0.015, 0], [0.026, 0.024], [0.014, hw]], O, AX, 7);
    b.col(C.spoke, 'steel'); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, s = i % 2 ? 1 : -1, q = a + ((i >> 1) % 2 ? 1 : -1) * 0.9; b.rod([s * 0.024, O[1] + Math.cos(q) * 0.026, O[2] + Math.sin(q) * 0.026], [0, O[1] + Math.cos(a) * (lip - 0.02), O[2] + Math.sin(a) * (lip - 0.02)], 0.0016, 0.0016, 3, false); }
    const x = front ? o.legX - 0.0245 : o.hub - 0.0165, br = brake.rotor / 2; b.col('#aab0b5', 'steel').lathe([[br - 0.016, x + 0.001], [br, x + 0.001], [br, x - 0.001], [br - 0.016, x - 0.001]].reverse(), O, AX, 18); if (!front) b.col('#a9aeb3', 'steel').lathe([[0, -o.hub + 0.008], [0.026, -o.hub + 0.008], [o.cogR + 0.012, -0.04], [0, -0.038]], O, AX, 12);
  }
  // Aktarma
  b.on(BONE.crank).col(C.ring, 'anod').lathe([[0, -o.chainX - 0.0015], [o.ringR, -o.chainX - 0.0015], [o.ringR, -o.chainX + 0.0015], [0, -o.chainX + 0.0015]], X(0, o.bb), AX, 16); b.col(C.crank, 'anod'); for (const s of [1, -1]) b.box([s * 0.0735, o.bb[0], o.bb[1] + s * o.crank / 2], [0.014, 0.03, o.crank + 0.026], [0, 0, 0], 0, 0.005);
  for (const s of [1, -1]) b.on(s > 0 ? BONE.pedalL : BONE.pedalR).col(C.pedal, 'anod').box([s * 0.1405, o.bb[0], o.bb[1] + s * o.crank], [0.103, 0.022, 0.1], null, 0, 0.004);
  b.on(BONE.frame).col(C.chain, 'steel'); const A = o.axleR, to = { bone: BONE.arm, a: 0, b: 1 }, lo = o.jock1 || A, dr = o.jock1 ? o.jockR : o.cogR, line = (p, q) => b.sweep(new Sweep([X(-o.chainX, p), X(-o.chainX, q)], [[0, 0.003, 0.004]]), 4, 4, { to, caps: false });
  line([o.bb[0] + o.ringR, o.bb[1]], [A[0] + o.cogR, A[1]]); line([o.bb[0] - o.ringR, o.bb[1]], [lo[0] - dr, lo[1]]); if (o.jock0) { b.on(BONE.cage).col('#2a2c2f', 'alu'); slab(b, hull([[...o.jock0, 0.013], [...o.jock1, 0.013]], 6), -o.chainX - 0.006, -o.chainX + 0.006, { bevel: 0 }); }
}
