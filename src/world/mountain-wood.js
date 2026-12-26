import { clamp, lerp, noise2, rng } from '../core/math.js';
/**
 * Ahşap ve taş yapı parçaları: kirişler, köprü ayakları, korkuluk, kütük duvar, rampa. Her katı parça hem çizilir hem çarpışır.
 * ctx: {batch, ground}. Noktalar [x,y,z].
 */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (p, a, s, b = null, t = 0) => [p[0] + a[0] * s + (b ? b[0] * t : 0), p[1] + a[1] * s + (b ? b[1] * t : 0), p[2] + a[2] * s + (b ? b[2] * t : 0)];
const tone = (seed, base = '#ffffff') => { const v = 0.82 + noise2(seed * 7.31, seed * 1.7) * 0.32, n = parseInt(base.slice(1), 16), q = c => Math.min(255, Math.round(c * v)).toString(16).padStart(2, '0'); return '#' + q(n >> 16) + q((n >> 8) & 255) + q(n & 255); };

export class Wood {
  constructor({ batch, ground }) { this.b = batch; this.g = ground; this.k = 1; }
  /** İki nokta arasında dikdörtgen kesitli kiriş (yalnız görsel). w yatay, h dikey kesit. */
  beam(p, q, w, h, mat = 'wood', color = null, caps = true) {
    const d = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), side = norm(Math.abs(d[1]) > 0.95 ? [1, 0, 0] : cross([0, 1, 0], d)), up = cross(d, side), a = w / 2, c = h / 2, col = color || tone(this.k++);
    const P = [[-a, -c], [a, -c], [a, c], [-a, c]].map(([s, t]) => [add(p, side, s, up, t), add(q, side, s, up, t)]);
    for (let i = 0; i < 4; i++) { const A = P[i], B = P[(i + 1) % 4]; this.b.quad(A[0], B[0], B[1], A[1], mat, col); }
    if (caps) { this.b.quad(P[3][0], P[2][0], P[1][0], P[0][0], mat, col); this.b.quad(P[0][1], P[1][1], P[2][1], P[3][1], mat, col); }
  }
  /** Yuvarlak kütük (8 kenar). */
  log(p, q, r, mat = 'bark', color = null, n = 7) {
    const d = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), side = norm(Math.abs(d[1]) > 0.95 ? [1, 0, 0] : cross([0, 1, 0], d)), up = cross(d, side), col = color || tone(this.k++), cap = '#d9b98a', R = [];
    for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; R.push([add(p, side, Math.cos(t) * r, up, Math.sin(t) * r), add(q, side, Math.cos(t) * r, up, Math.sin(t) * r)]); }
    for (let i = 0; i < n; i++) { const A = R[i], B = R[(i + 1) % n]; this.b.quad(A[0], B[0], B[1], A[1], mat, col); }
    for (let i = 1; i < n - 1; i += 2) { const j = Math.min(i + 2, n - 1); this.b.quad(R[0][1], R[i][1], R[i + 1][1], R[j][1], 'wood', cap); this.b.quad(R[0][0], R[j][0], R[i + 1][0], R[i][0], 'wood', cap); }
  }
  /** Dik direk: görsel + silindir çarpışma. */
  post(x, z, y0, y1, r = 0.09, solid = true) { this.log([x, y0, z], [x, y1, z], r, 'wood', tone(this.k++, '#e8d3b4'), 6); if (solid) this.g.addCylinder({ x, z, r: r + 0.02, y0, y1, mat: 'wood', noTop: true }); }
  /** p-q arasına korkuluk: dikmeler + iki sıra lata, ince çarpışma kutusu. */
  rail(p, q, h = 0.95, posts = true) {
    const L = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.round(L / 2)); if (L < 0.3) return;
    for (let i = 0; i <= n && posts; i++) { const t = i / n, x = lerp(p[0], q[0], t), z = lerp(p[2], q[2], t), y = lerp(p[1], q[1], t); this.beam([x, y - 0.12, z], [x, y + h + 0.05, z], 0.09, 0.09, 'wood'); }
    for (const f of [0.5, 0.97]) this.beam([p[0], p[1] + h * f, p[2]], [q[0], q[1] + h * f, q[2]], 0.05, 0.12, 'plank');
    this.wallBox(p, q, 0.1, Math.min(p[1], q[1]) - 0.1, Math.max(p[1], q[1]) + h);
  }
  /** İki nokta arası ince, üstüne basılamayan duvar kutusu (yalnız çarpışma). */
  wallBox(p, q, t, y0, y1, mat = 'wood') { const dx = q[0] - p[0], dz = q[2] - p[2], L = Math.hypot(dx, dz); this.g.addBox({ x: (p[0] + q[0]) / 2, z: (p[2] + q[2]) / 2, w: t, d: L, y0, y1, yaw: Math.atan2(dx, dz), mat, noTop: true }); }
  /** Düz ahşap platform: üst kaplama, kuşak, ayaklar, çarpışma. */
  platform({ x, z, w, d, y, yaw = 0, ground, thick = 0.24, mat = 'plank', phys = 'wood', posts = true, brace = true }) {
    this.b.box({ x, z, w, d, y0: y - thick, y1: y, yaw, mat: 'wood', top: mat, bottom: 'wood', color: '#d8c3a4', topColor: '#ffffff' }); this.g.addBox({ x, z, w, d, y0: y - thick, y1: y, yaw, mat: phys });
    if (!posts) return; const c = Math.cos(yaw), s = Math.sin(yaw), nx = Math.max(1, Math.round(w / 3)), nz = Math.max(1, Math.round(d / 3)), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
      const [px, pz] = P((i / nx - 0.5) * (w - 0.4), (k / nz - 0.5) * (d - 0.4)), g = ground(px, pz); if (y - thick - g < 0.15) continue; this.post(px, pz, g - 0.4, y - thick, 0.1, true);
      if (brace && y - g > 1.4 && (i === 0 || i === nx) && k < nz) { const [qx, qz] = P((i / nx - 0.5) * (w - 0.4), ((k + 1) / nz - 0.5) * (d - 0.4)), g2 = ground(qx, qz); this.beam([px, g + 0.3, pz], [qx, y - thick - 0.15, qz], 0.06, 0.12, 'wood'); void g2; }
    }
  }
  /** Düz eğimli ahşap rampa. from/to: üst kenar ortaları; yanları kapalı, çarpışması addRamp. */
  ramp(from, to, w, { ground, mat = 'plank', rail = false, y0 = null } = {}) {
    const dx = to[0] - from[0], dz = to[2] - from[2], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), lx = Math.cos(yaw) * w / 2, lz = -Math.sin(yaw) * w / 2, lo = y0 ?? Math.min(ground(from[0], from[2]), ground(to[0], to[2])) - 0.4;
    this.g.addRamp({ x: (from[0] + to[0]) / 2, z: (from[2] + to[2]) / 2, w, d: L, y0: lo, yLow: from[1], yHigh: to[1], yaw, mat: 'wood' });
    const A = [from[0] + lx, from[1], from[2] + lz], B = [from[0] - lx, from[1], from[2] - lz], C = [to[0] - lx, to[1], to[2] - lz], D = [to[0] + lx, to[1], to[2] + lz];
    this.b.quad(A, B, C, D, mat, '#ffffff', [0, 0, w, 0, w, L, 0, L]);
    const n = Math.max(1, Math.round(L / 1.2));
    for (const [P, Q, f] of [[A, D, 1], [B, C, 0]]) for (let i = 0; i < n; i++) {
      const p = i / n, q = (i + 1) / n, a = [lerp(P[0], Q[0], p), lerp(P[1], Q[1], p), lerp(P[2], Q[2], p)], b = [lerp(P[0], Q[0], q), lerp(P[1], Q[1], q), lerp(P[2], Q[2], q)], ga = Math.min(a[1] - 0.02, ground(a[0], a[2]) - 0.2), gb = Math.min(b[1] - 0.02, ground(b[0], b[2]) - 0.2), c = tone(this.k++, '#dcc6a6');
      f ? this.b.quad([b[0], gb, b[2]], [a[0], ga, a[2]], a, b, 'plank', c) : this.b.quad([a[0], ga, a[2]], [b[0], gb, b[2]], b, a, 'plank', c);
    }
    if (rail) for (const [P, Q] of [[A, D], [B, C]]) this.rail(P, Q);
  }
}

/** Hattaki ahşap bölümler: kuşak, ayak, çapraz, korkuluk, alçaksa yan tahta. */
export function buildDeck(W, T, p, terr) {
  const d = p.deck, len = p.s1 - p.s0, n = Math.max(1, Math.round(len / 2.1)), o = {}, L = [], hut = p.kind === 'roof';
  for (let i = 0; i <= n; i++) { const s = clamp(p.s0 + len * i / n, p.s0 + 1e-3, p.s1 - 1e-3), hw = T.half(s), y = T.y(s); T.path.at(s, o); L.push({ s, y, hw, x: o.x, z: o.z, lx: o.tz, lz: -o.tx, tx: o.tx, tz: o.tz }); }
  const at = (q, sg, dy = 0, out = 0) => [q.x + q.lx * sg * (q.hw + out), q.y + dy, q.z + q.lz * sg * (q.hw + out)];
  for (let i = 0; i < L.length; i++) {
    const q = L[i], r = L[i + 1];
    for (const sg of [-1, 1]) {
      const e = at(q, sg), g = terr(e[0], e[2]), h = q.y - g;
      if (r) {
        W.beam(at(q, sg, -0.13, 0.03), at(r, sg, -0.13, 0.03), 0.08, 0.26, hut ? 'wood' : 'plank'); const f = at(r, sg), g2 = terr(f[0], f[2]);
        if (d.rail) W.rail(at(q, sg, 0, 0.02), at(r, sg, 0, 0.02), 0.95);
        if (!hut && Math.max(h, r.y - g2) < 1.15 && Math.max(h, r.y - g2) > 0.12) { // alçak: yan tahtalarla kapalı
          const a = at(q, sg, -0.2), b = at(r, sg, -0.2), c = tone(W.k++, '#cdb594'); const lo = [a[0], g - 0.2, a[2]], lo2 = [b[0], g2 - 0.2, b[2]];
          sg > 0 ? W.b.quad(lo2, lo, a, b, 'plank', c) : W.b.quad(lo, lo2, b, a, 'plank', c); if (Math.min(q.y, r.y) - Math.max(g, g2) > 0.3) W.wallBox(a, b, 0.08, Math.min(g, g2) - 0.2, Math.min(q.y, r.y) - 0.06);
        }
      }
      if (!hut && h > 0.45) {
        const pp = at(q, sg, 0, -0.18), gg = terr(pp[0], pp[2]); if (d.over && d.over(pp[0], pp[2])) continue; // yolun üstüne ayak basmaz
        W.post(pp[0], pp[2], gg - 0.5, q.y - 0.2, 0.1, h > 1.1);
        if (sg > 0) W.beam(at(q, 1, -0.3), at(q, -1, -0.3), 0.12, 0.16, 'wood');
        if (h > 1.5 && r && !(d.over && d.over(at(r, sg)[0], at(r, sg)[2]))) { const b = at(r, sg, -0.35, -0.18); if (r.y - terr(b[0], b[2]) > 1) W.beam([pp[0], gg + 0.35, pp[2]], b, 0.06, 0.12, 'wood'); }
        if (h > 2 && sg > 0) { const m = at(q, -1, -0.45, -0.18), gm = terr(m[0], m[2]); W.beam([pp[0], gg + 0.4, pp[2]], m, 0.06, 0.12, 'wood'); void gm; }
      }
    }
    if (r && !hut) { // teker yolu: çatı keçesi gibi pürüzlü şerit; iki yanda boyları tutmayan kalas uçları
      const g = Math.min(0.5, q.hw * 0.42), U = (c, u, dy) => [c.x + c.lx * u, c.y + dy, c.z + c.lz * u], n = Math.max(1, Math.round((r.s - q.s) / 0.42)); W.b.quad(U(q, g, 0.012), U(q, -g, 0.012), U(r, -g, 0.012), U(r, g, 0.012), 'asphalt', '#b9ada0', [g, q.s, -g, q.s, -g, r.s, g, r.s]);
      for (let k = 0; k < n; k++) for (const sg of [-1, 1]) { const e = 0.05 + 0.13 * noise2(q.s * 3.1 + k * 1.7, sg * 5 + 2), a = (k + 0.27) / n, b = (k + 0.73) / n, P = (f, u, dy) => [lerp(q.x, r.x, f) + lerp(q.lx, r.lx, f) * u, lerp(q.y, r.y, f) + dy, lerp(q.z, r.z, f) + lerp(q.lz, r.lz, f) * u], h = sg * lerp(q.hw, r.hw, a), t = sg * (Math.abs(h) + e), c = tone(W.k++, '#f0e2cc'), A = P(a, h, 0.004), B = P(b, h, 0.004), C = P(b, t, 0.004), D = P(a, t, 0.004), D2 = P(a, t, -0.05), C2 = P(b, t, -0.05), A2 = P(a, h, -0.05); sg > 0 ? W.b.quad(A, B, C, D, 'plank', c) : W.b.quad(D, C, B, A, 'plank', c); sg > 0 ? W.b.quad(D2, D, C, C2, 'plank', c) : W.b.quad(C2, C, D, D2, 'plank', c); sg > 0 ? W.b.quad(A2, A, D, D2, 'plank', c) : W.b.quad(D2, D, A, A2, 'plank', c); }
    }
    if (r && !hut) W.b.quad(at(q, 1, -0.24), at(q, -1, -0.24), at(r, -1, -0.24), at(r, 1, -0.24), 'wood', '#a58a68', null, true); // alt yüz
  }
}
/**
 * Dudak ve omuz yüzleri. style: 'log' yatay kütük, 'rock' iri taş, 'wall' örme taş, 'plank' tahta.
 * dir=+1: yüz ileri bakar (kalkış), -1: geri bakar (iniş omzu).
 */
export function buildFace(W, T, s, yTop, yBot, dir, style, hwExtra = 0) {
  const o = T.path.at(s), hw = T.half(s) + hwExtra, yaw = Math.atan2(o.tx, o.tz), h = yTop - yBot; if (h < 0.15) return;
  const P = (u, f, y) => [o.x + o.tz * u + o.tx * f * dir, y, o.z - o.tx * u + o.tz * f * dir], dep = 0.35, cap = Math.min(yTop, T.y(s - dir * dep)) - 0.05; // kutu, eğimli şeridin üstüne taşmasın
  W.g.addBox({ x: o.x - o.tx * dir * dep / 2, z: o.z - o.tz * dir * dep / 2, w: hw * 2, d: dep, y0: yBot - 0.5, y1: cap, yaw, mat: style === 'log' || style === 'plank' ? 'wood' : 'rock' });
  if (style === 'log') { // iniş hemen alçalır: kütüğün sırtı 5 cm payla topraktan kesik çizgi hâlinde çıkıyordu
    const r = 0.13, n = Math.ceil((h + 0.3) / (r * 1.9)), gap = dir < 0 ? 0.14 : 0.05; for (let i = 0; i < n; i++) { const y = yTop - gap - r - i * r * 1.9, j = (noise2(i * 3.3, s) - 0.5) * 0.3; W.log(P(-hw - 0.1 + j, -r + 0.02, y), P(hw + 0.1 + j, -r + 0.02, y), r); }
    for (const sg of [-1, 1]) W.log(P(sg * (hw - 0.25), 0.1, yBot - 0.5), P(sg * (hw - 0.25), 0.1, yTop - 0.15), 0.08, 'bark');
  } else if (style === 'plank') {
    const n = Math.round(hw * 2 / 0.24), w = hw * 2 / n; for (let i = 0; i < n; i++) { const u = -hw + (i + 0.5) * w; W.beam(P(u, 0, yBot - 0.4), P(u, 0, yTop - 0.06), w * 0.94, 0.05, 'plank'); }
  } else if (style === 'wall') W.b.box({ x: o.x - o.tx * dir * 0.25, z: o.z - o.tz * dir * 0.25, w: hw * 2 + 0.2, d: 0.5, y0: yBot - 0.5, y1: cap, yaw, mat: 'stoneWall' });
  else { // iri taş bloklar
    const R = rng(Math.floor(s * 13)); let y = yBot - 0.5; while (y < cap - 0.06) { const hh = Math.min(R.range(0.45, 0.8), cap + 0.02 - y); let u = -hw - 0.2; while (u < hw + 0.1) { const w = Math.min(R.range(0.6, 1.3), hw + 0.3 - u), c = P(u + w / 2, -0.35 + R.range(-0.05, 0.08), 0), v = R.range(0.8, 1.12), hex = '#' + [v, v * 0.97, v * 0.9].map(q => Math.min(255, Math.round(q * 225)).toString(16).padStart(2, '0')).join(''); W.b.box({ x: c[0], z: c[2], w: w - 0.03, d: 0.8, y0: y, y1: y + hh - 0.02, yaw: yaw + R.range(-0.05, 0.05), mat: 'rock', color: hex }); u += w; } y += hh; }
  }
}
