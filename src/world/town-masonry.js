import { rng } from '../core/math.js';
import { STEP } from './textures.js';
import { RAMPS, ROADS, CIRCLES, STAIRS, QUAY, SLOPE_Z, layoutStair, rampY, roadY, covers, cliffs } from './town-plan.js';
/**
 * Kasabanın taş işçiliği: istinat duvarları, rampalar, yollar, merdivenler, iniş kamaları.
 * Her parça hem çizilir (batch) hem çarpışır (ground); ikisi aynı sayılardan üretilir.
 */
const T = 0.34, PI = Math.PI;               // yan duvar kalınlığı
/**
 * Aynı düzleme düşen iki yüz uzaktan titrer (derinlik çekişmesi). Bu yüzden üste binen duvar (korkuluk, merdiven yanı) alttaki uçurum
 * yüzünden CIK kadar öne çıkar, babalar onu sarar, köşelerde parçalar iç içe girmez. SACAK: harpuştanın duvardan taşması.
 */
const CIK = 0.02, BABA = 0.5;
export const SACAK = 0.045;
/** Üstünde yürünen dolguların etiketi: yaya ağı bunları çatı ve tentelerden ayırır. */
export const YOL = 'yol';
const STONE = ['#fff4e2', '#f4e4c8', '#ffffff', '#ecdcc2'], KIREC = '#fffdf6';

export function createMasonry({ batch, ground, kit }) {
  const R = rng(77);
  /** Yerel eksenden dünyaya: lz ileri (yaw yönü), lx sola. */
  const frame = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c]; };

  /**
   * Eğimli ya da düz üstlü duvar. Yerel z boyunca -d/2'den +d/2'ye üst kot ya -> yb. Üstünde taş harpuşta.
   * uc: harpuştanın iki uçtaki payı; artı ise ucu da saçaklı ve kapalıdır, eksi ise komşu harpuştaya yer açar. u0: yan yüz dokusunun başı (m).
   * alin: iki ucun yüzü çizilsin mi (komşu duvara ya da babaya dayanan uç görünmez).
   */
  function slopedWall({ x, z, yaw, w, d, y0, ya, yb, mat = 'stoneWall', color = '#fff', cap = true, solid = 'stone', uc = [0, 0], u0 = 0, alin = [true, true] }) {
    const P = frame(x, z, yaw), a = w / 2, b = d / 2, u1 = u0 + d, k = cap ? 0.01 : 0, qa = ya - k, qb = yb - k; // yüz harpuştanın 1 cm altında biter: üstünden çizgi olarak sızmaz, saçağın altında da boşluk kalmaz
    const side = (p, q, r, s) => batch.quad(p, q, r, s, mat, color, [u0, p[1], u1, q[1], u1, r[1], u0, s[1]]);
    side(P(a, y0, b), P(a, y0, -b), P(a, qa, -b), P(a, qb, b)); side(P(-a, y0, -b), P(-a, y0, b), P(-a, qb, b), P(-a, qa, -b));
    if (alin[1]) batch.quad(P(-a, y0, b), P(a, y0, b), P(a, qb, b), P(-a, qb, b), mat, color); if (alin[0]) batch.quad(P(a, y0, -b), P(-a, y0, -b), P(-a, qa, -b), P(a, qa, -b), mat, color);
    if (cap) coping(P, a + SACAK, -b - uc[0], b + uc[1], ya, yb, uc); else batch.quad(P(-a, yb, b), P(a, yb, b), P(a, ya, -b), P(-a, ya, -b), mat, color, [0, 0, w, 0, w, d, 0, d]);
    if (Math.abs(ya - yb) < 1e-3) ground.addBox({ x, z, w, d, y0, y1: ya, yaw, mat: solid }); else ground.addProfile({ x, z, w, d, y0, ys: [ya, yb], yaw, mat: solid });
  }
  /** Harpuşta: üstü ve 7 cm'lik alınları. Doku dünya eksenindedir, yan yana gelen taşların damarı sürer. */
  function coping(P, e, b0, b1, ya, yb, uc = [0, 0]) {
    const k = 0.07, c = '#fff8ea', A = P(-e, yb, b1), B = P(e, yb, b1), C = P(e, ya, b0), D = P(-e, ya, b0), low = p => [p[0], p[1] - k, p[2]];
    batch.quad(A, B, C, D, 'marble', c, [A, B, C, D].flatMap(p => [p[0], p[2]])); batch.quad(low(B), low(C), C, B, 'marble', c); batch.quad(low(D), low(A), A, D, 'marble', c);
    if (uc[1] > 0) batch.quad(low(A), low(B), B, A, 'marble', c); if (uc[0] > 0) batch.quad(low(C), low(D), D, C, 'marble', c);
  }
  const flatWall = (x0, z0, x1, z1, y0, y1, o = {}) => slopedWall({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw: Math.atan2(x1 - x0, z1 - z0), w: o.t || T, d: Math.hypot(x1 - x0, z1 - z0), y0, ya: y1, yb: y1, ...o });
  /** Babalar: merdiven uçlarındaki kısa sütunlar. */
  function newel(x, z, y0, y, yaw, h = 0.95, color = KIREC) {
    ground.addBox({ x, z, w: BABA, d: BABA, y0, y1: y + h, yaw, mat: 'stone' });
    batch.box({ x, z, w: BABA, d: BABA, y0, y1: y + h - 0.12, yaw, mat: 'plaster', color, top: false }); batch.box({ x, z, w: BABA + 0.1, d: BABA + 0.1, y0: y + h - 0.12, y1: y + h, yaw, mat: 'marble', color: '#fff6e6', bottom: true });
  }

  // ------------------------------------------------------------------------------------------ istinat duvarları
  function terraces(openings) {
    for (const c of covers()) {
      const w = c.x1 - c.x0, d = c.z1 - c.z0, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, renk = c.z1 > QUAY ? '#fff3dc' : '#ffffff'; // yanındaki zeminin rengi: mendirekte taş, ötesinde parke
      ground.addBox({ x, z, w, d, y0: c.y0, y1: c.y1, mat: 'cobble', tag: YOL });
      batch.box({ x, z, w, d, y0: c.y0, y1: c.y1 + 0.002, mat: false, top: 'cobble', topColor: renk });
      const wall = (ax, az, bx, bz) => batch.quad([ax, c.y0, az], [bx, c.y0, bz], [bx, c.y1, bz], [ax, c.y1, az], 'stoneWall', STONE[0]), zn = Math.min(c.z1, SLOPE_Z);
      if (c.z0 < SLOPE_Z) { wall(c.x1, c.z0, c.x0, c.z0); wall(c.x0, c.z0, c.x0, zn); wall(c.x1, zn, c.x1, c.z0); } // yamaçta kenar tanımlı değildir (cliffs), duvarı örtü çizer
      // etek: döşeme zeminden 2 mm yüksektedir, kenarından altı görünmesin; üst yüzün taşlarını sürdürür
      const e = 0.015, X0 = c.x0 + e, X1 = c.x1 - e, Z0 = c.z0 + e, Z1 = c.z1 - e, y0 = c.y1 - 0.6, y1 = c.y1 + 0.001, v = q => 2 * c.z1 - q; batch.lit = [0, 1, 0];
      for (const [ax, az, bx, bz] of [[X0, Z1, X1, Z1], [X1, Z1, X1, Z0], [X1, Z0, X0, Z0], [X0, Z0, X0, Z1]]) batch.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], 'cobble', renk, [ax, v(az), bx, v(bz), bx, v(bz), ax, v(az)]);
      batch.lit = null;
    }
    let n = 0; const edges = cliffs(), spans = edges.flatMap(e => parapetSpans(e, openings)), renk = edges.map(() => STONE[n++ % 4]);
    // Yüz: dışarıdan bakınca soldan sağa
    const face = (e, color) => { const flip = e.axis ? e.nx > 0 : e.nz < 0, A = flip ? [e.x1, e.z1] : [e.x0, e.z0], B = flip ? [e.x0, e.z0] : [e.x1, e.z1], y0 = e.yLow - 0.6; batch.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], e.y, B[1]], [A[0], e.y, A[1]], 'stoneWall', color); };
    for (const e of cliffs(0.04)) if (e.y - e.yLow < 0.7) face(e, renk[Math.max(0, edges.findIndex(o => o.axis === e.axis && o.c === e.c && o.y === e.y))]); // korkuluksuz alçak basamak (kumsaldan mendireğe): sürdürdüğü duvarın renginde
    for (const [i, e] of edges.entries()) {
      const H = e.y - e.yLow; face(e, renk[i]);
      if (H > 3 && e.yLow > 0) { kusak(e, edges, e.y - 0.62, e.y - 0.46, 'marble', '#f3e3c6', true); kusak(e, edges, e.yLow - 0.1, e.yLow + 0.4, 'stoneWall', '#d9c4a0', false); } // kat silmesi ve kaide
    }
    for (const s of spans) parapet(s, spans);
  }
  /** Duvar yüzünden 8 cm taşan kuşak; arkası duvarda olduğu için çizilmez. Dış köşede x boyunca uzanan kuşak köşeyi doldurur, z boyunca uzanan ona dayanır. */
  function kusak(e, edges, y0, y1, mat, color, alt) {
    const t = 0.08, [lo, hi] = e.axis ? [e.z0, e.z1] : [e.x0, e.x1], n = e.nx + e.nz, across = f => (e.axis ? f.nz : f.nx);
    const f = (q, s) => edges.find(o => o.axis !== e.axis && Math.abs(o.c - q) < 0.01 && Math.abs(o.y - e.y) < 0.01 && Math.abs(o.yLow - e.yLow) < 0.01 && (Math.abs((e.axis ? o.x0 : o.z0) - e.c) < 0.01 || Math.abs((e.axis ? o.x1 : o.z1) - e.c) < 0.01) && s * across(o) < 0);
    const fa = f(lo, 1), fb = f(hi, -1), a = lo - (fa && !e.axis ? t : 0), b = hi + (fb && !e.axis ? t : 0), P = (o, y, v) => (e.axis ? [e.c + e.nx * o, y, v] : [v, y, e.c + e.nz * o]);
    const flip = e.axis ? n > 0 : n < 0, [p, q] = flip ? [b, a] : [a, b], tex = Q => Q.flatMap(c => [c[0], c[2]]), T1 = [P(t, y1, p), P(t, y1, q), P(0, y1, q), P(0, y1, p)], T0 = [P(0, y0, p), P(0, y0, q), P(t, y0, q), P(t, y0, p)];
    batch.quad(P(t, y0, p), P(t, y0, q), P(t, y1, q), P(t, y1, p), mat, color); batch.quad(...T1, mat, color, tex(T1)); if (alt) batch.quad(...T0, mat, color, tex(T0));
    const [fp, fq] = flip ? [fb, fa] : [fa, fb]; if (!(e.axis && fp)) batch.quad(P(0, y0, p), P(t, y0, p), P(t, y1, p), P(0, y1, p), mat, color); if (!(e.axis && fq)) batch.quad(P(t, y0, q), P(0, y0, q), P(0, y1, q), P(t, y1, q), mat, color);
  }
  /** Kenarın korkuluk isteyen parçaları: [{ e, a, b }]; açıklıklarda kesilir. */
  function parapetSpans(e, openings) {
    const lo = e.axis ? e.z0 : e.x0, hi = e.axis ? e.z1 : e.x1, cuts = [];
    if (e.y - e.yLow < 0.7 || e.yLow < 0) return []; // rıhtımda babalar var, duvar yok
    for (const o of openings) {
      const a0 = e.axis ? o.z0 : o.x0, a1 = e.axis ? o.z1 : o.x1, b0 = e.axis ? o.x0 : o.z0, b1 = e.axis ? o.x1 : o.z1;
      if (e.c >= b0 - 0.01 && e.c <= b1 + 0.01 && a1 > lo && a0 < hi && Math.abs(o.y - e.y) < 1) cuts.push([a0, a1]);
    }
    cuts.sort((a, b) => a[0] - b[0]); let p = lo; const out = [];
    for (const [a, b] of cuts) { if (a - p > 0.5) out.push({ e, a: p, b: a }); p = Math.max(p, b); } if (hi - p > 0.5) out.push({ e, a: p, b: hi }); return out;
  }
  /** Uçurum kenarına alçak duvar ya da demir korkuluk. Köşede x boyunca uzanan parça köşeyi doldurur, z boyunca uzanan ona dayanır. */
  function parapet({ e, a, b }, all) {
    const off = T / 2 - CIK, across = f => (e.axis ? f.nz : f.nx), eq = (p, q) => Math.abs(p - q) < 0.01, demir = o => o.b - o.a > 5 && Math.abs(Math.round((o.a + o.e.c) / 7)) % 3 === 0, iron = demir({ e, a, b });
    /** Uç: [duvarın bittiği yer, harpuşta payı, demirin bittiği yer, alnı görünür mü]. s: gövdeye doğru yön. */
    const end = (q, s) => {
      const near = all.filter(o => eq(o.e.y, e.y)), dz = near.find(o => o.e.axis === e.axis && eq(o.e.c, e.c) && eq(s > 0 ? o.b : o.a, q)); if (dz) return [q, 0, q, demir(dz) !== iron]; // aynı hatta sürüyor
      const f = near.find(o => o.e.axis !== e.axis && eq(o.e.c, q) && (eq(o.a, e.c) || eq(o.b, e.c)))?.e; if (!f) return [q - s * CIK, SACAK, q - s * CIK, true]; // serbest uç: altındaki yüzden CIK kadar taşar
      const outer = s * across(f) < 0, pay = e.axis ? (outer ? CIK - T : -CIK) : (outer ? CIK : T - CIK); return [q - s * pay, e.axis ? -SACAK : SACAK, f.c - across(f) * off, !e.axis];
    };
    const [p, k0, r0, f0] = end(a, 1), [q, k1, r1, f1] = end(b, -1), at = v => (e.axis ? [e.c - e.nx * off, v] : [v, e.c - e.nz * off]), A = at(p), B = at(q), y = e.y + 0.1, alin = [f0, f1];
    if (iron) { const R0 = at(r0), R1 = at(r1); flatWall(...A, ...B, e.y - 0.1, y, { cap: false, mat: 'marble', alin }); kit.railing({ from: [R0[0], y, R0[1]], to: [R1[0], y, R1[1]], h: 0.9 }); }
    else flatWall(...A, ...B, e.y - 0.1, e.y + 0.52, { uc: [k0, k1], alin });
  }

  // ------------------------------------------------------------------------------------------ rampalar ve yollar
  function ramps(openings) {
    for (const r of RAMPS) {
      const len = Math.abs(r.xHigh - r.xLow), x = (r.xLow + r.xHigh) / 2, z = (r.z0 + r.z1) / 2, dir = Math.sign(r.xHigh - r.xLow), yaw = dir * PI / 2, y0 = r.yLow - 0.6;
      ground.addProfile({ x, z, w: 8, d: len, y0, ys: [r.yLow, r.yHigh], yaw, mat: 'asphalt', tag: YOL });
      const l = Math.min(r.xLow, r.xHigh), h = Math.max(r.xLow, r.xHigh), yl = rampY(r, l), yh = rampY(r, h);
      batch.quad([l, yl, r.z1], [h, yh, r.z1], [h, yh, r.z0], [l, yl, r.z0], 'cobble', '#f4e6cc');
      // Kör kemerler: rampa altına derinlik verir
      for (let ax = l + 5; ax < h - 3; ax += 5) { const top = rampY(r, ax) - r.yLow - 1.1; if (top < 1.6 || openings.some(o => ax > o.x0 - 2 && ax < o.x1 + 2 && Math.abs(o.z0 - r.z1) < 2)) continue; blindArch(ax, r.z1, r.yLow, Math.min(top, 3.4)); }
      const cuts = openings.filter(o => o.z0 <= r.z1 && o.z1 >= r.z1 && o.x1 > l && o.x0 < h).map(o => [o.x0, o.x1]).sort((a, b) => a[0] - b[0]);
      // Dış yüz tek kattır: korkuluk varsa duvar yere kadar iner, açıklıkta yalnız rampanın gövdesi görünür
      const face = (a, b) => { const ya = rampY(r, a), yb = rampY(r, b), p = a > l ? a - 0.002 : a, q = b < h ? b + 0.002 : b; if (b > a) batch.quad([p, y0, r.z1], [q, y0, r.z1], [q, yb, r.z1], [p, ya, r.z1], 'stoneWall', '#f7e6c6', [a, y0, b, y0, b, yb, a, ya]); };
      let p = l; const put = (a, b) => (b - a > 0.5 ? slopedWall({ x: (a + b) / 2, z: r.z1 - T / 2, yaw: PI / 2, w: T, d: b - a, y0: r.yLow - 0.4, ya: rampY(r, a) + 0.5, yb: rampY(r, b) + 0.5, color: '#f7e6c6', u0: a, uc: [SACAK, SACAK] }) : face(a, b));
      for (const [a, b] of cuts) { put(p, a); face(Math.max(p, a), Math.min(b, h)); p = Math.max(p, b); } put(p, h);
    }
  }
  /** Duvarda sığ kemer: koyu niş + taş söve. Duvar yüzünden 8 cm taşar. */
  function blindArch(x, z, y, h) {
    const w = 1.35, n = 8, c = '#8f7c62', s = h - w;
    batch.quad([x - w, y, z + 0.02], [x + w, y, z + 0.02], [x + w, y + s, z + 0.02], [x - w, y + s, z + 0.02], 'stoneWall', c);
    for (let i = 0; i < n; i++) {
      const a = PI * i / n, b = PI * (i + 1) / n, p = (g, q) => [x + Math.cos(g) * q, y + s + Math.sin(g) * q, z];
      const A = p(a, w), B = p(b, w); batch.quad([A[0], A[1], z + 0.02], [B[0], B[1], z + 0.02], [x, y + s, z + 0.02], [x, y + s, z + 0.02], 'stoneWall', c, [A[0], A[1], B[0], B[1], x, y + s, x, y + s]);
      const O = p(a, w + 0.34), Q = p(b, w + 0.34); batch.quad([A[0], A[1], z + 0.08], [O[0], O[1], z + 0.08], [Q[0], Q[1], z + 0.08], [B[0], B[1], z + 0.08], 'marble', i % 2 ? '#ecd9b6' : '#fbeccc');
      batch.quad([B[0], B[1], z + 0.02], [A[0], A[1], z + 0.02], [A[0], A[1], z + 0.08], [B[0], B[1], z + 0.08], 'marble', '#cdb890');
    }
  }
  function roads() {
    for (const { pts, w, mat } of ROADS) for (let s = 0; s < pts.length - 1; s += 6) ribbon(pts, s, Math.min(s + 6, pts.length - 1), w, mat);
    for (const c of CIRCLES) disc(c.x, c.z, c.r, (x, z) => roadY(x, z) + 0.026, 'asphalt', '#fff', 28);
  }
  /** Şeridin iki satırı arasında arazi sırtı kaplamayı deliyorsa araya satır girer: yol yüzeyinde gri yama kalmasın. */
  function densify(pts, i0, i1, w) {
    const out = pts.slice(i0, i0 + 1);
    for (let i = i0; i < i1; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l; let bump = 0;
      for (const c of [-w / 2, -w / 3, -w / 6, 0, w / 6, w / 3, w / 2]) { const h = q => ground.height(a.x + (b.x - a.x) * q + nx * c, a.z + (b.z - a.z) * q + nz * c, a.y + (b.y - a.y) * q + 0.5), h0 = h(0), h1 = h(1); for (const q of [0.25, 0.5, 0.75]) bump = Math.max(bump, h(q) - h0 - (h1 - h0) * q); }
      if (bump > 0.03) { const n = Math.ceil(l / 0.6); for (let k = 1; k < n; k++) out.push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n, z: a.z + (b.z - a.z) * k / n, up: 0.045 }); out[out.length - n] = { ...out[out.length - n], up: 0.045 }; out.push({ ...b, up: 0.045 }); } else out.push(b);
    }
    return out;
  }
  function ribbon(pts, i0, i1, w, mat) {
    pts = [pts[Math.max(0, i0 - 1)], ...densify(pts, i0, i1, w), pts[Math.min(pts.length - 1, i1 + 1)]]; const v0 = i0 * 3; i0 = 1; i1 = pts.length - 2;
    const cols = [-w / 2, -w / 2 + 0.3, -w / 6, w / 6, w / 2 - 0.3, w / 2], P = [], U = [], D = []; let v = v0;
    for (let i = i0; i <= i1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, p = pts[i];
      if (i > i0) v += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      for (const c of cols) { const x = p.x + tz * c, z = p.z - tx * c; P.push(x, ground.height(x, z, p.y + 0.5) + (mat === 'asphalt' ? 0.034 : 0.02) + (p.up || 0), z); U.push(c, v); }
    }
    const n = cols.length, N = i1 - i0, idx = (from, to, k = 1) => { const I = []; for (let r = 0; r < N; r += k) for (let c = from; c < to; c++) { const a = r * n + c, b = a + 1, d = Math.min(r + k, N) * n + c, e = d + 1; I.push(a, d, b, b, d, e); } return I; };
    ground.addCover(P, idx(0, n - 1)); batch.surface(P, idx(1, n - 2), U, mat, mat === 'asphalt' ? '#fff' : '#d9c9ad'); const bordur = k => batch.surface(P, [...idx(0, 1, k), ...idx(n - 2, n - 1, k)], U, 'marble', '#e9dcc3');
    if (kit.lite) { batch.band = 'uzak'; bordur(3); batch.band = 'yakin'; } bordur(1); batch.band = null; void D; // bordür tepeden bakınca yolu çizer: uzakta seyrek satırla da olsa kalır
  }
  function disc(x, z, r, fy, mat, color, seg = 20) {
    const P = [x, fy(x, z), z], U = [x, z], I = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; P.push(px, fy(px, pz), pz); U.push(px, pz); if (i) I.push(0, i, i + 1); }
    ground.addCover(P, I); batch.surface(P, I, U, mat, color);
  }

  // ------------------------------------------------------------------------------------------ merdivenler
  // [basamak dokusu bandı (textures.js STEP), sahanlık rengi, yan duvar malzemesi, yan duvar rengi]
  const STYLE = [[STEP[2], '#f7ead0', 'plaster', KIREC], [STEP[1], '#fbe6bd', 'stoneWall', '#fbeacb'], [STEP[0], '#f6eedd', 'plaster', '#fff6e2']];
  /** Mahallelinin boyadığı merdivenler: alınlar sırayla renklenir, basamak üstleri taş kalır. */
  const BOYALI = { kedili: ['#2d7fc0', '#f4f1e8', '#e0a526', '#c8502b', '#3f8f6a'], dalyan: ['#1747a6', '#1773b8', '#2f9ab0', '#7cc0c4', '#f4f1e8'], bag: ['#c72a78', '#e2788f', '#f4e3c0', '#7fa35a'], gumruk: ['#c8302a', '#f4f1e8'], dar: ['#12a0a8', '#f4f1e8', '#ffc629'] };
  const rgb = (h, k = 1) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => ((v / 255 + 0.055) / 1.055) ** 2.4 * k); };
  /** Köşe başına ton taşıyan dörtgen (uv: v bandı ayrı verilir). */
  const tinted = (a, b, c, d, uv, col) => batch.surface([...a, ...b, ...c, ...d], [0, 1, 2, 0, 2, 3], uv, 'step', '#fff', col.flat());
  function stairs() { STAIRS.forEach((s, i) => stair(s, STYLE[i % 3])); }
  function stair(s, [band, tread, wallMat, wallCol]) {
    const paint = BOYALI[s.id]?.map(c => rgb(c, 1.45)), treadMat = 'cobble'; let nth = 0;
    // cik: yan duvar basamağın 2 cm içine girer; uçurum boyunca inen kolda (bare) yukarıdaki korkulukla da aynı düzleme düşmesin
    const cik = s.bare ? 2 * CIK : CIK, duz = (i, q) => { const p = parts[i]; return !p || (!p.turn && !open(i, q)); }; // komşu parçanın o yanında da duvar var mı (yoksa baba var)
    const parts = layoutStair(s), open = (i, side) => s.slot || s.bare === side || (s.open || []).some(o => o[0] === i && o[1] === side);
    parts.forEach((p, i) => {
      const y0 = p.base - 0.6, P = p.kind !== 'fan' ? frame(p.x, p.z, p.yaw) : null, a = p.w / 2, off = a + T / 2 - cik;
      if (p.kind === 'flight') {
        ground.addStairs({ x: p.x, z: p.z, w: p.w, d: p.len, y0, yLow: p.yBot, yHigh: p.yTop, steps: p.steps, yaw: p.yaw + PI, mat: 'stone', tag: YOL });
        // kat: tek basamak gibi çizilen basamak sayısı. Düşük ayarda uzaktan üçlü çizilir: tek basamak orada pikselden incedir. Alın ve üst yüz oranı, ışık ve boya sırası aynı kalır.
        const kol = kat => { for (let j = 0, c; j < p.steps; j += kat) {
          // Basamak iki dörtgenle ortadan bölünür: ortası tekerlek ve ayakla aşınıp açılmış, duvar dipleri kirli. Basamaktan basamağa ton az oynar: sırayı burunların açık çizgisi okutur
          c = Math.min(kat, p.steps - j); const y = p.yTop - j * p.rise, z0 = -p.len / 2 + j * p.run, z1 = z0 + c * p.run, za = j ? z0 : z0 + p.run, uz = kat > 1, k = uz ? 1 : 0.97 + R() * 0.06, u = uz ? 0 : R() * 2.4, [t0, t1] = band.tread, [r0, r1] = band.riser, e = [k * 0.7, k * 0.68, k * 0.64], m = [k * 1.1, k * 1.09, k * 1.06], n = uz ? j / kat : nth++, q = paint ? paint[n % paint.length] : [k * 1.02, k, k * 0.96], g = q.map(v => v * 0.9);
          if (z1 > za + 1e-3) { // kolun ilk basamağının üstü mermer eşiktir (aşağıda)
            if (uz) { const o = e.map((v, i) => (v + m[i]) / 2); tinted(P(-a, y, z1), P(a, y, z1), P(a, y, za), P(-a, y, za), [-a, t0, a, t0, a, t1, -a, t1], [o, o, o, o]); }
            else { tinted(P(-a, y, z1), P(0, y, z1), P(0, y, za), P(-a, y, za), [u - a, t0, u, t0, u, t1, u - a, t1], [e, m, m, e]); tinted(P(0, y, z1), P(a, y, z1), P(a, y, za), P(0, y, za), [u, t0, u + a, t0, u + a, t1, u, t1], [m, e, e, m]); }
          }
          const alt = y - c * p.rise - 0.004, ust = y + 0.004; // alın, komşu yüzlere 4 mm girer: üst yüz ortadan bölünmüş olduğu için kenarları ancak böyle deliksiz kapanır
          tinted(P(-a, alt, z1), P(a, alt, z1), P(a, ust, z1), P(-a, ust, z1), [u - a, r0, u + a, r0, u + a, r1, u - a, r1], [g, g, q, q]);
          for (const h of [1, -1]) if (open(i, h > 0 ? 'L' : 'R') && !s.slot) { const A = P(h * a, y0, h > 0 ? z1 : z0), B = P(h * a, y0, h > 0 ? z0 : z1); batch.quad(A, B, [B[0], y, B[2]], [A[0], y, A[2]], 'stoneWall', wallCol); }
        } };
        if (kit.lite) { batch.band = 'uzak'; kol(3); batch.band = 'yakin'; } kol(1); batch.band = null;
        { // Mermer eşik: her kolun başında, bütün genişlikte açık şerit. Üstten gelen sürücü merdivenin nerede başladığını basamağı görmeden okur. Arkaya 2 cm yükselir ki sahanlık taşıyla aynı düzleme düşmesin
          const b = -p.len / 2, on = b + p.run, ark = b - (i ? 0.12 : 0.22), h = p.yTop + 0.02; batch.quad(P(-a, p.yTop, on), P(a, p.yTop, on), P(a, h, ark), P(-a, h, ark), 'marble', '#fff6e4', [-a, on, a, on, a, ark, -a, ark]);
        }
        if (i === 0 && !s.slot) { const [l, r] = ['L', 'R'].map(q => (open(i, q) ? a : a - cik)), b = -p.len / 2; batch.quad(P(l, y0, b), P(-r, y0, b), P(-r, p.yTop, b), P(l, p.yTop, b), 'stoneWall', wallCol); } // yan duvarların ucuna binmez
        for (const e of [1, -1]) { const q = e > 0 ? 'L' : 'R'; if (!open(i, q)) { const c = P(e * off, 0, 0); slopedWall({ x: c[0], z: c[2], yaw: p.yaw, w: T, d: p.len, y0, ya: p.yTop + 0.5, yb: p.yBot + 0.5, mat: wallMat, color: wallCol, alin: [!duz(i - 1, q), !duz(i + 1, q)] }); } }
      } else if (p.kind === 'land') {
        ground.addBox({ x: p.x, z: p.z, w: p.w, d: p.len, y0, y1: p.y, yaw: p.yaw, mat: 'stone', tag: YOL });
        batch.box({ x: p.x, z: p.z, w: p.w, d: p.len, y0, y1: p.y, yaw: p.yaw, mat: false, top: treadMat, topColor: shade(tread, 0.96) });
        const sides = p.turn ? [p.turn > 0 ? 'R' : 'L', 'F'] : ['L', 'R'], h = p.y + 0.5, b = p.len / 2;
        for (const q of sides) if (open(i, q)) { // duvarsız yanda sahanlığın gövdesi görünür
          if (s.slot) continue; const [A, B] = { L: [[a, b], [a, -b]], R: [[-a, -b], [-a, b]], F: [[-a, b], [a, b]] }[q]; batch.quad(P(A[0], y0, A[1]), P(B[0], y0, B[1]), P(B[0], p.y, B[1]), P(A[0], p.y, A[1]), 'stoneWall', wallCol);
        } else {
          const c = q === 'F' ? P(0, 0, p.len / 2 + T / 2 - cik) : P((q === 'L' ? 1 : -1) * off, 0, p.turn ? T / 2 : 0);
          slopedWall({ x: c[0], z: c[2], yaw: p.yaw + (q === 'F' ? PI / 2 : 0), w: T, d: q === 'F' ? p.w : p.len + (p.turn ? T : 0), y0, ya: h, yb: h, mat: wallMat, color: wallCol, alin: p.turn ? [true, true] : [!duz(i - 1, q), !duz(i + 1, q)] });
        }
      } else {
        // Yelpaze: giriş ve çıkış kirişleri arasında, dış yanı yay olan çokgen
        const C = Math.cos, N = Math.sin, corner = (w, sd, q) => [p.x + N(w) * p.c * q + C(w) * sd * p.w / 2, p.z + C(w) * p.c * q - N(w) * sd * p.w / 2], out = p.yaw1 > p.yaw ? -1 : 1;
        const chain = sd => { const A = corner(p.yaw, sd, -1), B = corner(p.yaw1, sd, 1), pts = [A]; if (sd === out) { const a0 = Math.atan2(A[0] - p.x, A[1] - p.z); let a1 = Math.atan2(B[0] - p.x, B[1] - p.z); while (a1 - a0 > PI) a1 -= 2 * PI; while (a0 - a1 > PI) a1 += 2 * PI; for (let j = 1; j < 6; j++) { const g = a0 + (a1 - a0) * j / 6; pts.push([p.x + N(g) * p.r, p.z + C(g) * p.r]); } } pts.push(B); return pts; };
        const Lc = chain(1), Rc = chain(-1), poly = [...Rc, ...Lc.reverse()], pos = [p.x, p.y, p.z], uv = [p.x, p.z], idx = [];
        for (const q of poly) { pos.push(q[0], p.y, q[1]); uv.push(q[0], q[1]); } for (let j = 0; j < poly.length; j++) idx.push(0, j + 1, (j + 1) % poly.length + 1);
        ground.addSurface(pos, idx, 'stone', YOL); batch.surface(pos, idx, uv, treadMat, shade(tread, 0.96)); ground.addCylinder({ x: p.x, z: p.z, r: p.c * 0.96, y0, y1: p.y - 0.002, mat: 'stone', tag: YOL });
        for (const [ch, sd] of [[Lc.reverse(), 1], [Rc, -1]]) bentWall(ch, [p.yaw, p.yaw1].map(w => [C(w) * sd, -N(w) * sd]), y0, p.y + 0.5, wallMat, wallCol);
      }
    });
    if (s.slot) return; // yarığın duvarları kendi babalarını taşır
    const f = parts[0], l = parts[parts.length - 1], A = frame(f.x, f.z, f.yaw), B = frame(l.x, l.z, l.yaw), o = s.w / 2 + T / 2 - cik; // baba duvarı ortalar ve sarar
    for (const e of [1, -1]) {
      const q = e > 0 ? 'L' : 'R';
      if (!open(parts.length - 1, q)) { const c = B(e * o, 0, l.len / 2 + 0.2); newel(c[0], c[2], l.base - 0.5, l.yBot, l.yaw, 0.95, wallCol); }
      if (!open(0, q)) { const c = A(e * o, 0, (BABA - f.len) / 2 - 2 * CIK); newel(c[0], c[2], f.yTop - 1, f.yTop, f.yaw, 0.95, wallCol); }
    }
  }

  /**
   * Yelpaze sahanlığın kırık yan duvarı: parçalar gönye birleşir, üst üste binmez. ch: iç kenarın noktaları; ends: iki uçta merdiven
   * kolunun yanına bakan birim yön, duvar oradaki kol duvarının kesitine tam oturur.
   */
  function bentWall(ch, ends, y0, y, mat, color) {
    const m = ch.length - 1, dir = (i, j) => { const x = ch[j][0] - ch[i][0], z = ch[j][1] - ch[i][1], l = Math.hypot(x, z), s = z * ends[0][0] - x * ends[0][1] > 0 ? 1 : -1; return [s * z / l, -s * x / l]; }; // parçanın dışa bakan dikmesi
    const out = ch.map((_, j) => { if (j === 0 || j === m) return ends[j ? 1 : 0]; const a = dir(j - 1, j), b = dir(j, j + 1), x = a[0] + b[0], z = a[1] + b[1], k = 2 / (x * x + z * z); return [x * k, z * k]; });
    const at = (j, o, h) => [ch[j][0] + out[j][0] * o, h, ch[j][1] + out[j][1] * o], flip = (ch[1][1] - ch[0][1]) * ends[0][0] - (ch[1][0] - ch[0][0]) * ends[0][1] > 0; let u = 0;
    for (let j = 1; j <= m; j++) {
      const [i, k] = flip ? [j, j - 1] : [j - 1, j], len = Math.hypot(ch[j][0] - ch[j - 1][0], ch[j][1] - ch[j - 1][1]), n = dir(j - 1, j), uv = [u, y0, u + len, y0, u + len, y, u, y], g = T / 2 - CIK, yq = y - 0.01; u += len;
      const face = (o, s, h0, h1, ...q) => { const [a, b] = s > 0 ? [i, k] : [k, i]; batch.quad(at(a, o, h0), at(b, o, h0), at(b, o, h1), at(a, o, h1), ...q); };
      face(T - CIK, 1, y0, yq, mat, color, uv); face(-CIK, -1, y0, yq, mat, color, uv);
      const e0 = -CIK - SACAK, e1 = T - CIK + SACAK, top = [at(i, e1, y), at(k, e1, y), at(k, e0, y), at(i, e0, y)]; batch.quad(...top, 'marble', '#fff8ea', top.flatMap(p => [p[0], p[2]])); face(e1, 1, y - 0.07, y, 'marble', '#fff8ea'); face(e0, -1, y - 0.07, y, 'marble', '#fff8ea');
      ground.addBox({ x: (ch[j][0] + ch[j - 1][0]) / 2 + n[0] * g, z: (ch[j][1] + ch[j - 1][1]) / 2 + n[1] * g, w: T, d: len + (m > 1 ? 0.1 : 0.02), y0, y1: y, yaw: Math.atan2(ch[j][0] - ch[j - 1][0], ch[j][1] - ch[j - 1][1]), mat: 'stone' });
    }
  }

  // ------------------------------------------------------------------------------------------ iniş kamaları
  /** Ahşap iniş rampası: x,z üst dudak ortası, yaw iniş yönü. Üst dudakta h, len metre sonra zemine iner. */
  function wedge({ x, z, y, w = 4, h, len, yaw = 0 }) {
    const P = frame(x, z, yaw), a = w / 2, n = 10, f = t => y + h * Math.pow(1 - t, 1.12), ys = [];
    for (let i = 0; i <= n; i++) ys.push(f(1 - i / n));
    const c = P(0, 0, len / 2); ground.addProfile({ x: c[0], z: c[2], w, d: len, y0: y - 0.5, ys, yaw: yaw + PI, mat: 'wood' });
    for (let i = 0; i < n; i++) {
      const z0 = len * i / n, z1 = len * (i + 1) / n, ya = f(i / n), yb = f((i + 1) / n), col = i % 2 ? '#f2dcb8' : '#fff';
      batch.quad(P(-a, yb, z1), P(a, yb, z1), P(a, ya, z0), P(-a, ya, z0), 'plank', col, [0, z1, w, z1, w, z0, 0, z0]);
      batch.quad(P(a, y - 0.4, z1), P(a, y - 0.4, z0), P(a, ya, z0), P(a, yb, z1), 'plank', '#b98f60', [z1, 0, z0, 0, z0, ya - y, z1, yb - y]);
      batch.quad(P(-a, y - 0.4, z0), P(-a, y - 0.4, z1), P(-a, yb, z1), P(-a, ya, z0), 'plank', '#b98f60', [z0, 0, z1, 0, z1, yb - y, z0, ya - y]);
    }
    const top = f(0); batch.quad(P(a, y - 0.4, 0), P(-a, y - 0.4, 0), P(-a, top, 0), P(a, top, 0), 'plank', '#c79a66');
    for (let i = 0; i < 6; i++) { const u0 = a - w * i / 6, u1 = a - w * (i + 1) / 6; batch.quad(P(u0, top - 0.3, -0.012), P(u1, top - 0.3, -0.012), P(u1, top, -0.012), P(u0, top, -0.012), 'paint', i % 2 ? '#ffc629' : '#c8502b'); }
  }
  return { terraces, ramps, roads, stairs, wedge, slopedWall, flatWall, newel, disc, frame };
}
const shadeCache = new Map();
function shade(hex, k) {
  const q = Math.round(k * 24) / 24, id = hex + q; let v = shadeCache.get(id);
  if (!v) { const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * q))).toString(16).padStart(2, '0'); shadeCache.set(id, v = '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255)); }
  return v;
}
