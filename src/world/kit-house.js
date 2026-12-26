import * as THREE from 'three';
import { rng, clamp } from '../core/math.js';
import { Sculpt, compose } from './kit-mesh.js';
/**
 * Şehrin ev üreteci. Yerel eksen: ön cephe +z, +x evin solu. Cepheler ayrı çerçevelerde çizilir:
 * her cephede x sağa, y yukarı, z = 0 duvar yüzü, +z dışarı. Böylece dört cephe aynı kodla kurulur.
 */
export const FLOOR_H = 3, ROOF = { slope: 0.4, eave: 0.35, verge: 0.12, t: 0.14 };
const WALLS = ['#fbf7ee', '#fbf7ee', '#f8f1e0', '#f5ecd8', '#f3e2bd', '#eccf9d', '#eccbb8', '#d3dfde', '#dde0c8', '#e8bd92'];
const SHUTTERS = ['#2d6ea6', '#23608f', '#4b8bb0', '#3f7a5c', '#2f6350', '#6d9a86', '#7c2f34', '#8f4038', '#7d5232', '#e6dfcd'];
const DOORS = ['#2d6ea6', '#1f4f74', '#3f7a5c', '#7c2f34', '#6b4429', '#8a5a35', '#335a4a', '#a8432c'];
const TRIMS = ['#d3c6ad', '#ded3bf', '#c8baa0', '#e4ddcf', '#bfb29b']; // küfeki ve mermer: hardal sarısına kaçarsa mukavva gibi durur
const ROOFTINT = ['#ffffff', '#efe0d3', '#dccabb', '#fff3e6', '#cfc3b6']; // yenisi kızıl, eskisi yosunlu ve boz
const TENTE = ['#c8502b', '#1747a6', '#2f6350', '#7c2f34', '#e0a526'];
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
 * o.tone ({ wall, shut, door, trim, base, awn }): yerleşimi bilenin (planHouses) seçtiği renkler; base etekteki boya kuşağı, awn tente. Ev çekilişlerini yine
 * sırayla yapar, yalnız renkleri değişir: pencere, balkon yerleri ve onlara bağlı çarpışma aynı kalır.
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
  if (o.tone) { s.shut = o.tone.shut; s.door = o.tone.door; if (o.tone.trim) s.trim = o.tone.trim; } s.base = o.tone?.base || (stone ? 0 : mixHex(s.color, '#7a6a58', 0.42)); s.awn = o.tone?.awn; s.shut = faded(s.shut, i); s.door = faded(s.door, i + 0.5); s.no = i;
  s.winW = s.tall ? 0.95 : r.range(0.95, 1.1); s.winH = s.tall ? r.range(1.6, 1.75) : r.range(1.25, 1.4); s.sill = s.tall ? 0.72 : 0.95; return s;
}

/** Boşluklu duvar şeridi. ops: [{x0,x1,y0,y1}] soldan sağa, çakışmasız. Denizliğin altındaki parça yukarıdan aşağı açılır: yağmurun bıraktığı iz. */
function wallStrip(S, x0, x1, y0, y1, ops, kb, kt) {
  S.at().grad(kb, kt); let x = x0; const k = y => kb + (kt - kb) * (y - y0) / (y1 - y0);
  for (const o of ops) { if (o.x0 > x + 1e-4) S.rect(x, o.x0, y0, y1); if (o.y0 > y0 + 1e-4) S.grad(kb, k(o.y0) * 0.88).rect(o.x0, o.x1, y0, o.y0); if (o.y1 < y1 - 1e-4) S.grad(k(o.y1), kt).rect(o.x0, o.x1, o.y1, y1); S.grad(kb, kt); x = o.x1; }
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
  const f = 0.055, z1 = -D + 0.05, bar = rich ? bars : 1, two = !rich || cols > 1; S.brush(s.frame, { gloss: 0.4 }).rect(x0, x0 + f, y0, y1, z1).rect(x1 - f, x1, y0, y1, z1).rect(x0 + f, x1 - f, y0, y0 + f, z1).rect(x0 + f, x1 - f, y1 - f, y1, z1); // çubukların yanakları telefonda seçilmez: yalnız yüzleri
  if (two) S.rect((x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, y0 + f, y1 - f, z1); for (let i = 1; i <= bar; i++) { const y = y0 + (y1 - y0) * (i === bar ? 0.7 : i / (bar + 1)); S.rect(x0 + f, x1 - f, y - 0.02, y + 0.02, z1 - 0.004); }
}
/** Tek kepenk kanadı: menteşe x'te, dir yönüne açılır; angle duvardan ayrılma açısı. */
function leaf(S, K, s, x, y0, y1, dir, w, angle, z) {
  S.at(x, y0, z, -dir * angle).use('fx').brush(s.shut, { gloss: 0.35 }).grad(0.86, 1); const a = Math.min(0, dir * w), b = Math.max(0, dir * w);
  S.box(a, b, 0, y1 - y0, 0, 0.04, z > 0 ? 'kb' : 'kbtlr'); K.detail('pancur', S.frame(x, y0, z, -dir * angle).multiply(compose(new THREE.Matrix4(), (a + b) / 2, 0, 0.04, 0, 0, 0, w, y1 - y0, 1)), s.shut); S.at();
}
/** Bir pencere: girinti, doğrama, söve, kepenk ya da demir parmaklık, saksı. */
function windowUnit(S, K, s, o, { rich, room, ground, edge }) {
  const r = s.r, rise = s.arch && rich ? (o.x1 - o.x0) * 0.32 : 0, w = o.x1 - o.x0, lw = w / 2 - 0.005, closed = o.shut === 2;
  S.use(s.wall).brush(s.color); reveal(S, o, D, rise); surround(S, s, o, rise, true, rich);
  const sh = o.y1 - rise * 0.55;
  if (closed && !rise) { leaf(S, K, s, o.x0 + 0.004, o.y0 + 0.02, o.y1 - 0.01, 1, lw, 0, -0.07); leaf(S, K, s, o.x1 - 0.004, o.y0 + 0.02, o.y1 - 0.01, -1, lw, 0, -0.07); return; }
  glazing(S, s, o, { rich, cols: 2, bars: s.tall ? 2 : 1 });
  const off = s.surround === 'stone' ? 0.09 : 0.04, need = w + 2 * (lw + off) + 0.06;
  if (o.shut === 1 && room >= need && edge >= w / 2 + lw + off) for (const dir of [-1, 1]) leaf(S, K, s, (dir < 0 ? o.x0 - off : o.x1 + off), o.y0 + 0.01, sh, dir, lw, r.range(0.04, 0.22), 0.055);
  else if (ground && rich) K.detail('parmaklik', S.frame((o.x0 + o.x1) / 2, o.y0, 0.02, 0, 0, 0, w, o.y1 - rise * 0.6 - o.y0, 1), IRON);
  if (rich && !ground && r.chance(0.4)) K.detail('cicekKutusu', S.frame((o.x0 + o.x1) / 2, o.y0, 0.1, 0, 0, 0, w / 1, 1, 1), r.pick(['#d8352f', '#e2557f', '#f2f0ea', '#c72a78']));
}

/** Duvarı kesmeyen yassı pencere: üst katların, yan ve arka yüzlerin penceresi (18-26 üçgen). Camın üstüne ve bir yanına düşen koyu şerit onu girintili gösterir. Kapalı kepenkli ya da kepenkleri iki yana açık. */
function flatWindow(S, s, o, r) {
  const { x0, x1, y0, y1 } = o, w = x1 - x0, m = (x0 + x1) / 2, open = o.shut === 1; surround(S, s.surround === 'none' ? { ...s, surround: 'band', bandColor: s.trim } : s, o, 0, true, false); S.at().use('fx');
  if (o.shut === 2) { S.brush(s.shut, { gloss: 0.3 }).grad(0.84, 1).rect(x0, m - 0.012, y0, y1, 0.02).rect(m + 0.012, x1, y0, y1, 0.02).brush(DARK).grad().rect(m - 0.012, m + 0.012, y0, y1, 0.015); return; }
  pane(S, s, o, 0.012, r.chance(0.4)); S.brush(s.frame, { gloss: 0.4 }).grad().rect(m - 0.03, m + 0.03, y0, y1, 0.018).rect(x0, x1, y0 + (y1 - y0) * 0.68 - 0.022, y0 + (y1 - y0) * 0.68 + 0.022, 0.018).brush('#15191b').rect(x0, x1, y1 - 0.13, y1, 0.022).rect(x0, x0 + 0.07, y0, y1 - 0.13, 0.022);
  if (open) S.brush(s.shut, { gloss: 0.3 }).grad(0.84, 1).rect(x0 - 0.13 - w / 2, x0 - 0.13, y0, y1, 0.045).rect(x1 + 0.13, x1 + 0.13 + w / 2, y0, y1, 0.045);
}

/** Kapı: girintili, tablalı kanatlar, vasistas, eşik taşı ve üst alınlık. o2.T katın yüksekliği: alçak katta üçgen alınlık üst pencereye değerdi. */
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
  const p = o2.T < 3.2 && (s.pediment === 'ucgen' || s.pediment === 'sacak') ? 'kornis' : s.pediment, e = 0.2, T = y1 + (rise ? 0.16 : 0.17); S.brush(s.trim).grad(0.95, 1.03);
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
  const no = String(1 + Math.floor(s.r() * 48)); K.sign(p === 'ucgen' ? { matrix: S.frame(x1 + 0.25, y0 + 1.75, 0.092), w: 0.19, h: 0.19, style: 'number', text: no, depth: 0.012 } : { matrix: S.frame(Math.min(x1 + 0.42, o2.W / 2 - 0.16), y0 + 1.75, s.quoins && x1 + 0.54 > o2.W / 2 - 0.5 ? 0.037 : 0.02), w: 0.24, h: 0.24, style: 'number', text: no, depth: 0.02 }); // alınlıklı kapıda yan sütuna, köşeye denk gelirse köşe taşının üstüne çakılır
  if (r.chance(0.7)) K.detail('duvarLambasi', S.frame(x0 - 0.42, y0 + 2.2, 0), '#ffffff');
}

/** Ferforje balkon. yf döşeme üstü. low: altında dükkân tabelası var, konsolsuz. */
function balcony(S, K, s, c, w, yf, o2, low) {
  const dp = 0.95; S.at().use('plaster').brush(s.trim).grad(0.9, 1); S.box(c - w / 2, c + w / 2, yf - 0.13, yf, 0, dp, 'k');
  if (!low) for (const x of [c - w / 2 + 0.2, c + w / 2 - 0.36]) S.at(x, 0, 0, 0).use('plaster').faces([ // taş konsol
    [[0, yf - 0.6, 0.02], [0.16, yf - 0.6, 0.02], [0.16, yf - 0.42, 0.22], [0, yf - 0.42, 0.22]], [[0, yf - 0.42, 0.22], [0.16, yf - 0.42, 0.22], [0.16, yf - 0.13, dp - 0.25], [0, yf - 0.13, dp - 0.25]],
    [[0, yf - 0.6, 0.02], [0, yf - 0.42, 0.22], [0, yf - 0.13, dp - 0.25], [0, yf - 0.13, 0]], [[0.16, yf - 0.6, 0.02], [0.16, yf - 0.13, 0], [0.16, yf - 0.13, dp - 0.25], [0.16, yf - 0.42, 0.22]]], 0.1);
  const a = c - w / 2 + 0.04, b = c + w / 2 - 0.04, z = dp - 0.04, h = 0.95; S.at().use('fx').brush(s.ironColor, { gloss: 0.5 });
  S.box(a - 0.02, b + 0.02, yf + h - 0.04, yf + h, z - 0.025, z + 0.025, 'klr').rect(a, b, yf + 0.08, yf + 0.1, z); for (const x of [a, b]) S.box(x - 0.025, x + 0.025, yf + h - 0.04, yf + h, 0, z, 'fkb').box(x - 0.02, x + 0.02, yf, yf + h + 0.06, z - 0.02, z + 0.02, 'kb');
  K.detail('ferforje', S.frame(c, yf, z, 0, 0, 0, b - a, 1, 1), s.ironColor); K.detail('ferforje', S.frame(a, yf, z / 2, Math.PI / 2, 0, 0, z, 1, 1), s.ironColor); K.detail('ferforje', S.frame(b, yf, z / 2, Math.PI / 2, 0, 0, z, 1, 1), s.ironColor);
  K.solid(c, dp / 2, w, dp, yf - 0.13, yf, 'stone', o2.yaw, o2.half); K.solid(c, z, w - 0.04, 0.05, yf, yf + h, 'metal', o2.yaw, o2.half, true); for (const x of [a, b]) K.solid(x, z / 2, 0.05, z, yf, yf + h, 'metal', o2.yaw, o2.half, true);
  for (const [x, p] of [[a + 0.28, 0.75], [b - 0.28, 0.6], [c, w > 3 ? 0.7 : 0]]) if (s.r.chance(p)) K.detail('saksi', S.frame(x, yf, z - 0.28, s.r() * 6, 0, 0, 0.75), s.r.pick(['#d8352f', '#e2557f', '#c72a78', '#f4f1e8']));
}

/** Cumba: birinci kattan taşan ahşap/sıvalı oda. */
function cumba(S, K, s, c, w, y0, y1, o2, low) {
  const pr = 0.75, a = c - w / 2, b = c + w / 2, wood = s.r.chance(0.6), yb = y0 + 0.02, yt = y1 - 0.34, base = wood ? s.shut : s.color, wall = o2.near('plaster');
  const n = w > 2.9 ? 3 : 2, ww = (w - 0.3) / n - 0.14, ops = []; for (let i = 0; i < n; i++) { const x = a + 0.15 + (w - 0.3) * (i + 0.5) / n; ops.push({ x0: x - ww / 2, x1: x + ww / 2, y0: yb + 0.92, y1: yt - 0.3 }); }
  const paint = () => (wood ? S.use('fx').brush(base, { gloss: 0.3 }) : S.use(wall).brush(base));
  const sub = { ...s, surround: 'none', shutters: false, frame: wood ? WHITE : s.frame };
  const side = (x0, x1, win) => { paint(); wallStrip(S, x0, x1, yb, yt, win, 0.9, 1); for (const o of win) { paint(); reveal(S, o, D); glazing(S, sub, o, { rich: true, cols: 1, bars: 1 }); } };
  S.within(0, 0, pr, 0, () => { side(a, b, ops); if (wood) { S.at().use('fx').brush(WHITE, { gloss: 0.3 }).grad(); for (const y of [yb, yb + 0.8, yt - 0.18]) S.box(a - 0.03, b + 0.03, y, y + 0.1, 0, 0.04, 'klr'); for (let i = 0; i <= n; i++) { const x = a + 0.06 + (w - 0.12) * i / n; S.rect(x - 0.06, x + 0.06, yb + 0.1, yt - 0.18, 0.025); } for (const o of ops) S.rect(o.x0 + 0.06, o.x1 - 0.06, yb + 0.22, yb + 0.68, 0.02); } });
  for (const q of [-1, 1]) S.within(c + q * w / 2, 0, pr / 2, q * Math.PI / 2, () => side(-pr / 2, pr / 2, [{ x0: -0.2, x1: 0.2, y0: yb + 0.92, y1: yt - 0.3 }]));
  S.at().use('fx').brush('#6b4429').grad(0.75, 0.9); S.quad([a, yb, 0], [b, yb, 0], [b, yb, pr], [a, yb, pr], null, 0.55);
  for (let i = 0; i <= n; i++) { const x = a + 0.12 + (w - 0.24) * i / n; if (low) { S.at().box(x - 0.06, x + 0.06, yb - 0.16, yb, 0.1, pr - 0.06, 'kt'); continue; } S.at(x, 0, 0).tube([[0, yb - 0.75, 0.02], [0, yb - 0.6, 0.2], [0, yb - 0.3, 0.42], [0, yb - 0.02, pr - 0.08]], 0.055, 4, false); }
  const e = 0.14; S.at().use('roofTile').brush(s.roofTint).quad([a - e, yt, pr + e], [b + e, yt, pr + e], [b + e, y1 - 0.14, 0], [a - e, y1 - 0.14, 0], [a, 0, b, 0, b, 0.92, a, 0.92]);
  S.use('plaster').brush(s.trim).grad(); S.box(a - e, b + e, yt - 0.08, yt, 0, pr + e, 'kt'); for (const [x, q] of [[a - e, -1], [b + e, 1]]) q < 0 ? S.tri3([x, yt, 0], [x, yt, pr + e], [x, y1 - 0.14, 0]) : S.tri3([x, yt, pr + e], [x, yt, 0], [x, y1 - 0.14, 0]);
  if (o2.far) { S.use('plaster@uzak').brush(base).grad(0.9, 1).box(a, b, yb, yt, 0, pr, 'ktb').brush(CAM); for (const p of ops) S.rect(p.x0, p.x1, p.y0, p.y1, pr + 0.06); }
  K.solid(c, pr / 2, w, pr, yb, yt - 0.08, 'wood', o2.yaw, o2.half); K.profile(c, (pr + e) / 2, w + 2 * e, pr + e, yt - 0.08, [y1 - 0.14, yt], 'tile', o2.yaw, o2.half);
}

/**
 * Dükkân cephesi: vitrin, camlı kapı, tabela, çizgili tente. over: üstünde balkon ya da cumba var, tabela onun altına sığar.
 * o2.T katın yüksekliği: yüksek zemin katta vitrin büyür, tabelanın üstünde bir sıra küçük pencere (asma kat) kalır. shop.left: kapı solda mı.
 */
function shopFront(S, K, s, W, o, o2, over) {
  const r = s.r, T = o2.T, m = 0.45, H = T > 3.7 ? 2.6 : T < 2.95 ? 2.15 : 2.35, dw = 1.0, doorLeft = o.shop.left ?? r.chance(0.5), a = -W / 2 + m, b = W / 2 - m, dx0 = doorLeft ? a : b - dw, door = { x0: dx0, x1: dx0 + dw, y0: 0, y1: H }, vit = doorLeft ? { x0: a + dw + 0.2, x1: b, y0: 0.5, y1: H } : { x0: a, x1: b - dw - 0.2, y0: 0.5, y1: H };
  const ops = doorLeft ? [door, vit] : [vit, door], shop = typeof o.shop === 'object' ? o.shop : { sign: String(o.shop) }, frame = shop.color || s.door;
  S.use(o2.near(s.wall)).brush(s.color); wallStrip(S, -W / 2, W / 2, 0, T, ops, 0.84, 1); S.use('plaster').brush(s.color); reveal(S, door, 0.3, 0, 0.03);
  // Vitrin içi: derin kutu, raflar ve renkli mallar
  const d = 0.75, { x0, x1, y0, y1 } = vit; S.at().use('fx').brush('#cbb999').grad(); S.quad([x0, y0, 0], [x0, y0, -d], [x0, y1, -d], [x0, y1, 0], null, 0.6, 0.22, 0.12, 0.3); S.quad([x1, y0, -d], [x1, y0, 0], [x1, y1, 0], [x1, y1, -d], null, 0.22, 0.6, 0.3, 0.12);
  S.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -d], [x0, y0, -d], null, 0.85, 0.85, 0.3, 0.3); const back = [0, 0.62, 1.2, y1 - y0]; S.brush('#8a7450', { glow: 1 }); for (let i = 0; i < 3; i++) S.grad(0.5 - i * 0.09, 0.2 - i * 0.04).rect(x0, x1, y0 + back[i], y0 + back[i + 1], -d); // içerisi loştur: her rafın altı bir öncekinden koyu
  const name = (shop.sign + ' ' + (shop.sub || '')).toLowerCase(), kind = shop.kind || (/bike|garage/.test(name) ? 'bisiklet' : /bak(er|ing)|bread|cake|pastr/.test(name) ? 'firin' : /fruit|vegetable|grocer|market/.test(name) ? 'manav' : 'genel' + r.int(0, 2));
  for (const yy of [0.62, 1.2]) { S.brush('#8a6a4c').quad([x0, y0 + yy + 0.03, -0.42], [x1, y0 + yy + 0.03, -0.42], [x1, y0 + yy + 0.03, -d], [x0, y0 + yy + 0.03, -d], null, 0.6, 0.6, 0.25, 0.25).rect(x0, x1, y0 + yy, y0 + yy + 0.03, -0.42); }
  const m2 = Math.max(1, Math.round((x1 - x0 - 0.1) / 1)), mw = (x1 - x0 - 0.1) / m2; for (let i = 0; i < m2; i++) K.detail('mal_' + kind + (i % 2 ? '_b' : ''), S.frame(x0 + 0.05 + (i + 0.5) * mw, y0, 0, 0, 0, 0, mw, 1, 1), '#ffffff'); // iki ayrı diziliş: yan yana raflar aynı görünmez
  S.brush(frame, { gloss: 0.45 }).grad(0.85, 1); const n = Math.max(1, Math.round((x1 - x0) / 1.5)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; S.box(x - 0.035, x + 0.035, y0, y1, -0.05, 0.03, 'ktb'); } S.box(x0 - 0.04, x1 + 0.04, y1 - 0.42, y1 - 0.36, -0.05, 0.03, 'klrt'); S.rect(x0 - 0.08, x1 + 0.08, y0 - 0.42, y0 - 0.06, 0.025); S.use('plaster').brush(s.trim).box(x0 - 0.1, x1 + 0.1, y0 - 0.06, y0, 0, 0.1, 'kb');
  // Camlı kapı
  const z = -0.28; S.use('fx').brush('#465054', { gloss: 1, glow: 0.6 }).grad(1.2, 0.55).rect(door.x0, door.x1, 0, door.y1, z); S.brush(frame, { gloss: 0.45 }).grad(0.85, 1); for (const [p, q, u, v] of [[door.x0, door.x0 + 0.1, 0, door.y1], [door.x1 - 0.1, door.x1, 0, door.y1], [door.x0 + 0.1, door.x1 - 0.1, 0, 0.5], [door.x0 + 0.1, door.x1 - 0.1, 2.0, 2.08]]) S.rect(p, q, u, v, z + 0.05); S.brush('#d3a33c', { gloss: 0.95 }).box(door.x0 + 0.14, door.x0 + 0.18, 0.8, 1.2, z + 0.05, z + 0.1, 'kb');
  // Tabela
  const sw = Math.min(W - 0.5, 4.2), sh = Math.min(over ? 0.42 : 0.56, sw * 0.23), sy = H + (over ? 0.24 : 0.31), awn = shop.awning === false || shop.awning === null ? 0 : typeof shop.awning === 'string' ? shop.awning : s.awn || r.pick(TENTE); S.brush(shop.signColor || frame, { gloss: 0.4 }).grad().box(-sw / 2 - 0.05, sw / 2 + 0.05, sy - sh / 2 - 0.05, sy + sh / 2 + 0.05, 0, 0.12, 'k'); // saçak silmesinin 2 cm önünde
  if (shop.sign) K.sign({ matrix: S.frame(0, sy, 0.13), w: sw, h: sh, style: 'shop', text: shop.sign, sub: shop.sub || '', bg: shop.signColor || frame, fg: shop.signFg, depth: 0.012 });
  if (awn) K.awning(S.frame(0, H + 0.01, 0), W - 0.5, 1.25, awn, 0.3);
  if (T > 3.7) for (let i = 0, k = Math.max(2, Math.floor(W / 2.4)); i < k; i++) { const c = -W / 2 + (i + 0.5) * W / k, q = { x0: c - 0.42, x1: c + 0.42, y0: T - 0.98, y1: T - 0.36 }; flatWindow(S, { ...s, shutters: false }, q, r); if (o2.far) S.use('plaster@uzak').brush(CAM).grad().rect(q.x0, q.x1, q.y0, q.y1, 0.12); }
  if (o2.far) { const e = W / 2 - 0.25; S.use('plaster@uzak').brush('#4a4036').grad(0.9, 0.5).rect(a, b, 0.4, H, 0.1).brush(frame).grad().rect(-sw / 2, sw / 2, sy - sh / 2, sy + sh / 2, 0.14); if (awn) S.brush(mixHex(awn, '#f6f1e4', 0.4)).quad([-e, H - 0.45, 1.2], [e, H - 0.45, 1.2], [e, H, 0.1], [-e, H, 0.1]); }
}

/** Köşe taşları. ya, yb: sol ve sağ köşenin başladığı yükseklik (altı komşuya yaslanır). */
function quoins(S, s, W, ya, yb, y1) {
  S.at().use('plaster').brush(s.trim).grad(); const h = 0.6, p = 0.035;
  for (const [e, y0] of [[-1, ya], [1, yb]]) for (let y = y0, i = 0; y < y1 - 0.1; y += h, i++) { const w = i % 2 ? 0.48 : 0.28, v = Math.min(y1, y + h), k = 0.86 + ((i * 7) % 5) * 0.05; S.grad(k, k); e < 0 ? S.box(-W / 2 - p, -W / 2 + w, y, v, 0, p, 'krtb') : S.box(W / 2 - w, W / 2 + p, y, v, 0, p, 'kltb'); }
}
/** Köşe taşı olmayan evde köşeyi belirten açık renk düz şerit: iki komşu cephenin şeritleri köşede buluşur. */
function cornerStrips(S, s, W, ya, yb, y1) { S.at().use('plaster').brush(s.trim).grad(0.9, 1); const e = 0.018, w = 0.3; if (ya < y1 - 0.1) S.rect(-W / 2 - e, -W / 2 + w, ya, y1, e); if (yb < y1 - 0.1) S.rect(W / 2 - w, W / 2 + e, yb, y1, e); }
/** Sıvanın döküldüğü yer: altından taş görünür, kenarında eski sıvanın açık rengi. */
function bare(S, s, x, y, rx, ry, r) {
  const P = [], n = 7, a0 = r() * 6; for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2, k = r.range(0.68, 1.1); P.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]); } const at = k => P.map(([a, b]) => [x + a * k, y + b * k]);
  S.at().use('plaster@yakin').brush(mixHex(s.color, '#e9dfcd', 0.55)).poly(at(1.16), 0.008, true, 0.94).use('stoneWall@yakin').brush('#e8d6b4').poly(at(1), 0.014, true, 0.9);
}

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

/**
 * Evi kurar. Kat yükseklikleri o.storeys ile verilir (yoksa floors × 3 m). Yüzler: front kapının ve dükkânın yüzü; back arka yüz, o.vista ise denize bakan ikinci
 * gösterişli cephedir. hide[yüz]: bu kotun altı görünmez (istinat duvarına yaslanır). cover[yüz]: [x0, x1, kot] yüzün bu parçası bu kota kadar komşu evle örtülüdür.
 * o.bays, o.door: ön yüzün göz sayısı ve kapının gözü (planı yapan bilir, önünü boş tutar). o.mural: resme ayrılan yüz, penceresiz kalır. o.afis: sokak katının penceresiz, afiş asılan gözü.
 * Telefon yolunda (K.far) duvarın iki hâli vardır: yakındaki ayrıntılı, uzaktaki tek yüz üstüne boyanmış pencere, kapı ve tentedir (batch.js bantları).
 */
export function buildHouse(o, K) {
  const { lite, far } = K, { x, y, z, w, d, yaw = 0, roof = 'gable', foundation = 1.5, shop = null, ridge = 'x', plain = [], hide = {}, cover = {}, props = true } = o, s = persona(o), r = s.r, more = rng((o.seed ?? 1) * 131 + 7), S = new Sculpt(); // more: ayrıntının kendi çekilişi, evin geri kalanını kaydırmaz
  s.shutters = o.shutters ?? (s.kind !== 'yeni' || r.chance(0.5)); s.bandColor = r.chance(0.4) ? s.shut : s.trim; s.ironColor = r.pick([IRON, IRON, WHITE, '#2f6350']);
  const H = o.storeys || Array(o.floors ?? 2).fill(FLOOR_H), floors = H.length, Y = [0]; for (const h of H) Y.push(Y[Y.length - 1] + h);
  const near = m => (far ? m + '@yakin' : m), eave = Y[floors], wt = roof === 'flat' ? eave : eave - ROOF.t; // yerel yükseklikler; y en sonda eklenir
  const pay = Math.abs(Math.round(o.seed ?? 1)) % 2 ? 0.02 : 0, sacak = eave - pay, tas = 2 * (ROOF.eave - pay); // bitişik evlerin tohumu ardışıktır: çatıları aynı düzleme düşüp birbirini titretmesin
  const W0 = new THREE.Matrix4(); compose(W0, x, y, z, yaw); K = K.local(W0, yaw, y); K.solid(0, 0, w, d, -foundation, wt, 'stone', 0, 0);
  const sides = [['front', 0, w, d / 2], ['back', Math.PI, w, d / 2], ['left', Math.PI / 2, d, w / 2], ['right', -Math.PI / 2, d, w / 2]], rim = {}; // rim: düz damın korkuluk isteyen kenarları
  for (const [name, a, W, half] of sides) S.within(Math.sin(a) * half, 0, Math.cos(a) * half, a, () => {
    const front = name === 'front', back = name === 'back', show = front || (back && !!o.vista), q = front ? r : more, n = (front && o.bays) || Math.max(1, Math.floor((W - 0.3) / (show ? 2.2 : 2.7))), sp = W / n, u = i => -W / 2 + (i + 0.5) * sp, hw = s.winW / 2, dw = Math.min(s.kind === 'rum' ? 1.3 : 1.12, W - 0.9);
    const low = (hide[name] ?? -1e9) - y, cov = cover[name] && [cover[name][0], cover[name][1], cover[name][2] - y], art = o.mural?.face === name ? [o.mural.y0 - y + 0.05, o.mural.y1 - y - 0.05] : [1e9, -1e9], o2 = { yaw: a, half, lite, far, near, W, T: H[0] };
    const seen = t => (!cov || cov[2] < t - 0.25 ? [[-W / 2, W / 2]] : [[-W / 2, cov[0]], [cov[1], W / 2]].filter(v => v[1] - v[0] > 0.06)), clear = (x0, x1, yy) => !cov || cov[2] < yy || x1 < cov[0] || x0 > cov[1]; // tavanı t'de olan katın görünen parçaları; pencerenin önü komşuyla kapalı mı
    const dc = front ? o.door ?? (s.kind === 'rum' && n > 2 ? n >> 1 : r.int(0, n - 1)) : -1, tc = show && !front ? more.int(0, n - 1) : -1; // sokak kapısı; dama açılan kapı
    const bal = show && floors > 1 && (front ? o.balcony ?? (s.kind !== 'cumba' && r.chance(0.6)) : more.chance(0.6)) ? (n > 2 && q.chance(0.3) ? 3 : s.kind === 'yeni' || q.chance(0.35) ? 2 : 1) : 0, bc = bal ? q.int(0, bal === 3 ? n - 2 : n - 1) : -1; // 1 tek balkon, 2 her katta, 3 iki göz boyunca
    const cw = front && !bal && floors > 1 && o.cumba !== false && o.mural?.face !== name && (o.cumba || s.kind === 'cumba') ? Math.min(W - 0.9, n > 2 ? sp * 2 - 0.5 : Math.max(2.3, sp)) : 0, cc = cw && n > 2 ? clamp(u(dc), -W / 2 + cw / 2 + 0.3, W / 2 - cw / 2 - 0.3) : 0;
    const walls = [], holes = []; // uzak hâl için: görünen duvar parçaları ve pencereler
    for (let f = 0; f < floors; f++) {
      const T = H[f], y0 = Y[f], top = f === floors - 1, y1 = top ? wt : Y[f + 1], V = seen(y1), kb = f ? 0.97 : 0.8, kt = top ? 0.88 : 1, blind = plain.includes(name) || (y1 > art[0] && y0 < art[1]);
      if (y1 <= low + 0.05 || !V.length) continue; // duvara ya da komşuya yaslanan yüz
      o2.T = T; for (const [p, e] of V) { const was = walls.find(v => v[0] === p && v[1] === e && Math.abs(v[3] - y0) < 0.01); if (was) was[3] = y1; else walls.push([p, e, y0, y1]); }
      if (f === 0 && front && shop) { shopFront(S, K, s, W, o, o2, floors > 1 && (bal > 0 || cw > 0)); continue; }
      const cut = [], flat = [], cum = cw && f === 1, wh = clamp(T - s.sill - (T > 3.2 ? 0.72 : 0.56), 0.9, s.tall ? 1.95 : 1.45); // cut: duvarı kesen girintili boşluk, yalnız sokağın iki alt katında; gerisi yassı pencere
      if (!blind) for (let i = 0; i < n; i++) {
        const c = u(i), rich = front && f < (lite ? 1 : 2), put = p => { if (clear(p.x0 - 0.15, p.x1 + 0.15, p.y0 - 0.4)) { (rich || p.type === 'kapi' ? cut : flat).push(p); holes.push(p); } }; if ((cum && c + hw + 0.2 > cc - cw / 2 && c - hw - 0.2 < cc + cw / 2) || (front && !f && i === o.afis)) continue;
        if (front && f === 0 && i === dc) { put({ type: 'kapi', x0: c - dw / 2, x1: c + dw / 2, y0: 0, y1: Math.min(2.5, T - 0.42) }); continue; }
        const shut = s.shutters ? (more.chance(front ? 0.18 : 0.38) ? 2 : 1) : 0; // 1 açık, 2 kapalı kepenk
        if ((f && i === bc && (f === 1 || bal === 2)) || (!f && i === tc)) { put({ type: 'balkon', x0: c - 0.5, x1: c + 0.5, y0: y0 + (rich ? 0 : 0.02), y1: y0 + Math.min(2.2, T - 0.42), shut: Math.min(1, shut) }); continue; }
        if (!show && more.chance(0.26)) continue; put({ type: 'pencere', x0: c - hw, x1: c + hw, y0: y0 + s.sill, y1: y0 + s.sill + wh, shut });
      }
      const golge = top && (roof === 'hip' || (roof === 'gable' && (front || back) === (ridge !== 'z'))) ? 0.38 : 0; // saçağın altında duvarın son 38 cm'i yukarı doğru kararır
      S.use(near(s.wall)).brush(s.color); for (const [p, e] of V) { wallStrip(S, p, e, y0, y1 - golge, cut.filter(c => c.x0 > p && c.x1 < e), kb, golge ? 1 : kt); if (golge) S.at().grad(1, 0.5).rect(p, e, y1 - golge, y1).grad(); }
      if (far) { S.use('plaster@yakin').brush('#23292c'); for (const p of cut) S.rect(p.x0, p.x1, p.y0, p.y1, p.type === 'kapi' ? -0.26 : -D - 0.01); } // cam ve doğrama duvardan biraz önce kaybolur: boşluktan arkası görünmesin
      for (const p of cut) {
        const c = (p.x0 + p.x1) / 2; if (p.type === 'kapi') doorUnit(S, K, s, p, o2);
        else if (p.type === 'balkon') { S.use(s.wall).brush(s.color); reveal(S, p, D); surround(S, s, p, 0, false); glazing(S, s, p, { cols: 2, bars: 2 }); if (p.shut) for (const e of [-1, 1]) leaf(S, K, s, e < 0 ? p.x0 - 0.09 : p.x1 + 0.09, p.y0 + 0.02, p.y1, e, 0.5, r.range(0.1, 0.5), 0.055); }
        else windowUnit(S, K, s, p, { rich: true, room: sp, ground: f === 0, edge: W / 2 - Math.abs(c) });
      }
      for (const p of flat) flatWindow(S, s, p, more);
      if (f && bal && !blind && (f === 1 || bal === 2)) { const bw = bal === 3 ? sp * 2 - 0.3 : Math.min(sp - 0.1, 2.4); balcony(S, K, s, clamp(bal === 3 ? (u(bc) + u(bc + 1)) / 2 : u(bc), -W / 2 + bw / 2, W / 2 - bw / 2), bw, y0, o2, f === 1 && front && !!shop); walls.bal = [...(walls.bal || []), [clamp(bal === 3 ? (u(bc) + u(bc + 1)) / 2 : u(bc), -W / 2 + bw / 2, W / 2 - bw / 2), bw, y0]]; }
      if (cum) cumba(S, K, s, cc, cw, y0, y0 + T, o2, !!shop);
      if (s.course && f > 0 && (show || s.stone) && !cum && !(y0 > art[0] && y0 < art[1])) { // kat silmesi resmi bölmez
        S.at().use('plaster').brush(s.trim).grad(); for (const [p, e] of V) S.box(p - (p === -W / 2 ? 0.05 : 0), e + (e === W / 2 ? 0.05 : 0), y0 - 0.08, y0 + 0.06, 0, 0.055, 'klr'); }
      if (!s.stone && !blind && f < 2 && more.chance(o.worn ?? 0.3)) { const k = sp / 2 - hw - 0.14, X = -W / 2 + more.int(n > 1 ? 1 : 0, n > 1 ? n - 1 : 1) * sp, ry = more.range(0.3, 0.75); if (k > 0.22 && clear(X - k, X + k, y0) && !(front && !f && dc >= 0 && Math.abs(X - u(dc)) < dw / 2 + k + 0.4)) bare(S, s, clamp(X, -W / 2 + k * 1.3, W / 2 - k * 1.3), y0 + (f ? more.range(0.8, T - 0.9) : ry * 0.8), Math.min(k, 0.6), ry, more); }
    }
    const V = seen(wt); if (roof === 'flat' && !(low > eave - 0.1)) rim[name] = cov && cov[2] > eave - 0.1 ? V : [[-W / 2, W / 2]]; if (wt <= low + 0.05) return;
    if (far) farFace(S, s, walls, holes, wt);
    // Etek: boyalı kuşak ya da taş subasman. Köşede yan yüz çizilmez: komşu cephenin eteği aynı düzlemdedir, ikisi birbirini titretir
    const e = 0.022, gaps = front && !shop && dc >= 0 && !plain.includes(name) ? [u(dc) - dw / 2 - 0.06, u(dc) + dw / 2 + 0.06] : null; if (low < 0.1) for (const [p0, q0] of seen(H[0])) {
      const p = p0 - (p0 === -W / 2 ? e : 0), q1 = q0 + (q0 === W / 2 ? e : 0), run = front && shop ? [] : gaps ? [[p, gaps[0]], [gaps[1], q1]] : [[p, q1]], tall = s.base ? 0.5 + 0.35 * lot(s.no, 9) : 0.42; // kapı yanında ucu sövenin içinde kalır
      for (const [b0, b1] of run) if (b1 - b0 > 0.05) s.base ? S.at().use('plaster').brush(s.base).grad(0.72, 0.98).rect(b0, b1, 0, tall, e) : S.at().use('stoneWall').brush('#ffffff').grad(0.7, 0.86).box(b0, b1, 0, tall, 0, e, 'kblr');
      if (foundation > 0) S.at().use('stoneWall').brush('#ffffff').grad(0.6, 0.78).box(p, q1, -foundation, -0.012, 0, e, 'kblr');
    }
    const from = v => (cov && v > cov[0] - 0.05 && v < cov[1] + 0.05 ? cov[2] : -1e9), base = front && shop ? H[0] : low < 0.1 ? 0.42 : low, ya = Math.max(base, from(-W / 2)), yb = Math.max(base, from(W / 2)); if (!s.quoins || back) cornerStrips(S, s, W, ya, yb, wt); else quoins(S, s, W, ya, yb, wt);
    if (show && roof !== 'flat') { S.at().use('plaster').brush(s.trim).grad(0.95, 0.85).box(-W / 2 - 0.02, W / 2 + 0.02, wt - 0.2, wt, 0, 0.1, 'kt'); if (s.kind === 'rum' && front) for (let i = 0, m = Math.round(W / 0.8); i < m; i++) { const c = -W / 2 + (i + 0.5) * W / m; S.box(c - 0.07, c + 0.07, wt - 0.32, wt - 0.2, 0, 0.09, 'ktb'); } }
    if (props && !front && !plain.includes(name) && !o.mural && more.chance(0.07)) { const c = u(more.int(0, n - 1)), yy = Y[floors - 1] + 0.02; if (clear(c - 0.5, c + 0.5, yy)) { K.detail('klima', S.frame(c, yy, 0.02), '#ffffff'); K.solid(c, 0.2, 0.84, 0.36, yy, yy + 0.58, 'metal', a, half); } }
    if (front && r.chance(0.5)) S.at().use('fx').brush(r.pick(['#8d6a4c', '#b9b5ab', '#6b7a7a']), { gloss: 0.4 }).beam(W / 2 - 0.09, 0.15, 0.07, W / 2 - 0.09, wt - 0.05, 0.07, 0.08, 0.08, false);
  });
  // Çatı
  let ridgeY = eave, topY = eave;
  if (roof === 'gable') {
    const rot = ridge === 'z', len = rot ? d : w, sp = rot ? w : d, a = rot ? Math.PI / 2 : 0; S.within(0, 0, 0, a, () => { ridgeY = gableRoof(S, s, len + 2 * ROOF.verge, sp + tas, len, sp, sacak, K, wt); }); topY = ridgeY;
    K.profile(0, 0, len + 2 * ROOF.verge, sp + tas, sacak - ROOF.t, [sacak, ridgeY, sacak], 'tile', a, 0); if (props) roofProps(S, K, s, len, sp, sacak, a, pay);
  } else if (roof === 'hip') { ridgeY = topY = hipRoof(S, s, w + tas, d + tas, sacak, K, ridge); if (props && r.chance(0.7)) { const cx = (w / 2 - 0.7) * (r.chance(0.5) ? 1 : -1), cz = -d / 2 + 0.7; chimney(S, K, s, cx, cz, eave - 0.1, eave + 1.5, 0); } }
  else {
    // Damlar iniş yeridir ve üst mahalleden hep görünür: pişmiş toprak döşeme, çevresinde açık taş kenar (6 mm üstte, çarpışması yok)
    const ph = o.parapet ?? 0.25, X = w / 2, Z = d / 2, b = 0.34, e = eave + 0.006, slab = (x0, x1, z0, z1, h) => S.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], [x0, z1, x1, z1, x1, z0, x0, z0]); S.at().grad().use('cobble').brush(o.dam || '#f2a27a'); slab(-X, X, -Z, Z, eave);
    S.use('marble').brush('#efe6d4'); slab(-X, X, Z - b, Z, e); slab(-X, X, -Z, -Z + b, e); slab(-X, -X + b, -Z + b, Z - b, e); slab(X - b, X, -Z + b, Z - b, e);
    if (ph > 0) for (const [name, a, W, half] of sides) for (let [p, q] of rim[name] || []) { // korkuluk yalnız açıkta kalan kenarda; yan parçalar ön ve arka korkuluğa dayanır
      const yan = name === 'left' || name === 'right', [bas, son] = name === 'left' ? ['front', 'back'] : ['back', 'front']; if (yan && p === -W / 2 && rim[bas]?.length) p += 0.2; if (yan && q === W / 2 && rim[son]?.length) q -= 0.2;
      S.within(Math.sin(a) * half, 0, Math.cos(a) * half, a, () => { S.use(near(s.wall)).brush(s.color).grad(0.9, 1).box(p, q, eave, eave + ph - 0.05, -0.2, 0, 'tb').use('plaster').brush(s.trim).box(p - 0.03, q + 0.03, eave + ph - 0.05, eave + ph, -0.23, 0.03); }); K.solid((p + q) / 2, -0.1, q - p + 0.06, 0.26, eave, eave + ph, 'stone', a, half);
    } else S.use('plaster').brush(s.trim).box(-w / 2 - 0.05, w / 2 + 0.05, eave - 0.12, eave, -d / 2 - 0.05, d / 2 + 0.05, 't');
    topY = eave + Math.max(0, ph); if (props) roofRoom(S, K, s, w, d, eave, more, near, far);
  }
  K.emit(S, W0, far); let tris = 0; for (const k in S.bufs) if (!k.endsWith('@uzak')) tris += S.bufs[k].i.length / 3; return { eaveY: y + eave, ridgeY: y + ridgeY, topY: y + topY, tris };
}
const CAM = '#39454a'; // uzaktan pencere
/** Yüzün uzak hâli: duvar parça parça değil boydan boya, pencereler üstüne boyanmış. 6 ve 12 cm öndedirler: 300 m'de derinlik adımı 5 cm'dir. */
function farFace(S, s, walls, holes, wt) {
  S.at().use(s.wall + '@uzak').brush(s.color); for (const [a, b, y0, y1] of walls) S.grad(y0 < 0.1 ? 0.86 : 0.97, y1 > wt - 0.1 ? 0.92 : 1).rect(a, b, y0, y1); S.use('plaster@uzak');
  for (const { type, x0, x1, y0, y1, shut } of holes) { const w = (x1 - x0) / 2; if (shut === 1) S.brush(s.shut).rect(x0 - w, x1 + w, y0, y1, 0.06); S.brush(type === 'kapi' ? s.door : shut === 2 ? s.shut : CAM).rect(x0, x1, y0, y1, 0.12); }
  for (const [c, w, y] of walls.bal || []) S.brush(s.trim).grad().quad([c - w / 2, y - 0.13, 0.95], [c + w / 2, y - 0.13, 0.95], [c + w / 2, y, 0.95], [c - w / 2, y, 0.95]).brush(s.ironColor).grad(0.9, 0.9).quad([c - w / 2, y + 0.88, 0.95], [c + w / 2, y + 0.88, 0.95], [c + w / 2, y + 1, 0.95], [c - w / 2, y + 1, 0.95]);
}

function chimney(S, K, s, cx, cz, y0, y1, a) {
  S.at().use(s.stone ? 'stoneWall' : 'plaster').brush(s.stone ? '#ffffff' : s.color).grad(0.85, 1); const h = 0.29; S.box(cx - h, cx + h, y0, y1 - 0.25, cz - h, cz + h, 'bt'); S.use('plaster').brush(s.trim).grad().box(cx - h - 0.05, cx + h + 0.05, y1 - 0.25, y1 - 0.17, cz - h - 0.05, cz + h + 0.05);
  S.use('fx').brush(DARK).box(cx - 0.2, cx + 0.2, y1 - 0.17, y1 - 0.02, cz - 0.2, cz + 0.2, 'tb'); S.use('roofTile').brush(s.roofTint); const e = 0.36; for (const q of [1, -1]) S.quad([cx - e * q, y1 - 0.04, cz + 0.32 * q], [cx + e * q, y1 - 0.04, cz + 0.32 * q], [cx + e * q, y1 + 0.13, cz], [cx - e * q, y1 + 0.13, cz]); S.use('fx').brush('#8c4a2c'); for (const q of [1, -1]) { const x = cx + q * e, t = [[x, y1 - 0.04, cz + 0.32 * q], [x, y1 - 0.04, cz - 0.32 * q], [x, y1 + 0.13, cz]]; S.tri3(...t); S.tri3(t[1], t[0], t[2]); }
  K.solid(cx, cz, 0.68, 0.68, y0, y1 + 0.1, 'stone', a, 0);
}
/** Beşik çatı eklentileri kalkan duvarına yakın durur; orta hat sürüş için boş kalır. Çanak, tank ve panel yoktur: dam üst sokaktan görünür. */
function roofProps(S, K, s, len, sp, y, a, pay = 0) {
  const r = s.r, q = r.chance(0.5) ? 1 : -1, e = r.chance(0.5) ? 1 : -1, hs = sp / 2 + ROOF.eave - pay, at = z => y + ROOF.slope * (hs - Math.abs(z)), kind = r();
  S.within(0, 0, 0, a, () => {
    if (kind < 0.75) { const z = e * sp * 0.24; chimney(S, K, s, q * (len / 2 - 0.55), z, at(z) - 0.3, at(0) + 0.55, a); }
    if (r.chance(0.14)) antenna(S, K, -q * (len / 2 - 0.3), -e * sp * 0.2, at(sp * 0.2), a, r);
  });
}
function antenna(S, K, x, z, y, a, r) { K.detail('anten', S.frame(x, y - 0.1, z, r() * 1.5), '#ffffff'); K.pole(x, z, 0.05, y - 0.2, y + 1.8, a); }
/** Düz damın üstündeki küçük oda: merdiven çıkışı ya da cihannüma. Damların tek düze bitmesini bozar; geri kalan yer sürüşe açıktır. */
function roofRoom(S, K, s, w, d, y, r, near, far) {
  const q = r.chance(0.5) ? 1 : -1, W = r.range(2.6, 3.4), D0 = r.range(2.4, 3), h = r.range(2.3, 2.7); if (w < 5.6 || d < 5 || r.chance(0.4)) { if (r.chance(0.6)) chimney(S, K, s, q * (w / 2 - 0.65), -d / 2 + 0.65, y - 0.05, y + 1.35, 0); return; }
  const x = q * (w / 2 - W / 2 - 0.02), z = -d / 2 + D0 / 2 + 0.02; K.solid(x, z, W, D0, y, y + h, 'stone', 0, 0);
  S.within(x, y, z, 0, () => {
    S.use(near(s.wall)).brush(s.color).grad(0.9, 1).box(-W / 2, W / 2, 0, h, -D0 / 2, D0 / 2, 'tb'); if (far) S.use('plaster@uzak').brush(s.color).box(-W / 2, W / 2, 0, h, -D0 / 2, D0 / 2, 'tb');
    for (const [a, half, n] of [[0, D0 / 2, 1], [Math.PI, D0 / 2, 1], [Math.PI / 2, W / 2, 0], [-Math.PI / 2, W / 2, 0]]) S.within(Math.sin(a) * half, 0, Math.cos(a) * half, a, () => { const p = { x0: -0.42, x1: 0.42, y0: 0.95, y1: 1.9, shut: a ? 1 : 0 }; if (n || r.chance(0.6)) flatWindow(S, s, p, r); if (far) S.use('plaster@uzak').brush(CAM).grad().rect(p.x0, p.x1, p.y0, p.y1, 0.1); });
    hipRoof(S, s, W + 0.4, D0 + 0.4, h, K);
  });
}
