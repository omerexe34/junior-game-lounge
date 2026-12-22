/** Esneyen parçalar: süspansiyonla yolu değişen gerçek baklalı zincir ve gidonla dönen kablolar/hortumlar. */
import * as THREE from 'three';
import { smooth, sat } from '../core/math.js';
import { Sweep } from './bike-mesh.js';
import { BONE, PITCH } from './bike-spec.js';
import { caliperAt, forkMatrix, leverLayout } from './bike-parts.js';
const TAU = Math.PI * 2;

function linkGeometry() {
  const p = [], i = [], h = PITCH / 2, H = 0.0042, W = 0.0031, face = (pts) => { const o = p.length / 3; for (const q of pts) p.push(...q); for (let k = 1; k < pts.length - 1; k++) i.push(o, o + k, o + k + 1); };
  const hex = [[0, -H * 0.52], [h, -H], [h + 0.0037, 0], [h, H], [0, H * 0.52], [-h, H], [-h - 0.0037, 0], [-h, -H]]; // bel vermiş bakla
  for (const s of [1, -1]) { const a = hex.map(([z, y]) => [s * W, y, z]); face(s > 0 ? a.reverse() : a); }
  for (const s of [1, -1]) { const x0 = s * W, x1 = s * (W - 0.0011); face(s > 0 ? [[x1, H, -h], [x1, H, h], [x0, H, h], [x0, H, -h]] : [[x0, H, -h], [x0, H, h], [x1, H, h], [x1, H, -h]]); face(s > 0 ? [[x0, -H, -h], [x0, -H, h], [x1, -H, h], [x1, -H, -h]] : [[x1, -H, -h], [x1, -H, h], [x0, -H, h], [x0, -H, -h]]); }
  const r = 0.0038; for (const k of [0, 2]) { const a = (k + 0.5) / 4 * TAU, b = (k + 1.5) / 4 * TAU, P = (x, q) => [x, Math.sin(q) * r, -h + Math.cos(q) * r]; face([P(-W, a), P(-W, b), P(W, b), P(W, a)]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return g;
}

/** Zincir: yönlü çemberlerin (aynadişli, makaralar, rublenin dişlisi) ortak teğetleri üstünde dizilen baklalar. */
export class Chain {
  constructor(o, material) {
    this.o = o; this.c = o.single ? [{ s: 1 }, { s: 1 }] : [{ s: 1 }, { s: 1 }, { s: -1 }, { s: 1 }]; this.n = this.c.length; for (const c of this.c) Object.assign(c, { z: 0, y: 0, r: 0, din: 0, dout: 0, line: 0, arc: 0 });
    this.L = 0; this.solve(o.axleR, o.jock0, o.jock1); this.N = Math.round(this.L / PITCH / 2) * 2; this.mesh = new THREE.InstancedMesh(linkGeometry(), material, this.N); this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = true;
    this.pin = new Float32Array(this.N * 2 + 2); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const a = this.mesh.instanceMatrix.array; for (let i = 0; i < this.N; i++) { a[i * 16] = i % 2 ? 0.76 : 1; a[i * 16 + 15] = 1; a[i * 16 + 12] = -o.chainX; }
    const c = new THREE.Color(); for (let i = 0; i < this.N; i++) this.mesh.setColorAt(i, c.setScalar(i % 2 ? 0.34 : 1));
  }
  solve(axle, J, K) {
    const { o, c, n } = this, set = (k, p, r) => { c[k].y = p[0]; c[k].z = p[1]; c[k].r = r; }; set(0, o.bb, o.ringR); if (o.single) set(1, axle, o.cogR); else { set(1, K, o.jockR); set(2, J, o.jockR); set(3, axle, o.cogR); }
    let L = 0;
    for (let k = 0; k < n; k++) { const A = c[k], B = c[(k + 1) % n], dz = B.z - A.z, dy = B.y - A.y, D = Math.hypot(dz, dy), q = A.s * A.r - B.s * B.r; A.dout = B.din = Math.atan2(dy, dz) - Math.asin(q / D); A.line = Math.sqrt(D * D - q * q); L += A.line; }
    for (const A of c) { const t = ((A.din - A.dout) * A.s % TAU + TAU) % TAU; A.turn = t > TAU - 1e-3 ? 0 : t; A.arc = A.turn * A.r; L += A.arc; } this.L = L;
  }
  /** Yol üstündeki s uzaklığını pin dizisine yazar. */
  _pin(s, i) {
    s = ((s % this.L) + this.L) % this.L; const c = this.c;
    for (let k = 0; k < this.n; k++) {
      const A = c[k]; let d, t = 0; if (s <= A.arc) d = A.din - A.s * s / A.r; else if ((s -= A.arc) <= A.line || k === this.n - 1) { d = A.dout; t = s; } else { s -= A.line; continue; }
      const cs = Math.cos(d), sn = Math.sin(d); this.pin[i * 2] = A.y + A.s * A.r * cs + t * sn; this.pin[i * 2 + 1] = A.z - A.s * A.r * sn + t * cs; return;
    }
  }
  update(crank, axle, J, K) {
    this.solve(axle, J, K); const { N, pin, L } = this, step = L / N, off = (crank * this.o.ringR) % (step * 2), a = this.mesh.instanceMatrix.array; for (let i = 0; i <= N; i++) this._pin(i * step + off, i);
    for (let i = 0; i < N; i++) { const y0 = pin[i * 2], z0 = pin[i * 2 + 1], y1 = pin[i * 2 + 2], z1 = pin[i * 2 + 3], l = Math.hypot(y1 - y0, z1 - z0) || 1, dy = (y1 - y0) / l, dz = (z1 - z0) / l, k = i * 16, e = l / PITCH; a[k + 5] = dz; a[k + 6] = -dy; a[k + 9] = dy * e; a[k + 10] = dz * e; a[k + 13] = (y0 + y1) / 2; a[k + 14] = (z0 + z1) / 2; }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const RINGS = 22, RAD = 5;
/**
 * Gidon kabloları, çatal yerelinde. Her halkanın ağırlıkları önceden hesaplanır: gidonla dönme (w), alt bacakla kayma (s).
 * Gidon dönünce halkalar direksiyon ekseni çevresinde silindirik olarak sarılır; barspinde kablo kadronun içinden geçmez.
 */
export class Cables {
  constructor(o, brake, dtSide, material) {
    const L = leverLayout(o), v = p => new THREE.Vector3(...p), mir = p => p.clone().multiply(v([-1, 1, 1])), list = [], inv = forkMatrix(o).invert(); this.o = o; const travel = o.geo.travelF / o.up[0], seal = o.a2c - 0.044 - travel, hyd = brake.style !== 'mech', top = o.a2c + o.head;
    const port = s => { const q = new THREE.Vector3(), n = new THREE.Vector3(), t = 0.2; dtSide.normal(t, 0.25, n); dtSide.point(t, 0.25, 0.0025, q); q.x *= s; n.x *= s; q.applyMatrix4(inv); n.transformDirection(inv); return { q, n }; };
    const add = (pts, r, col, w, s) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), P = c.getSpacedPoints(RINGS - 1); for (let k = 0; k < 8; k++) for (let i = 2; i < RINGS - 2; i++) P[i].lerp(new THREE.Vector3().addVectors(P[i - 1], P[i + 1]).multiplyScalar(0.5), 0.6); list.push({ P, r, col, w, s }); };
    const h0 = L.hose, legP = v([o.legX + 0.004, seal * 0.62, o.stOff - o.stanchion - 0.0125]); this.legPoint = legP;
    // Ön fren: sol kol -> başlığın önünden -> sol alt bacağın arkası
    add([h0, h0.clone().addScaledVector(L.q, -0.05).add(v([0, -0.004, 0.012])), v([0.085, top - 0.02, o.stem + 0.062]), v([o.legX + 0.034, top - 0.12, o.stOff + 0.028]), v([o.legX + 0.036, seal + 0.06, o.stOff - 0.012]), legP.clone().add(v([0.002, 0.05, -0.003])), legP], hyd ? 0.0025 : 0.0024, '#0d0e0f', () => 1, t => smooth(0.22, 0.9, t));
    const toPort = (start, dirIn, s, bow, r, col) => { const { q, n } = port(s), k = Math.sign(start.x); add([start, start.clone().addScaledVector(dirIn, 0.05).add(v([0, -0.004, 0.01])), v([k * 0.07 * bow, top - 0.012 - 0.012 * bow, o.stem + 0.052 * bow]), v([s * 0.048, o.a2c + o.head * 0.42, 0.052 * bow]), q.clone().addScaledVector(n, 0.02).add(v([0, 0.022, 0.018])), q], r, col, t => 1 - smooth(0.28, 0.94, t), () => 0); };
    const qR = mir(L.q).negate(), shift = L.at(-0.055, 0.016, -0.02);
    toPort(mir(h0), qR, 1, 1.12, 0.0025, '#0d0e0f'); if (!o.single) toPort(mir(shift), qR, -1, 0.9, 0.0022, '#17181a'); if (o.dropper) toPort(L.at(-0.05, 0.014, -0.02), L.q.clone().negate(), 1, 0.8, 0.0022, '#17181a');
    this.list = list; const n = list.length * RINGS * RAD, g = new THREE.BufferGeometry(), col = new Float32Array(n * 3), pbr = new Float32Array(n * 2), idx = [], c = new THREE.Color();
    list.forEach((k, a) => { c.set(k.col); for (let i = 0; i < RINGS * RAD; i++) { const q = a * RINGS * RAD + i; col.set([c.r, c.g, c.b], q * 3); pbr.set([0.55, 0], q * 2); } for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < RAD; j++) { const b = a * RINGS * RAD, p = b + i * RAD + j, q = b + i * RAD + (j + 1) % RAD; idx.push(p, q, q + RAD, p, q + RAD, p + RAD); }
      k.cyl = k.P.map((p, i) => ({ r: Math.hypot(p.x, p.z), th: Math.atan2(p.x, p.z), y: p.y, w: k.w(i / (RINGS - 1)), s: k.s(i / (RINGS - 1)), m: Math.sin(i / (RINGS - 1) * Math.PI) })); });
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('pbr', new THREE.BufferAttribute(pbr, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material); this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = true; this.line = new Float32Array(RINGS * 3); this.key = '';
  }
  update(steer, whip, comp) {
    if (this.a === steer && this.b === whip && this.c === comp) return; this.a = steer; this.b = whip; this.c = comp; const { line, pos, nor } = this, slide = comp * this.o.geo.travelF / this.o.up[0], twist = sat((Math.abs(steer - whip) - 0.7) / 2.4); let o = 0;
    for (const k of this.list) {
      for (let i = 0; i < RINGS; i++) { const q = k.cyl[i], th = q.th + steer * q.w + whip * (1 - q.w), r = q.r * (1 - 0.38 * twist * q.m * (k.s(0.5) ? 0 : 1)) + slide * 0.32 * q.m * (q.s > 0 ? 1 : 0); line[i * 3] = Math.sin(th) * r; line[i * 3 + 1] = q.y + slide * q.s; line[i * 3 + 2] = Math.cos(th) * r; }
      let ux = 0, uy = 0, uz = 1; // taşınan çerçeve: burulmasız halka
      for (let i = 0; i < RINGS; i++) {
        const a = Math.max(0, i - 1) * 3, b = Math.min(RINGS - 1, i + 1) * 3; let tx = line[b] - line[a], ty = line[b + 1] - line[a + 1], tz = line[b + 2] - line[a + 2], l = 1 / (Math.hypot(tx, ty, tz) || 1); tx *= l; ty *= l; tz *= l;
        let d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz; l = Math.hypot(ux, uy, uz); if (l < 1e-3) { ux = 1 - tx * tx; uy = -tx * ty; uz = -tx * tz; l = Math.hypot(ux, uy, uz); } ux /= l; uy /= l; uz /= l; const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
        for (let j = 0; j < RAD; j++) { const c = COS[j], s = SIN[j], nx = ux * c + vx * s, ny = uy * c + vy * s, nz = uz * c + vz * s; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; pos[o] = line[i * 3] + nx * k.r; pos[o + 1] = line[i * 3 + 1] + ny * k.r; pos[o + 2] = line[i * 3 + 2] + nz * k.r; o += 3; }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}
const COS = Array.from({ length: RAD }, (_, j) => Math.cos(j / RAD * TAU)), SIN = Array.from({ length: RAD }, (_, j) => Math.sin(j / RAD * TAU));

/** Kemiklere bağlı duran hortum parçaları: alt bacakta kalipere inen, maşa boyunca kalipere/aktarıcıya giden. */
export function staticHoses(b, o, C, S, brake, legP) {
  const q = caliperAt(o, brake, true), rr = 0.0025, hyd = brake.style !== 'mech', M = forkMatrix(o), Lc = brake.style === 'hyd4' ? 0.068 : 0.05, out = (k, a, r) => [k.y + Math.sin(k.a) * r - Math.cos(k.a) * a, k.z + Math.cos(k.a) * r + Math.sin(k.a) * a];
  b.at(M, () => { const e = hyd ? out(q, -Lc * 0.36, 0.008) : out(q, 0.03, 0.024), x = q.x + 0.018 + (hyd ? 0.003 : 0.004); b.on(BONE.lowers).col('#0d0e0f', 'plastic').sweep(new Sweep([legP.toArray(), [o.legX + 0.003, (legP.y + e[0]) / 2 + 0.03, legP.z - 0.004], [x + 0.008, e[0] + 0.03, e[1] - 0.012], [x, e[0], e[1]]], rr, { ref: [0, 0, 1] }), 14, 6, { caps: false }); b.col(C.accent, 'plastic').lathe([[0.0045, -0.004], [0.0045, 0.004]], [legP.x, legP.y - 0.01, legP.z], [0, 1, 0], 8); });
  const { cs, dt } = S, r = caliperAt(o, brake, false), stay = o.fs ? BONE.arm : BONE.frame, P = new THREE.Vector3(), on = (t, a, x = 1) => { cs.point(t, a, 0.0022, P); return [P.x * x, P.y, P.z]; }, low = dt.at(0.93).P, up = -Math.PI / 2; // cs'nin üst yüzü: T geri, U aşağı
  const e = hyd ? out(r, -Lc * 0.36, 0.008) : out(r, 0.03, 0.024), rx = r.x + (hyd ? 0.018 : 0.024), top = cs.at(0.4).U.y > 0 ? -up : up, to = o.fs ? { bone: stay, a: 0.04, b: 0.2 } : null;
  b.on(BONE.frame).col('#0d0e0f', 'plastic').sweep(new Sweep([[0.024, low.y + 0.004, low.z + 0.01], [0.043, o.bb[0] + 0.034, o.bb[1] - 0.004], on(0.14, top), on(0.4, top), on(0.7, top), [o.hub - 0.002, (cs.at(0.9).P.y + e[0]) / 2 + 0.012, (cs.at(0.9).P.z + e[1]) / 2 + 0.006], [rx + 0.006, e[0] + (hyd ? -0.012 : 0.02), e[1] + 0.012], [rx, e[0], e[1]]], rr), 32, 5, { to, caps: !to });
  if (o.single) return; const A = o.axleR, J = o.jock0, X0 = -(o.hub + 0.012);
  b.on(BONE.frame).col('#17181a', 'plastic').sweep(new Sweep([[-0.022, low.y - 0.002, low.z + 0.008], [-0.036, o.bb[0] - 0.026, o.bb[1] - 0.014], on(0.2, -top, -1), on(0.45, -top, -1), on(0.78, -top, -1), [X0 + 0.002, A[0] + 0.004, A[1] + 0.022], [X0 - 0.008, A[0] - 0.004, A[1] - 0.034], [X0 - 0.01, (A[0] + J[0]) / 2 - 0.004, A[1] - 0.046], [X0 - 0.008, J[0] + 0.02, J[1] - 0.022]], 0.0022), 32, 5, { to, caps: !to });
  b.on(stay).col('#c8ccd0', 'alu'); b.both(s => { for (const t of [0.42, 0.68]) { const a = s > 0 ? top : -top, p = on(t, a); b.box([p[0], p[1], p[2]], [0.009, 0.0066, 0.006], null, 0.001, 0.002); } });
}
