import * as THREE from 'three';
import { rng, clamp } from '../core/math.js';
import { Sculpt, compose } from './kit-mesh.js';
/**
 * Ege evi üreteci. Yerel eksen: ön cephe +z, +x evin solu. Cepheler ayrı çerçevelerde çizilir:
 * her cephede x sağa, y yukarı, z = 0 duvar yüzü, +z dışarı. Böylece dört cephe aynı kodla kurulur.
 */
export const FLOOR_H = 3, ROOF = { slope: 0.4, eave: 0.35, verge: 0.12, t: 0.14 };
const WALLS = ['#fbf7ee', '#fbf7ee', '#f8f1e0', '#f5ecd8', '#f3e2bd', '#eccf9d', '#eccbb8', '#d3dfde', '#dde0c8', '#e8bd92'];
const SHUTTERS = ['#2d6ea6', '#23608f', '#4b8bb0', '#3f7a5c', '#2f6350', '#6d9a86', '#7c2f34', '#8f4038', '#7d5232', '#e6dfcd'];
const DOORS = ['#2d6ea6', '#1f4f74', '#3f7a5c', '#7c2f34', '#6b4429', '#8a5a35', '#335a4a', '#a8432c'];
const TRIMS = ['#d3c6ad', '#ded3bf', '#c8baa0', '#e4ddcf', '#bfb29b']; // küfeki ve mermer: hardal sarısına kaçarsa mukavva gibi durur
const ROOFTINT = ['#ffffff', '#efe0d3', '#dccabb', '#fff3e6', '#cfc3b6']; // yenisi kızıl, eskisi yosunlu ve boz
const DARK = '#24282b', IRON = '#1f2427', WHITE = '#f4f1e8';
const _c = new THREE.Color();
const D = 0.17; // pencere girintisi
const mixHex = (a, b, k) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map(i => Math.round((p >> i & 255) * (1 - k) + (q >> i & 255) * k).toString(16).padStart(2, '0')).join(''); };
/** 0..1, yerinden: aynı pencere hep aynı çıkar, evin çekiliş sırası (ona bağlı çarpışma) kaymaz. */
const lot = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Güneşte solmuş boya: her evinki başka yaştadır. Taze boya telefonda plastik gibi parlar. */
const faded = (c, i) => mixHex(c, '#b4ada0', 0.12 + 0.24 * lot(i, 3));

/**
 * Tohumdan ev kişiliği. Aynı sokakta ardışık tohumlar bilerek farklı renk ailesine düşer.
 * o.tone ({ wall, shut, door }): yerleşimi bilenin (planHouses) seçtiği renkler. Ev çekilişlerini yine sırayla yapar, yalnız renkleri değişir:
 * pencere, balkon, klima yerleri ve onlara bağlı çarpışma aynı kalır.
 */
function persona(o) {
  const r = rng((o.seed ?? 1) * 7919 + 13), i = Math.abs(Math.round(o.seed ?? 1)), stone = o.wall === 'stoneWall';
  const kind = stone ? r.pick(['rum', 'rum', 'koy']) : r.pick(['rum', 'koy', 'koy', 'cumba', 'yeni']);
  const s = {
    r, kind, stone, wall: stone ? 'stoneWall' : 'plaster', color: o.color || (stone ? r.pick(['#ffffff', '#fff4e2', '#f4e8d6']) : WALLS[(i * 7 + r.int(0, 2)) % WALLS.length]),
    trim: 0, shut: SHUTTERS[(i * 3 + r.int(0, 1)) % SHUTTERS.length], door: DOORS[(i * 5 + r.int(0, 1)) % DOORS.length], frame: r.chance(0.7) ? WHITE : '#6b4a30',
    roofTint: r.pick(ROOFTINT), quoins: stone ? r.chance(0.8) : kind === 'rum' || r.chance(0.2), course: kind === 'rum' || r.chance(0.35), surround: kind === 'rum' || stone ? 'stone' : r.pick(['band', 'band', 'stone', 'none']),
    tall: kind === 'rum' || r.chance(0.3), arch: (kind === 'rum' && r.chance(0.5)) || r.chance(0.12), pediment: kind === 'rum' ? r.pick(['ucgen', 'ucgen', 'kemer']) : r.pick(['sacak', 'kornis', 'yok', 'kemer']),
  };
  if (o.tone?.wall) s.color = o.tone.wall; _c.set(s.color); s.trim = !stone && Math.min(_c.r, _c.b) < 0.68 ? r.pick(['#f6eedb', '#efe4ca', '#fbf3e0']) : r.pick(TRIMS); // renkli sıvada açık söve
  if (s.door === s.shut && r.chance(0.5)) s.door = DOORS[(DOORS.indexOf(s.door) + 3) % DOORS.length];
  if (o.tone) { s.shut = o.tone.shut; s.door = o.tone.door; } s.shut = faded(s.shut, i); s.door = faded(s.door, i + 0.5); s.no = i;
  s.winW = s.tall ? 0.95 : r.range(0.95, 1.1); s.winH = s.tall ? r.range(1.6, 1.75) : r.range(1.25, 1.4); s.sill = s.tall ? 0.72 : 0.95; return s;
}

/** Boşluklu duvar şeridi. ops: [{x0,x1,y0,y1}] soldan sağa, çakışmasız. */
function wallStrip(S, x0, x1, y0, y1, ops, kb, kt) {
  S.at().grad(kb, kt); let x = x0; const k = y => kb + (kt - kb) * (y - y0) / (y1 - y0);
  for (const o of ops) { if (o.x0 > x + 1e-4) S.rect(x, o.x0, y0, y1); if (o.y0 > y0 + 1e-4) S.grad(kb, k(o.y0)).rect(o.x0, o.x1, y0, o.y0); if (o.y1 < y1 - 1e-4) S.grad(k(o.y1), kt).rect(o.x0, o.x1, o.y1, y1); S.grad(kb, kt); x = o.x1; }
  if (x < x1 - 1e-4) S.rect(x, x1, y0, y1); S.grad();
}
/** Boşluğun iç yanakları. rise > 0 ise üst kenar basık kemer. sill: sokak kapısında eşiğin yüksekliği (sokak taşıyla çakışmasın). */
function reveal(S, o, d, rise = 0, sill = 0) {
  const { x0, x1, y1 } = o, y0 = o.y0 + sill, ys = y1 - rise, k = 0.72; if (sill) S.at().rect(x0, x1, o.y0, y0);
  S.at().quad([x0, y0, 0], [x0, y0, -d], [x0, ys, -d], [x0, ys, 0], [0, y0, d, y0, d, ys, 0, ys], k, k * 0.8); S.quad([x1, y0, -d], [x1, y0, 0], [x1, ys, 0], [x1, ys, -d], [0, y0, d, y0, d, ys, 0, ys], k * 0.8, k);
  S.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -d], [x0, y0, -d], null, 0.95, 0.95, 0.8, 0.8);
  if (!rise) { S.quad([x0, y1, 0], [x0, y1, -d], [x1, y1, -d], [x1, y1, 0], null, 0.55); return; }
  const P = archPts(o, rise); for (let i = 0; i < P.length - 1; i++) { const [a, b] = P[i], [c, e] = P[i + 1]; S.quad([a, b, 0], [c, e, 0], [c, y1, 0], [a, y1, 0], [a, b, c, e, c, y1, a, y1]); S.quad([a, b, 0], [a, b, -d], [c, e, -d], [c, e, 0], null, 0.6); }
}
function archPts(o, rise, off = 0, n = 5) { const c = (o.x0 + o.x1) / 2, a = (o.x1 - o.x0) / 2 + off, P = []; for (let i = 0; i <= n; i++) { const t = Math.PI * (1 - i / n); P.push([c + Math.cos(t) * a, o.y1 - rise + Math.sin(t) * (rise + off)]); } return P; }

function surround(S, s, o, rise, sill = true, rich = true) {
  const { x0, x1, y0, y1 } = o, st = s.surround; S.at().use('plaster').brush(s.trim).grad(0.94, 1.02);
  if (!rich) { S.box(x0 - 0.16, x1 + 0.16, y0 - 0.09, y0, 0, 0.09, 'klr'); if (st === 'none') return; if (st === 'band') S.brush(s.bandColor || s.trim); S.rect(x0 - 0.12, x0, y0, y1 + 0.13, 0.03).rect(x1, x1 + 0.12, y0, y1 + 0.13, 0.03).rect(x0, x1, y1, y1 + 0.13, 0.03); return; }
  if (sill) S.box(x0 - 0.18, x1 + 0.18, y0 - 0.09, y0, 0, 0.12, 'k');
  if (st === 'none') return;
  if (st === 'band') { const p = 0.032; S.brush(s.bandColor || s.trim); S.box(x0 - 0.1, x0, y0, y1 + 0.1, 0, p, 'kbt'); S.box(x1, x1 + 0.1, y0, y1 + 0.1, 0, p, 'kbt'); S.box(x0, x1, y1, y1 + 0.1, 0, p, 'klr'); return; } // subasmanın 1 cm önünde
  const w = 0.13, p = 0.045, ys = y1 - rise; S.box(x0 - w, x0, y0, ys, 0, p, 'kbt').box(x1, x1 + w, y0, ys, 0, p, 'kbt');
  if (rise) { // kemer taşları: her taş hafif farklı ton
    const A = archPts(o, rise), B = archPts(o, rise, w + 0.03); for (let i = 0; i < A.length - 1; i++) { const a = A[i], b = A[i + 1], c = B[i + 1], d = B[i], k = i % 2 ? 0.93 : 1.04; S.quad([...a, p], [...b, p], [...c, p], [...d, p], null, k); S.quad([...d, p], [...c, p], [...c, 0], [...d, 0], null, k); S.quad([...a, 0], [...b, 0], [...b, p], [...a, p], null, 0.7); }
  } else {
    S.box(x0 - w - 0.05, x1 + w + 0.05, y1, y1 + 0.17, 0, p + 0.015, s.kind === 'rum' ? 'ktb' : 'k'); const c = (x0 + x1) / 2;
    if (s.kind === 'rum') { S.box(x0 - w - 0.1, x1 + w + 0.1, y1 + 0.17, y1 + 0.24, 0, 0.12, 'k'); }
    else S.quad([c - 0.07, y1 - 0.01, p + 0.05], [c + 0.07, y1 - 0.01, p + 0.05], [c + 0.11, y1 + 0.2, p + 0.05], [c - 0.11, y1 + 0.2, p + 0.05], null, 1.05);
  }
}
/**
 * Camın ardı. Gündüz oda karanlıktır; camı cam yapan önündeki yansıma (lite-prop.js) ile ardındaki perdedir. Işıklı pencerenin perdesi çekilidir, gece o parlar.
 * tul: iki yana toplanmış perdenin eni (0 yok).
 */
function pane(S, s, { x0, x1, y0, y1 }, z, lit, tul = 0) {
  const w = x1 - x0, H = y1 - y0, h = lot(x0 + s.no * 1.37, y0), n = Math.max(2, Math.round(w / 0.24)) & ~1; S.at().use('fx').whole(() => {
    if (lit) { // kıvrım kıvrım perde
      S.brush('#b8a988', { gloss: 1, glow: 1 }); const q = w / n; for (let i = 0; i < n; i++) { const a = i % 2 ? 0.62 : 1, b = 1.62 - a, c = x0 + q * i; S.quad([c, y0, z], [c + q, y0, z], [c + q, y1, z], [c, y1, z], null, a * 0.72, b * 0.72, b * 0.88, a * 0.88); } return;
    }
    S.brush('#3a4245', { gloss: 1 }).grad(1.15, 0.5).rect(x0, x1, y0, y1, z); if (tul) { // toplanmış tül perde
      S.brush('#b7b9b3', { gloss: 0.9 }); const c = w * tul, t = y1 - H * 0.02, m = y0 + H * 0.45, g = z + 0.004; for (const [a, d] of [[x0, 1], [x1, -1]]) { const P = [[a, y0, g], [a + d * c * 0.55, y0, g], [a + d * c * 0.4, m, g], [a, m, g]], Q = [[a, m, g], [a + d * c * 0.4, m, g], [a + d * c * 1.5, t, g], [a, t, g]]; if (d < 0) { P.reverse(); Q.reverse(); } S.quad(...P, null, 0.5, 0.74).quad(...Q, null, 0.5, 0.74, 0.98, 0.72); }
    } else if (h < 0.55) { const m = y1 - H * (0.22 + h * 0.75), g = z + 0.004; S.brush('#bdb6a5', { gloss: 0.9 }).grad(0.86, 0.6).rect(x0, x1, m, y1, g).brush('#6f6a5e').rect(x0, x1, m - 0.035, m, g); } // yarıya inmiş stor
  });
}
/** Doğrama + cam. */
function glazing(S, s, o, { rich = true, cols = 2, bars = 1 } = {}) {
  const { x0, x1, y0, y1 } = o, r = s.r, lit = r() < 0.42; pane(S, s, o, -D + 0.012, lit, rich && !lit && r.chance(0.55) ? r.range(0.17, 0.26) : 0);
  const f = 0.055, z0 = -D + 0.015, z1 = -D + 0.06; S.brush(s.frame, { gloss: 0.4 });
  if (!rich) { for (const [a, b, c, d] of [[x0, x0 + f, y0, y1], [x1 - f, x1, y0, y1], [x0 + f, x1 - f, y0, y0 + f], [x0 + f, x1 - f, y1 - f, y1], [(x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, y0 + f, y1 - f], [x0 + f, x1 - f, y0 + (y1 - y0) * 0.68 - 0.02, y0 + (y1 - y0) * 0.68 + 0.02]]) S.rect(a, b, c, d, z1); return; }
  S.box(x0, x0 + f, y0, y1, z0, z1, 'krtb').box(x1 - f, x1, y0, y1, z0, z1, 'kltb').box(x0 + f, x1 - f, y0, y0 + f, z0, z1, 'klrb').box(x0 + f, x1 - f, y1 - f, y1, z0, z1, 'klrt');
  for (let i = 1; i < cols; i++) { const x = x0 + (x1 - x0) * i / cols; S.box(x - 0.03, x + 0.03, y0 + f, y1 - f, z0, z1, 'ktb'); }
  for (let i = 1; i <= bars; i++) { const y = y0 + (y1 - y0) * (i === bars ? 0.7 : i / (bars + 1)); S.box(x0 + f, x1 - f, y - 0.02, y + 0.02, z0, z1 - 0.008, 'klr'); }
}
/** Tek kepenk kanadı: menteşe x'te, dir yönüne açılır; angle duvardan ayrılma açısı. */
function leaf(S, K, s, x, y0, y1, dir, w, angle, z) {
  S.at(x, y0, z, -dir * angle).use('fx').brush(s.shut, { gloss: 0.35 }).grad(0.86, 1); const a = Math.min(0, dir * w), b = Math.max(0, dir * w);
  S.box(a, b, 0, y1 - y0, 0, 0.04, z > 0 ? 'kb' : 'kbtlr'); K.detail('pancur', S.frame(x, y0, z, -dir * angle).multiply(compose(new THREE.Matrix4(), (a + b) / 2, 0, 0.04, 0, 0, 0, w, y1 - y0, 1)), s.shut); S.at();
}
/** Bir pencere: girinti, doğrama, söve, kepenk ya da demir parmaklık, saksı. */
function windowUnit(S, K, s, o, { rich, room, ground, edge }) {
  const r = s.r, rise = s.arch && rich ? (o.x1 - o.x0) * 0.32 : 0, w = o.x1 - o.x0, lw = w / 2 - 0.005, closed = s.shutters && r.chance(rich ? 0.14 : 0.3);
  S.use(s.wall).brush(s.color); reveal(S, o, D, rise); surround(S, s, o, rise, true, rich);
  const sh = o.y1 - rise * 0.55;
  if (closed && !rise) { leaf(S, K, s, o.x0 + 0.004, o.y0 + 0.02, o.y1 - 0.01, 1, lw, 0, -0.07); leaf(S, K, s, o.x1 - 0.004, o.y0 + 0.02, o.y1 - 0.01, -1, lw, 0, -0.07); return; }
  glazing(S, s, o, { rich, cols: 2, bars: s.tall ? 2 : 1 });
  const off = s.surround === 'stone' ? 0.09 : 0.04, need = w + 2 * (lw + off) + 0.06;
  if (s.shutters && room >= need && edge >= w / 2 + lw + off) for (const dir of [-1, 1]) leaf(S, K, s, (dir < 0 ? o.x0 - off : o.x1 + off), o.y0 + 0.01, sh, dir, lw, r.range(0.04, 0.22), 0.055);
  else if (ground && rich) K.detail('parmaklik', S.frame((o.x0 + o.x1) / 2, o.y0, 0.02, 0, 0, 0, w, o.y1 - rise * 0.6 - o.y0, 1), IRON);
  if (rich && !ground && r.chance(0.4)) K.detail('cicekKutusu', S.frame((o.x0 + o.x1) / 2, o.y0, 0.1, 0, 0, 0, w / 1, 1, 1), r.pick(['#d8352f', '#e2557f', '#f2f0ea', '#c72a78']));
}

/** Duvarı kesmeyen yassı pencere: yan ve arka yüzlerin boş kalan yerini doldurur (16-22 üçgen). Kapalı kepenkli ya da kepenkleri iki yana açık. */
function flatWindow(S, s, o, r) {
  const { x0, x1, y0, y1 } = o, w = x1 - x0, m = (x0 + x1) / 2, open = s.shutters && r.chance(0.5); surround(S, s.surround === 'none' ? { ...s, surround: 'band', bandColor: s.trim } : s, o, 0, true, false); S.at().use('fx');
  if (s.shutters && !open) { S.brush(s.shut, { gloss: 0.3 }).grad(0.84, 1).rect(x0, m - 0.012, y0, y1, 0.02).rect(m + 0.012, x1, y0, y1, 0.02).brush(DARK).grad().rect(m - 0.012, m + 0.012, y0, y1, 0.015); return; }
  pane(S, s, o, 0.012, r.chance(0.4)); S.brush(s.frame, { gloss: 0.4 }).grad().rect(m - 0.035, m + 0.035, y0, y1, 0.018).rect(x0, x1, y0 + (y1 - y0) * 0.68 - 0.025, y0 + (y1 - y0) * 0.68 + 0.025, 0.018);
  if (open) S.brush(s.shut, { gloss: 0.3 }).grad(0.84, 1).rect(x0 - 0.13 - w / 2, x0 - 0.13, y0, y1, 0.04).rect(x1 + 0.13, x1 + 0.13 + w / 2, y0, y1, 0.04);
}

/** Kapı: girintili, tablalı kanatlar, vasistas, eşik taşı ve üst alınlık. */
function doorUnit(S, K, s, o, o2) {
  const r = s.r, { x0, x1, y0 } = o, y1 = o.y1, w = x1 - x0, c = (x0 + x1) / 2, d = 0.24, rise = s.arch || s.pediment === 'kemer' ? w * 0.36 : 0, two = w > 1.15;
  S.use(s.wall).brush(s.color); reveal(S, o, d, rise); surround(S, { ...s, surround: s.surround === 'none' ? 'band' : s.surround }, o, rise, false);
  const zd = -d + 0.02, top = y0 + 2.1; const lit = r.chance(0.5); S.at().use('fx').brush(lit ? '#8f8570' : '#3a4245', { gloss: 1, glow: lit ? 1 : 0 }).grad(0.7, 1).rect(x0, x1, top, y1, zd);
  S.brush(s.door, { gloss: 0.45 }).grad(0.8, 1); S.box(x0, x1, top - 0.02, top + 0.06, zd, zd + 0.1, 'klr'); for (const x of [x0, x1 - 0.07]) S.box(x, x + 0.07, y0, y1, zd, zd + 0.08, 'ktb'); for (let i = 1; i < 4; i++) S.box(x0 + w * i / 4 - 0.015, x0 + w * i / 4 + 0.015, top, y1, zd, zd + 0.04, 'ktb');
  S.box(x0 + 0.07, x1 - 0.07, y0, top - 0.02, zd - 0.01, zd + 0.02, 'klrtb'); const leaves = two ? [[x0 + 0.08, c - 0.012], [c + 0.012, x1 - 0.08]] : [[x0 + 0.08, x1 - 0.08]];
  for (const [a, b] of leaves) { S.grad(1.06, 1.12); for (const [p, q] of [[0.14, 0.7], [0.84, 1.42], [1.56, 1.96]]) S.box(a + 0.07, b - 0.07, y0 + p, y0 + q, zd + 0.02, zd + 0.05, 'k'); S.grad(0.8, 1); }
  if (two) S.box(c - 0.03, c + 0.03, y0, top - 0.02, zd, zd + 0.06, 'ktb');
  S.brush('#d3a33c', { gloss: 0.95 }); S.box(c + (two ? 0.05 : w / 2 - 0.19), c + (two ? 0.07 : w / 2 - 0.17), y0 + 0.96, y0 + 1.1, zd + 0.02, zd + 0.09, 'k'); if (two) S.box(c - 0.13, c - 0.1, y0 + 1.5, y0 + 1.56, zd + 0.05, zd + 0.08, 'k');
  S.use('plaster').brush(s.trim).grad(0.75, 0.95); S.box(x0 - 0.22, x1 + 0.22, y0 - 0.3, y0 + 0.12, 0, 0.36, 'kb'); S.quad([x0, y0 + 0.12, 0], [x1, y0 + 0.12, 0], [x1, y0 + 0.12, -d], [x0, y0 + 0.12, -d], null, 0.8); S.rect(x0, x1, y0, y0 + 0.12, 0);
  K.solid(c, 0.18, w + 0.44, 0.36, y0 - 0.3, y0 + 0.12, 'stone', o2.yaw, o2.half);
  const p = s.pediment, e = 0.2, T = y1 + (rise ? 0.16 : 0.17); S.brush(s.trim).grad(0.95, 1.03);
  if (p === 'ucgen') {
    for (const x of [x0 - 0.36, x1 + 0.14]) { S.box(x, x + 0.22, y0, T - 0.12, 0, 0.09, 'kb'); S.box(x - 0.03, x + 0.25, y0 + 0.12, y0 + 0.34, 0, 0.12, 'kb'); S.box(x - 0.04, x + 0.26, T - 0.12, T, 0, 0.14, 'k'); }
    const a = x0 - 0.46, b = x1 + 0.46, h = (b - a) * 0.24; S.box(a, b, T, T + 0.16, 0, 0.17, 'k'); S.extrude([[a + 0.1, T + 0.16], [b - 0.1, T + 0.16], [c, T + 0.16 + h - 0.06]], 0, 0.08, { back: false });
    for (const q of [-1, 1]) S.at().extrude(q < 0 ? [[a - 0.04, T + 0.16], [a + 0.12, T + 0.16], [c, T + 0.08 + h], [c, T + 0.18 + h]] : [[b + 0.04, T + 0.16], [c, T + 0.18 + h], [c, T + 0.08 + h], [b - 0.12, T + 0.16]], 0, e, { back: false });
  } else if (p === 'sacak') { // kiremitli küçük saçak, üstüne düşülürse kayılır
    const a = x0 - 0.4, b = x1 + 0.4, pr = 0.75, yb = T + 0.14, yt = yb + 0.34; S.use('roofTile').brush(s.roofTint).quad([a, yb, pr], [b, yb, pr], [b, yt, 0], [a, yt, 0], [a, 0, b, 0, b, 0.82, a, 0.82]);
    S.use('fx').brush('#6b4429').box(a, b, yb - 0.07, yb, pr - 0.05, pr, 'k'); S.quad([a, yb - 0.07, 0], [a, yb - 0.07, pr], [a, yb, pr], [a, yt, 0]).quad([b, yb - 0.07, pr], [b, yb - 0.07, 0], [b, yt, 0], [b, yb, pr]).quad([a, yb - 0.07, 0], [b, yb - 0.07, 0], [b, yb - 0.07, pr], [a, yb - 0.07, pr], null, 0.6);
    for (const x of [a + 0.1, b - 0.1]) { S.beam(x, yb - 0.6, 0.03, x, yb - 0.1, pr - 0.15, 0.07); S.box(x - 0.04, x + 0.04, yb - 0.72, yb - 0.07, 0, 0.07, 'kt'); }
    K.profile(c, pr / 2, b - a, pr, yb - 0.07, [yt, yb], 'tile', o2.yaw, o2.half);
  } else if (p === 'kornis') { S.box(x0 - 0.3, x1 + 0.3, T, T + 0.1, 0, 0.2, 'k'); for (const x of [x0 - 0.2, x1 + 0.08]) S.box(x, x + 0.12, T - 0.22, T, 0, 0.14, 'k'); }
  const no = String(1 + Math.floor(s.r() * 98)); K.sign(p === 'ucgen' ? { matrix: S.frame(x1 + 0.25, y0 + 1.75, 0.092), w: 0.19, h: 0.19, style: 'number', text: no, depth: 0.012 } : { matrix: S.frame(Math.min(x1 + 0.42, o2.W / 2 - 0.16), y0 + 1.75, s.quoins && x1 + 0.54 > o2.W / 2 - 0.5 ? 0.037 : 0.02), w: 0.24, h: 0.24, style: 'number', text: no, depth: 0.02 }); // alınlıklı kapıda yan sütuna, köşeye denk gelirse köşe taşının üstüne çakılır
  if (r.chance(0.7)) K.detail('duvarLambasi', S.frame(x0 - 0.42, y0 + 2.2, 0), '#ffffff');
}

/** Ferforje balkon. yf döşeme üstü. low: altında dükkân tabelası var, konsolsuz. */
function balcony(S, K, s, c, w, yf, o2, low) {
  const dp = 0.95; S.at().use('plaster').brush(s.trim).grad(0.9, 1); S.box(c - w / 2, c + w / 2, yf - 0.13, yf, 0, dp, 'k');
  if (!low) for (const x of [c - w / 2 + 0.2, c + w / 2 - 0.36]) S.at(x, 0, 0, 0).use('plaster').faces([ // taş konsol
    [[0, yf - 0.6, 0.02], [0.16, yf - 0.6, 0.02], [0.16, yf - 0.42, 0.22], [0, yf - 0.42, 0.22]], [[0, yf - 0.42, 0.22], [0.16, yf - 0.42, 0.22], [0.16, yf - 0.13, dp - 0.25], [0, yf - 0.13, dp - 0.25]],
    [[0, yf - 0.6, 0.02], [0, yf - 0.42, 0.22], [0, yf - 0.13, dp - 0.25], [0, yf - 0.13, 0]], [[0.16, yf - 0.6, 0.02], [0.16, yf - 0.13, 0], [0.16, yf - 0.13, dp - 0.25], [0.16, yf - 0.42, 0.22]]], 0.1);
  const a = c - w / 2 + 0.04, b = c + w / 2 - 0.04, z = dp - 0.04, h = 0.95; S.at().use('fx').brush(s.ironColor, { gloss: 0.5 });
  S.box(a - 0.02, b + 0.02, yf + h - 0.04, yf + h, z - 0.025, z + 0.025).box(a, b, yf + 0.08, yf + 0.1, z - 0.01, z + 0.01); for (const x of [a, b]) { S.box(x - 0.025, x + 0.025, yf + h - 0.04, yf + h, 0, z, 'fk').box(x - 0.01, x + 0.01, yf + 0.08, yf + 0.1, 0, z, 'fk').box(x - 0.02, x + 0.02, yf, yf + h + 0.06, z - 0.02, z + 0.02, 'b'); }
  K.detail('ferforje', S.frame(c, yf, z, 0, 0, 0, b - a, 1, 1), s.ironColor); K.detail('ferforje', S.frame(a, yf, z / 2, Math.PI / 2, 0, 0, z, 1, 1), s.ironColor); K.detail('ferforje', S.frame(b, yf, z / 2, Math.PI / 2, 0, 0, z, 1, 1), s.ironColor);
  K.solid(c, dp / 2, w, dp, yf - 0.13, yf, 'stone', o2.yaw, o2.half); K.solid(c, z, w - 0.04, 0.05, yf, yf + h, 'metal', o2.yaw, o2.half, true); for (const x of [a, b]) K.solid(x, z / 2, 0.05, z, yf, yf + h, 'metal', o2.yaw, o2.half, true);
  if (s.r.chance(0.7)) K.detail('saksi', S.frame(a + 0.28, yf, z - 0.28, s.r() * 6, 0, 0, 0.8), s.r.pick(['#d8352f', '#e2557f', '#c72a78'])); if (s.r.chance(0.5)) K.detail('saksi', S.frame(b - 0.28, yf, z - 0.28, s.r() * 6, 0, 0, 0.7), '#ffffff');
}

/** Cumba: birinci kattan taşan ahşap/sıvalı oda. */
function cumba(S, K, s, c, w, y0, y1, o2, low) {
  const pr = 0.75, a = c - w / 2, b = c + w / 2, wood = s.r.chance(0.6), yb = y0 + 0.02, yt = y1 - 0.34, base = wood ? s.shut : s.color;
  const n = w > 2.9 ? 3 : 2, ww = (w - 0.3) / n - 0.14, ops = []; for (let i = 0; i < n; i++) { const x = a + 0.15 + (w - 0.3) * (i + 0.5) / n; ops.push({ x0: x - ww / 2, x1: x + ww / 2, y0: yb + 0.92, y1: yt - 0.3 }); }
  const paint = () => (wood ? S.use('fx').brush(base, { gloss: 0.3 }) : S.use('plaster').brush(base));
  const sub = { ...s, surround: 'none', shutters: false, frame: wood ? WHITE : s.frame };
  const side = (x0, x1, win) => { paint(); wallStrip(S, x0, x1, yb, yt, win, 0.9, 1); for (const o of win) { paint(); reveal(S, o, D); glazing(S, sub, o, { rich: true, cols: 1, bars: 1 }); } };
  S.within(0, 0, pr, 0, () => { side(a, b, ops); if (wood) { S.at().use('fx').brush(WHITE, { gloss: 0.3 }).grad(); for (const y of [yb, yb + 0.8, yt - 0.18]) S.box(a - 0.03, b + 0.03, y, y + 0.1, 0, 0.04, 'k'); for (let i = 0; i <= n; i++) { const x = a + 0.06 + (w - 0.12) * i / n; S.box(x - 0.06, x + 0.06, yb + 0.1, yt - 0.18, 0, 0.025, 'ktb'); } for (const o of ops) S.box(o.x0 + 0.06, o.x1 - 0.06, yb + 0.22, yb + 0.68, 0, 0.02, 'k'); } });
  for (const q of [-1, 1]) S.within(c + q * w / 2, 0, pr / 2, q * Math.PI / 2, () => side(-pr / 2, pr / 2, [{ x0: -0.2, x1: 0.2, y0: yb + 0.92, y1: yt - 0.3 }]));
  S.at().use('fx').brush('#6b4429').grad(0.75, 0.9); S.quad([a, yb, 0], [b, yb, 0], [b, yb, pr], [a, yb, pr], null, 0.55);
  for (let i = 0; i <= n; i++) { const x = a + 0.12 + (w - 0.24) * i / n; if (low) { S.at().box(x - 0.06, x + 0.06, yb - 0.16, yb, 0.1, pr - 0.06, 'kt'); continue; } S.at(x, 0, 0).tube([[0, yb - 0.75, 0.02], [0, yb - 0.6, 0.2], [0, yb - 0.3, 0.42], [0, yb - 0.02, pr - 0.08]], 0.055, 4, false); }
  const e = 0.14; S.at().use('roofTile').brush(s.roofTint).quad([a - e, yt, pr + e], [b + e, yt, pr + e], [b + e, y1 - 0.14, 0], [a - e, y1 - 0.14, 0], [a, 0, b, 0, b, 0.92, a, 0.92]);
  S.use('plaster').brush(s.trim).grad(); S.box(a - e, b + e, yt - 0.08, yt, 0, pr + e, 'kt'); for (const [x, q] of [[a - e, -1], [b + e, 1]]) q < 0 ? S.tri3([x, yt, 0], [x, yt, pr + e], [x, y1 - 0.14, 0]) : S.tri3([x, yt, pr + e], [x, yt, 0], [x, y1 - 0.14, 0]);
  K.solid(c, pr / 2, w, pr, yb, yt - 0.08, 'wood', o2.yaw, o2.half); K.profile(c, (pr + e) / 2, w + 2 * e, pr + e, yt - 0.08, [y1 - 0.14, yt], 'tile', o2.yaw, o2.half);
}

/** Dükkân cephesi: vitrin, camlı kapı, tabela, çizgili tente. over: üstünde balkon ya da cumba var, tabela onun altına sığar. */
function shopFront(S, K, s, W, y, o, o2, over) {
  const r = s.r, m = 0.45, H = 2.35, dw = 1.0, doorLeft = r.chance(0.5), a = -W / 2 + m, b = W / 2 - m, dx0 = doorLeft ? a : b - dw, door = { x0: dx0, x1: dx0 + dw, y0: y, y1: y + H }, vit = doorLeft ? { x0: a + dw + 0.2, x1: b, y0: y + 0.5, y1: y + H } : { x0: a, x1: b - dw - 0.2, y0: y + 0.5, y1: y + H };
  const ops = doorLeft ? [door, vit] : [vit, door], shop = typeof o.shop === 'object' ? o.shop : { sign: String(o.shop) }, frame = shop.color || s.door;
  S.use(s.wall + (o2.lite ? '@hep' : '')).brush(s.color); wallStrip(S, -W / 2, W / 2, y, y + FLOOR_H, ops, 0.84, 1); S.use('plaster').brush(s.color); reveal(S, door, 0.3, 0, 0.03);
  // Vitrin içi: derin kutu, raflar ve renkli mallar
  const d = 0.75, { x0, x1, y0, y1 } = vit; S.at().use('fx').brush('#cbb999').grad(); S.quad([x0, y0, 0], [x0, y0, -d], [x0, y1, -d], [x0, y1, 0], null, 0.6, 0.22, 0.12, 0.3); S.quad([x1, y0, -d], [x1, y0, 0], [x1, y1, 0], [x1, y1, -d], null, 0.22, 0.6, 0.3, 0.12);
  S.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -d], [x0, y0, -d], null, 0.85, 0.85, 0.3, 0.3); const back = [0, 0.62, 1.2, y1 - y0]; S.brush('#8a7450', { glow: 1 }); for (let i = 0; i < 3; i++) S.grad(0.5 - i * 0.09, 0.2 - i * 0.04).rect(x0, x1, y0 + back[i], y0 + back[i + 1], -d); // içerisi loştur: her rafın altı bir öncekinden koyu S.brush('#fff1cf', { glow: 1 }).box(x0 + 0.1, x1 - 0.1, y1 - 0.06, y1, -0.4, -0.3, 'kt');
  const name = (shop.sign + ' ' + (shop.sub || '')).toLowerCase(), kind = shop.kind || (/bike|garage/.test(name) ? 'bisiklet' : /bak(er|ing)|bread|cake|pastr/.test(name) ? 'firin' : /fruit|vegetable|grocer|market/.test(name) ? 'manav' : 'genel' + r.int(0, 2));
  for (const yy of [0.62, 1.2]) { S.brush('#8a6a4c').quad([x0, y0 + yy + 0.03, -0.42], [x1, y0 + yy + 0.03, -0.42], [x1, y0 + yy + 0.03, -d], [x0, y0 + yy + 0.03, -d], null, 0.6, 0.6, 0.25, 0.25).rect(x0, x1, y0 + yy, y0 + yy + 0.03, -0.42); }
  const m2 = Math.max(1, Math.round((x1 - x0 - 0.1) / 1)), mw = (x1 - x0 - 0.1) / m2; for (let i = 0; i < m2; i++) K.detail('mal_' + kind + (i % 2 ? '_b' : ''), S.frame(x0 + 0.05 + (i + 0.5) * mw, y0, 0, 0, 0, 0, mw, 1, 1), '#ffffff'); // iki ayrı diziliş: yan yana raflar aynı görünmez
  S.brush(frame, { gloss: 0.45 }).grad(0.85, 1); const n = Math.max(1, Math.round((x1 - x0) / 1.1)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; S.box(x - 0.035, x + 0.035, y0, y1, -0.05, 0.03, 'ktb'); } S.box(x0 - 0.04, x1 + 0.04, y1 - 0.42, y1 - 0.36, -0.05, 0.03, 'klr'); S.box(x0 - 0.08, x1 + 0.08, y0 - 0.42, y0 - 0.06, 0, 0.025, 'kb'); S.use('plaster').brush(s.trim).box(x0 - 0.1, x1 + 0.1, y0 - 0.06, y0, 0, 0.1, 'k');
  // Camlı kapı
  const z = -0.28; S.use('fx').brush('#465054', { gloss: 1, glow: 0.6 }).grad(1.2, 0.55).rect(door.x0, door.x1, y, door.y1, z); S.brush(frame, { gloss: 0.45 }).grad(0.85, 1); S.box(door.x0, door.x0 + 0.1, y, door.y1, z, z + 0.06, 'krtb').box(door.x1 - 0.1, door.x1, y, door.y1, z, z + 0.06, 'kltb').box(door.x0 + 0.1, door.x1 - 0.1, y, y + 0.5, z, z + 0.05, 'klrb').box(door.x0 + 0.1, door.x1 - 0.1, y + 2.04, y + 2.12, z, z + 0.06, 'klr'); S.brush('#d3a33c', { gloss: 0.95 }).box(door.x0 + 0.14, door.x0 + 0.18, y + 0.8, y + 1.2, z + 0.05, z + 0.1, 'k');
  // Tabela
  const sw = Math.min(W - 0.5, 4.2), sh = Math.min(over ? 0.42 : 0.56, sw * 0.23), sy = y + (over ? 2.59 : 2.66); S.brush(shop.signColor || frame, { gloss: 0.4 }).grad().box(-sw / 2 - 0.05, sw / 2 + 0.05, sy - sh / 2 - 0.05, sy + sh / 2 + 0.05, 0, 0.12, 'k'); // saçak silmesinin 2 cm önünde
  if (shop.sign) K.sign({ matrix: S.frame(0, sy, 0.13), w: sw, h: sh, style: 'shop', text: shop.sign, sub: shop.sub || '', bg: shop.signColor || frame, fg: shop.signFg, depth: 0.012 });
  if (shop.awning !== false && shop.awning !== null) K.awning(S.frame(0, y + 2.36, 0), W - 0.5, 1.25, typeof shop.awning === 'string' ? shop.awning : r.pick(['#c8502b', '#1747a6', '#2f6350', '#7c2f34', '#e0a526']), 0.3);
}

function quoins(S, s, W, y0, y1, both = true) {
  S.at().use('plaster').brush(s.trim).grad(); const h = 0.6, p = 0.035; let i = 0;
  for (let y = y0; y < y1 - 0.1; y += h, i++) { const w = i % 2 ? 0.48 : 0.28, v = Math.min(y1, y + h), k = 0.86 + ((i * 7) % 5) * 0.05; S.grad(k, k); S.box(-W / 2 - p, -W / 2 + w, y, v, 0, p, 'krtb'); if (both) S.box(W / 2 - w, W / 2 + p, y, v, 0, p, 'kltb'); }
}
/** Köşe taşı olmayan evde köşeyi belirten açık renk düz şerit: iki komşu cephenin şeritleri köşede buluşur. */
function cornerStrips(S, s, W, y0, y1) { S.at().use('plaster').brush(s.trim).grad(0.9, 1); const e = 0.018, w = 0.3; S.rect(-W / 2 - e, -W / 2 + w, y0, y1, e).rect(W / 2 - w, W / 2 + e, y0, y1, e); }

/** Beşik çatı; yerel z boyunca saçak-mahya-saçak. len mahya boyu, span saçaktan saçağa. */
function gableRoof(S, s, len, span, wallLen, wallSpan, y, K, yw = y - ROOF.t) {
  const { t, slope } = ROOF, U0 = -0.042, U1 = Math.max(1, Math.round(len / 3)) * 3 - 0.042, hs = span / 2, hw = wallSpan / 2, L = len / 2, wl = wallLen / 2, R = y + slope * hs, top = z => R - slope * Math.abs(z), sl = Math.hypot(hs, slope * hs);
  S.at().use('roofTile').brush(s.roofTint); S.quad([-L, y, hs], [L, y, hs], [L, R, 0], [-L, R, 0], [U0, 0, U1, 0, U1, sl, U0, sl], 0.92, 0.92, 1, 1).quad([L, y, -hs], [-L, y, -hs], [-L, R, 0], [L, R, 0], [U0, 0, U1, 0, U1, sl, U0, sl], 0.92, 0.92, 1, 1);
  S.use('plaster').brush(s.trim).grad(0.85, 1); S.quad([-L, y - t, hs], [L, y - t, hs], [L, y, hs], [-L, y, hs]).quad([L, y - t, -hs], [-L, y - t, -hs], [-L, y, -hs], [L, y, -hs]); for (const q of [1, -1]) S.quad([-L * q, y - t, q * hw], [L * q, y - t, q * hw], [L * q, y - t, q * hs], [-L * q, y - t, q * hs], null, 0.62); // saçak altı
  for (const q of [1, -1]) {
    const x = q * L, xw = q * wl, F = (a, b, c, d, k = 1) => (q > 0 ? S.quad(a, b, c, d, null, k) : S.quad(b, a, d, c, null, k)); S.use('plaster').brush(s.trim);
    for (const e of [1, -1]) { const f = (z, yy) => [x, yy, z * e], A = [f(hs, y - t), f(hw, y - t), f(hw, top(hw)), f(hs, y)], B = [f(hw, top(hw) - t), f(0, R - t), f(0, R), f(hw, top(hw))]; e > 0 ? (F(...A), F(...B)) : (F(A[1], A[0], A[3], A[2]), F(B[1], B[0], B[3], B[2])); const g = (xx, z, yy) => [xx, yy, z * e], U = [g(x, hw, top(hw) - t), g(xw, hw, top(hw) - t), g(xw, 0, R - t), g(x, 0, R - t)]; e > 0 === q > 0 ? S.quad(...U, null, 0.6) : S.quad(U[1], U[0], U[3], U[2], null, 0.6); }
    S.use(s.wall).brush(s.color); const p = [[-hw, yw], [hw, yw], [hw, top(hw) - t], [0, R - t], [-hw, top(hw) - t]]; S.within(xw, 0, 0, q * Math.PI / 2, () => { S.poly(p, 0, true);
      if (wallSpan > 5) { S.use('plaster').brush(s.trim); const yy = y + slope * hw * 0.4; S.box(-0.42, 0.42, yy - 0.4, yy + 0.4, 0, 0.05, 'k'); S.use('fx').brush(s.shut, { gloss: 0.3 }).box(-0.31, 0.31, yy - 0.3, yy + 0.3, 0.05, 0.062, 'k'); K.detail('pancur', S.frame(0, yy - 0.3, 0.06, 0, 0, 0, 0.62, 0.6, 1), s.shut); } });
  }
  S.at().use('roofTile').brush(s.roofTint).grad(0.86, 0.86); cap(S, [-L, R - 0.03, 0], [L, R - 0.03, 0]); for (const x of [-L + 0.07, L - 0.07]) for (const e of [1, -1]) cap(S, [x, y - 0.03, e * hs], [x, R - 0.03, 0], 0.075);
  for (const e of [0, Math.PI]) eaveTiles(S, K, s, S.frame(0, y, 0, e), len, hs); return R;
}
/** Mahya kiremidi sırası: yarım boru. */
function cap(S, a, b, r = 0.11) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.divideScalar(L); const s = new THREE.Vector3(0, 1, 0).cross(d).normalize(), u = d.clone().cross(s), n = 5, V = [];
  for (let i = 0; i <= n; i++) { const t = Math.PI * i / n, c = Math.cos(t), q = Math.sin(t), N = [s.x * c + u.x * q, s.y * c + u.y * q, s.z * c + u.z * q]; V.push([S.v(a[0] + N[0] * r, a[1] + N[1] * r, a[2] + N[2] * r, ...N, 0, i * 0.06, 0.85), S.v(b[0] + N[0] * r, b[1] + N[1] * r, b[2] + N[2] * r, ...N, L, i * 0.06, 0.85)]); }
  for (let i = 0; i < n; i++) { S.tri(V[i][0], V[i + 1][1], V[i][1]); S.tri(V[i][0], V[i + 1][0], V[i + 1][1]); }
}
function eaveTiles(S, K, s, M, len, hs) { const n = Math.max(1, Math.round(len / 3)), w = len / n; for (let i = 0; i < n; i++) K.detail('sacakKiremit', M.clone().multiply(compose(new THREE.Matrix4(), -len / 2 + (i + 0.5) * w, 0, hs, 0, 0, 0, w / 3, 1, 1)), s.roofTint); }

function hipRoof(S, s, w, d, y, K, ridgeAxis) {
  const alongX = ridgeAxis ? ridgeAxis === 'x' && w >= d || w >= d : w >= d, L = alongX ? w : d, Sp = alongX ? d : w, h = Sp / 2, R = y + ROOF.slope * h, g = Math.max(0, L / 2 - h), sl = Math.hypot(h, ROOF.slope * h), t = ROOF.t;
  const pos = [[-L / 2, y, h], [L / 2, y, h], [L / 2, y, -h], [-L / 2, y, -h], [-g, R, 0], [g, R, 0]], tri = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4];
  S.within(0, 0, 0, alongX ? 0 : Math.PI / 2, () => {
    S.use('roofTile').brush(s.roofTint); const [A, B, C, E, F, G] = pos, q = v => Math.max(1, Math.round(v / 3)) * 3, a = q(L), b = q(Sp), f = a / L, o = -0.042, long = [o, 0, a + o, 0, (L / 2 + g) * f + o, sl, (L / 2 - g) * f + o, sl], short = [o, 0, b + o, 0, b / 2 + o, sl]; S.quad(A, B, G, F, long, 0.92, 0.92, 1, 1).quad(C, E, F, G, long, 0.92, 0.92, 1, 1); S.tri3(B, C, G, short, 0.96).tri3(E, A, F, short, 0.96);
    S.grad(0.86, 0.86); if (g > 0.05) cap(S, [-g, R - 0.03, 0], [g, R - 0.03, 0]); for (const [p, q] of [[A, F], [B, G], [C, G], [E, F]]) cap(S, [p[0], p[1] - 0.04, p[2]], [q[0], q[1] - 0.04, q[2]], 0.09);
    const X = L / 2; S.at().use('plaster').brush(s.trim).grad(0.85, 1).box(-X, X, y - t, y, -h, h, 't'); for (const [a, len, off] of [[0, L, h], [Math.PI, L, h], [Math.PI / 2, Sp, X], [-Math.PI / 2, Sp, X]]) eaveTiles(S, K, s, S.frame(0, y, 0, a), len, off);
    K.surface(pos.flat(), tri, 'tile', S.base); const hy = y + (R - y) * 0.4, k = 0.55; K.block(S.base, L * k, Sp * k, y - t, hy); // kamera çatı arasına girmesin
  }); return R;
}

export function buildHouse(o, K) {
  const lite = K.lite; // düşük ayar: duvarın yakın ve uzak hâli ayrıdır
  const { x, y, z, w, d, floors = 2, yaw = 0, roof = 'gable', foundation = 1.5, shop = null, ridge = 'x', plain = [], hide = {}, props = true } = o, s = persona(o), r = s.r, more = rng((o.seed ?? 1) * 131 + 7), S = new Sculpt(); // more: sonradan eklenen ayrıntının kendi çekilişi, evin geri kalanını kaydırmaz
  s.shutters = o.shutters ?? (s.kind !== 'yeni' || r.chance(0.5)); s.bandColor = r.chance(0.4) ? s.shut : s.trim; s.ironColor = r.pick([IRON, IRON, WHITE, '#2f6350']);
  const eave = floors * FLOOR_H, wt = roof === 'flat' ? eave : eave - ROOF.t; // yerel yükseklikler; y en sonda eklenir
  const pay = Math.abs(Math.round(o.seed ?? 1)) % 2 ? 0.02 : 0, sacak = eave - pay, tas = 2 * (ROOF.eave - pay); // bitişik evlerin tohumu ardışıktır: çatıları aynı düzleme düşüp birbirini titretmesin
  const W0 = new THREE.Matrix4(); compose(W0, x, y, z, yaw); K = K.local(W0, yaw, y); K.solid(0, 0, w, d, -foundation, wt, 'stone', 0, 0);
  const wantBal = o.balcony ?? (floors > 1 && s.kind !== 'cumba' && r.chance(0.5)), wantCum = floors > 1 && !wantBal && o.cumba !== false && (o.cumba || s.kind === 'cumba');
  const sides = [['front', 0, w, d / 2], ['back', Math.PI, w, d / 2], ['left', Math.PI / 2, d, w / 2], ['right', -Math.PI / 2, d, w / 2]];
  for (const [name, a, W, half] of sides) S.within(Math.sin(a) * half, 0, Math.cos(a) * half, a, () => {
    const front = name === 'front', blind = plain.includes(name) || o.mural?.face === name, low = (hide[name] ?? -1e9) - y, n = Math.max(1, Math.floor((W - 0.3) / (front ? 2.2 : 2.7))), sp = W / n, o2 = { yaw: a, half, lite, W }, u = i => -W / 2 + (i + 0.5) * sp, dw = Math.min(s.kind === 'rum' ? 1.3 : 1.12, W - 0.9);
    const dc = n > 2 ? (s.kind === 'rum' ? n >> 1 : r.int(0, n - 1)) : r.int(0, n - 1), bc = wantBal && front ? (n > 2 ? r.int(0, n - 1) : r.int(0, n - 1)) : -1, cw = wantCum && front ? Math.min(W - 0.9, n > 2 ? sp * 2 - 0.5 : Math.max(2.3, sp)) : 0, cc = cw ? (n > 2 ? clamp(u(dc), -W / 2 + cw / 2 + 0.3, W / 2 - cw / 2 - 0.3) : 0) : 0;
    for (let f = 0; f < floors; f++) {
      const y0 = f * FLOOR_H, y1 = f === floors - 1 ? wt : y0 + FLOOR_H, kb = f ? 0.97 : 0.8, kt = f === floors - 1 ? 0.88 : 1;
      if (y1 <= low + 0.05) continue; // duvara ya da komşuya yaslanan yüz (hide: bu kotun altı görünmez)
      if (f === 0 && front && shop) { shopFront(S, K, s, W, 0, o, o2, floors > 1 && (bc >= 0 || cw > 0)); continue; }
      const ops = [], flat = [], cum = cw && f === 1;
      if (!blind) for (let i = 0; i < n; i++) {
        const c = u(i), hw = s.winW / 2; if (cum && c + hw + 0.2 > cc - cw / 2 && c - hw - 0.2 < cc + cw / 2) continue;
        if (front && f === 0 && i === dc) { ops.push({ type: 'kapi', x0: c - dw / 2, x1: c + dw / 2, y0: 0, y1: 2.5 }); continue; }
        if (f >= 1 && i === bc && (f === 1 || s.kind === 'yeni')) { ops.push({ type: 'balkon', x0: c - 0.5, x1: c + 0.5, y0, y1: y0 + 2.2, c }); continue; }
        if (!front && r.chance((name === 'back' ? 0.3 : 0.45) + (floors > 2 ? 0.12 : 0))) { if (more.chance(0.7) && (f || i < n - 1)) flat.push({ x0: c - hw, x1: c + hw, y0: y0 + s.sill, y1: y0 + s.sill + s.winH }); continue; } // alt katın son gözünde su saati durur
        const low = !front && f === 0 && r.chance(0.4), h = low ? 0.7 : s.winH, b = low ? 1.55 : s.sill; ops.push({ type: 'pencere', x0: c - hw, x1: c + hw, y0: y0 + b, y1: y0 + b + h });
      }
      const iki = lite && !blind, golge = f === floors - 1 && (roof === 'hip' || (roof === 'gable' && (front || name === 'back') === (ridge !== 'z'))) ? 0.38 : 0; // saçağın altında duvarın son 38 cm'i yukarı doğru kararır
      S.use(s.wall + (iki ? '@yakin' : '')).brush(s.color); wallStrip(S, -W / 2, W / 2, y0, y1 - golge, ops, kb, golge ? 1 : kt); if (golge) S.at().grad(1, 0.5).rect(-W / 2, W / 2, y1 - golge, y1).grad();
      // Uzakta duvar, camların hemen arkasından geçen tek parçadır: pencere üstündeki ince parçalar düşüp delik açmaz, üçgen de azalır. Üstte ve dükkânın üstünde biraz uzar ki girinti aralık bırakmasın
      if (iki) S.use(s.wall + '@uzak').within(0, 0, -D - 0.02, 0, () => wallStrip(S, -W / 2, W / 2, f === 1 && front && shop ? y0 - 0.3 : y0, f === floors - 1 && roof !== 'flat' ? y1 + 0.1 : y1, ops.filter(p => p.type === 'kapi'), kb, kt));
      for (const p of ops) {
        const c = (p.x0 + p.x1) / 2; if (p.type === 'kapi') doorUnit(S, K, s, p, o2);
        else if (p.type === 'balkon') { S.use(s.wall).brush(s.color); reveal(S, p, D); surround(S, s, p, 0, false); glazing(S, s, p, { cols: 2, bars: 2 }); const lw = 0.5, bw = Math.min(sp - 0.1, 2.4), cx = clamp(c, -W / 2 + bw / 2, W / 2 - bw / 2); if (s.shutters) for (const q of [-1, 1]) leaf(S, K, s, q < 0 ? p.x0 - 0.09 : p.x1 + 0.09, p.y0 + 0.02, p.y1, q, lw, r.range(0.1, 0.5), 0.055); balcony(S, K, s, cx, bw, y0, o2, f === 1 && !!shop); }
        else windowUnit(S, K, s, p, { rich: front && f < 2, room: sp, ground: f === 0, edge: W / 2 - Math.abs(c) });
      }
      for (const p of flat) flatWindow(S, s, p, more);
      if (cum) { cumba(S, K, s, cc, cw, y0, y0 + FLOOR_H, o2, !!shop); }
      if (s.course && f > 0 && (front || s.stone)) { S.at().use('plaster').brush(s.trim).grad(); if (!(cum)) S.box(-W / 2 - 0.05, W / 2 + 0.05, y0 - 0.08, y0 + 0.06, 0, 0.055, 'k'); }
    }
    if (wt <= low + 0.05) return;
    // Subasman ve temel. Köşede yan yüz çizilmez: komşu cephenin subasmanı aynı düzlemdedir, ikisi birbirini titretir
    S.at().use('stoneWall').brush('#ffffff').grad(0.7, 0.86); const e = 0.022; const gaps = front ? (shop ? null : [u(dc) - dw / 2 - 0.06, u(dc) + dw / 2 + 0.06]) : []; if (gaps) { const xs = [-W / 2 - e, ...gaps, W / 2 + e]; for (let i = 0; i < xs.length; i += 2) S.box(xs[i], xs[i + 1], 0, 0.42, 0, e, 'kblr'); } // kapı yanında ucu sövenin içinde kalır
    S.grad(0.6, 0.78); S.box(-W / 2 - e, W / 2 + e, -foundation, gaps ? 0 : -0.012, 0, e, gaps ? 'kblrt' : 'kblr');
    if (!s.quoins) cornerStrips(S, s, W, front && shop ? FLOOR_H : 0.42, wt); else if (front) quoins(S, s, W, 0.42, wt); else if (name !== 'back') quoins(S, s, W, 0.42, wt, s.stone);
    if (front && roof !== 'flat') { S.at().use('plaster').brush(s.trim).grad(0.95, 0.85).box(-W / 2 - 0.02, W / 2 + 0.02, wt - 0.2, wt, 0, 0.1, 'kt'); if (s.kind === 'rum') for (let i = 0, m = Math.round(W / 0.7); i < m; i++) { const c = -W / 2 + (i + 0.5) * W / m; S.box(c - 0.07, c + 0.07, wt - 0.32, wt - 0.2, 0, 0.09, 'ktb'); } }
    // Duvar eklentileri
    if (props && !front && !blind) {
      if (r.chance(0.45)) { const c = u(r.int(0, n - 1)), yy = (floors - 1) * FLOOR_H + 0.02; K.detail('klima', S.frame(c, yy, 0.02), '#ffffff'); K.solid(c, 0.2, 0.84, 0.36, yy, yy + 0.58, 'metal', a, half); }
      if (r.chance(0.35)) { S.at().use('fx').brush('#e3b32a', { gloss: 0.4 }); const c = W / 2 - 0.2; S.beam(c, 0.3, 0.05, c, wt - 0.25, 0.05, 0.045, 0.045, false).beam(c, 1.1, 0.05, c - 0.35, 1.1, 0.05, 0.04, 0.04, false); S.brush('#cfcabb').box(c - 0.62, c - 0.3, 0.85, 1.35, 0, 0.16, 'k'); K.solid(c - 0.46, 0.08, 0.32, 0.16, 0.85, 1.35, 'metal', a, half); }
    }
    if (front && r.chance(0.75)) { S.at().use('fx').brush(r.pick(['#8d6a4c', '#b9b5ab', '#6b7a7a']), { gloss: 0.4 }).beam(W / 2 - 0.09, 0.15, 0.07, W / 2 - 0.09, wt - 0.05, 0.07, 0.08, 0.08, false); }
  });
  // Çatı
  let ridgeY = eave, topY = eave;
  if (roof === 'gable') {
    const rot = ridge === 'z', len = rot ? d : w, sp = rot ? w : d, a = rot ? Math.PI / 2 : 0; S.within(0, 0, 0, a, () => { ridgeY = gableRoof(S, s, len + 2 * ROOF.verge, sp + tas, len, sp, sacak, K, wt); }); topY = ridgeY;
    K.profile(0, 0, len + 2 * ROOF.verge, sp + tas, sacak - ROOF.t, [sacak, ridgeY, sacak], 'tile', a, 0); if (props) roofProps(S, K, s, len, sp, sacak, a, pay);
  } else if (roof === 'hip') { ridgeY = topY = hipRoof(S, s, w + tas, d + tas, sacak, K, ridge); if (props && r.chance(0.7)) { const cx = (w / 2 - 0.7) * (r.chance(0.5) ? 1 : -1), cz = -d / 2 + 0.7; chimney(S, K, s, cx, cz, eave - 0.1, eave + 1.5, 0); } }
  else {
    // Damlar iniş yeridir ve üst mahalleden hep görünür: pişmiş toprak döşeme, çevresinde açık taş kenar (6 mm üstte, çarpışması yok)
    const ph = o.parapet ?? 0.25, X = w / 2, Z = d / 2, b = 0.34, e = eave + 0.006, slab = (x0, x1, z0, z1, h) => S.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], [x0, z1, x1, z1, x1, z0, x0, z0]); S.at().grad().use('cobble').brush('#f2a27a'); slab(-X, X, -Z, Z, eave);
    S.use('marble').brush('#efe6d4'); slab(-X, X, Z - b, Z, e); slab(-X, X, -Z, -Z + b, e); slab(-X, -X + b, -Z + b, Z - b, e); slab(X - b, X, -Z + b, Z - b, e);
    if (ph > 0) for (const [cx, cz, pw, pd] of [[0, d / 2 - 0.1, w, 0.2], [0, -d / 2 + 0.1, w, 0.2], [w / 2 - 0.1, 0, 0.2, d - 0.4], [-w / 2 + 0.1, 0, 0.2, d - 0.4]]) { S.use(s.wall).brush(s.color).grad(0.9, 1).box(cx - pw / 2, cx + pw / 2, eave, eave + ph - 0.05, cz - pd / 2, cz + pd / 2, 'tb'); S.use('plaster').brush(s.trim).box(cx - pw / 2 - 0.03, cx + pw / 2 + 0.03, eave + ph - 0.05, eave + ph, cz - pd / 2 - 0.03, cz + pd / 2 + 0.03); K.solid(cx, cz, pw + 0.06, pd + 0.06, eave, eave + ph, 'stone', 0, 0); }
    else S.use('plaster').brush(s.trim).box(-w / 2 - 0.05, w / 2 + 0.05, eave - 0.12, eave, -d / 2 - 0.05, d / 2 + 0.05, 't');
    topY = eave + Math.max(0, ph); if (props) terraceProps(S, K, s, w, d, eave);
  }
  K.emit(S, W0); return { eaveY: y + eave, ridgeY: y + ridgeY, topY: y + topY, tris: S.tris() };
}

function chimney(S, K, s, cx, cz, y0, y1, a) {
  S.at().use(s.stone ? 'stoneWall' : 'plaster').brush(s.stone ? '#ffffff' : s.color).grad(0.85, 1); const h = 0.29; S.box(cx - h, cx + h, y0, y1 - 0.25, cz - h, cz + h, 'bt'); S.use('plaster').brush(s.trim).grad().box(cx - h - 0.05, cx + h + 0.05, y1 - 0.25, y1 - 0.17, cz - h - 0.05, cz + h + 0.05);
  S.use('fx').brush(DARK).box(cx - 0.2, cx + 0.2, y1 - 0.17, y1 - 0.02, cz - 0.2, cz + 0.2, 'tb'); S.use('roofTile').brush(s.roofTint); const e = 0.36; for (const q of [1, -1]) S.quad([cx - e * q, y1 - 0.04, cz + 0.32 * q], [cx + e * q, y1 - 0.04, cz + 0.32 * q], [cx + e * q, y1 + 0.13, cz], [cx - e * q, y1 + 0.13, cz]); S.use('fx').brush('#8c4a2c'); for (const q of [1, -1]) { const x = cx + q * e, t = [[x, y1 - 0.04, cz + 0.32 * q], [x, y1 - 0.04, cz - 0.32 * q], [x, y1 + 0.13, cz]]; S.tri3(...t); S.tri3(t[1], t[0], t[2]); }
  K.solid(cx, cz, 0.68, 0.68, y0, y1 + 0.1, 'stone', a, 0);
}
/** Beşik çatı eklentileri kalkan duvarına yakın durur; orta hat sürüş için boş kalır. */
function roofProps(S, K, s, len, sp, y, a, pay = 0) {
  const r = s.r, q = r.chance(0.5) ? 1 : -1, e = r.chance(0.5) ? 1 : -1, hs = sp / 2 + ROOF.eave - pay, at = z => y + ROOF.slope * (hs - Math.abs(z)), kind = r();
  S.within(0, 0, 0, a, () => {
    if (kind < 0.75) { const z = e * sp * 0.24; chimney(S, K, s, q * (len / 2 - 0.55), z, at(z) - 0.3, at(0) + 0.55, a); }
    if (r.chance(0.55)) antenna(S, K, -q * (len / 2 - 0.3), -e * sp * 0.2, at(sp * 0.2), a, r);
    if (r.chance(0.32) && len > 6) solar(S, K, -q * (len / 2 - 1.35), sp * 0.25, at(sp * 0.25), a);
  });
}
function antenna(S, K, x, z, y, a, r) { K.detail('anten', S.frame(x, y - 0.1, z, r() * 1.5), '#ffffff'); K.pole(x, z, 0.05, y - 0.2, y + 1.8, a); }
/** Güneş enerjisi: eğik panel + yatay silindir tank. */
function solar(S, K, x, z, y, a) { const base = y - 0.35; K.detail('gunesEnerjisi', S.frame(x, base, z), '#ffffff'); K.solid(x, z - 0.6, 2, 0.52, base, base + 1.68, 'metal', a, 0); K.profile(x, z + 0.25, 2, 1.25, base, [base + 1.25, base + 0.55], 'metal', a, 0); }
/** Düz teras: eşyalar yalnızca arka köşelerde, sürüş alanı açık. */
function terraceProps(S, K, s, w, d, y) {
  const r = s.r, q = r.chance(0.5) ? 1 : -1; if (Math.min(w, d) < 5) return; if (r.chance(0.6)) solar(S, K, q * (w / 2 - 1.45), -d / 2 + 1.25, y + 0.35, 0);
  if (r.chance(0.5)) { const x = -q * (w / 2 - 0.8), z = -d / 2 + 0.85; S.at(x, y, z).use('fx').brush('#2b5f9e', { gloss: 0.5 }).lathe([[0.45, 0], [0.5, 0.1], [0.5, 0.95], [0.42, 1.12], [0.15, 1.2], [0.15, 1.26]], 14, { cap1: true }); S.at(); K.pole(x, z, 0.5, y, y + 1.2, 0); }
  if (r.chance(0.6)) antenna(S, K, -q * (w / 2 - 0.3), -d / 2 + 0.3, y + 0.1, 0, r);
}
