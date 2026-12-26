// Kasaba haritasının çizim verisini üretir (src/ui/pafta-veri.js): evler, bahçeler, duvarlar, merdivenler, yollar, patikalar, kıyı, eş yükselti eğrileri, ağaçlar.
// Dünya planı (town-plan, town-houses, mountain-lines, arazi) değişince: node --import ./tools/node-assets.mjs tools/arayuz/pafta.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeWorld } from '../../tests/feel-world.mjs';
import { ALL_STAIRS as STAIRS, AXIS, FOOT_Z, MACKA_HOUSES, MACKA_ROADS, PARTS, STREET } from '../../src/world/macka-plan.js';
import { ROADS, CIRCLES, LINES as TOWN, layoutStair, cliffs } from '../../src/world/town-plan.js';
import { planHouses, planGardens, PLAZAS } from '../../src/world/town-houses.js';
import { LINES as HILL } from '../../src/world/mountain-lines.js';
import { PARK } from '../../src/world/mountain-park-plan.js';
import { OLIVES } from '../../src/world/mountain-olive-plan.js';
import { BOUNDS } from '../../src/world/layout.js';
import { rng } from '../../src/core/math.js';

const { ground, world } = makeWorld(), B = BOUNDS, r1 = v => Math.round(v * 2); // yarım metre
/** Douglas-Peucker: eğriyi tolerans (m) içinde sadeleştirir. */
function thin(p, tol) {
  if (p.length < 3) return p; const [ax, az] = p[0], [bx, bz] = p.at(-1), L = Math.hypot(bx - ax, bz - az) || 1; let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = L > 1e-3 && (ax !== bx || az !== bz) ? Math.abs((bx - ax) * (az - p[i][1]) - (ax - p[i][0]) * (bz - az)) / L : Math.hypot(p[i][0] - ax, p[i][1] - az); if (d > far) { far = d; at = i; } }
  return far <= tol ? [p[0], p.at(-1)] : [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)];
}
/** Kapalı eğri iki yarım hâlinde sadeleşir. */
const ring = (p, tol) => { const k = p.length >> 1; return [...thin(p.slice(0, k + 1), tol).slice(0, -1), ...thin(p.slice(k), tol)]; };

/** Eş yükselti eğrileri (yürüyen kareler): h yüksekliğindeki çizgiler, uçları birbirine bağlı. */
const G = 5, nx = Math.round((B.x1 - B.x0) / G) + 1, nz = Math.round((B.z1 - B.z0) / G) + 1, H = new Float32Array(nx * nz);
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = ground.terrainY(B.x0 + i * G, B.z0 + j * G);
for (let k = 0; k < 2; k++) { const O = H.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i, z = B.z0 + j * G; if (z < -138 || Math.abs(B.x0 + i * G) > 150) H[q] = (O[q] * 4 + O[q - 1] + O[q + 1] + O[q - nx] + O[q + nx]) / 8; } }
function contour(h) {
  const next = new Map(), key = (a, b) => a + ',' + b, segs = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = [H[j * nx + i], H[j * nx + i + 1], H[(j + 1) * nx + i + 1], H[(j + 1) * nx + i]].map(v => v - h), c = q.reduce((a, v, k) => a | (v > 0 ? 1 << k : 0), 0); if (!c || c === 15) continue;
    const X = B.x0 + i * G, Z = B.z0 + j * G, e = k => { const a = q[k], b = q[(k + 1) & 3], t = a / (a - b); return [[X + t * G, Z, key(i, 'x' + j)], [X + G, Z + t * G, key(i + 1, 'z' + j)], [X + G - t * G, Z + G, key(i, 'x' + (j + 1))], [X, Z + G - t * G, key(i, 'z' + j)]][k]; };
    const cut = [0, 1, 2, 3].filter(k => q[k] > 0 !== q[(k + 1) & 3] > 0), put = (a, b) => segs.push([e(a), e(b)]); // yön: yüksek taraf solda
    if (cut.length === 2) q[cut[0]] > 0 ? put(cut[0], cut[1]) : put(cut[1], cut[0]); else if (q[0] > 0) { put(0, 3); put(2, 1); } else { put(1, 0); put(3, 2); }
  }
  for (const [a, b] of segs) next.set(a[2], [a, b]); const out = [], ends = new Set(segs.map(s => s[1][2])), heads = [...next.keys()].filter(k => !ends.has(k));
  const walk = k0 => { const p = []; for (let k = k0; next.has(k);) { const [a, b] = next.get(k); next.delete(k); if (!p.length) p.push([a[0], a[1]]); p.push([b[0], b[1]]); k = b[2]; } return p; };
  for (const k of heads) out.push({ closed: false, p: walk(k) }); while (next.size) out.push({ closed: true, p: walk(next.keys().next().value) }); return out;
}
const len = p => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const curve = (h, tol, min) => contour(h).filter(c => len(c.p) > min).map(c => (c.closed ? ring(c.p, tol) : thin(c.p, tol)));

// ---- Yerler
const houses = planHouses().map(q => (q.side ? { ...q, w: q.d, d: q.w } : q)).concat(MACKA_HOUSES).map(h => [h.x, h.z, h.w, h.d]), gardens = planGardens().map(g => [g.x, g.z, g.w, g.d]);
const walls = cliffs(1.2).map(c => [c.x0, c.z0, c.x1, c.z1]);
const steps = STAIRS.flatMap(s => layoutStair(s).concat(s.id === 'm1' ? PARTS.filter(p => !/^m\d$/.test(p.id)) : []).map(p => (p.kind === 'flight' ? [p.x, p.z, p.w, p.len, p.yaw, p.steps] : p.kind === 'land' ? [p.x, p.z, p.w, p.len, p.yaw, 0] : [p.x, p.z, p.r * 2, p.r * 2, p.yaw, 0])));
const trail = T => { const out = [], n = Math.ceil(T.length / 3); for (let i = 0; i <= n; i++) { const q = T.point(T.length * i / n, 0, 0); out.push([q.x, q.z]); } return out; };
const roads = [[HILL.road.w, thin(trail(HILL.road), 0.5)], ...[...ROADS, ...MACKA_ROADS].map(r => [r.w, thin(r.pts.map(q => [q.x, q.z]), 0.4)])];
const paths = [...Object.values(PARK).filter(T => T?.point && T.length), OLIVES.patika].map(T => thin(trail(T), 0.6));
/** Hatların tam yolu: kasabada iniş hatları, dağda patikalar. */
const routes = { tepedenLimana: TOWN[0].pts, gecitler: TOWN[3].pts, batiHatti: TOWN[1].pts, dag_cam: trail(HILL.cam), dag_sarikiz: trail(HILL.sarikiz), dag_kaz: trail(HILL.kaz), dag_slalom: trail(PARK.kucuk), macka: [[AXIS, STREET.z1 - 5], [AXIS, FOOT_Z - 2]] };
/** Yükseklik kesiti: hat boyunca eşit aralıkla N yükseklik (çeyrek metre) ve merdivende geçen parçalar. Yerde kalmak için bir önceki yükseklikten aşağı bakılır. */
const N = 120, onStairs = (x, z) => steps.some(([a, b, w, l, yaw, n]) => { const s = Math.sin(yaw), c = Math.cos(yaw), dx = x - a, dz = z - b; return n && Math.abs(dx * s + dz * c) < l / 2 && Math.abs(dx * c - dz * s) < w / 2; });
const kesit = {};
for (const r of world.races) {
  const p = routes[r.id]; if (!p) throw new Error('hattın yolu yok: ' + r.id); const P0 = r.points[0], P1 = r.points.at(-1), cum = [0], gap = (q, e) => Math.hypot(q.x - e[0], q.z - e[1]);
  if (gap(P1, p.at(-1)) < 12 && gap(P1, p.at(-1)) > 2) p.push([P1.x, P1.z]); for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); // hat son kapıya kadar
  const at = s => { let i = 1; while (i < p.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
  const near = q => { let b = 1e9, bs = 0; for (let s = 0; s <= cum.at(-1); s += 1) { const [x, z] = at(s), d = Math.hypot(x - q.x, z - q.z); if (d < b) { b = d; bs = s; } } return bs; }, a = near(P0), b = near(P1), ys = [], st = []; let y = P0.y ?? ground.terrainY(P0.x, P0.z), next = 0;
  if (r.points.some(q => { const [x, z] = at(near(q)); return Math.hypot(x - q.x, z - q.z) > 9; })) throw new Error('hat kapılardan geçmiyor: ' + r.id);
  for (let s = a; s <= b + 0.01; s += 0.5) { const [x, z] = at(s); y = ground.height(x, z, y + 1.4); while (next < N && (s - a) >= next / (N - 1) * (b - a) - 0.26) { ys.push(Math.round(y * 4)); st.push(onStairs(x, z)); next++; } }
  while (ys.length < N) { ys.push(ys.at(-1)); st.push(false); } const run = []; st.forEach((v, i) => { if (v !== !!(run.length & 1)) run.push(i); }); if (run.length & 1) run.push(N - 1); // çift sayıda: baş, son, baş, son
  kesit[r.id] = [Math.round(b - a), ys, run];
}
for (const k in routes) routes[k] = thin(routes[k], 0.7);
// ---- Ağaçlar: orman, zeytinlik ve sahil sırtında, yollardan ve patikalardan uzakta seyrek serpme
const R = rng(48), lines = [...roads.map(r => r[1]), ...paths, ...Object.values(routes)], trees = [], away = (x, z, m) => lines.every(p => p.slice(1).every((b, i) => { const a = p[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) > m; }));
for (let i = 0; i < 9000 && trees.length < 430; i++) {
  const x = R.range(B.x0 + 6, B.x1 - 6), z = R.range(B.z0 + 6, B.z1 - 6), y = ground.terrainY(x, z), forest = z < -150 && y > 52, olive = x < -150 && z > -60 && z < 110; if (y < 3 || !(forest || olive)) continue;
  if (x > 145 && z > -120 && z < 30) continue; if (!away(x, z, 6.5) || trees.some(t => Math.hypot(t[0] - x, t[1] - z) < (forest ? 11 : 9))) continue; trees.push([x, z, olive ? 1 : 0]);
}

/** Sayılar tek yazıda: fark kodlaması, tabanı 91 olan harfler. Sayı başına bir iki harf. */
const A = '!#$%&()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~'; // " \ ` yok
const put = v => { let n = v < 0 ? -v * 2 - 1 : v * 2, s = ''; for (;;) { const lo = n % 44; n = (n - lo) / 44; s += A[lo + (n ? 44 : 0)]; if (!n) return s; } };
const pack = nums => nums.map(put).join(''), poly = ls => pack([ls.length, ...ls.flatMap(p => { let x = 0, z = 0; return [p.length, ...p.flatMap(([a, b]) => { const i = r1(a), j = r1(b), o = [i - x, j - z]; x = i; z = j; return o; })]; })]);
const boxes = l => { let x = 0, z = 0; return pack([l.length, ...[...l].sort((a, b) => a[1] - b[1] || a[0] - b[0]).flatMap(([a, b, w, d, ...rest]) => { const i = r1(a), j = r1(b), o = [i - x, j - z, r1(w), r1(d), ...rest.map((v, k) => (k ? v : Math.round(v * 180 / Math.PI)))]; x = i; z = j; return o; })]); };
const LEVELS = []; for (let h = 60; h <= 160; h += 10) LEVELS.push(h);
const data = {
  ev: boxes(houses), bahce: boxes(gardens), duvar: poly(walls.map(w => [[w[0], w[1]], [w[2], w[3]]])), basamak: boxes(steps), yol: roads.map(([w, p]) => [w, poly([p])]), patika: poly(paths), kiyi: poly(curve(0.35, 0.8, 60)),
  egri: LEVELS.map(h => poly(curve(h, 1, 50))), agac: poly([trees.filter(t => !t[2]).map(t => [t[0], t[1]]), trees.filter(t => t[2]).map(t => [t[0], t[1]])]), hat: Object.fromEntries(Object.entries(routes).map(([k, p]) => [k, poly([p])])),
  kesit: Object.fromEntries(Object.entries(kesit).map(([k, [m, ys, run]]) => [k, [m, pack(ys.map((v, i) => v - (ys[i - 1] ?? 0))), run]])),
};
/** Dosyanın bütünü. tests/ui-cizim.test.mjs eldekiyle karşılaştırır: plan değişip harita eski kalırsa söyler. */
export const text = `/** Üretilmiş dosya: node --import ./tools/node-assets.mjs tools/arayuz/pafta.mjs. Kasaba haritasının çizgileri (src/ui/pafta.js çizer). */
export const SINIR = ${JSON.stringify([B.x0, B.z0, B.x1, B.z1])}, HARF = ${JSON.stringify(A)};
export const VERI = ${JSON.stringify(data)};
export const DAIRE = ${JSON.stringify(CIRCLES.map(c => [c.x, c.z, c.r]))}, MEYDAN = ${JSON.stringify(PLAZAS.map(p => [p.x0, p.z0, p.x1, p.z1]))};
`;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('../../src/ui/pafta-veri.js', import.meta.url), text);
  console.log('pafta-veri.js', (text.length / 1024).toFixed(1), 'KB |', houses.length, 'ev', gardens.length, 'bahçe', walls.length, 'duvar', steps.length, 'merdiven parçası', trees.length, 'ağaç |', Object.entries(data).map(([k, v]) => k + ' ' + JSON.stringify(v).length).join(', '));
}
void world;
