import { rng } from '../core/math.js';
import { STEP } from './textures.js';
import { RAMPS, ROADS, CIRCLES, STAIRS, layoutStair, rampY, roadY, covers, cliffs } from './town-plan.js';
/**
 * Kasabanın taş işçiliği: istinat duvarları, rampalar, yollar, merdivenler, iniş kamaları.
 * Her parça hem çizilir (batch) hem çarpışır (ground); ikisi aynı sayılardan üretilir.
 */
const T = 0.34, PI = Math.PI;               // yan duvar kalınlığı
/** Üstünde yürünen dolguların etiketi: yaya ağı bunları çatı ve tentelerden ayırır. */
export const YOL = 'yol';
const STONE = ['#fff4e2', '#f4e4c8', '#ffffff', '#ecdcc2'], KIREC = '#fffdf6';

export function createMasonry({ batch, ground, kit }) {
  const R = rng(77);
  /** Yerel eksenden dünyaya: lz ileri (yaw yönü), lx sola. */
  const frame = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c]; };

  /**
   * Eğimli ya da düz üstlü duvar. Yerel z boyunca -d/2'den +d/2'ye üst kot ya -> yb. Üstünde taş harpuşta.
   */
  function slopedWall({ x, z, yaw, w, d, y0, ya, yb, mat = 'stoneWall', color = '#fff', cap = true, solid = 'stone' }) {
    const P = frame(x, z, yaw), a = w / 2, b = d / 2, k = cap ? 0.07 : 0, len = [-b, b];
    const side = (p, q, r, s) => batch.quad(p, q, r, s, mat, color, [0, p[1], d, q[1], d, r[1], 0, s[1]]);
    side(P(a, y0, b), P(a, y0, -b), P(a, ya - k, -b), P(a, yb - k, b)); side(P(-a, y0, -b), P(-a, y0, b), P(-a, yb - k, b), P(-a, ya - k, -b));
    batch.quad(P(-a, y0, b), P(a, y0, b), P(a, yb, b), P(-a, yb, b), mat, color); batch.quad(P(a, y0, -b), P(-a, y0, -b), P(-a, ya, -b), P(a, ya, -b), mat, color);
    if (cap) {
      const e = a + 0.045, c = '#fff8ea';
      batch.quad(P(-e, yb, b), P(e, yb, b), P(e, ya, -b), P(-e, ya, -b), 'marble', c, [0, 0, w, 0, w, d, 0, d]);
      batch.quad(P(e, yb - k, b), P(e, ya - k, -b), P(e, ya, -b), P(e, yb, b), 'marble', c); batch.quad(P(-e, ya - k, -b), P(-e, yb - k, b), P(-e, yb, b), P(-e, ya, -b), 'marble', c);
    } else batch.quad(P(-a, yb, b), P(a, yb, b), P(a, ya, -b), P(-a, ya, -b), mat, color, [0, 0, w, 0, w, d, 0, d]);
    void len;
    if (Math.abs(ya - yb) < 1e-3) ground.addBox({ x, z, w, d, y0, y1: ya, yaw, mat: solid }); else ground.addProfile({ x, z, w, d, y0, ys: [ya, yb], yaw, mat: solid });
  }
  const flatWall = (x0, z0, x1, z1, y0, y1, o = {}) => slopedWall({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw: Math.atan2(x1 - x0, z1 - z0), w: o.t || T, d: Math.hypot(x1 - x0, z1 - z0), y0, ya: y1, yb: y1, ...o });
  /** Babalar: merdiven uçlarındaki kısa sütunlar. */
  function newel(x, z, y0, y, yaw, h = 0.95, color = KIREC) {
    ground.addBox({ x, z, w: 0.46, d: 0.46, y0, y1: y + h, yaw, mat: 'stone' });
    batch.box({ x, z, w: 0.46, d: 0.46, y0, y1: y + h - 0.12, yaw, mat: 'plaster', color, top: false }); batch.box({ x, z, w: 0.56, d: 0.56, y0: y + h - 0.12, y1: y + h, yaw, mat: 'marble', color: '#fff6e6', bottom: true });
  }

  // ------------------------------------------------------------------------------------------ istinat duvarları
  function terraces(openings) {
    for (const c of covers()) {
      const w = c.x1 - c.x0, d = c.z1 - c.z0, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2;
      ground.addBox({ x, z, w, d, y0: c.y0, y1: c.y1, mat: 'cobble', tag: YOL });
      batch.box({ x, z, w, d, y0: c.y0, y1: c.y1 + 0.002, mat: c.z0 < -96 ? 'stoneWall' : false, top: 'cobble', topColor: '#fff3dc', color: STONE[0] });
      if (c.z0 >= -96) { // etek: döşeme zeminden 2 mm yüksektedir, kenarından altı görünmesin; üst yüzün taşlarını sürdürür
        const e = 0.015, X0 = c.x0 + e, X1 = c.x1 - e, Z0 = c.z0 + e, Z1 = c.z1 - e, y0 = c.y1 - 0.6, y1 = c.y1 + 0.001, v = q => 2 * c.z1 - q; batch.lit = [0, 1, 0];
        for (const [ax, az, bx, bz] of [[X0, Z1, X1, Z1], [X1, Z1, X1, Z0], [X1, Z0, X0, Z0], [X0, Z0, X0, Z1]]) batch.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], 'cobble', '#fff3dc', [ax, v(az), bx, v(bz), bx, v(bz), ax, v(az)]);
        batch.lit = null;
      }
    }
    let n = 0;
    for (const e of cliffs()) {
      const len = e.axis ? e.z1 - e.z0 : e.x1 - e.x0, col = STONE[n++ % 4], H = e.y - e.yLow;
      // Yüz: dışarıdan bakınca soldan sağa
      const flip = e.axis ? e.nx > 0 : e.nz < 0, A = flip ? [e.x1, e.z1] : [e.x0, e.z0], B = flip ? [e.x0, e.z0] : [e.x1, e.z1];
      const face = (o, y0, y1, mat, color) => { const ox = e.nx * o, oz = e.nz * o; batch.quad([A[0] + ox, y0, A[1] + oz], [B[0] + ox, y0, B[1] + oz], [B[0] + ox, y1, B[1] + oz], [A[0] + ox, y1, A[1] + oz], mat, color); };
      face(0, e.yLow - 0.6, e.y, 'stoneWall', col);
      if (H > 3 && e.yLow > 0) { // kaide ve kat silmesi
        const mid = [(e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2], bw = e.axis ? 0.16 : len, bd = e.axis ? len : 0.16;
        batch.box({ x: mid[0], z: mid[1], w: bw, d: bd, y0: e.y - 0.62, y1: e.y - 0.46, mat: 'marble', color: '#f3e3c6', bottom: true });
        batch.box({ x: mid[0], z: mid[1], w: bw, d: bd, y0: e.yLow - 0.1, y1: e.yLow + 0.4, mat: 'stoneWall', color: '#d9c4a0' });
      }
      parapet(e, openings);
    }
  }
  /** Uçurum kenarına alçak duvar ya da demir korkuluk; açıklıklarda kesilir. */
  function parapet(e, openings) {
    const lo = e.axis ? e.z0 : e.x0, hi = e.axis ? e.z1 : e.x1, cuts = [];
    if (e.y - e.yLow < 0.7) return;
    for (const o of openings) {
      const a0 = e.axis ? o.z0 : o.x0, a1 = e.axis ? o.z1 : o.x1, b0 = e.axis ? o.x0 : o.z0, b1 = e.axis ? o.x1 : o.z1;
      if (e.c >= b0 - 0.01 && e.c <= b1 + 0.01 && a1 > lo && a0 < hi && Math.abs(o.y - e.y) < 1) cuts.push([a0, a1]);
    }
    cuts.sort((a, b) => a[0] - b[0]); let p = lo; const spans = [];
    for (const [a, b] of cuts) { if (a - p > 0.5) spans.push([p, a]); p = Math.max(p, b); } if (hi - p > 0.5) spans.push([p, hi]);
    const quay = e.yLow < 0;
    for (const [a, b] of spans) {
      const off = T / 2, x0 = e.axis ? e.c - e.nx * off : a, x1 = e.axis ? e.c - e.nx * off : b, z0 = e.axis ? a : e.c - e.nz * off, z1 = e.axis ? b : e.c - e.nz * off;
      if (quay) continue; // rıhtımda babalar var, duvar yok
      const iron = b - a > 5 && Math.abs(Math.round((a + e.c) / 7)) % 3 === 0;
      if (iron) { flatWall(x0, z0, x1, z1, e.y - 0.1, e.y + 0.1, { cap: false, mat: 'marble' }); kit.railing({ from: [x0, e.y + 0.1, z0], to: [x1, e.y + 0.1, z1], h: 0.9 }); }
      else flatWall(x0, z0, x1, z1, e.y - 0.1, e.y + 0.52);
    }
  }

  // ------------------------------------------------------------------------------------------ rampalar ve yollar
  function ramps(openings) {
    for (const r of RAMPS) {
      const len = Math.abs(r.xHigh - r.xLow), x = (r.xLow + r.xHigh) / 2, z = (r.z0 + r.z1) / 2, dir = Math.sign(r.xHigh - r.xLow), yaw = dir * PI / 2, y0 = r.yLow - 0.6;
      ground.addProfile({ x, z, w: 8, d: len, y0, ys: [r.yLow, r.yHigh], yaw, mat: 'asphalt', tag: YOL });
      const l = Math.min(r.xLow, r.xHigh), h = Math.max(r.xLow, r.xHigh), yl = rampY(r, l), yh = rampY(r, h);
      batch.quad([l, yl, r.z1], [h, yh, r.z1], [h, yh, r.z0], [l, yl, r.z0], 'cobble', '#f4e6cc');
      batch.quad([l, y0, r.z1], [h, y0, r.z1], [h, yh, r.z1], [l, yl, r.z1], 'stoneWall', '#f7e6c6', [l, y0, h, y0, h, yh, l, yl]);
      // Kör kemerler: rampa altına derinlik verir
      for (let ax = l + 5; ax < h - 3; ax += 5) { const top = rampY(r, ax) - r.yLow - 1.1; if (top < 1.6 || openings.some(o => ax > o.x0 - 2 && ax < o.x1 + 2 && Math.abs(o.z0 - r.z1) < 2)) continue; blindArch(ax, r.z1, r.yLow, Math.min(top, 3.4)); }
      const cuts = openings.filter(o => o.z0 <= r.z1 && o.z1 >= r.z1 && o.x1 > l && o.x0 < h).map(o => [o.x0, o.x1]).sort((a, b) => a[0] - b[0]);
      let p = l; const put = (a, b) => { if (b - a > 0.5) slopedWall({ x: (a + b) / 2, z: r.z1 - T / 2, yaw: PI / 2, w: T, d: b - a, y0: r.yLow - 0.4, ya: rampY(r, a) + 0.5, yb: rampY(r, b) + 0.5, color: '#f7e6c6' }); };
      for (const [a, b] of cuts) { put(p, a); p = Math.max(p, b); } put(p, h);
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
    const n = cols.length, idx = (from, to) => { const I = []; for (let r = 0; r < i1 - i0; r++) for (let c = from; c < to; c++) { const a = r * n + c, b = a + 1, d = a + n, e = d + 1; I.push(a, d, b, b, d, e); } return I; };
    batch.surface(P, idx(1, n - 2), U, mat, mat === 'asphalt' ? '#fff' : '#d9c9ad'); batch.surface(P, [...idx(0, 1), ...idx(n - 2, n - 1)], U, 'marble', '#e9dcc3'); void D;
  }
  function disc(x, z, r, fy, mat, color, seg = 20) {
    const P = [x, fy(x, z), z], U = [x, z], I = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; P.push(px, fy(px, pz), pz); U.push(px, pz); if (i) I.push(0, i, i + 1); }
    batch.surface(P, I, U, mat, color);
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
    const parts = layoutStair(s), open = (i, side) => s.slot || s.bare === side || (s.open || []).some(o => o[0] === i && o[1] === side);
    parts.forEach((p, i) => {
      const y0 = p.base - 0.6, P = p.kind !== 'fan' ? frame(p.x, p.z, p.yaw) : null, a = p.w / 2, off = a + T / 2;
      if (p.kind === 'flight') {
        ground.addStairs({ x: p.x, z: p.z, w: p.w, d: p.len, y0, yLow: p.yBot, yHigh: p.yTop, steps: p.steps, yaw: p.yaw + PI, mat: 'stone', tag: YOL });
        for (let j = 0; j < p.steps; j++) {
          // Basamak iki dörtgenle ortadan bölünür: ortası tekerlek ve ayakla aşınıp açılmış, duvar dipleri kirli
          const y = p.yTop - j * p.rise, z0 = -p.len / 2 + j * p.run, z1 = z0 + p.run, k = 0.88 + R() * 0.2, u = R() * 2.4, [t0, t1] = band.tread, [r0, r1] = band.riser, e = [k * 0.66, k * 0.64, k * 0.6], m = [k * 1.12, k * 1.11, k * 1.07], n = nth++, q = paint ? paint[n % paint.length] : [k * 1.02, k, k * 0.96], g = q.map(v => v * 0.72);
          tinted(P(-a, y, z1), P(0, y, z1), P(0, y, z0), P(-a, y, z0), [u - a, t0, u, t0, u, t1, u - a, t1], [e, m, m, e]); tinted(P(0, y, z1), P(a, y, z1), P(a, y, z0), P(0, y, z0), [u, t0, u + a, t0, u + a, t1, u, t1], [m, e, e, m]);
          tinted(P(-a, y - p.rise, z1), P(a, y - p.rise, z1), P(a, y, z1), P(-a, y, z1), [u - a, r0, u + a, r0, u + a, r1, u - a, r1], [g, g, q, q]);
          for (const h of [1, -1]) if (open(i, h > 0 ? 'L' : 'R') && !s.slot) { const A = P(h * a, y0, h > 0 ? z1 : z0), B = P(h * a, y0, h > 0 ? z0 : z1); batch.quad(A, B, [B[0], y, B[2]], [A[0], y, A[2]], 'stoneWall', wallCol); }
        }
        if (i === 0) batch.quad(P(a, y0, -p.len / 2), P(-a, y0, -p.len / 2), P(-a, p.yTop, -p.len / 2), P(a, p.yTop, -p.len / 2), 'stoneWall', wallCol);
        for (const e of [1, -1]) if (!open(i, e > 0 ? 'L' : 'R')) { const c = P(e * off, 0, 0); slopedWall({ x: c[0], z: c[2], yaw: p.yaw, w: T, d: p.len, y0, ya: p.yTop + 0.5, yb: p.yBot + 0.5, mat: wallMat, color: wallCol }); }
      } else if (p.kind === 'land') {
        ground.addBox({ x: p.x, z: p.z, w: p.w, d: p.len, y0, y1: p.y, yaw: p.yaw, mat: 'stone', tag: YOL });
        batch.box({ x: p.x, z: p.z, w: p.w, d: p.len, y0, y1: p.y, yaw: p.yaw, mat: 'stoneWall', color: wallCol, top: treadMat, topColor: shade(tread, 0.96) });
        const sides = p.turn ? [p.turn > 0 ? 'R' : 'L', 'F'] : ['L', 'R'], h = p.y + 0.5;
        for (const q of sides) if (!open(i, q)) {
          const c = q === 'F' ? P(0, 0, p.len / 2 + T / 2) : P((q === 'L' ? 1 : -1) * off, 0, p.turn ? T / 2 : 0);
          slopedWall({ x: c[0], z: c[2], yaw: p.yaw + (q === 'F' ? PI / 2 : 0), w: T, d: q === 'F' ? p.w : p.len + (p.turn ? T : 0), y0, ya: h, yb: h, mat: wallMat, color: wallCol });
        }
      } else {
        // Yelpaze: giriş ve çıkış kirişleri arasında, dış yanı yay olan çokgen
        const C = Math.cos, N = Math.sin, corner = (w, sd, q) => [p.x + N(w) * p.c * q + C(w) * sd * p.w / 2, p.z + C(w) * p.c * q - N(w) * sd * p.w / 2], out = p.yaw1 > p.yaw ? -1 : 1;
        const chain = sd => { const A = corner(p.yaw, sd, -1), B = corner(p.yaw1, sd, 1), pts = [A]; if (sd === out) { const a0 = Math.atan2(A[0] - p.x, A[1] - p.z); let a1 = Math.atan2(B[0] - p.x, B[1] - p.z); while (a1 - a0 > PI) a1 -= 2 * PI; while (a0 - a1 > PI) a1 += 2 * PI; for (let j = 1; j < 6; j++) { const g = a0 + (a1 - a0) * j / 6; pts.push([p.x + N(g) * p.r, p.z + C(g) * p.r]); } } pts.push(B); return pts; };
        const Lc = chain(1), Rc = chain(-1), poly = [...Rc, ...Lc.reverse()], pos = [p.x, p.y, p.z], uv = [p.x, p.z], idx = [];
        for (const q of poly) { pos.push(q[0], p.y, q[1]); uv.push(q[0], q[1]); } for (let j = 0; j < poly.length; j++) idx.push(0, j + 1, (j + 1) % poly.length + 1);
        ground.addSurface(pos, idx, 'stone', YOL); batch.surface(pos, idx, uv, treadMat, shade(tread, 0.96)); ground.addCylinder({ x: p.x, z: p.z, r: p.c * 0.96, y0, y1: p.y - 0.002, mat: 'stone', tag: YOL });
        for (const [ch, sd] of [[Lc, 1], [Rc, -1]]) for (let j = 1; j < ch.length; j++) { // yan duvarlar dışarıya yaslanır
          const [ax, az] = ch[j - 1], [bx, bz] = ch[j], len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2; let nx = (bz - az) / len, nz = -(bx - ax) / len; if (nx * (mx - p.x) + nz * (mz - p.z) < 0) { nx = -nx; nz = -nz; }
          slopedWall({ x: mx + nx * T / 2, z: mz + nz * T / 2, yaw: Math.atan2(bx - ax, bz - az), w: T, d: len + (ch.length > 2 ? 0.1 : 0.02), y0, ya: p.y + 0.5, yb: p.y + 0.5, mat: wallMat, color: wallCol }); void sd;
        }
      }
    });
    if (s.slot) return; // yarığın duvarları kendi babalarını taşır
    const f = parts[0], l = parts[parts.length - 1], A = frame(f.x, f.z, f.yaw), B = frame(l.x, l.z, l.yaw), o = s.w / 2 + 0.23;
    for (const e of [1, -1]) {
      const q = e > 0 ? 'L' : 'R';
      if (!open(parts.length - 1, q)) { const c = B(e * o, 0, l.len / 2 + 0.2); newel(c[0], c[2], l.base - 0.5, l.yBot, l.yaw, 0.95, wallCol); }
      if (!open(0, q)) { const c = A(e * o, 0, -f.len / 2 + 0.23); newel(c[0], c[2], f.yTop - 1, f.yTop, f.yaw, 0.95, wallCol); }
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
