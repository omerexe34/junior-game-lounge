import * as THREE from 'three';
import { rng } from '../core/math.js';
import { LEVEL, TOP, SIDE, SLOPE_Z, X1, QUAY, STAIRS, ROAD, cliffs, edgeZ, levelAt, roadDist } from './town-plan.js';
import { FINALE, TRANSFERS } from './town-data.js';
import { blocked, planGardens } from './town-houses.js';
import { SACAK } from './town-masonry.js';
import { dress, onMosaic, pave } from './town-dressing.js';
import { planMurals } from './mural-plan.js';
/**
 * Sokağın canı: bahçeler, liman, meydanlar, lamba, saksı, begonvil, tabela, park etmiş araçlar.
 * Her şey blocked() süzgecinden geçer; iniş hattı, yol ve transfer koridoruna hiçbir eşya konmaz.
 */
/** Başında kemer olan dar merdivenler ve kemerin iç yüksekliği. */
const ARCHES = [['y7', 3.4], ['y5', 3.5], ['y2', 3.4], ['s10w54', 3.4], ['s8e24', 3.4], ['s7w26', 3.4], ['s5w86', 3.5], ['s4e24', 3.4], ['s3w26', 3.4], ['s2w54', 3.4], ['s1e108', 3.4]];
const i2 = s => (s > 0 ? 1 : 2);
const PI = Math.PI, BEGONVIL = ['#c72a78', '#c72a78', '#d8408c', '#a8246a', '#e86aa6'], HF = h => (h.yaw ? -1 : 1);

/** Silindir; dokusu öteki yüzeyler gibi metreyle döşenir. tile: dokunun eni (m), çevre onun tam katına yuvarlanır ki dikişte kopmasın. */
function drum(r1, r0, h, seg, tile = 0, open = false) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), U = g.attributes.uv, side = (seg + 1) * 2, turn = 2 * PI * Math.max(r0, r1), c = tile ? Math.max(1, Math.round(turn / tile)) * tile : turn;
  for (let k = 0; k < U.count; k++) k < side ? U.setXY(k, U.getX(k) * c, U.getY(k) * h) : U.setXY(k, U.getX(k) * 2 * r1, U.getY(k) * 2 * r1);
  return g;
}

export function decorate({ batch, ground, kit, quality }, M, houses) {
  const R = rng(3301), lush = 0.45 + 0.55 * (quality.foliage ?? 1), used = [], vine = [], yards = [], CLIFFS = cliffs(); // yards: avlu kapıları {x, y, z, out: dışarının yönü (z), x0, x1: avlunun iki yanı, back: arka duvar}
  const y = (x, z, top = 60) => ground.height(x, z, top);
  /** Boş yer mi? Meydan eşyası için plazas=false. Konan eşyalar birbirinden de uzak durur. */
  const near = (x, z, r) => { for (let i = 0; i < used.length; i++) { const u = used[i]; if ((u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r) ** 2) return true; } return false; };
  const free = (x, z, r, o) => !near(x, z, r) && !blocked(x, z, r, { houses, plazas: false, lane: 0.25, ...o });
  const take = (x, z, r) => used.push([x, z, r]);
  const put = (r, x, z, fn, o) => { const top = o?.top ?? streetTop(z, x); if (!free(x, z, r, o) || (o?.even && !even(x, z, r, top))) return false; take(x, z, r); fn(x, y(x, z, top), z); return true; };
  /** Ayağı boşluğa taşmıyor mu? (Tarh duvarının kenarına denk gelen yer kullanılmaz.) */
  const even = (x, z, r, top) => [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => y(x, z, top) - y(x + a, z + b, top) < 0.1);
  const streetTop = (z, x) => LEVEL[levelAt(x, z)] + (z < -100 ? 6 : 2.2);

  pave({ batch, ground }); gardens(); harbour(); square(); bigTree(); hilltop(); fronts(); beacons(); lamps(); parking(); signs(); overhead(); vines(); murals(); edges(); shore();
  dress({ batch, ground, kit }, { put, near, take }, houses);
  return { yards };

  // ---------------------------------------------------------------------------------------------- bahçeler
  function gardens() {
    const TREE = { narenciye: ['lemon', 2.3, 0.95], zeytin: ['olive', 3.6, 0.8], cicek: ['oleander', 2.6, 0.9], bostan: ['fig', 5.5, 0.8], servi: ['cypress', 2.6, 0.9], incir: ['fig', 4.2, 1] };
    for (const g of planGardens()) {
      const g0 = LEVEL[levelAt(g.x, g.z)], y0 = Math.min(g0, ground.terrainY(g.x, g.z + g.d / 2)), gy = Math.max(g0, ground.terrainY(g.x, g.z - g.d / 2)), rim = gy + 0.55, soil = gy + 0.38, t = 0.3, r = rng(g.seed);
      if (gy - y0 > 0.4) continue; take(g.x, g.z, 0);
      if (g.kind === 'avlu') { courtyard(g, g0, r); continue; }
      ground.addBox({ x: g.x, z: g.z, w: g.w - 2 * t, d: g.d - 2 * t, y0: y0 - 0.4, y1: soil, mat: 'grass' }); batch.box({ x: g.x, z: g.z, w: g.w - 2 * t, d: g.d - 2 * t, y0, y1: soil, mat: false, top: g.kind === 'bostan' ? 'dirt' : 'grass', topColor: '#c2cfae' });
      const color = r.pick(['#fff4e2', '#f4e4c8', '#ffffff']), mat = r.chance(0.35) ? 'plaster' : 'stoneWall', o = { mat, color, t, uc: [SACAK, SACAK] }, ic = { ...o, uc: [-SACAK, -SACAK], alin: [false, false] }; // yan duvarlar ön ve arka duvarın harpuştasına dayanır
      M.flatWall(g.x - g.w / 2, g.z - g.d / 2 + t / 2, g.x + g.w / 2, g.z - g.d / 2 + t / 2, y0 - 0.3, rim, o); M.flatWall(g.x - g.w / 2, g.z + g.d / 2 - t / 2, g.x + g.w / 2, g.z + g.d / 2 - t / 2, y0 - 0.3, rim, o);
      M.flatWall(g.x - g.w / 2 + t / 2, g.z - g.d / 2 + t, g.x - g.w / 2 + t / 2, g.z + g.d / 2 - t, y0 - 0.3, rim, ic); M.flatWall(g.x + g.w / 2 - t / 2, g.z - g.d / 2 + t, g.x + g.w / 2 - t / 2, g.z + g.d / 2 - t, y0 - 0.3, rim, ic);
      if (g.tight) { const e = r.chance(0.5) ? 1 : -1, k = r.pick(['cypress', 'lemon', 'cypress', 'oleander']); for (let z = g.z - g.d / 2 + 1.2; z < g.z + g.d / 2 - 0.8; z += 2.7) kit.tree({ kind: k, x: g.x + e * (g.w / 2 - 0.62), y: soil, z, yaw: r() * 6.28, scale: (k === 'cypress' ? 0.72 : 0.8) * r.range(0.9, 1.1), seed: g.seed + Math.round(z) }); continue; } // iki merdivenin arasındaki tarh: bir kenarında ağaç sırası, öbür yanı açık
      const [kind, gap, sc] = TREE[g.kind], nx = Math.max(1, Math.floor((g.w - 1) / gap)), nz = Math.max(1, Math.floor((g.d - 0.8) / gap));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (r.chance((nx * nz > 4 ? 0.3 : 0.6) + 0.25 * lush)) kit.tree({ kind, x: g.x - g.w / 2 + (i + 0.5) * g.w / nx + r.range(-0.3, 0.3), y: soil, z: g.z - g.d / 2 + (j + 0.5) * g.d / nz + r.range(-0.2, 0.2), yaw: r() * 6.28, scale: sc * r.range(0.88, 1.12), seed: g.seed + i * 7 + j });
      if (r.chance(0.5 * lush)) for (let i = 0; i < Math.min(3, g.w / 3); i++) { const px = g.x - g.w / 2 + 0.8 + r() * (g.w - 1.6), pz = g.z + (g.d / 2 - 0.75) * (r.chance(0.6) ? 1 : -1); kit.tree({ kind: r.pick(['lavender', 'bush', 'lavender', 'oleander']), x: px, y: soil, z: pz, yaw: r() * 6, scale: r.range(0.5, 0.75), seed: i }); }
    }
  }
  /** Yüksek duvarlı avlu: kiremit harpuşta, açık kapı, içeride ağaç ve masa. */
  function courtyard(g, gy, r) {
    const t = 0.28, h = gy + 2.05, a = g.w / 2 - t / 2, b = g.d / 2 - t / 2, stone = r.chance(0.4), o = { t, mat: stone ? 'stoneWall' : 'plaster', color: stone ? '#fff4e2' : r.pick(['#fbf7ee', '#fbf7ee', '#f3e2bd', '#eccbb8', '#d3dfde']), cap: false }, gx = Math.round(g.x + r.range(-0.2, 0.2) * g.w), trim = r.pick(['#1747a6', '#2f6350', '#8f4038', '#2d6ea6']);
    const wall = (x0, z0, x1, z1) => {
      M.flatWall(x0, z0, x1, z1, gy - 0.5, h, o); const L = Math.hypot(x1 - x0, z1 - z0), P = M.frame((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0)), e = 0.26, q = L / 2 + 0.02;
      batch.quad(P(e, h, q), P(e, h, -q), P(0, h + 0.17, -q), P(0, h + 0.17, q), 'roofTile', '#fff'); batch.quad(P(-e, h, -q), P(-e, h, q), P(0, h + 0.17, q), P(0, h + 0.17, -q), 'roofTile', '#fff'); for (const f of [e, -e]) ground.addCover([P(f, h, q), P(f, h, -q), P(0, h + 0.17, -q), P(0, h + 0.17, q)].flat(), [0, 1, 2, 0, 2, 3]); const alt = [P(-e, h, -q), P(e, h, -q), P(e, h, q), P(-e, h, q)]; batch.quad(...alt, 'plaster', '#cbb391', alt.flatMap(p => [p[0], p[2]])); // doku dünya ekseninde: köşede üst üste gelen iki saçak altı aynı görünür
      for (const s of [1, -1]) batch.quad(P(-e * s, h, s * q), P(e * s, h, s * q), P(0, h + 0.17, s * q), P(0, h + 0.17, s * q - s * 0.001), 'plaster', '#e6d5b4');
    };
    wall(g.x - a, g.z - b - t / 2, g.x - a, g.z + b + t / 2); wall(g.x + a, g.z - b - t / 2, g.x + a, g.z + b + t / 2);
    const zg = g.z + g.gate * b, zb = g.z - g.gate * b; yards.push({ x: gx, y: gy, z: zg, out: g.gate, x0: g.x - g.w / 2, x1: g.x + g.w / 2, back: g.z - g.gate * g.d / 2 }); wall(g.x - a + t / 2, zb, g.x + a - t / 2, zb); wall(g.x - a + t / 2, zg, gx - 1, zg); wall(gx + 1, zg, g.x + a - t / 2, zg);
    for (const s of [1, -1]) { ground.addBox({ x: gx + s * 1.14, z: zg, w: 0.34, d: 0.42, y0: gy - 0.4, y1: gy + 2.95, mat: 'stone' }); batch.box({ x: gx + s * 1.14, z: zg, w: 0.34, d: 0.42, y0: gy - 0.4, y1: gy + 2.7, mat: 'marble', color: '#efdcb8', top: false }); }
    ground.addBox({ x: gx, z: zg, w: 2.62, d: 0.42, y0: gy + 2.7, y1: gy + 2.95, mat: 'stone' }); batch.box({ x: gx, z: zg, w: 2.8, d: 0.5, y0: gy + 2.7, y1: gy + 2.95, mat: 'marble', color: '#efdcb8', bottom: true }); // kapı lentosu
    batch.box({ x: gx, z: zg, w: 1.96, d: 0.3, y0: gy + 0.01, y1: gy + 0.03, mat: false, top: 'marble', topColor: '#fff' });
    for (const s of [1, -1]) { const x = gx + s * 0.95, zd = zg - g.gate * 0.68; ground.addBox({ x, z: zd, w: 0.06, d: 0.94, y0: gy, y1: gy + 2.1, mat: 'wood', noTop: true }); batch.box({ x, z: zd, w: 0.06, d: 0.94, y0: gy + 0.05, y1: gy + 2.1, mat: 'wood', color: trim }); } // açık kapı kanatları
    kit.tree({ kind: r.pick(['lemon', 'fig', 'olive', 'lemon']), x: g.x + (gx > g.x ? -1 : 1) * g.w * 0.25, y: gy, z: g.z - g.gate * 0.6, yaw: r() * 6, scale: 1.05, seed: g.seed }); if (g.d > 6 && lush > 0.5) kit.cafeTable({ x: gx, y: gy, z: g.z - g.gate * (b - 1.5), yaw: r() * 6 });
    kit.bougainvillea({ x: gx + (gx > g.x ? -1 : 1) * 2.35, y: gy + 0.25, z: zg + g.gate * t / 2, yaw: g.gate > 0 ? 0 : PI, w: 1.9, h: 2.1, color: BEGONVIL[g.seed % 5], seed: g.seed });
    for (const s of [1, -1]) if (r.chance(0.6)) kit.pot({ x: gx + s * 1.62, y: gy, z: zg + g.gate * 0.45, color: r.pick(['#d8352f', '#e2557f', '#c72a78']), seed: i2(s) });
  }

  // ---------------------------------------------------------------------------------------------- liman
  function deck(x, z, w, d, top, t = 0.3, mat = 'plank', color = '#e8d3b0') { ground.addBox({ x, z, w, d, y0: top - t, y1: top, mat: 'wood' }); batch.box({ x, z, w, d, y0: top - t, y1: top, mat: 'wood', color: '#b99a74', top: mat, topColor: color, bottom: true }); }
  function pile(x, z, top, r = 0.14) { ground.addCylinder({ x, z, r, y0: -3, y1: top, mat: 'wood' }); batch.geo(drum(r, r * 1.1, top + 3, 8), 'wood', new THREE.Matrix4().makeTranslation(x, (top - 3) / 2, z), '#a08262'); }
  function gangway(x, z0, z1, ya, yb, w = 1.6) { ground.addProfile({ x, z: (z0 + z1) / 2, w, d: z1 - z0, y0: Math.min(ya, yb) - 0.12, ys: [ya, yb], mat: 'wood' }); const a = w / 2; batch.quad([x - a, yb, z1], [x + a, yb, z1], [x + a, ya, z0], [x - a, ya, z0], 'plank', '#fff'); batch.quad([x - a, ya - 0.1, z0], [x + a, ya - 0.1, z0], [x + a, yb - 0.1, z1], [x - a, yb - 0.1, z1], 'wood'); for (const s of [1, -1]) { const p = [x + s * a, ya - 0.1, s > 0 ? z1 : z0], q = [x + s * a, ya - 0.1, s > 0 ? z0 : z1]; const top = z => (z === z0 ? ya : yb); batch.quad([p[0], top(p[2]) - 0.1, p[2]], [q[0], top(q[2]) - 0.1, q[2]], [q[0], top(q[2]), q[2]], [p[0], top(p[2]), p[2]], 'wood'); } }
  function harbour() {
    // Rıhtım taşı ve babalar
    batch.box({ x: (X1 - 58) / 2, z: QUAY - 0.45, w: X1 + 58, d: 0.9, y0: 2.3, y1: 2.628, mat: false, top: 'marble', topColor: '#efe4cf' });
    for (let x = -52; x < 112; x += 8) if (![[6, 12], [42, 50]].some(([a, b]) => x > a - 1 && x < b + 1) && Math.abs(x - 36) > 2 && Math.abs(x + 36) > 2) kit.bollard({ x, y: 2.6, z: QUAY - 0.9 });
    // İskele, duba ve aralarındaki kalas
    deck(8, 179.5, 5, 7, 2.6); for (const [px, pz] of [[5.7, 178], [10.3, 178], [5.7, 182.7], [10.3, 182.7]]) pile(px, pz, 3.3);
    deck(9, 192.6, 5, 12, 1.9, 0.5); for (const [px, pz] of [[6.3, 189], [11.7, 189], [6.3, 196], [11.7, 196]]) pile(px, pz, 3); gangway(7.2, 183, 187, 2.6, 1.9, 1.7);
    for (const z of [187, 191.5, 198]) for (const e of [1, -1]) batch.box({ x: 9 + e * 2.4, z, w: 0.5, d: 1.2, y0: 0.9, y1: 1.4, mat: 'paint', color: '#1747a6' });
    barge(46, 188.4);
    // Mendirek feneri: beyaz gövde, kırmızı kuşak, camlı fener odası
    const fx = -62, fz = 195.6, tower = (r0, r1, a, b, mat, col) => batch.geo(drum(r1, r0, b - a, 16, mat === 'marble' ? 2 : 0), mat, new THREE.Matrix4().makeTranslation(fx, (a + b) / 2, fz), col);
    ground.addCylinder({ x: fx, z: fz, r: 1.35, y0: 1, y1: 9.6, mat: 'stone' }); tower(1.7, 1.6, 2.6, 2.86, 'marble', '#efe4cf'); tower(1.35, 1.2, 2.86, 5, 'plaster', '#ffffff'); tower(1.2, 1.1, 5, 6.4, 'paint', '#c8372b'); tower(1.1, 1, 6.4, 7.7, 'plaster', '#ffffff'); tower(1.35, 1.35, 7.7, 7.88, 'marble', '#efe4cf'); tower(0.7, 0.7, 7.88, 8.8, 'emissive', '#fff2c8'); tower(0.95, 0.12, 8.8, 9.6, 'paint', '#c8372b');
    for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; batch.box({ x: fx + Math.sin(a) * 0.74, z: fz + Math.cos(a) * 0.74, w: 0.06, d: 0.06, y0: 7.88, y1: 8.8, yaw: a, mat: 'paint', color: '#3a3f42' }); }
    // Mendirek kayaları
    for (let i = 0; i < 46; i++) { const e = i % 3 === 0 ? 0 : i % 2 ? 1 : -1, r = rng(i + 40), s = r.range(0.7, 1.5), x = e ? -62 + e * r.range(4.5, 6.4) : -62 + r.range(-4, 4), z = e ? r.range(178, 198) : r.range(198.6, 199.6); rock(x, r.range(-0.4, 0.5), z, s, r); }
    // Tekneler, ağlar, kasalar
    const boats = [[-46, 181, 0.2], [-36, 180.6, -0.1], [-25, 181.4, 0.12], [-13, 180.8, 0], [22, 181, 0.1], [31, 181.5, -0.15], [60, 181, 0.08], [71, 180.7, -0.1], [83, 181.4, 0.05], [98, 181, -0.06]], HULL = ['#1773b8', '#c8502b', '#f0d02c', '#2f6350', '#ffffff', '#c72a78'];
    boats.forEach(([x, z, a], i) => kit.boat({ x, y: 0, z, yaw: a + (i % 3 ? 0 : PI), color: HULL[i % 6], kind: i % 4 === 1 ? 'sandal' : 'tekne', seed: i }));
    for (const [x, z] of [[-48, 172], [-28, 173], [-16, 173.4], [18, 173.2], [62, 173], [76, 173.2]]) put(1.4, x, z, (a, b, c) => { kit.net({ x: a, y: b, z: c, yaw: R() * 6 }); });
    for (const [x, z, n] of [[-53, 170, 5], [-22, 174, 4], [25, 173.6, 3], [55, 173.6, 5], [68, 174, 4], [90, 172, 4]]) for (let i = 0; i < n; i++) put(0.42, x + (i % 3) * 0.95, z + (i > 2 ? 0.85 : 0), (a, b, c) => (i % 4 === 3 ? kit.barrel({ x: a, y: b, z: c }) : kit.crate({ x: a, y: b, z: c, yaw: R.range(-0.3, 0.3) })));
    for (let x = -50; x < 112; x += 13) put(0.9, x, 168.6, (a, b, c) => kit.tree({ kind: 'palm', x: a, y: b, z: c, yaw: R() * 6, seed: Math.round(x) }), { lane: 0.8 });
    for (let x = -43; x < 108; x += 13) put(0.9, x, 170.4, (a, b, c) => kit.bench({ x: a, y: b, z: c, yaw: 0 }));
    for (let x = -46; x < 112; x += 16) put(0.3, x, 166.6, (a, b, c) => kit.lamp({ x: a, y: b, z: c, yaw: PI }));
    for (const [x, z] of [[-52, 161], [-47, 161.6], [22, 160.4], [26, 161.6], [46, 160.4], [50, 161.6], [55, 160.6], [76, 160.6], [81, 161.6], [86, 160.6], [104, 161]]) put(1.5, x, z, (a, b, c) => { kit.cafeTable({ x: a, y: b, z: c, yaw: R() * 6 }); kit.umbrella({ x: a, y: b, z: c, color: '#1747a6' }); });
    for (const [x, z, s] of [[-12, 164.4, 1], [12, 164.4, 0], [16.6, 164.4, 2], [21.2, 164.4, 1], [44, 165, 2], [48.6, 165, 0]]) put(1.8, x, z, (a, b, c) => kit.stall({ x: a, y: b, z: c, yaw: 0, color: ['#1773b8', '#c8502b', '#ffc629'][s] }));
    put(0.4, -15.4, 169.4, (a, b, c) => kit.streetSign({ x: a, y: b, z: c, yaw: PI, text: 'CABLE CAR' }));
    for (const [x, c0] of [[-56, '#1f6fb5'], [17, '#ffc629'], [106, '#c8302a']]) put(0.5, x, 171.5, (a, b, c) => kit.flag({ x: a, y: b, z: c, color: c0 }));
    for (const e of [-3.2, 3.2]) put(0.5, FINALE.x + e, FINALE.z - 2.4, (a, b, c) => kit.flag({ x: a, y: b, z: c, color: '#ffc629' })); put(0.9, FINALE.x - 4.4, 168.6, (a, b, c) => kit.tree({ kind: 'palm', x: a, y: b, z: c, yaw: 1.2, seed: 2 })); // deniz rampasının iki yanı
  }
  function rock(x, yy, z, s, r) { const g = new THREE.DodecahedronGeometry(s, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 0.82 + 0.3 * (((Math.round(P.getX(i) * 50) * 31 + Math.round(P.getY(i) * 50) * 17 + Math.round(P.getZ(i) * 50) * 7) % 10 + 10) % 10) / 10; P.setXYZ(i, P.getX(i) * k, P.getY(i) * k * 0.75, P.getZ(i) * k); } g.computeVertexNormals(); batch.geo(g, 'rock', new THREE.Matrix4().makeRotationY(r() * 6).setPosition(x, yy, z), '#e8e0d0'); if (yy + s * 0.5 > 0.2) ground.addCylinder({ x, z, r: s * 0.7, y0: -3, y1: yy + s * 0.6, mat: 'rock' }); }
  /** Mavna: düz güverteli yük teknesi; baş taraf rıhtıma bakar ve bilerek küpeştesizdir. */
  function barge(x, z) {
    const w = 6.4, d = 20, top = 1.7, zb = z - d / 2, zs = z + d / 2; ground.addBox({ x, z, w, d, y0: -1.2, y1: top, mat: 'wood' }); batch.box({ x, z, w, d, y0: -0.6, y1: 0.75, mat: 'paint', color: '#8f2f27', top: false }); batch.box({ x, z, w: w + 0.08, d: d + 0.08, y0: 0.75, y1: 1.45, mat: 'paint', color: '#23465e', top: false, bottom: true }); batch.box({ x, z, w: w + 0.12, d: d + 0.12, y0: 1.45, y1: top, mat: 'paint', color: '#f0e8d6', top: 'plank', topColor: '#f3dfc0', bottom: true });
    for (const e of [1, -1]) { M.slopedWall({ x: x + e * (w / 2 - 0.1), z: z + 1.6, yaw: 0, w: 0.2, d: d - 3.6, y0: top - 0.1, ya: top + 0.45, yb: top + 0.45, mat: 'paint', color: '#f0e8d6', cap: false, solid: 'wood' }); batch.box({ x: x + e * (w / 2 - 0.1), z: z + 1.6, w: 0.3, d: d - 3.5, y0: top + 0.45, y1: top + 0.51, mat: 'wood', color: '#b98a58' }); }
    M.slopedWall({ x, z: zs - 0.1, yaw: PI / 2, w: 0.2, d: w - 0.4, y0: top - 0.1, ya: top + 0.45, yb: top + 0.45, mat: 'paint', color: '#f0e8d6', cap: false, solid: 'wood' });
    // Kaptan köşkü
    const hz = zs - 2.6, hx = x + 1.1, cab = { x: hx, z: hz, w: 3, d: 3 }; ground.addBox({ ...cab, y0: top, y1: top + 2.5, mat: 'wood' }); batch.box({ ...cab, y0: top, y1: top + 1.1, mat: 'paint', color: '#ffffff', top: false }); batch.box({ ...cab, w: 2.9, d: 2.9, y0: top + 1.1, y1: top + 1.9, mat: 'glass', top: false }); batch.box({ ...cab, y0: top + 1.9, y1: top + 2.36, mat: 'paint', color: '#ffffff', top: false, bottom: true }); batch.box({ ...cab, w: 3.5, d: 3.5, y0: top + 2.36, y1: top + 2.5, mat: 'paint', color: '#1747a6', bottom: true });
    for (const a of [-1.47, 1.47]) for (const b of [-1.47, 1.47]) batch.box({ x: hx + a, z: hz + b, w: 0.1, d: 0.1, y0: top + 1.1, y1: top + 1.9, mat: 'paint', color: '#ffffff' });
    for (let i = 0; i < 5; i++) for (const e of [1, -1]) { const g = new THREE.TorusGeometry(0.34, 0.13, 6, 12); g.rotateY(PI / 2); batch.geo(g, 'paint', new THREE.Matrix4().makeTranslation(x + e * (w / 2 + 0.14), 1, z - 7 + i * 3.6), '#22262a'); }
    gangway(x - w / 2 + 1, QUAY - 0.3, zb + 1.6, 2.62, top, 1.6);
  }

  // ---------------------------------------------------------------------------------------------- meydanlar
  function square() { // Clock Square: kule merdivenin yanında, yukarıdan inen onu hep görür
    const cx = 13.5, cz = 107.5; take(cx, cz, 3.2); kit.clockTower({ x: cx, y: LEVEL[2], z: cz, yaw: 0 });
    for (const [x, z, a] of [[20.6, 110.2, PI], [25.6, 110.2, PI], [-9.4, 112.4, PI], [-19.4, 112.4, PI]]) put(0.9, x, z, (a0, b, c) => kit.bench({ x: a0, y: b, z: c, yaw: a }));
    for (const [x, z] of [[21, 102.6], [25.4, 103], [-10.6, 102.4], [-15.4, 102]]) put(1.5, x, z, (a, b, c) => { kit.cafeTable({ x: a, y: b, z: c, yaw: R() * 6 }); kit.umbrella({ x: a, y: b, z: c, color: '#c8502b' }); });
    put(1.5, -20, 107, (a, b, c) => kit.fountain({ x: a, y: b, z: c, yaw: 0 })); for (const [x, z] of [[21.6, 107.2], [-8.6, 104.4]]) put(0.9, x, z, (a, b, c) => kit.tree({ kind: 'plane', x: a, y: b, z: c, scale: 0.62, seed: 3 }));
  }
  function bigTree() { // Skygate'in doğusunda yaşlı çınar: çevresinde taş seki ve masalar, önünde bütün şehir
    const cx = 44, cz = -101.4, gy = LEVEL[TOP]; ground.addCylinder({ x: cx, z: cz, r: 2.1, y0: gy - 0.4, y1: gy + 0.46, mat: 'stone' }); batch.geo(drum(2.05, 2.1, 0.5, 24, 2.4, true), 'stoneWall', new THREE.Matrix4().makeTranslation(cx, gy + 0.2, cz), '#fff4e2'); M.disc(cx, cz, 2.18, () => gy + 0.465, 'marble', '#efe4cf', 24); M.disc(cx, cz, 1.45, () => gy + 0.475, 'dirt', '#ffffff', 20);
    kit.tree({ kind: 'plane', x: cx, y: gy + 0.4, z: cz, scale: 1.35, seed: 1 }); take(cx, cz, 2.4);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI + 0.3, r = i % 2 ? 4.6 : 6.6; put(1.35, cx + Math.sin(a) * r, cz + Math.cos(a) * r, (x, b, z) => { kit.cafeTable({ x, y: b, z, yaw: a }); if (i % 3 === 0) kit.umbrella({ x, y: b, z, color: '#2f6350' }); }); }
    put(1.6, 62, -101, (a, b, c) => kit.fountain({ x: a, y: b, z: c, yaw: 0 })); put(1.1, -52, -101, (a, b, c) => kit.well({ x: a, y: b, z: c })); put(1.7, 72, -101.4, (a, b, c) => kit.pergola({ x: a, y: b, z: c, yaw: 0, w: 3, d: 3 }));
  }
  function hilltop() { // tepe: değirmenler ve paket masası
    for (const [x, z, a] of [[-52, -127, 0.3], [-74, -128, -0.2], [66, -127, 0.1]]) { const gy = ground.terrainY(x, z + 2.6); take(x, z, 4); kit.windmill({ x, y: gy, z, yaw: a }); }
    take(29, -108.6, 1.8); kit.kiosk({ x: 28.4, y: y(28.4, -108.6, LEVEL[TOP] + 6), z: -108.6, yaw: -PI / 2, sign: 'PARCELS', sub: 'city courier', color: '#2f6350' }); // garajın yanında, teslimatın çıkışı
    for (let i = 0; i < 18 * lush; i++) { const x = R.range(-140, 130), z = R.range(-133, -120); if (Math.abs(x) > 14 && !(x > 10 && x < 34) && z < -119) put(1.6, x, z, (a, b, c) => kit.tree({ kind: R.pick(['pine', 'pine', 'olive', 'cypress']), x: a, y: ground.terrainY(a, c) - 0.05, z: c, yaw: R() * 6, scale: R.range(0.8, 1.15), seed: i }), { plazas: true, top: LEVEL[TOP] + 20 }); }
  }

  // ---------------------------------------------------------------------------------------------- sokak eşyası
  function fronts() {
    for (const h of houses) {
      const f = HF(h), r = rng((h.seed || 7) * 31 + 5), zf = h.z + f * (h.d / 2 + 0.45), back = h.z - f * (h.d / 2 + 0.4), n = Math.floor(h.w / 1.6);
      if (h.special && !h.shop) continue;
      if (h.side) { const e = Math.sign(h.yaw), x = h.x + e * (h.w / 2 + 0.42); for (const q of [-1, 1]) if (r.chance(0.8)) put(0.34, x, h.z + q * (h.d / 2 - 0.6), (a, b, c) => kit.pot({ x: a, y: b, z: c, color: r.pick(['#d8352f', '#e2557f', '#c72a78', '#f2f0ea']), seed: 3 + q }), { lane: 0, top: h.y + 1.2 }); continue; }
      for (let i = 0; i < n; i++) {
        const x = h.x - h.w / 2 + 0.7 + (h.w - 1.4) * i / Math.max(1, n - 1), edge = i === 0 || i === n - 1, q = r(); if (!edge && !(h.floors === 1 && q > 0.8)) continue; if (q < 0.18) continue;
        put(0.34, x, zf, (a, b, c) => { if (q < 0.72) kit.pot({ x: a, y: b, z: c, color: r.pick(['#d8352f', '#e2557f', '#c72a78', '#f2f0ea']), seed: i }); else kit.planter({ x: a, y: b, z: c, yaw: h.yaw, w: 1 }); }, { top: h.y + 1.2 });
      }
      if (!h.special && r.chance(0.3)) put(0.95, h.x + r.range(-1, 1), h.z + f * (h.d / 2 + 0.75), (a, b, c) => (h.shop ? kit.crate({ x: a, y: b, z: c, yaw: 0 }) : kit.bench({ x: a, y: b, z: c, yaw: h.yaw })), { top: h.y + 1.2 });
      if (!h.special && r.chance(0.16)) put(1, h.x + h.w / 2 - 1.4, h.z + f * (h.d / 2 + 1.1), (a, b, c) => kit.scooter({ x: a, y: b, z: c, yaw: h.yaw + PI / 2 + r.range(-0.3, 0.3), color: r.pick(['#c8502b', '#1773b8', '#f0d02c', '#2f6350']) }), { top: h.y + 1.2 });
      if (r.chance(0.5)) put(0.4, h.x + r.range(-2, 2), back, (a, b, c) => kit.pot({ x: a, y: b, z: c, color: '#c72a78', seed: 2 }), { top: h.y + 1.2 });
      if (h.shop && !h.special && r.chance(0.55)) put(1.5, h.x + r.range(-2, 2), h.z + f * (h.d / 2 + 2.3), (a, b, c) => { kit.cafeTable({ x: a, y: b, z: c, yaw: r() * 6 }); if (r.chance(0.6)) kit.umbrella({ x: a, y: b, z: c, color: r.pick(['#c8502b', '#1747a6', '#ffc629']) }); }, { top: h.y + 1.2 });
      // Dar aralıkta çamaşır ipi
      const nb = houses.find(o => !o.side && o.k === h.k && o.yaw === h.yaw && o.x > h.x && o.x - o.w / 2 - h.x - h.w / 2 > 1.6 && o.x - o.w / 2 - h.x - h.w / 2 < 4.5);
      if (nb && h.floors > 1 && nb.floors > 1 && r.chance(0.6)) { const z = Math.min(h.z + h.d / 2, nb.z + nb.d / 2) - 1.4, yy = h.y + 4.6; kit.laundry({ from: [h.x + h.w / 2, yy, z], to: [nb.x - nb.w / 2, yy, z], seed: h.seed }); }
    }
    // Bisiklet dükkânının önü
    const s = houses.find(h => h.id === 'dukkan'), z = s.z + s.d / 2; for (const [dx, w] of [[-5.3, 1], [5.3, 1]]) put(0.6, s.x + dx, z + 0.6, (a, b, c) => kit.planter({ x: a, y: b, z: c, yaw: 0, w }));
    put(1.5, s.x - 3.1, z + 1.5, (a, b, c) => kit.bikeRack({ x: a, y: b, z: c, yaw: 0, n: 5, kinds: ['kartal', 'yoruk', 'firtina', 'keci', 'poyraz'], colors: ['#d9532c', '#2f8f83', '#c8302a', '#e9e4d6', '#1773b8'] }));
  }
  /** Gece okunurluğu: her merdivenin başına ve ayağına, meydanların kıyısına sabit lamba. */
  function beacons() {
    const hit = {}, L = (x, z, top) => put(0.3, x, z, (a, b, c) => kit.lamp({ x: a, y: b, z: c, yaw: PI }), { lane: 0, top }); // direk dar geçidin ağzını kapatmaz
    for (const s of STAIRS) { const b = s.bottom, c = Math.cos(b.yaw), n = Math.sin(b.yaw); for (const q of s.w > 8 ? [0.95, -0.95, 1.9, -1.9, 3, -3] : [0.95, -0.95]) { const w = q + Math.sign(q) * s.w / 2, d = w + Math.sign(q) * 1.2; ground.collide(b.x + c * d + n * 0.7, b.z - n * d + c * 0.7, 1.45, b.y + 0.5, b.y + 1.5, hit); if (!hit.hit && L(b.x + c * w + n * 0.7, b.z - n * w + c * 0.7, streetTop(b.z + 1, b.x))) break; } for (const e of [-1, 1]) if (L(s.x + e * (s.w / 2 + 1.1), s.z - 1.6, s.y + 1)) break; }
    for (const [x, z] of [[-9.6, -109.6], [10.6, -109.8], [27.6, -103.6], [-9.6, -103.6], [18, 112.6], [10, 103.6], [-9.4, 112.6], [-21, 27.4], [-9, 27.4]]) L(x, z);
  }
  /** Duvar yazıları, merdiven dibine tebeşirle çizilmiş seksekler, kedi şablonları. */
  function murals() {
    const T = [['SLOW OR FLY', '#1773b8', ''], ['NO BRAKES', '#c8302a', 'just heart'], ['440 STEPS', '#2f6350', 'to the sea'], ['ALL DOWNHILL', '#1747a6', 'from here'], ['SEND IT', '#c72a78', ''], ['LOOK AHEAD', '#c8502b', 'then jump'], ['LEFT OR RIGHT?', '#1773b8', ''], ['ONE MORE LAP', '#c8302a', 'before dark']]; let n = 0;
    for (const s of STAIRS) {
      const b = s.bottom, sy = LEVEL[levelAt(b.x, b.z + 1)];
      if (!b.yaw && n < 8 && s.w > 5) for (const e of [1, -1]) { const x = b.x + e * (s.w / 2 + 2.6), c = CLIFFS.find(q => !q.axis && q.nz > 0 && x - 1.5 > q.x0 && x + 1.5 < q.x1 && b.z >= q.c - 0.5 && b.z - q.c < 16 && q.yLow === sy); if (!c || [-1.3, 0, 1.3].some(d => Math.abs(y(x + d, c.c + 0.5, sy + 4) - sy) > 0.1) || houses.some(h => Math.abs(h.x - x) < h.w / 2 + 1.6 && h.z > c.c && h.z - h.d / 2 < c.c + 2.5) || vine.some(v => Math.abs(v[0] - x) < v[2] / 2 + 1.4 && Math.abs(v[1] - c.c) < 1)) continue;
        const [text, bg, sub] = T[n++]; kit.decal({ x, y: c.yLow + 1.55, z: c.c + 0.05, w: 2.7, h: 0.92, text, bg, sub }); if (n % 3 === 0) kit.decal({ style: 'kedi', x: x + e * 1.9, y: c.yLow + 0.75, z: c.c + 0.05, w: 0.6, h: 0.6 }); break; }
    }
    n = 0; for (const s of STAIRS) { const b = s.bottom; if (b.yaw || n > 5) continue; const x = b.x + (n % 2 ? 1 : -1) * 3.2, z = b.z + 2.8, g = y(x, z, streetTop(z, x)); if (onMosaic(x, z, 1.4) || TRANSFERS.some(t => Math.abs(t.to.x - x) < t.to.w / 2 + 1 && Math.abs(t.to.z - z) < t.to.d / 2 + 2) || [[0.6, 1.3], [-0.6, -1.3], [0.6, -1.3], [-0.6, 1.3]].some(([a, c]) => Math.abs(y(x + a, z + c, g + 0.5) - g) > 0.02) || roadDist(x, z) < 1.6 || [-1.2, 0, 1.2].some(d => ground.matFn(x, z + d) !== 'cobble')) continue; n++; kit.decal({ style: 'seksek', x, y: g + 0.035, z, w: 1.05, h: 2.56, yere: true }); }
  }
  function lamps() {
    for (let k = TOP; k > 0; k--) for (let x = SIDE[k][0] + 6; x < SIDE[k][1] - 4; x += 15) {
      const x1 = x + R.range(-2, 2), promenade = edgeZ(k, x1) - 0.9; put(0.3, x1, promenade, (a, b, c) => kit.lamp({ x: a, y: b, z: c, yaw: PI }), { top: LEVEL[k] + 1, even: true });
      if (R.chance(0.5)) put(0.9, x1 + 4, promenade - 0.2, (a, b, c) => kit.bench({ x: a, y: b, z: c, yaw: 0 }), { top: LEVEL[k] + 1 });
      if (R.chance(0.3) && x1 + 9 < SIDE[k][1] - 2) put(0.35, x1 + 9, promenade, (a, b, c) => kit.bin({ x: a, y: b, z: c }), { top: LEVEL[k] + 1, even: true });
    }
  }
  function parking() {
    const C = ['#e8e2d4', '#c8502b', '#1773b8', '#8fa7a0', '#d9b23a', '#6d2f2c', '#ffffff', '#4b5a60'], K = ['sahin', 'hatch', 'kamyonet']; let n = 0;
    for (let i = 6; i < ROAD.length - 6; i += 5) for (const e of [1, -1]) {
      const a = ROAD[i], b = ROAD[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, o = 3.3 + 1.35, x = a.x + tz * o * e, z = a.z - tx * o * e;
      if (n > 26 || Math.abs(b.y - a.y) > 0.01 || roadDist(x, z) < 1.2 || !R.chance(0.6)) continue; const yaw = Math.atan2(tx, tz) + (e > 0 ? PI : 0);
      let ok = true; for (const q of [-1.5, 0, 1.5]) if (!freeCar(x + tx * q, z + tz * q) || [-0.75, 0.75].some(w => Math.abs(ground.terrainY(x + tx * q + tz * w, z + tz * q - tx * w) - ground.terrainY(x, z)) > 0.1)) ok = false; if (!ok) continue; take(x, z, 2.6); kit.car({ x, y: y(x, z, a.y + 0.6), z, yaw, color: C[n % C.length], kind: K[(n * 7) % 3], seed: n }); n++;
    }
  }
  function freeCar(x, z) { return !near(x, z, 1.6) && !blocked(x, z, 0.6, { houses, plazas: false, lane: 0.6 }) && ground.height(x, z, streetTop(z, x)) - ground.terrainY(x, z) < 0.1; }
  /** Merdiven başlarına mavi emaye sokak tabelası. */
  function signs() {
    const seen = new Set();
    for (const s of STAIRS) { const key = s.name + (levelAt(s.x, s.z - 0.5) / 3 | 0); if (s.id.endsWith('y') || (s.id.endsWith('b') && s.id[0] === 'e') || seen.has(key)) continue; seen.add(key); // adı aynı olan merdivenlerin her üç kademede bir tabelası var
      const e = s.x > 60 ? -1 : 1, z = s.z - (s.yaw ? 2.6 : 0.95), hidden = x => [-2.8, -2.1, -1.4, -0.7, 0.7, 1.4, 2.1, 2.8].filter(d => near(x, z + d, 0.35)).length; // önüne ya da arkasına lamba, kemer ayağı gelmeyen yer
      const spots = (ARCHES.some(a => a[0] === s.id) ? [2, 2.6, 3.4] : [1, 1.9, 2.6, 3.4]).flatMap(o => [e, -e].map(q => s.x + q * (s.w / 2 + o))).map(x => [x, hidden(x)]).sort((a, b) => a[1] - b[1]);
      for (const [x] of spots) if (put(0.25, x, z, (a, b, c) => kit.streetSign({ x: a, y: b, z: c, yaw: PI, text: s.name.toUpperCase() }), { lane: 0, top: s.y + 0.8 })) break;
    }
    for (const [x, z, a, t] of [[-20.6, 28.8, PI, 'THE BOULEVARD'], [27.4, 112.6, PI, 'CLOCK SQUARE'], [-50, 164.6, 0, 'THE HARBOUR'], [100.6, 37.2, PI, 'THE QUARRY'], [-104, 77.6, 0, 'THE OLD TERRACES'], [6.4, -120.4, 0, 'MOUNT CRESTA'], [-20, -46.6, 0, 'UPPER TOWN'], [-20, 4.6, PI, 'LANTERN HILL'], [22.6, 80.4, PI, 'OLD TOWN'], [-20, 132, PI, 'MARKET STREET']]) put(0.25, x, z, (q, b, c) => kit.streetSign({ x: q, y: b, z: c, yaw: a, text: t }), { lane: 0 });
  }
  /** Sokağın üstü: dar merdiven başlarına kemerler, karşılıklı evler arasına teller, çarşıya flamalar. */
  function overhead() {
    for (const [id, h] of ARCHES) { const s = STAIRS.find(q => q.id === id); kit.arch({ x: s.x, y: s.y, z: s.z - 0.62, yaw: 0, w: s.w + 0.3, h, t: 0.8 }); }
    let n = 0; for (const h of houses) { if (h.side || h.yaw || h.floors < 2 || n > 22) continue; const o = houses.find(q => q !== h && !q.side && q.k === h.k && Math.abs(q.x - h.x) < 5 && q.z - q.d / 2 - h.z - h.d / 2 > 3 && q.z - q.d / 2 - h.z - h.d / 2 < 14); if (!o) continue; n++; const yy = h.y + h.floors * 3 - 0.6; kit.cable({ from: [h.x - 1, yy, h.z + h.d / 2], to: [o.x + 0.6, o.y + o.floors * 3 - 0.5, o.z - o.d / 2] }); if (n % 2) kit.cable({ from: [h.x + 1.4, yy - 0.3, h.z + h.d / 2], to: [o.x + 1.6, o.y + o.floors * 3 - 0.8, o.z - o.d / 2] }); }
    for (const [x0, x1, z, k, up] of [[-22, 29, 101.6, 2, 5.2], [-22, 29, 112.8, 2, 5.2], [-22, 29, 131, 1, 5]]) { // meydanın ve çarşının üstünde sıra sıra flama
      const post = x => { ground.addCylinder({ x, z, r: 0.06, y0: LEVEL[k] - 0.3, y1: LEVEL[k] + up, mat: 'metal', noTop: true }); batch.geo(drum(0.05, 0.06, up + 0.3, 8), 'metal', new THREE.Matrix4().makeTranslation(x, LEVEL[k] + up / 2 - 0.15, z), '#5a6468'); take(x, z, 0.2); };
      let last = null; for (let x = x0; x <= x1; x += 1) { if (!free(x, z, 0.35, { lane: 0.5 }) || (last !== null && x - last < 11)) continue; post(x); if (last !== null && x - last < 24) kit.bunting({ from: [last, LEVEL[k] + up, z], to: [x, LEVEL[k] + up, z], light: true }); last = x; }
    }
  }
  /** Begonviller istinat duvarlarından sarkar. */
  function vines() {
    let n = 0; const resimler = planMurals(ground); for (const e of CLIFFS) { // boyalı duvarın önüne sarkmaz
      if (e.axis || e.nz < 0 || e.yLow < 0 || e.y - e.yLow < 5) continue;
      for (let x = e.x0 + 3; x < e.x1 - 3; x += R.range(8, 17)) {
        if (TRANSFERS.some(t => Math.abs(t.at[0] - x) < 4 && Math.abs(t.at[1] - e.c) < 2) || STAIRS.some(s => Math.abs(s.x - x) < s.w / 2 + 2.2 && Math.abs(s.z - e.c) < 3) || houses.some(h => Math.abs(h.x - x) < h.w / 2 + 0.8 && h.z > e.c && h.z - h.d / 2 < e.c + 2) || resimler.some(m => m.s.n[2] > 0.5 && Math.abs(m.z - e.c) < 1 && Math.abs(m.x - x) < m.s.w / 2 + 2)) continue;
        const h = R.range(2.2, 5.2), w = R.range(2, 4.2); kit.bougainvillea({ x, y: e.y + 0.45 - h, z: e.c + 0.02, yaw: 0, w, h, color: BEGONVIL[n++ % 5], seed: n }); vine.push([x, e.c, w]); x += w * 0.7;
      }
    }
  }
  /** Kasabanın kıyısı: tepe bulvarının ağaç sırası, pazarı ve kuru duvarlı zeytinlikleri; yan yamaçlarda teras duvarları, bağ ve lavanta sıraları. */
  function edges() {
    const Y = (x, z) => ground.terrainY(x, z), O = { plazas: true, top: LEVEL[TOP] + 20 }, road = (x, z) => roadDist(x, z) > 3.4;
    const plant = (kind, x, z, sc, r, seed, sink = 0.06) => road(x, z) && put(r, x, z, (a, b, c) => kit.tree({ kind, x: a, y: Y(a, c) - sink, z: c, yaw: R() * 6, scale: sc * R.range(0.88, 1.12), seed }), O);
    /** Araziyi izleyen harçsız taş duvar; hat, yol ve ev önünde kendiliğinden kesilir. */
    const dry = (x0, z0, x1, z1, h = 0.75) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 3.4), at = q => [x0 + (x1 - x0) * q, z0 + (z1 - z0) * q]; for (let i = 0; i < n; i++) {
      const [ax, az] = at(i / n), [bx, bz] = at((i + 1) / n), mx = (ax + bx) / 2, mz = (az + bz) / 2; if (![[ax, az], [mx, mz], [bx, bz]].every(q => road(...q) && free(q[0], q[1], 0.7, O)) || R.chance(0.07)) continue; const ya = Y(ax, az), yb = Y(bx, bz);
      M.slopedWall({ x: mx, z: mz, yaw: Math.atan2(bx - ax, bz - az), w: 0.42, d: Math.hypot(bx - ax, bz - az), y0: Math.min(ya, yb) - 0.5, ya: ya + h, yb: yb + h, mat: 'stoneWall', color: '#e6d9c0', cap: false }); take(mx, mz, 0.6); } };
    // Dağ yolunun iki yanında servi sırası, bulvar boyunca küçük çınarlar ve banklar
    for (let z = -114; z > -134; z -= 4) for (const e of [1, -1]) plant('cypress', e * 6.6, z, 0.85, 0.7, z & 3);
    for (let x = -80; x < 76; x += 11) if (Math.abs(x - 12) > 26) { const z = -103.6; if (plant('plane', x, z, 0.5, 1.1, x & 3)) put(0.9, x + 3.4, z, (a, b, c) => kit.bench({ x: a, y: b, z: c, yaw: 0 }), O); }
    // Tepe pazarı
    const TENTE = ['#c8502b', '#1773b8', '#ffc629', '#2f6350']; for (let i = 0; i < 4; i++) put(1.7, -58 - i * 4.4, -103.2, (a, b, c) => { kit.stall({ x: a, y: b - 0.06, z: c, yaw: 0, color: TENTE[i] }); }, O); for (const x of [-55.4, -75.4]) put(0.5, x, -103, (a, b, c) => kit.crate({ x: a, y: b, z: c, yaw: 0.2 }), O);
    // Bulvarın iki ucunda taş duvarlı zeytinlikler
    for (const [x0, x1] of [[-138, -86], [76, 131]]) { dry(x0, -119.6, x1, -119.6); dry(x0, -119.6, x0, -133); dry(x1, -119.6, x1, -133); for (let x = x0 + 4; x < x1 - 2; x += 7) for (const z of [-123.6, -130.4]) if (R.chance(0.45 + 0.5 * lush)) plant('olive', x + R.range(-0.6, 0.6), z + R.range(-0.6, 0.6), 0.9, 1.5, (x | 0) & 3, 0.08); }
    // Değirmenlerin eteğinde lavanta sıraları
    for (const [x0, x1, z0] of [[-46, -14, -121.5], [16, 58, -121.5], [-46, -16, -130], [20, 56, -130]]) for (let j = 0; j < 3; j++) for (let x = x0 + (j % 2) * 0.8; x < x1; x += 1.7) if (R.chance(0.4 + 0.55 * lush)) plant('lavender', x, z0 - j * 1.9, 0.72, 0.5, (x | 0) & 3);
    // Yan yamaçlar: eş yükselti boyunca teras duvarları, aralarında bağ ve zeytin sıraları
    for (const e of [-1, 1]) for (let j = 0, z = -100; z < 152; z += 21, j++) {
      const S = SIDE[levelAt(e * 60, z + 8)], x0 = e < 0 ? -147 : S[1] + 9, x1 = e < 0 ? S[0] - 9 : 134; if (x1 - x0 < 6) continue;
      dry(x0, z, x1, z, 0.6); const n = j % 3; if (n === 1) { for (let k = 0; k < 4; k++) for (let x = x0 + 1; x < x1; x += 1.9) if (R.chance(0.35 + 0.6 * lush)) plant('bush', x, z + 4 + k * 3, 0.5, 0.6, (x | 0) & 3); }
      else if (n === 2) { for (let k = 0; k < 4; k++) for (let x = x0 + 1; x < x1; x += 1.7) if (R.chance(0.35 + 0.6 * lush)) plant('lavender', x, z + 4 + k * 2.2, 0.75, 0.5, (x | 0) & 3); }
      else for (let x = x0 + 2.5; x < x1; x += 6.4) for (const k of [5, 13]) plant('olive', x, z + k, 0.85, 1.5, (x | 0) & 3, 0.08);
      for (const x of [x0 + 1, x1 - 1]) plant('cypress', x, z + 2.4, 0.95, 0.8, j & 3);
    }
  }
  /** Batı kumsalı ve yan yamaçların ağaçları. */
  function shore() {
    for (let x = -142; x < -72; x += 9) put(1.2, x, 163 + R.range(-1.5, 1.5), (a, b, c) => kit.tree({ kind: R.pick(['palm', 'olive', 'oleander']), x: a, y: ground.terrainY(a, c) - 0.06, z: c, yaw: R() * 6, scale: 0.85, seed: (x | 0) & 3 }), { plazas: true, top: LEVEL[TOP] + 20 });
    for (const [x, z] of [[-112, 170], [-104, 172], [-96, 171], [-82, 172], [-75, 170.6]]) put(1.4, x, z, (a, b, c) => kit.umbrella({ x: a, y: ground.terrainY(a, c), z: c, color: R.pick(['#ffc629', '#1773b8', '#f4f1e8']) }));
    for (const [x, z, a] of [[-90, 180, 0.4], [-72, 179, -0.5]]) kit.boat({ x, y: ground.terrainY(x, z) + 0.15, z, yaw: a, kind: 'sandal', color: '#1773b8' });
    for (let i = 0; i < 90 * lush; i++) { const w = R.chance(0.5), z = R.range(-116, 158), S = SIDE[levelAt(w ? -60 : 60, z)], x = w ? R.range(-148, S[0] - 5) : R.range(S[1] + 5, 133); if (roadDist(x, z) > 3) put(1.7, x, z, (a, b, c) => kit.tree({ kind: R.pick(['olive', 'olive', 'cypress', 'pine', 'oleander']), x: a, y: ground.terrainY(a, c) - 0.08, z: c, yaw: R() * 6, scale: R.range(0.75, 1.1), seed: i }), { top: LEVEL[TOP] + 20 }); }
  }
}
