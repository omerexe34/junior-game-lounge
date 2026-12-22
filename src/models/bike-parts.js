/** Çatal, tekerler, kokpit, aktarma ve frenler. */
import * as THREE from 'three';
import { Sweep } from './bike-mesh.js';
import { BONE, toothR } from './bike-spec.js';
import { RECT } from './bike-decal.js';
import { X, mix, slab, hull, circle } from './bike-frame.js';
const PI = Math.PI, TAU = PI * 2;

/** Çatal yerel çerçevesi: x sol, y direksiyon ekseni yukarı, z ileri; orijin eksenin dingil hizası. */
export const forkMatrix = o => new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, ...o.up), new THREE.Vector3(0, ...o.fwd)).setPosition(0, ...o.S0);
/** Gidon eğrisi (çatal yerelinde) ve tutamaç uçları; points ve kablolar da bunu kullanır. */
export function barCurve(o) {
  const top = o.a2c + o.head + (o.dual ? 0.044 : 0.046), y = top, z = o.stem, r = o.rise, w = o.geo.bars / 2, g0 = w - 0.142, sw = [[0.03, 0, 0], [0.062, 0.002, 0], [0.13, r * 0.82, -0.002], [0.17, r * 0.97, -0.006]], end = [w, r + 0.017, -0.046], a = [g0, r + 0.006, -0.02], m = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const half = [...sw, a, m(a, end, 0.5), end], P = p => [p[0], y + p[1], z + p[2]]; const pts = [...half].reverse().map(P).concat([[0, y, z]], half.map(p => P([-p[0], p[1], p[2]])));
  return { pts, y, z, g0: P(a), g1: P(end), dir: a.map((v, i) => (end[i] - v) / 0.142) };
}

export function buildFork(b, o, C) {
  const M = forkMatrix(o), r = o.stanchion, lx = o.legX, f = o.stOff, a2c = o.a2c, tr = o.geo.travelF / o.up[0], R = o.R, top = a2c + o.head, seal = a2c - 0.034 - tr - 0.01, D = [0, 1, 0];
  b.at(M, () => {
    b.on(BONE.steer); const tubeTop = o.dual ? top + 0.034 : a2c - 0.002;
    b.col(C.tube, C.tubeChrome ? 'chrome' : [0.18, 0.75]).both(() => b.lathe([[r, seal - 0.12], [r, tubeTop]], [lx, 0, f], D, 26));
    const crown = (y, h, dual) => {
      b.col(C.crown, 'anod'); const arm = new Sweep([[lx, y, f], [lx * 0.62, y, f * 0.72], [0, y, 0.008], [-lx * 0.62, y, f * 0.72], [-lx, y, f]], [[0, h * 0.42, 0.017], [0.25, h * 0.46, 0.0165, 3], [0.5, h * 0.5, 0.026, 3], [0.75, h * 0.46, 0.0165, 3], [1, h * 0.42, 0.017]], { ref: [0, 1, 0] }); b.sweep(arm, 15, 13);
      b.both(() => { const e = r + 0.0065; b.lathe([[r, y - h / 2], [e, y - h / 2 + 0.0015], [e, y + h / 2 - 0.0015], [r + 0.0005, y + h / 2]], [lx, 0, f], D, 24); if (dual) { b.box([lx + 0.002, y, f - e - 0.004], [0.017, h * 0.86, 0.012]); b.col('#c8ccd0', 'steel'); for (const s of [-1, 1]) b.bolt([lx + 0.0105, y + s * h * 0.24, f - e - 0.005], [1, 0, 0], 0.0042); b.col(C.crown, 'anod'); } });
      b.lathe([[0.017, y - h / 2], [0.0245, y - h / 2 + 0.002], [0.0245, y + h / 2 - 0.002], [0.017, y + h / 2]], [0, 0, 0], D, 24);
    };
    if (o.dual) {
      crown(a2c - 0.019, 0.03, true); crown(top + 0.014, 0.022, true);
      b.both(() => { b.col(C.crown, 'anod').lathe([[r, tubeTop - 0.006], [r + 0.0025, tubeTop - 0.006], [r + 0.002, tubeTop + 0.003], [0.009, tubeTop + 0.005], [0, tubeTop + 0.005]], [lx, 0, f], D, 24); });
      b.col('#d0342c', 'anod').lathe([[0.0085, 0], [0.0085, 0.008], [0.005, 0.01], [0, 0.01]], [-lx, tubeTop + 0.005, f], D, 14); b.col('#2f7fd0', 'anod').lathe([[0.0095, 0], [0.0095, 0.006], [0, 0.007]], [lx, tubeTop + 0.005, f], D, 14);
      b.col('#0f1011', 'rubber').both(() => b.lathe([[r, a2c + 0.03], [r + 0.0055, a2c + 0.032], [r + 0.0055, a2c + 0.052], [r, a2c + 0.054]], [lx, 0, f], D, 18)); // kadro takozu
    } else { crown(a2c - 0.02, 0.034, false); b.col('#2f7fd0', 'anod').lathe([[0.0125, 0], [0.0125, 0.006], [0.008, 0.009], [0, 0.009]], [-lx, a2c - 0.002, f], D, 14); b.col('#1b1c1e', 'anod').lathe([[0.0125, 0], [0.0125, 0.004], [0, 0.005]], [lx, a2c - 0.002, f], D, 14); }
    // Alt bacaklar
    b.on(BONE.lowers); const e = r + 0.0052, ax = o.rake, low = C.lowers; b.col('#0d0e0f', 'rubber').both(() => b.lathe([[e - 0.0005, seal - 0.004], [r + 0.0045, seal + 0.004], [r + 0.0005, seal + 0.0065]], [lx, 0, f], D, 24));
    b.col(low, 'paint').both(() => {
      b.lathe([[0.0125, -0.028], [0.017, -0.02], [e - 0.003, 0.03], [e - 0.0015, 0.12], [e, seal - 0.055], [e + 0.0022, seal - 0.034], [e + 0.0022, seal - 0.006], [e, seal - 0.002], [r + 0.001, seal - 0.002]], [lx, 0, f], D, 26, { crease: 0.9 });
      slab2(b, [[-0.03, f - 0.008], [-0.022, ax + 0.016], [0.0, ax + 0.021], [0.022, ax + 0.017], [0.055, f + 0.008], [0.06, f - 0.004], [-0.03, f - 0.014]], lx - 0.0135, lx + 0.0085);
      
    });
    b.col(C.forkText, 'paint'); { const y1 = seal - 0.05, leg = x => new Sweep([[x, 0.06, f], [x, y1, f]], [[0, e - 0.0025, e - 0.0025], [1, e, e]]); b.sticker(leg(lx), 0.95, 0.1, -1.05, 1.05, RECT.fork, 8, 6, 0.0008); b.sticker(leg(-lx), 0.1, 0.95, PI + 1.05, PI - 1.05, RECT.fork, 8, 6, 0.0008); }
    // Köprü: lastiğin önünden kavisli, içi boşaltılmış iki kiriş
    b.col(low, 'paint'); const y0 = seal - 0.03, H = Math.sqrt(Math.max(0, (R + 0.014) ** 2 - 0.05 ** 2)), arch = (dz, dy, w, h) => new Sweep([[lx - 0.004, y0 - 0.014 + dy * 0.2, f + 0.014 + dz * 0.3], [lx * 0.82, y0 + 0.028 + dy * 0.6, f + 0.028 + dz * 0.8], [lx * 0.42, H + 0.008 + dy, ax + 0.045 + dz], [0, H + 0.0125 + dy, ax + 0.049 + dz], [-lx * 0.42, H + 0.008 + dy, ax + 0.045 + dz], [-lx * 0.82, y0 + 0.028 + dy * 0.6, f + 0.028 + dz * 0.8], [-lx + 0.004, y0 - 0.014 + dy * 0.2, f + 0.014 + dz * 0.3]], [[0, w * 1.5, h * 1.5, 2.6], [0.2, w, h, 2.8], [0.8, w, h, 2.8], [1, w * 1.5, h * 1.5, 2.6]], { ref: [0, 0, 1] });
    b.sweep(arch(0, 0, 0.0085, 0.0068), 24, 11);
    // Dingil
    b.col('#1b1c1e', 'anod').both(() => b.lathe([[0.0105, lx + 0.0085], [0.0105, lx + 0.0115], [0.006, lx + 0.013], [0.0055, lx + 0.009], [0, lx + 0.009]], [0, 0, ax], [1, 0, 0], 18)); b.box([-lx - 0.013, 0.0, ax - 0.02], [0.006, 0.01, 0.045], null, 0.002, 0.002);
    if ((o.fs && !o.single) || o.id === 'keci') fender(b, o, C, ax);
  });
  cockpit(b, o, C, M);
}
const slab2 = (b, yz, x0, x1) => slab(b, yz.map(([y, z]) => [z, y]), x0, x1, { bevel: 0.0025 });

function fender(b, o, C, ax) { // çatal köprüsüne bağlı küçük çamurluk: lastiği izleyen ince kabuk
  const R0 = o.R + 0.0125, na = 12, nw = 6, P = new THREE.Vector3(), N = new THREE.Vector3(); b.col('#0b0c0d', [0.78, 0]);
  for (const s of [1, -1]) { const rows = []; for (let i = 0; i <= na; i++) { const t = i / na, a = 0.34 - t * 0.78, w = 0.036 * Math.sin(Math.min(1, t * 5 + 0.35) * PI / 2) * (1 - 0.35 * t * t), row = [];
    for (let j = 0; j <= nw; j++) { const q = j / nw * 2 - 1, r = R0 + 0.007 - q * q * 0.016 + (s > 0 ? 0.0016 : 0), c = Math.cos(a), n = Math.sin(a); P.set(q * w, r * c, ax + r * n); N.set(q * 0.75, c, n).multiplyScalar(s); row.push(b.v(P, N)); } rows.push(row); }
  for (let i = 0; i < na; i++) for (let j = 0; j < nw; j++) { const A = rows[i], B = rows[i + 1]; s > 0 ? b.q(A[j], B[j], B[j + 1], A[j + 1]) : b.q(A[j], A[j + 1], B[j + 1], B[j]); } }
}

function cockpit(b, o, C, M) {
  const B = barCurve(o), top = o.a2c + o.head, D = [0, 1, 0]; b.on(BONE.steer);
  b.at(M, () => {
    const bar = new Sweep(B.pts, [[0, 0.0111, 0.0111], [0.3, 0.0111, 0.0111], [0.44, 0.0159, 0.0159], [0.56, 0.0159, 0.0159], [0.7, 0.0111, 0.0111], [1, 0.0111, 0.0111]], { ref: [0, 1, 0] });
    b.col(C.bar, C.barSurf).sweep(bar, 36, 12); b.col(C.partText, 'paint'); for (const [u, v] of [[0.34, 0.41], [0.59, 0.66]]) b.sticker(bar, u, v, -PI / 2 + 1.0 - PI, -PI / 2 - 1.0 - PI, RECT.small, 8, 5, 0.0006);
    // Boğaz
    b.col(C.stem, 'anod');
    if (o.dual) { b.box([0, B.y, B.z / 2 + 0.002], [0.05, 0.03, B.z + 0.012], null, 0.004, 0.008); b.both(() => b.box([0.0275, top + 0.016, 0.004], [0.014, 0.02, 0.05], null, 0.002, 0.004)); b.lathe([[0.0235, top + 0.025], [0.0235, top + 0.05], [0.02, top + 0.054], [0.012, top + 0.054]], [0, 0, 0], D, 22); }
    else { b.lathe([[0.019, top + 0.0075], [0.019, top + 0.0245]], [0, 0, 0], D, 22, { crease: 0 }); b.lathe([[0.0165, top + 0.025], [0.0205, top + 0.026], [0.0205, top + 0.064], [0.018, top + 0.066], [0.0165, top + 0.066]], [0, 0, 0], D, 22); b.sweep(new Sweep([[0, B.y, 0.008], [0, B.y, B.z]], [[0, 0.0165, 0.018, 3], [1, 0.0225, 0.0185, 3.4]]), 4, 16); }
    b.lathe([[0.0168, -0.0245], [0.0215, -0.0245], [0.0215, 0.0245], [0.0168, 0.0245]], [0, B.y, B.z], [1, 0, 0], 24); b.box([0, B.y, B.z + 0.02], [0.047, 0.034, 0.008], null, 0.002, 0.005);
    b.col('#c8ccd0', 'steel').both(() => { for (const s of [1, -1]) b.bolt([0.0165, B.y + s * 0.0125, B.z + 0.024], [0, 0, 1], 0.0036); if (!o.dual) for (const s of [0, 1]) b.bolt([0.009, top + 0.035 + s * 0.02, -0.0183], [0, 0, -1], 0.0036); });
    b.col(C.accent, 'anod').lathe([[0.0165, 0], [0.0165, 0.004], [0.013, 0.006], [0.004, 0.0045], [0, 0.0045]], [0, top + (o.dual ? 0.053 : 0.066), 0], D, 22);
    // Tutamaçlar: iki kilit bileziği + tırtıklı lastik
    const prof = [[0.0112, 0.0125]], n = 7; for (let k = 0; k < n; k++) { const h = 0.0128 + k * 0.0165; prof.push([0.0146, h], [0.0163, h + 0.0016], [0.0163, h + 0.0132], [0.0146, h + 0.0148]); } prof.push([0.0142, 0.129]);
    b.both(() => {
      b.col(C.grip, 'rubber').lathe(prof, B.g0, B.dir, 12, { crease: 0.4 }); b.col(C.accent, 'anod').lathe([[0.0112, 0], [0.0165, 0.0008], [0.0168, 0.0118], [0.0112, 0.0125]], B.g0, B.dir, 18).lathe([[0.0112, 0.129], [0.0168, 0.1296], [0.0165, 0.1405], [0.0112, 0.1412]], B.g0, B.dir, 18);
      b.col('#0e0f10', 'plastic').lathe([[0.0125, 0.141], [0.0125, 0.144], [0.009, 0.1455], [0, 0.1455]], B.g0, B.dir, 14); b.col('#c8ccd0', 'steel').bolt([B.g0[0] + 0.006, B.g0[1] - 0.012, B.g0[2] + 0.012], [0, -0.7, 0.7], 0.0028, 0.002);
    });
  });
}

/** Fren kolu yerleşimi (çatal yereli, sol taraf): gövde, mafsal ve hortum çıkışı. */
export function leverLayout(o) {
  const B = barCurve(o), q = new THREE.Vector3(...B.dir), c = new THREE.Vector3(...B.g0).addScaledVector(q, -0.034), down = 0.42, f = new THREE.Vector3(0, -Math.sin(down), Math.cos(down)); f.addScaledVector(q, -f.dot(q)).normalize();
  const n = new THREE.Vector3().crossVectors(f, q).normalize(), at = (a, g, u = 0) => new THREE.Vector3().copy(c).addScaledVector(q, a).addScaledVector(f, g).addScaledVector(n, u);
  return { B, q, f, n, at, pivot: at(-0.004, 0.034), hose: at(-0.052, 0.027) };
}
export function buildLevers(b, o, C, brake) {
  const M = forkMatrix(o), L = leverLayout(o), hyd = brake.style !== 'mech', col = brake.color, V = v => v.toArray(), basis = new THREE.Matrix4().makeBasis(L.q, L.n, new THREE.Vector3().crossVectors(L.q, L.n));
  const put = (v, fn) => b.at(basis.clone().setPosition(v), fn);
  b.at(M, () => b.both(side => {
    b.on(BONE.steer).col(hyd ? '#1b1c1f' : '#2b2d30', 'anod'); b.lathe([[0.0112, -0.0065], [0.0158, -0.0058], [0.0158, 0.0058], [0.0112, 0.0065]], V(L.at(-0.012, 0)), V(L.q), 18);
    if (hyd) {
      put(L.at(-0.012, 0.018), () => b.box([0, 0, 0], [0.013, 0.014, 0.018], null, 0.002)); b.sweep(new Sweep([V(L.at(0.012, 0.029)), V(L.at(-0.02, 0.027)), V(L.at(-0.05, 0.027))], [[0, 0.0085, 0.0095, 3], [0.6, 0.0085, 0.0085, 2.6], [1, 0.006, 0.006]], { ref: V(L.n) }), 8, 12);
      if (brake.style === 'hyd4') { b.col(col, 'anod').sweep(new Sweep([V(L.at(-0.036, 0.026, 0.011)), V(L.at(0.004, 0.028, 0.0115))], [[0, 0.0045, 0.0085, 3], [1, 0.0045, 0.0085, 3]], { ref: V(L.n) }), 3, 12); } else b.col('#5a5e63', 'alu').lathe([[0.0065, 0], [0.0065, 0.004], [0, 0.0045]], V(L.at(-0.024, 0.027, 0.008)), V(L.n), 12);
      b.col('#0e0f10', 'rubber').lathe([[0.0042, 0], [0.0042, 0.009], [0.003, 0.012]], V(L.at(-0.046, 0.027)), V(L.q.clone().negate()), 8);
    } else { put(L.at(-0.012, 0.02), () => b.box([0, 0, 0], [0.028, 0.014, 0.022], null, 0.002)); b.col('#c8ccd0', 'alu').lathe([[0.0055, 0], [0.0055, 0.016], [0.003, 0.02]], V(L.at(-0.024, 0.027)), V(L.q.clone().negate()), 10); }
    // Hareketli kol
    b.on(side > 0 ? BONE.leverL : BONE.leverR).col(hyd ? (brake.style === 'hyd4' ? '#c9ccd0' : '#2a2c30') : '#b9bdc1', 'alu'); const e = hyd ? 0.088 : 0.108;
    b.sweep(new Sweep([V(L.at(-0.004, 0.034)), V(L.at(0.012, 0.05)), V(L.at(0.036, 0.055)), V(L.at(e - 0.02, 0.05)), V(L.at(e - 0.004, 0.052)), V(L.at(e, 0.058))], [[0, 0.004, 0.0065, 2.6], [0.3, 0.0038, 0.0058, 2.6], [0.7, 0.0048, 0.0036, 2.4], [1, 0.0048, 0.0036, 2]], { ref: V(L.n) }), 14, 8, { dome: 0.002 });
    b.col('#d8dce0', 'steel').lathe([[0.004, -0.0065], [0.004, 0.0065]], V(L.pivot), V(L.n), 10).bolt(V(L.at(-0.004, 0.034, 0.0065)), V(L.n), 0.0042, 0.0015);
    // Vites kolu sağda, enduroda soldaki sele kolu
    if ((side < 0 && !o.single) || (side > 0 && o.dropper)) {
      b.on(BONE.steer).col('#17181a', 'black'); b.lathe([[0.0112, -0.0045], [0.0148, -0.004], [0.0148, 0.004], [0.0112, 0.0045]], V(L.at(-0.032, 0)), V(L.q), 16); put(L.at(-0.036, 0.014, -0.02), () => b.box([0, 0, 0], side < 0 ? [0.036, 0.018, 0.034] : [0.02, 0.012, 0.022], null, 0.004, 0.007));
      b.col('#3a3d41', 'alu').sweep(new Sweep([V(L.at(-0.03, 0.006, -0.026)), V(L.at(-0.012, -0.004, -0.029)), V(L.at(0.012, -0.003, -0.027))], [[0, 0.0025, 0.006, 2.6], [1, 0.0025, 0.0095, 2.6]], { ref: V(L.n) }), 6, 8); if (side < 0) b.sweep(new Sweep([V(L.at(-0.03, 0.026, -0.024)), V(L.at(-0.008, 0.03, -0.025))], [[0, 0.0025, 0.005, 2.6], [1, 0.0025, 0.007, 2.6]], { ref: V(L.n) }), 4, 8);
    }
  }));
}

/** Teker: lastik + jant + tel + göbek + rotor. front ise ön göbek ölçüleri. */
export function buildWheel(b, o, C, { tire, rim, brake }, front) {
  const [cy, cz] = front ? o.axleF : o.axleR, R = o.R, k = tire.knob, kh = 0.0026 + 0.0042 * k, tw = 0.027 + 0.0045 * k, lip = R - 0.056, bead = R - 0.062, O = [0, cy, cz], AX = [1, 0, 0], tan = tire.wall !== '#1a1a1a';
  b.on(front ? BONE.wheelF : BONE.wheelR); const Rc = R - kh, cr = 0.03, mid = Rc - cr;
  // Karkas: yanak, omuz, sırt. q: 0 sırt ortası, 1 topuk
  const sec = q => { const a = q * 2.45; return [mid + Math.cos(a) * cr * (Math.cos(a) > 0 ? 1 : 1.08), Math.sin(a) * (tw - 0.0005) * (a > PI / 2 ? 1 - 0.32 * (a - PI / 2) : 1)]; };
  const ring = (q0, q1, n) => { const p = []; for (let i = 0; i <= n; i++) { const [r, x] = sec(q0 + (q1 - q0) * i / n); p.push([r, x]); } return p; }, NA = 58;
  b.col('#0b0b0b', 'rubber').lathe([...ring(-0.62, 0.62, 6)], O, AX, NA, { crease: 1.2 }); 
  for (const s of [1, -1]) { const p = [...ring(0.62, 1, 2), [bead, 0.0125]].map(([r, x]) => [r, x * s]); b.col(tan ? tire.wall : '#1c1c1c', 'rubber').lathe(s > 0 ? p : p.reverse(), O, AX, NA, { crease: 1.2 }); b.col(tan ? '#2a221a' : '#cfcfcb', 'paint'); const [ra, xa] = sec(0.94), [rb, xb] = sec(0.7); for (const h of [0.35, 0.35 + PI]) s > 0 ? b.arcSticker(cy, cz, xa + 0.0009, ra, xb + 0.0011, rb, h + 1.5, h, s, RECT.tire, 16) : b.arcSticker(cy, cz, xa + 0.0009, ra, xb + 0.0011, rb, h, h + 1.5, s, RECT.tire, 16); }
  knobs(b, O, sec, k, kh, R);
  // Jant: kutu kesit
  const w = 0.0168; b.col(rim.color, C.rimSurf || [0.36, 0.45]).lathe([[bead - 0.004, -0.0125], [bead - 0.005, 0.0125]], O, AX, NA, { crease: 0 }); // yatak
  b.lathe([[lip, -w + 0.0025], [lip, -w], [lip - 0.009, -w], [lip - 0.0215, -0.0105], [lip - 0.0245, -0.007], [lip - 0.0245, 0.007], [lip - 0.0215, 0.0105], [lip - 0.009, w], [lip, w], [lip, w - 0.0025]].reverse(), O, AX, NA, { crease: 0.5 });
  b.col(C.rimText, 'paint'); for (const s of [1, -1]) for (const h of [0.9, 0.9 + PI]) { const r0 = lip - 0.0195, r1 = lip - 0.0095; b.arcSticker(cy, cz, 0.0124, r0, w + 0.0004, r1, s > 0 ? h + 0.95 : h, s > 0 ? h : h + 0.95, s, RECT.rim, 12); }
  { const a = 0.13, p = r => [0, cy + Math.cos(a) * r, cz + Math.sin(a) * r]; b.col('#c9a24a', 'steel').rod(p(lip - 0.062), p(lip - 0.02), 0.0024, 0.0024, 6); b.col('#111214', 'plastic').rod(p(lip - 0.066), p(lip - 0.05), 0.0034, 0.004, 6); } // sibop
  // Göbek ve teller
  const [fl, fr] = front ? [0.0215, 0.0295] : [0.0285, 0.0195], hw = front ? o.legX - 0.0145 : o.hub - 0.0005, fr0 = front ? 0.027 : 0.029;
  b.col(C.hub, 'anod').lathe([[0.0105, -hw], [0.0125, -hw + 0.001], [0.0135, -fr - 0.008], [0.019, -fr - 0.004], [fr0 + 0.0035, -fr - 0.0018], [fr0 + 0.0035, -fr + 0.0018], [0.0165, -fr + 0.007], [0.0145, 0], [0.0165, fl - 0.007], [fr0 + 0.0035, fl - 0.0018], [fr0 + 0.0035, fl + 0.0018], [0.0215, fl + 0.004], [0.0215, fl + 0.009], [0.0125, fl + 0.011], [0.0125, hw - 0.001], [0.0105, hw]], O, AX, 21, { crease: 0.5 });
  b.col(C.spoke, 'steel');
  for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, s = i % 2 ? 1 : -1, lead = (i >> 1) % 2 ? 1 : -1, ha = a + lead * 1.08, hx = s > 0 ? fl : -fr, out = lead * 0.0016 * s, A = [hx + out, cy + Math.cos(ha) * fr0, cz + Math.sin(ha) * fr0], B = [s * 0.0035, cy + Math.cos(a) * (lip - 0.026), cz + Math.sin(a) * (lip - 0.026)]; b.rod(A, B, 0.0011, 0.0011, b.k < 0.5 ? 3 : 4, false); }
  b.col(C.nipple, 'anod'); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, p = r => [(i % 2 ? 1 : -1) * 0.0035, cy + Math.cos(a) * r, cz + Math.sin(a) * r]; b.rod(p(lip - 0.036), p(lip - 0.023), 0.0021, 0.0021, 3, false); }
  rotor(b, O, front ? o.legX - 0.0245 : o.hub - 0.0165, brake, C);
  if (!front) cassette(b, o, C, O);
}

/** Dişler: ölçüsü ve dizilimi knob oranına göre; ortada blok çiftleri, ara dişler, omuzda iri tutamaklar. */
function knobs(b, O, sec, k, kh, R) {
  const N = Math.round((58 - 5 * k) * (b.k < 0.5 ? 0.7 : b.k < 0.65 ? 0.84 : 1)), P = [], Nn = new THREE.Vector3(), st = TAU / N, row = (q, len, wid, sh, tw = 0) => P.push({ q, len, wid, sh, tw });
  if (k < 0.5) { row(0, 0.72, 0.1, 0); row(0.2, 0.6, 0.075, 0.5, 0.2); row(-0.2, 0.6, 0.075, 0.5, -0.2); row(0.4, 0.62, 0.1, 0.1, 0.15); row(-0.4, 0.62, 0.1, 0.1, -0.15); }
  else { row(0.11, 0.56, 0.085, 0, 0.1); row(-0.11, 0.56, 0.085, 0, -0.1); row(0.235, 0.42, 0.055, 0.5, 0.25); row(-0.235, 0.42, 0.055, 0.5, -0.25); row(0.455, 0.6, 0.1, 0.12); row(-0.455, 0.6, 0.1, 0.12); }
  b.col('#1b1b1b', [0.82, 0]); const E = new THREE.Vector3(), F = new THREE.Vector3();
  for (let i = 0; i < N; i++) for (const r of P) {
    const alt = i % 2; if (k >= 0.5 && Math.abs(Math.abs(r.q) - 0.235) < 0.01 && alt === (r.q > 0 ? 0 : 1)) continue; // ara dişler bir sağda bir solda
    const q0 = r.q + (Math.abs(r.q) < 0.2 && k >= 0.5 ? Math.sign(r.q) * (alt ? 0.028 : -0.012) : 0), side = Math.abs(r.q) > 0.38, len = r.len * st * (alt && side ? 0.8 : 1), a = (i + r.sh) * st, top = [], bot = [], h = kh + (side ? 0.0012 : 0);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const lift of [0, 1]) {
      const q = q0 + v * r.wid * 0.5 * (lift ? 0.88 : 1.06), an = a + u * len * 0.5 * (lift ? 0.84 : 1.05) + v * r.tw * st * 0.5, [rr, x] = sec(q), [r2, x2] = sec(q + 0.01), [r1, x1] = sec(q - 0.01), tl = Math.hypot(r2 - r1, x2 - x1), nr = (x2 - x1) / tl, nx = -(r2 - r1) / tl, rad = Math.min(R, rr + nr * h * lift - (lift ? 0 : 0.0006)); (lift ? top : bot).push(new THREE.Vector3(x + nx * h * lift, O[1] + Math.cos(an) * rad, O[2] + Math.sin(an) * rad));
    }
    const face = (p, q, s, t) => { E.copy(q).sub(p); F.copy(t).sub(p); Nn.crossVectors(E, F); b.q(b.v(p, Nn), b.v(q, Nn), b.v(s, Nn), b.v(t, Nn)); };
    face(top[3], top[2], top[1], top[0]); for (let e = 0; e < 4; e++) { const n = (e + 1) % 4; face(bot[n], bot[e], top[e], top[n]); }
  }
}

function rotor(b, O, x, brake, C) {
  const r = brake.rotor / 2, inn = r - 0.0165, out = []; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, rr = r - 0.0016 * (0.5 + 0.5 * Math.cos(a * 16)); out.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const holes = [circle(0, 0, inn, 36)]; const n = 13; for (let i = 0; i < n; i++) { const a = i / n * TAU; for (const [d, s] of [[0, 0], [0.0055, 0.42]]) { const q = a + s * TAU / n; holes.push(circle(Math.sin(q) * (inn + 0.0052 + d), Math.cos(q) * (inn + 0.0052 + d), 0.0023, 5)); } }
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(x, O[1], O[2]);
  b.at(m, () => {
    b.col('#d3d7da', [0.34, 0.7]).plate(out, -0.0009, 0.0009, { holes });
    b.col(brake.style === 'mech' ? '#9da2a7' : '#1c1d20', 'alu'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = (rr, t) => [Math.cos(a + t) * rr, Math.sin(a + t) * rr]; b.plate([p(0.018, -0.2), p(0.03, 0.02), p(inn * 0.75, 0.2), p(inn + 0.002, 0.3), p(inn + 0.002, 0.42), p(inn * 0.72, 0.38), p(0.03, 0.42), p(0.018, 0.5)], -0.0011, 0.0011); }
    b.lathe([[0.0125, -0.003], [0.024, -0.003], [0.024, 0.003], [0.0125, 0.003]], [0, 0, 0], [0, 0, 1], 24); b.col(brake.style === 'mech' ? '#c8ccd0' : brake.color, 'anod'); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; for (const s of [1, -1]) b.lathe([[0.0032, 0], [0.0026, 0.0018], [0, 0.0018]], [Math.cos(a) * 0.0195, Math.sin(a) * 0.0195, s * 0.003], [0, 0, s], 6); }
  });
}

function cassette(b, o, C, O) {
  const n = o.cogs.length, P = new THREE.Vector3(), N = new THREE.Vector3();
  b.col(o.cogs.length > 9 ? '#b99a4e' : '#a9aeb3', 'steel');
  for (let c = 0; c < n; c++) {
    const T = o.cogs[c], r = toothR(T), x = -o.cogX(c), x0 = x + 0.0019, rin = c === n - 1 ? 0.012 : Math.max(0.012, toothR(o.cogs[c + 1]) - 0.008), K = T * 2; const A = [], B = [], S0 = [], S1 = [], big = c === 0; if (big && n > 9) b.col('#2a2c30', 'steel'); else if (n > 9) b.col('#b9bdc1', 'steel');
    for (let i = 0; i <= K; i++) { const a = i / K * TAU, rr = r + (i % 2 ? 0.0036 : -0.0032), co = Math.cos(a), si = Math.sin(a); N.set(-1, 0, 0); A.push(b.v(P.set(x, O[1] + co * rin, O[2] + si * rin), N)); B.push(b.v(P.set(x, O[1] + co * rr, O[2] + si * rr), N)); N.set(0, co, si); S0.push(b.v(P, N)); S1.push(b.v(P.set(x0, O[1] + co * rr, O[2] + si * rr), N)); }
    for (let i = 0; i < K; i++) { b.q(A[i], A[i + 1], B[i + 1], B[i]); b.q(S0[i], S0[i + 1], S1[i + 1], S1[i]); }
    if (big) { N.set(1, 0, 0); const q = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, co = Math.cos(a), si = Math.sin(a); q.push([b.v(P.set(x0, O[1] + co * 0.014, O[2] + si * 0.014), N), b.v(P.set(x0, O[1] + co * (r - 0.003), O[2] + si * (r - 0.003)), N)]); } for (let i = 0; i < 40; i++) b.q(q[i][0], q[i][1], q[i + 1][1], q[i + 1][0]); }
  }
  const xe = -o.cogX(n - 1); b.col('#1d1e21', 'anod').lathe([[0.0165, xe + 0.001], [0.0165, xe - 0.003], [0.0125, xe - 0.0045], [0.0105, xe - 0.0045]].reverse(), O, [1, 0, 0], 18); b.col('#25272a', 'alu').lathe([[0.0165, xe], [0.0165, -0.018]], O, [1, 0, 0], 16);
}

/** Aynakol, aynadişli, pedallar, zincir kılavuzu, arka aktarıcı. */
export function buildDrive(b, o, C) {
  const [y, z] = o.bb, r = o.ringR, T = o.ring, cl = o.crank, O = X(0, o.bb), out = []; b.on(BONE.crank);
  for (let i = 0; i < T; i++) for (const [f, rr] of [[-0.3, -0.0036], [-0.13, 0.0034], [0.13, 0.0034], [0.3, -0.0036]]) { const a = (i + f) / T * TAU; out.push([Math.cos(a) * (r + rr), Math.sin(a) * (r + rr)]); }
  const holes = []; for (let k = 0; k < 5; k++) { const a = (k + 0.5) / 5 * TAU, h = []; for (let j = 0; j <= 7; j++) { const q = a + (j / 7 - 0.5) * 0.92; h.push([Math.cos(q) * (r - 0.0115), Math.sin(q) * (r - 0.0115)]); } for (let j = 7; j >= 0; j--) { const q = a + (j / 7 - 0.5) * 0.8; h.push([Math.cos(q) * (r * 0.5), Math.sin(q) * (r * 0.5)]); } holes.push(h); }
  const YZ = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(0, y, z);
  b.col(C.ring, 'anod').at(YZ, () => b.plate(out, o.chainX - 0.0014, o.chainX + 0.0014, { holes, holeSides: true }));
  b.col('#1a1b1d', 'alu').lathe([[0.012, -0.066], [0.02, -0.0645], [0.026, o.chainX * -1 - 0.0022], [0.026, -o.chainX + 0.003], [0.015, -0.047], [0.0125, -0.043], [0.0125, 0.06], [0.0185, 0.0625], [0.0185, 0.0665]], O, [1, 0, 0], 22);
  // Kollar: crank=0 iken sol kol +z (ileri), sağ kol -z
  for (const s of [1, -1]) {
    const Z = d => z + s * d, x = v => v * s, arm = new Sweep([[x(0.0675), y, Z(-0.004)], [x(0.0705), y, Z(cl * 0.3)], [x(0.0765), y, Z(cl * 0.72)], [x(0.0795), y, Z(cl + 0.003)]], [[0, 0.0088, 0.0205, 3], [0.18, 0.0082, 0.0165, 3.2], [0.75, 0.0072, 0.0128, 3.4], [1, 0.0074, 0.0138, 3]]); b.col(C.crank, 'anod').sweep(arm, 14, 14, { dome: 0.006 });
    b.col('#c8ccd0', 'steel').lathe([[0.0115, 0.0755], [0.0115, 0.0785], [0.006, 0.0785], [0.0055, 0.074], [0, 0.074]], O, [s, 0, 0], 16); b.lathe([[0.0075, 0.0865], [0.0075, 0.0885], [0.0035, 0.0885], [0, 0.0865]], [0, y, Z(cl)], [s, 0, 0], 12);
    b.col(C.partText, 'paint'); s > 0 ? b.sticker(arm, 0.3, 0.72, 0.62, -0.62, RECT.small, 6, 3) : b.sticker(arm, 0.72, 0.3, PI - 0.62, PI + 0.62, RECT.small, 6, 3);
    pedal(b, o, C, s, [x(0.1405), y, Z(cl)]);
  }
  chainGuide(b, o, C); if (!o.single) derailleur(b, o, C);
}
/** Platform pedal; üst yüz düz, pinler dışarı çıkar. */
export const PEDAL = { x: 0.1405, top: 0.0125 };
function pedal(b, o, C, s, [px, py, pz]) {
  b.on(s > 0 ? BONE.pedalL : BONE.pedalR).col(C.pedal, 'anod'); const w = 0.0515, l = 0.0505, M = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)).setPosition(px, py, pz);
  const rect = (x0, x1, y0, y1, c = 0.004) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]], outl = [[-w + 0.004, -l * 0.86], [-w * 0.45, -l], [w * 0.6, -l], [w, -l * 0.72], [w, l * 0.72], [w * 0.6, l], [-w * 0.45, l], [-w + 0.004, l * 0.86]].map(([a, c]) => [a * s, c]);
  b.at(M, () => {
    b.plate(outl, -0.0078, 0.0078, { bevel: 0.0018, holeSides: true, holes: [rect(-0.04, -0.004, 0.014, 0.04), rect(0.004, 0.04, 0.014, 0.04), rect(-0.04, -0.004, -0.04, -0.014), rect(0.004, 0.04, -0.04, -0.014)] });
    b.col('#d8dce0', 'steel'); for (const e of [1, -1]) for (const [x, y] of [[-0.044, 0.045], [-0.015, 0.0455], [0.015, 0.0455], [0.041, 0.043], [-0.044, -0.045], [-0.015, -0.0455], [0.015, -0.0455], [0.041, -0.043], [0.0465, 0.012], [0.0465, -0.012]]) b.lathe([[0.0021, 0], [0.0017, 0.0046], [0, 0.0046]], [x * s, y, e * 0.0076], [0, 0, e], 4);
  });
  b.col('#1c1d20', 'alu').lathe([[0.0105, -0.044], [0.0105, 0.046], [0.008, 0.05], [0, 0.05]], [px, py, pz], [s, 0, 0], 14); b.col('#b9bdc1', 'steel').rod([px - s * 0.07, py, pz], [px - s * 0.04, py, pz], 0.0068, 0.0068, 10); b.col(C.accent, 'anod').lathe([[0.0082, 0.05], [0.006, 0.0525], [0, 0.0525]], [px, py, pz], [s, 0, 0], 12);
}

function chainGuide(b, o, C) {
  if (o.id === 'marti' || o.single) return; const [y, z] = o.bb, r = o.ringR, x = o.chainX; b.on(BONE.frame).col('#17181a', 'plastic');
  // Taşıyıcı arka levha, üst kılavuz, alt kızak
  const P = (a, d) => [y + Math.cos(a) * d, z + Math.sin(a) * d], a = 0.5, up = P(a, r + 0.004); b.col(C.guide, 'anod'); slab(b, hull([[y, z, 0.0265], [...P(a, r + 0.008), 0.011]]), -0.0475, -0.0445, { holes: [circle(y, z, 0.021, 16), circle(...P(a, r * 0.68), 0.007, 10)], holeSides: true }); 
  b.col('#141517', 'plastic'); for (const dx of [-0.0068, 0.0068]) slab(b, hull([[...P(a - 0.16, r + 0.003), 0.0095], [...P(a + 0.16, r + 0.003), 0.0095]]), -x + dx - 0.0014, -x + dx + 0.0014); slab(b, hull([[...P(a - 0.15, r + 0.0125), 0.0022], [...P(a + 0.15, r + 0.0125), 0.0022]]), -x - 0.008, -x + 0.0085, { bevel: 0.0008 }); b.col('#c8ccd0', 'steel').bolt(X(-x - 0.0082, up), [-1, 0, 0], 0.0036);
  if (o.dual) { b.col(C.guide, 'anod'); slab(b, hull([[y, z, 0.026], [...P(2.75, r - 0.004), 0.012]]), -0.0475, -0.0445, { holes: [circle(y, z, 0.021, 16)] }); b.col(C.accent, 'plastic'); const t = []; for (let i = 0; i <= 10; i++) { const q = 2.25 + i * 0.1; t.push(P(q, r + 0.0195 - Math.abs(i - 5) * 0.0012)); } for (let i = 10; i >= 0; i--) t.push(P(2.25 + i * 0.1, r + 0.0085)); slab(b, t.map(([p, q]) => [q, p]), -x - 0.0055, -0.0445, { bevel: 0.0014 }); }
}

function derailleur(b, o, C) {
  const A = o.axleR, J = o.jock0, K = o.jock1, x = o.chainX, h = [A[0] - 0.032, A[1] + 0.008], X0 = -(o.hub + 0.011); b.on(o.fs ? BONE.arm : BONE.frame).col('#1c1d20', 'black');
  b.lathe([[0, -0.013], [0.0125, -0.012], [0.0125, 0.0045], [0, 0.0055]], X(X0 - 0.004, h), [1, 0, 0], 16); const m = [J[0] + 0.012, J[1] - 0.012];
  b.sweep(new Sweep([X(X0 - 0.006, h), X(X0 - 0.012, mix(h, m, 0.5).map((v, i) => i ? v - 0.012 : v)), X(-x - 0.022, m)], [[0, 0.0055, 0.0125, 3], [0.5, 0.0065, 0.0105, 3], [1, 0.0065, 0.0125, 3]]), 8, 12); b.col(C.accent, 'anod').sweep(new Sweep([X(X0 - 0.013, mix(h, m, 0.24).map((v, i) => i ? v - 0.008 : v)), X(-x - 0.03, mix(h, m, 0.8).map((v, i) => i ? v - 0.008 : v))], [[0, 0.0025, 0.0042, 3], [1, 0.0025, 0.0042, 3]]), 3, 8); 
  b.col('#1c1d20', 'black').lathe([[0, -0.012], [0.0135, -0.011], [0.0135, 0.008], [0, 0.009]], X(-x - 0.0185, J), [1, 0, 0], 18);
  b.on(BONE.cage).col('#33363a', 'alu'); for (const dx of [-0.0062, 0.0062]) slab(b, hull([[...J, 0.0115], [...K, 0.0105]]), -x + dx - 0.0008, -x + dx + 0.0008, { bevel: 0, holes: [circle((J[0] + K[0]) / 2, (J[1] + K[1]) / 2, 0.0065, 10)] });
  for (const p of [J, K]) { const n = 12, t = []; for (let i = 0; i < n * 2; i++) { const a = i / n / 2 * TAU, rr = o.jockR + (i % 2 ? 0.002 : -0.0036); t.push([p[1] + Math.cos(a) * rr, p[0] + Math.sin(a) * rr]); } b.col('#0f1011', 'plastic'); slab(b, t, -x - 0.0022, -x + 0.0022, { bevel: 0 }); b.col('#c8ccd0', 'steel').lathe([[0.0045, -0.0078], [0.0045, 0.0078]], X(-x, p), [1, 0, 0], 8).bolt(X(-x - 0.0072, p), [-1, 0, 0], 0.0045, 0.0015); }
}

/** Kaliperler. Yer: dingile göre açı (0 = +z ileri, PI/2 yukarı). */
export const caliperAt = (o, brake, front) => { const a = front ? 2.05 : o.fs ? 1.95 : 0.46, r = brake.rotor / 2 - 0.007, c = front ? null : o.axleR; return { a, r, y: Math.sin(a) * r + (c ? c[0] : 0), z: Math.cos(a) * r + (c ? c[1] : o.rake), x: front ? o.legX - 0.0245 : o.hub - 0.0165 }; };
export function buildCaliper(b, o, C, brake, front) {
  const q = caliperAt(o, brake, front), four = brake.style === 'hyd4', mech = brake.style === 'mech', L = four ? 0.068 : mech ? 0.046 : 0.052;
  const body = () => b.at(new THREE.Matrix4().makeRotationX(-(q.a - PI / 2)).setPosition(q.x, q.y, q.z), () => { // yerel: y dışa, z teğet
    b.on(front ? BONE.lowers : o.fs ? BONE.arm : BONE.frame).col(mech ? '#3a3d40' : four ? brake.color : '#202226', 'anod');
    for (const s of [1, -1]) {
      b.box([s * 0.0085, 0.002, 0], [0.013, 0.036, L], null, 0.004, 0.0045); if (four) { for (const k of [-1, 1]) b.lathe([[0.0105, 0], [0.0105, 0.0035], [0.0085, 0.0048], [0, 0.0048]], [s * 0.0148, -0.001, k * 0.016], [s, 0, 0], 16); } else b.lathe([[0.0125, 0], [0.0125, 0.004], [0.01, 0.006], [0, 0.006]], [s * 0.0148, -0.001, 0], [s, 0, 0], 18);
    }
    b.box([0, 0.0165, 0], [0.024, 0.0085, L * 0.86], null, 0.003, 0.003); b.col('#c8ccd0', 'steel'); for (const k of four ? [-0.024, 0, 0.024] : [-0.017, 0.017]) b.lathe([[0.0035, 0], [0.0035, 0.0012], [0, 0.0012]], [0.015, 0.0145, k], [1, 0, 0], 8);
    if (four) { b.col('#8f959b', 'alu'); for (let k = -3; k <= 3; k++) b.box([0, 0.0225, k * 0.0062], [0.017, 0.007, 0.002], null, 0, 0.001); } // soğutma kanatları
    else { b.col('#c9a24a', 'steel').box([0, 0.0225, 0], [0.005, 0.006, 0.018], null, 0, 0.001); }
    if (mech) { b.col('#b9bdc1', 'alu').sweep(new Sweep([[0.0225, -0.002, 0], [0.0225, 0.014, 0.01], [0.0225, 0.024, 0.022]], [[0, 0.002, 0.0075, 3], [1, 0.002, 0.0045, 3]]), 5, 8).bolt([0.0245, 0.024, 0.022], [1, 0, 0], 0.0045); b.lathe([[0.008, 0.019], [0.008, 0.0255], [0, 0.0255]], [0, -0.002, 0], [1, 0, 0], 12); }
    else { b.col('#c8ccd0', 'steel').lathe([[0.0058, 0], [0.0058, 0.006], [0, 0.006]], [0.014, 0.008, -L * 0.36], [1, 0, 0], 10); }
    // Bağlantı ayağı ve cıvatalar
    b.col('#24262a', 'alu').box([front ? 0.013 : 0.006, -0.0215, 0], [0.013, 0.012, L + 0.016], null, 0.002, 0.003); b.col('#c8ccd0', 'steel'); for (const k of [-1, 1]) b.bolt([front ? 0.013 : 0.006, -0.0155, k * (L / 2 + 0.003)], [0, 1, 0], 0.0045, 0.005);
  });
  if (front) { b.at(forkMatrix(o), () => { body(); b.on(BONE.lowers).col(C.lowers, 'paint'); const c = [q.y, q.z]; for (const k of [-1, 1]) { const t = [c[0] - Math.sin(q.a) * 0.021 - Math.cos(q.a) * k * (L / 2 - 0.002), c[1] - Math.cos(q.a) * 0.021 + Math.sin(q.a) * k * (L / 2 - 0.002)]; b.rod([o.legX - 0.004, Math.max(0.012, t[0] - 0.012), o.stOff - 0.008], [q.x + 0.013, t[0], t[1]], 0.0085, 0.0068, 10); } }); }
  else {
    body(); b.on(o.fs ? BONE.arm : BONE.frame).col(C.frame, 'paint'); const u = [Math.sin(q.a), Math.cos(q.a)], t = [Math.cos(q.a), -Math.sin(q.a)], base = [q.y - u[0] * 0.027, q.z - u[1] * 0.027], e = L / 2 + 0.006; slab(b, hull([[o.axleR[0] + u[0] * 0.012, o.axleR[1] + u[1] * 0.012, 0.0105], [base[0] + t[0] * e, base[1] + t[1] * e, 0.0055], [base[0] - t[0] * e, base[1] - t[1] * e, 0.0055]]), q.x + 0.0035, o.hub + 0.0085, { bevel: 0.0015 });
  }
}
