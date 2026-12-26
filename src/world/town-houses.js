import { rng } from '../core/math.js';
import { LEVEL, TOP, SIDE, PATCHES, STAIRS, LINES, SLOPE_Z, edgeZ, layoutStair, levelAt, roadDist, nodeY } from './town-plan.js';
import { baseHeight } from './layout.js';
import { TRANSFERS, SPECIAL, DELIVERIES } from './town-data.js';
/**
 * Ev yerleşimi. Önce yasak alanlar (yol, merdiven, iniş hattı, transfer koridoru, özel yapı) toplanır, sonra her kademenin duvar dibi evlerle doldurulur. Hiçbir ev yasak alana giremez.
 *
 * Şehir üst üste iki sıra evdir. Alt ev sırtını istinat duvarına yaslar, katları duvarı tam doldurur, damı üst sokağın devamıdır. Üst ev onun damında durur ve yüzü ÜST sokağa
 * bakar (yaw = π): kapısı, dükkânı, balkonu oradadır; arka yüzü denize bakar (vista). Böylece her sokağın iki yanında ev vardır, aşağıdan bakınca duvar boyu 4-6 kattır.
 * Üst evlerin arasında kalan damlar açık bırakılır: sokaktan düz girilir, ucundan deniz görünür. Üst evlerin h.on alanı true, h.y ve h.k üst sokağındır.
 */
/** Kapsül koridorlar: [ax, az, bx, bz, yarıçap, tür, ad] */
const lanes = [], rects = [];
for (const l of LINES) for (let i = 1; i < l.pts.length; i++) lanes.push([...l.pts[i - 1], ...l.pts[i], l.w, 'hat', l.id]);
for (const q of TRANSFERS) {
  const t = q.lane || q, s = Math.sin(t.yaw || 0), c = Math.cos(t.yaw || 0), back = t.yaw ? 1 : 13, far = Math.hypot(t.to.x - t.at[0], t.to.z - t.at[1]) + (t.yaw ? 5 : t.to.d / 2 + 5);
  lanes.push([t.at[0] - s * back, t.at[1] - c * back, t.at[0] + s * far, t.at[1] + c * far, 2.3, 'transfer', q.id]);
}
// Merdiven ağzı ve başı: düz inen de, sokaktan hızlanıp gelen de boş zemin bulur
for (const s of STAIRS) { layoutStair(s); const b = s.bottom, n = Math.sin(b.yaw), c = Math.cos(b.yaw), k = levelAt(s.x, s.z - 0.5); lanes.push([b.x, b.z, b.x + n * 6, b.z + c * 6, s.w / 2 - 0.2, 'agiz', s.id]); if (!s.yaw && Math.abs(s.y - LEVEL[k]) < 0.01) lanes.push([s.x, s.z, s.x, s.z - 6, s.w / 2 - 0.2, 'bas', s.id]); }
for (const [ad, x, z] of DELIVERIES) lanes.push([x, z, x, z + 0.01, 1.2, 'kapi', ad]);
/**
 * Hiçbir evin, eşyanın ve afişin giremediği koridorlar, dünya ölçüsüyle: { ax, az, bx, bz, r, tur, ad } (iki ucu yuvarlak şerit, r yarı eni). tur: 'hat' iniş hattı,
 * 'transfer' kalkıştan 13 m önce başlar, inişten 5 m sonra biter, 'agiz' ve 'bas' merdivenin altı ve üstü, 'kapi' teslim kapısı. TRANSFERS'e eklenen her atlayış burada kendiliğinden yer açar.
 */
export const corridors = () => lanes.map(([ax, az, bx, bz, r, tur, ad]) => ({ ax, az, bx, bz, r, tur, ad }));
const rect = (x0, z0, x1, z1, tag) => rects.push({ x0, z0, x1, z1, tag });
for (const s of STAIRS) for (const p of layoutStair(s)) {
  if (p.kind === 'fan') { rect(p.x - p.r - 0.7, p.z - p.r - 0.7, p.x + p.r + 0.7, p.z + p.r + 0.7, s.id); continue; }
  const c = Math.abs(Math.cos(p.yaw)), n = Math.abs(Math.sin(p.yaw)), hx = c * p.w / 2 + n * p.len / 2 + 0.75, hz = n * p.w / 2 + c * p.len / 2 + 0.75; rect(p.x - hx, p.z - hz, p.x + hx, p.z + hz, s.id);
}
for (const p of PATCHES) if (p.id !== 'mendirek') rect(p.x0 - 0.5, p.z0 - 0.5, p.x1 + 0.5, p.z1 + 0.5, p.id);
/** Açık kalması gereken meydanlar ve yapı önleri. */
export const PLAZAS = [
  { id: 'skygateOnu', x0: -20, z0: -124, x1: 34, z1: -92.6 }, { id: 'dukkanOnu', x0: -22, z0: 18, x1: -8, z1: 30 },
  { id: 'saatli', x0: -22, z0: 101, x1: 29, z1: 114 }, { id: 'kordon', x0: -66, z0: 160, x1: 116, z1: 176 },
];
for (const p of PLAZAS) rect(p.x0, p.z0, p.x1, p.z1, p.id);

const segNear = (l, x, z, r) => { if (x < Math.min(l[0], l[2]) - r || x > Math.max(l[0], l[2]) + r || z < Math.min(l[1], l[3]) - r || z > Math.max(l[1], l[3]) + r) return false; const dx = l[2] - l[0], dz = l[3] - l[1], t = Math.max(0, Math.min(1, ((x - l[0]) * dx + (z - l[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - l[0] - dx * t, z - l[1] - dz * t) < r; };
/** Bir daire yasak alana değiyor mu? plazas=false: meydan eşyaları için meydan kısıtı aranmaz. */
export function blocked(x, z, r = 0.5, { plazas = true, houses = null, lane = 0 } = {}) {
  if (roadDist(x, z) < r + 0.5) return 'yol';
  for (const q of rects) if ((plazas || !PLAZA_IDS.has(q.tag)) && x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return q.tag;
  for (const l of lanes) if (segNear(l, x, z, l[4] + r + lane)) return 'hat';
  if (houses) for (const h of houses) if (Math.abs(x - h.x) < h.w / 2 + r && Math.abs(z - h.z) < h.d / 2 + r) return 'ev';
  return null;
}
const PLAZA_IDS = new Set(PLAZAS.map(p => p.id)), STAIR_IDS = new Set(STAIRS.map(s => s.id));
/** Evin yeri boş mu? el, er: iki ucun komşuya yaslanan payı (oraya bakılmaz). */
const houseFits = (x, z, w, d, front, el = 0, er = 0) => {
  const W = w - el - er; for (let a = el - w / 2; a <= w / 2 - er + 1e-6; a += W / Math.ceil(W / 1.5)) for (let b = -d / 2; b <= d / 2 + 1e-6; b += d / Math.ceil(d / 1.5)) if (blocked(x + a, z + b, 0.4)) return false;
  for (let a = el - w / 2; a <= w / 2 - er; a += 1.5) if (blocked(x + a, z + front * (d / 2 + 1), 0.1)) return false; // tente ve balkon payı
  return true;
};
/** Yan yana evler bitişir; hat boyu evlerin yanında geçilebilir aralık kalır. */
const overlaps = (list, x, z, w, d, m = 0.05) => list.some(h => Math.abs(h.x - x) < (h.w + w) / 2 + (h.side ? 1.7 : m) && Math.abs(h.z - z) < (h.d + d) / 2 + m + 1.2 * (Math.abs(h.x - x) < (h.w + w) / 2 - 0.5));
const SHOPS = ['GROCERY', 'FRUIT', 'BARBER', 'BUTCHER', 'SPICES', 'OLIVES', 'COFFEE', 'HARDWARE', 'TAILOR', 'PASTRY', 'PHARMACY', 'BOOKS', 'FISH', 'KITCHEN', 'CHEESE', 'TILES', 'WATCHES', 'COBBLER', 'RECORDS', 'ICE CREAM', 'FLOWERS', 'POTTERY'];

/** Evin önü merdiven duvarına mı bakıyor? Oraya dükkân olmaz: girecek yer kalmaz, tente duvara girer. e: cephenin baktığı yön (x). */
const atStair = (x, z, w, d, e) => rects.some(q => STAIR_IDS.has(q.tag) && [-0.3, 0, 0.3].some(t => { const a = x + e * (w / 2 + 1.6), b = z + t * d; return a > q.x0 && a < q.x1 && b > q.z0 && b < q.z1; }));

/**
 * Mahallelerin boyası: her sokak kendi renk dünyasıdır, renge bakan nerede olduğunu bilir. wall duvar, shut kepenk, door kapı, base etekteki kuşak, trim söve, awn tente; stone boyanmamış taş
 * evlerin payı. Evin boyası baktığı sokağınkidir (alt ev k, üst ev k + 1). Duvarlar gölgede de seçilsin diye doygundur: güneş güneybatıdan gelir, inen sürücü hep kuzey yüzlerini görür.
 */
const PAINT = {
  skygate: { stone: 0.08, wall: ['#fbf8f0', '#fdfaf3', '#f3ecdf', '#eef1f2', '#f7f0e2'], shut: ['#1f56b0', '#2a66c4', '#1a479a'], door: ['#1f56b0', '#1a479a', '#2a66c4'], base: ['#9db8d8', '#d9dee0', '#6f9bd2'], trim: ['#ffffff', '#dfe8f0'], awn: ['#2a66c4', '#f1c232'] },
  upper: { stone: 0, wall: ['#5f93d6', '#8db6e4', '#4576c0', '#b5d0ec', '#6f86d2', '#3f6ab4', '#7fb0d8', '#eef3f7'], shut: ['#e0a02c', '#c9862b', '#f2ead8', '#d9722e'], door: ['#d9902a', '#c4622c', '#1f3f86'], base: ['#2f55a6', '#2a4a94', '#3a63b4'], trim: ['#dbe8f5', '#f4f1e8', '#a9c6e8'], awn: ['#e0a02c', '#d9722e', '#f4f1e8'] },
  lantern: { stone: 0.05, wall: ['#f0ae34', '#ea7a56', '#c2563c', '#f3c258', '#e4925a', '#d9684c', '#f6d998', '#e8a07c'], shut: ['#157a78', '#1f5a44', '#0f6a70', '#f4ead2'], door: ['#145c5c', '#1f5a44', '#7c2430'], base: ['#a8452f', '#8f3a2c', '#c07a2a'], trim: ['#f9ecd0', '#f4e3bd'], awn: ['#157a78', '#c8302a', '#f0ae34'] },
  boulevard: { stone: 0, wall: ['#f3b9b4', '#a9d6c0', '#b7c4ee', '#f7dc8c', '#dba9d2', '#f6e7cc', '#9fd0dc', '#f4c39a', '#c9dd9c'], shut: ['#3a6fb0', '#c2473e', '#2f8a6c', '#ffffff', '#7a4c9a', '#e08a2a'], door: ['#a83440', '#1f5f7e', '#2f6b52', '#5a3a7e'], base: ['#c98d86', '#7fae9c', '#8b98c4', '#cfa95a'], trim: ['#ffffff', '#fbf3e0'], awn: ['#c2473e', '#3a6fb0', '#2f8a6c', '#e8a42c'] },
  old: { stone: 0.42, wall: ['#dc8c5c', '#c9714a', '#e9b27c', '#f3e3c4', '#e0a268', '#d47f5e', '#f0d2a0'], shut: ['#66743a', '#7c2f34', '#55632f', '#6b2430'], door: ['#6b2430', '#4e5a2c', '#6b4429'], base: ['#a5633f', '#b98a58', '#8f5136'], trim: ['#f1dfba', '#e8cf9f', '#f6ead0'], awn: ['#7c2f34', '#66743a', '#d9a441'] },
  clock: { stone: 0, wall: ['#ec9ea2', '#98d3bd', '#f8ebc8', '#f2bcb4', '#b9e0cd', '#e68a92', '#f9f1dc'], shut: ['#ffffff', '#f6f0e0', '#c99a3a', '#4f8f7c'], door: ['#c08a2c', '#7a4a2a', '#3f7a68'], base: ['#c47076', '#6fae98', '#d8c08c'], trim: ['#ffffff', '#fdf6e4'], awn: ['#d9606a', '#4fa88c', '#c99a3a'] },
  market: { stone: 0.1, wall: ['#e0b27c', '#a9bb98', '#d99a86', '#a8bccb', '#e9cf94', '#c9a0b4', '#d8c3a2', '#8fb3ae'], shut: ['#5d7a5a', '#8f4038', '#3f6b86', '#efe6d0', '#7d5232'], door: ['#7c3a30', '#2f5f78', '#4a5f3a', '#6b4429'], base: ['#a07a50', '#7a8a6c', '#8f6a5c'], trim: ['#efe3cc', '#e6d6b8'], awn: ['#c8302a', '#1d5fae', '#e8a42c', '#2f7a52', '#c2508a'] },
  harbour: { stone: 0.05, wall: ['#d6402e', '#eda526', '#2a78b8', '#2c9474', '#f3efe4', '#e2708c', '#f0c84a', '#3f9fc0'], shut: ['#ffffff', '#15305e', '#f4f1e8', '#1b3c70'], door: ['#15305e', '#ffffff', '#7c2024'], base: ['#7a2a22', '#1b3c70', '#1f5a48', '#b0791c'], trim: ['#ffffff', '#f4efe2'], awn: ['#15305e', '#d6402e', '#ffffff'] },
}, ALLEY = { stone: 0, wall: [...PAINT.lantern.wall.slice(0, 3), ...PAINT.upper.wall.slice(0, 3), ...PAINT.clock.wall.slice(0, 2), '#c86aa8', '#7fbf6a'], shut: ['#ffffff', '#1f5a44', '#1f3f86', '#e0a02c'], door: ['#1f3f86', '#7c2430', '#1f5a44'], base: ['#5a4a6a', '#2f5f78', '#8f3a2c'], trim: ['#ffffff'], awn: ['#c86aa8', '#e0a02c'] };
const DISTRICT = ['harbour', 'market', 'clock', 'old', 'old', 'boulevard', 'lantern', 'lantern', 'upper', 'upper', 'skygate'], dye = h => (h.k > 1 && h.k < 9 && h.x < -90 ? ALLEY : PAINT[DISTRICT[h.k]]); // Cat Alley'de her duvar ayrı renk
/** Komşu evler ayrı renk: her ev, yakınındakilerin ve mahallenin en az kullandığı duvarı alır. Üst ev altındakinden de ayrılır. Yerleşimin çekilişine dokunmaz. */
function paintHouses(list) {
  const R = rng(5077), used = new Map();
  for (const h of list) {
    if (h.color) continue; const P = dye(h); if (h.wall !== 'stoneWall' && !h.special) h.wall = R.chance(P.stone) ? 'stoneWall' : 'plaster'; let wall = null;
    if (h.wall !== 'stoneWall') { let best = Infinity; for (const c of P.wall) { let n = (used.get(h.k + c) || 0) * 0.8 + R() * 1.4; for (const o of list) if (o !== h && o.tone?.wall === c) { const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < 26) n += d < 13 ? 9 : 2.5; } if (n < best) { best = n; wall = c; } } used.set(h.k + wall, (used.get(h.k + wall) || 0) + 1); }
    h.tone = { ad: DISTRICT[h.k], wall, shut: R.pick(P.shut), door: R.pick(P.door), base: wall ? R.pick(P.base) : null, trim: wall ? R.pick(P.trim) : null, awn: R.pick(P.awn) };
  }
}

/** Evin duvar yüzleri: adı, dışa bakan yönü (evin kendi ekseninde). */
const FACES = { front: [0, 1], back: [0, -1], left: [1, 0], right: [-1, 0] };
/** Yüzün dünyadaki yeri: orta noktası, dışa bakan yönü ve eni. */
const faceOf = (h, name) => { const [a, b] = FACES[name], t = h.yaw ? -1 : 1, r = (a ? h.w : h.d) / 2; return { x: h.x + a * t * r, z: h.z + b * t * r, nx: a * t || 0, nz: b * t || 0, w: a ? h.d : h.w }; };
/**
 * Resme ayrılan duvarlar (h.mural). Sürücünün hatlar boyunca gerçekten gördüğü duvarlar puanlanır: yakın, karşıdan ve önü açık görülen, büyük duvar kazanır. Yan yüzde bütün duvar,
 * üst evin sokağa bakan yüzünde kapının üstündeki katlar. Aynı yerde iki resim olmasın diye aralarında GAP metre bırakılır. kit-house.js o parçaya pencere, balkon koymaz.
 */
const MURALS = 15, GAP = 13; // resim sayısı kadar (mural-plan.js): resimsiz kalan ev penceresini geri alır
function pickWalls(list) {
  const eyes = [], all = []; for (const l of LINES) for (let i = 1; i < l.pts.length; i++) { const [a, b] = [l.pts[i - 1], l.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 5)); for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n; eyes.push([x, LEVEL[levelAt(x, z)] + 1.7, z, (b[0] - a[0]) / L, (b[1] - a[1]) / L]); } }
  const open = (x, y, z, X, Y, Z) => { const n = Math.ceil(Math.hypot(X - x, Z - z) / 1.2); for (let i = 1; i < n; i++) { const t = i / n, a = x + (X - x) * t, b = y + (Y - y) * t, c = z + (Z - z) * t; if (b < LEVEL[levelAt(a, c)] - 0.5) return false; for (const h of list) if (b > h.y && b < h.top && Math.abs(a - h.x) < h.w / 2 - 0.02 && Math.abs(c - h.z) < h.d / 2 - 0.02) return false; } return true; };
  for (const h of list) if (!h.special) for (const face of h.on ? ['left', 'right', 'front'] : ['left', 'right']) {
    const { x, z, nx, nz, w: W } = faceOf(h, face), y0 = face === 'front' ? h.y + h.storeys[0] + 0.3 : Math.max(h.y + 0.6, h.cover?.[face] ? h.cover[face][2] + 0.4 : 0), y1 = h.top - 0.5, w = W - 0.8, y = (y0 + y1) / 2; if (y1 - y0 < 2.4 || w * (y1 - y0) < 16) continue; let s = 0;
    for (const e of eyes) { const dx = x - e[0], dz = z - e[2], d = Math.hypot(dx, dz); if (d < 5 || d > 46) continue; const see = (dx * e[3] + dz * e[4]) / d, turn = -(dx * nx + dz * nz) / d; if (see < 0.72 || turn < 0.25 || !open(e[0], e[1], e[2], x + nx * 0.4, y, z + nz * 0.4)) continue; s += turn * see * see / (12 + d); }
    if (s > 0) all.push({ h, face, y0, y1, x, z, s: s * Math.min(40, w * (y1 - y0)) * (face === 'front' ? 0.6 : 1) }); // ön yüzden pencere almak sokağı boşaltır: ancak yanda duvar yoksa
  }
  all.sort((a, b) => b.s - a.s); const got = []; for (const q of all) if (got.length < MURALS && !q.h.mural && !got.some(o => Math.hypot(o.x - q.x, o.z - q.z) < GAP)) { got.push(q); q.h.mural = { face: q.face, y0: q.y0, y1: q.y1, s: q.s }; }
  // Afiş gözü (h.afis): inenin karşısına çıkan ön yüzlerde, sokak katının kapıdan başka bir gözü. mural-plan.js afişleri oraya asar
  const spots = []; for (const h of list) if (!h.special && !h.shop && h.bays > 1 && h.w / h.bays > 2) for (let i = 0; i < h.bays; i++) {
    if (i === h.door) continue; const c = h.yaw ? -1 : 1, x = h.x + c * ((i + 0.5) * h.w / h.bays - h.w / 2), z = h.z + c * h.d / 2; let s = 0;
    for (const e of eyes) { const dx = x - e[0], dz = z - e[2], d = Math.hypot(dx, dz), see = (dx * e[3] + dz * e[4]) / d, turn = -dz * c / d; if (d > 4 && d < 26 && see > 0.75 && turn > 0.3 && Math.abs(e[1] - h.y) < 7 && open(e[0], e[1], e[2], x, h.y + 1.6, z + c * 0.4)) s += turn * see * see / d; } if (s > 0) spots.push({ h, i, x, z, s });
  }
  spots.sort((a, b) => b.s - a.s); const hung = []; for (const q of spots) if (hung.length < 16 && !hung.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 15)) { hung.push(q); q.h.afis = q.i; }
}
/**
 * Resme ayrılmış boş duvarlar, dünya ölçüsüyle ve en çok görülenden başlayarak: { id, x, y, z, nx, nz, yaw, w, h, y0, y1, k, face, house }.
 * (x, y, z) boyalı alanın ortasıdır ve duvarın yüzündedir (resim 1-2 cm öne konur), (nx, nz) duvarın baktığı yön, yaw aynısı açı olarak: +z'ye bakan bir levha bu kadar çevrilir.
 * w ve h boyanacak alanın eni boyudur: köşe taşları, subasman ve saçak bunun dışında kalır. k kademe, house evin kaydı (rengi house.tone.wall).
 */
export const murals = () => planHouses().filter(h => h.mural).sort((a, b) => b.mural.s - a.mural.s).map((h, i) => { const { face, y0, y1 } = h.mural, { x, z, nx, nz, w } = faceOf(h, face); return { id: 'duvar' + (i + 1), x, y: (y0 + y1) / 2, z, nx, nz, yaw: Math.atan2(nx, nz), w: w - 0.8, h: y1 - y0, y0, y1, k: h.k, face, house: h }; });

/** Evle eğri giden merdivenin arasında kalan yarığı kapatan taş ayaklar: { x, z, w, d, y0, y1 }. planHouses doldurur, town-masonry.js örer. */
export const PIERS = [];
/** Alt evin katları duvarı (H) tam doldurur. Dükkânın katı yüksektir; yüksek duvarda bazen üç alçak kat. */
const under = (H, sell, R) => { const g = sell ? H * R.range(0.52, 0.57) : H > 7.4 && R.chance(0.45) ? H / 3 : H * R.range(0.48, 0.53); return g < H * 0.4 ? [g, g, g] : [g, H - g]; };
/**
 * Üst sıra, baktığı sokağa göre: open damı açık bırakma payı, katlar [1, 2, 3 katlı evin payı]. Boş kalan damdan deniz görünür; hepsi dolarsa sokak kuyu olur, hiçbiri dolmazsa şehir alçak kalır.
 */
const UPPER = [null, { open: 0.12, kat: [0.25, 0.5, 0.25] }, { open: 0.2, kat: [0.2, 0.5, 0.3] }, { open: 0.2, kat: [0.35, 0.5, 0.15] }, { open: 0.22, kat: [0.35, 0.5, 0.15] }, { open: 0.12, kat: [0.1, 0.5, 0.4] }, { open: 0.2, kat: [0.35, 0.5, 0.15] }, { open: 0.24, kat: [0.4, 0.45, 0.15] }, { open: 0.2, kat: [0.35, 0.5, 0.15] }, { open: 0.24, kat: [0.45, 0.45, 0.1] }, { open: 0.42, kat: [0.75, 0.25, 0] }];
/** Tepedeki seyir yerinin önünde dam açık kalır: oyun bütün şehre ve denize bakarak başlar. */
const VIEW = [{ k: TOP, x0: -26, x1: 40 }];
/** Yan yana iki evin (a batıda, b doğuda) birbirini örten parçası: kit-house.js oraya duvar ve pencere çizmez. */
const hug = (a, b) => {
  const lo = Math.max(a.z - a.d / 2, b.z - b.d / 2), hi = Math.min(a.z + a.d / 2, b.z + b.d / 2); if (hi - lo < 0.05) return;
  for (const [h, o, e] of [[a, b, 1], [b, a, -1]]) { const t = h.yaw ? -1 : 1, left = e * t > 0, m = left ? -t : t, u = (lo - h.z) * m, v = (hi - h.z) * m; (h.cover ||= {})[left ? 'left' : 'right'] = [Math.min(u, v), Math.max(u, v), o.top]; }
};
let cache = null, slots = [];
export function planHouses() {
  if (cache) return cache;
  const R = rng(4821), U = rng(6173), list = SPECIAL.map(h => ({ yaw: 0, special: true, y: h.k === undefined ? h.y : LEVEL[h.k], ...h })); for (const h of list) h.top = h.y + h.floors * 3; let seed = 11, shop = 0; slots = []; // U: üst sıranın çekilişi, alt sırayı kaydırmaz
  /** Duvar dibinde [x0, x1] arasında, derinliği en az DEP olan kesintisiz boşluklar. zBack(x): duvarın dibi; kademe kenarı yer değiştirince boşluk bölünür. */
  const DEP = 6.6, gaps = (x0, x1, zBack) => { const out = []; let a = null, was = null; for (let x = x0; x <= x1 + 1e-6; x += 0.25) {
    const zb = zBack(x); let ok = !overlaps(list, x, zb + DEP / 2, 0.3, DEP); for (let q = 0; ok && q <= DEP; q += 1.1) if (blocked(x, zb + q, 0.4)) ok = false;
    if (a !== null && (!ok || zb !== was)) { out.push([a, x - 0.25, was]); a = null; } if (ok && a === null) a = x; was = zb; } if (a !== null) out.push([a, x1, was]); return out; };
  const stairAt = (x, z) => { const q = rects.find(q => STAIR_IDS.has(q.tag) && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1); return q && STAIRS.find(s => s.id === q.tag); };
  /** Boşluğun ucunu komşusuna yaslar: merdivenin yan duvarına, kademenin istinat duvarına ya da hazır eve kadar. Araya teker sıkışacak yarık kalmaz. */
  const WALL = 0.32, touch = (x, z) => list.some(h => Math.abs(x - h.x) < h.w / 2 && Math.abs(z - h.z) < h.d / 2) || STAIRS.some(s => Math.abs(s.x - x) < 24 && layoutStair(s).some(p => { if (p.kind === 'fan') return Math.hypot(x - p.x, z - p.z) < p.r + WALL; const c = Math.cos(p.yaw), n = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z; return Math.abs(dx * c - dz * n) < p.w / 2 + WALL && Math.abs(dx * n + dz * c) < p.len / 2; }));
  const lean = (x, dir, zBack, zb) => { for (let q = 0; q <= 1.3; q += 0.02) { const a = x + dir * q; if (zBack(a) !== zb) return a - dir * 0.02; if ([0.4, 1.6, 3, 4.6, 6.2].some(d => touch(a, zb + d))) return a; } return x; };
  /** Evin yan yüzüyle komşusu arasında kalan yarık (teker sığar, bisiklet sığmaz) taşla dolar. Önü kapanan cep, ne kadar geniş olursa olsun onunla birlikte dolar: içine düşen çıkamazdı. Dönen değer: boydan boya dolan enin en darı; üst ev bu kadar taşar ki ayağın üstünde çıkmaz bir raf kalmasın. */
  const pier = (h, e) => {
    const x = h.x + e * h.w / 2, z0 = h.z - h.d / 2, n = Math.floor(h.d / 0.25), G = []; let top = h.top - 0.06; for (let i = 0; i <= n; i++) { let g = 0; while (g < 3.2 && !touch(x + e * (g + 0.02), z0 + i * 0.25)) g += 0.04; G.push(g); }
    const zb = h.k < TOP && G[0] > 0.05 && G[0] < 3.1 ? edgeZ(h.k + 1, x + e * G[0] / 2) : z0, geri = zb < z0 - 0.1; if (geri) top = LEVEL[h.k + 1]; // komşu kademenin duvarı daha geride: aradaki kuyu da dolar, ayak üst sokağın devamı olur (merdivenin yanında dar bir set)
    let from = 0, to = n; while (to >= 0 && G[to] > 2.2) to--; if (G.slice(0, to + 1).some(g => g > 3.1)) { to = 0; while (to <= n && G[to] < 1) to++; to--; } // içeride geniş yer varsa ağzı kapatılmaz, yalnız dipteki kama dolar
    for (let i = 0; i <= to + 1; i++) if (i > to || G[i] < 0.05) { if (i > from) { const far = Math.max(...G.slice(from, i)); PIERS.push({ x: x + e * (far + 0.12) / 2 - e * 0.02, z: z0 + (from + i - 0.5) * 0.125, w: far + 0.12, d: (i - from) * 0.25, y0: h.y - 0.6, y1: top }); } from = i + 1; }
    if (geri && PIERS.at(-1)?.y1 === top) { PIERS.at(-1).d -= 0.25; PIERS.at(-1).z -= 0.125; } // ucu evin önünü geçmez: setin sonundan aşağı inilir
    if (geri) PIERS.push({ x: x + e * (G[0] + 0.12) / 2 - e * 0.02, z: (zb + z0) / 2, w: G[0] + 0.12, d: z0 - zb + 0.04, y0: h.y - 0.6, y1: top });
    return to < n ? 0 : Math.min(...G);
  };
  /** Evin ortak alanları. Göz sayısı ve kapının gözü burada seçilir ki önü boş tutulabilsin (esik); önünde merdiven boşluğu ya da hat olan göze kapı, öyle bir yüze dükkân konmaz. */
  const fit = (h, q, sell) => {
    h.floors = h.storeys.length; h.top = h.y + h.storeys.reduce((a, b) => a + b, 0); h.bays = Math.max(1, Math.floor((h.w - 0.3) / q.range(1.95, 2.6)));
    const e = h.yaw ? -1 : 1, z = h.z + e * h.d / 2, free = u => !blocked(h.x + e * u, z + e * 0.9, 0.5, { plazas: false }), doors = []; for (let i = 0; i < h.bays; i++) if (free((i + 0.5) * h.w / h.bays - h.w / 2)) doors.push(i); h.door = doors.length ? q.pick(doors) : -1;
    if (sell && [-0.3, 0, 0.3].every(t => free(t * h.w) && !stairAt(h.x + t * h.w, z + e * 1.7) && h.x + t * h.w > SIDE[h.k][0] + 0.5 && h.x + t * h.w < SIDE[h.k][1] - 0.5)) h.shop = { sign: SHOPS[shop++ % SHOPS.length], left: q.chance(0.5) }; if (h.door < 0) Object.assign(h, { balcony: false, cumba: false }); list.push(h); return h;
  };
  /**
   * Bitişik alt evlerin (row, batıdan doğuya) damına üst sırayı dizer. Üst evin eni alttakine bağlı değildir: derzler kayar, duvar boyu tek ev gibi görünmez.
   * Merdiven ağzının iki yanında hep ev vardır ve en az biri iki katlıdır: sürücü şehrin içine girer.
   */
  function stack(k, row, zb, bati, dogu) {
    const K = k + 1, O = UPPER[K], x1 = row.at(-1).x + row.at(-1).w / 2 + dogu; let x = row[0].x - row[0].w / 2 - bati, was = null, gap = false; const x0 = x, foot = [stairAt(x0 - 1.1, zb + 1), stairAt(x1 + 1.1, zb + 1)];
    const room = (a, b) => Math.min(...row.filter(h => h.x + h.w / 2 > a + 0.05 && h.x - h.w / 2 < b - 0.05).map(h => h.d));
    while (x1 - x > 4.2) {
      let w = U.pick([5.2, 6, 6.8, 7.6, 8.4, 9.6]) + U.range(-0.3, 0.3); const rest = x1 - x - w; if (rest < 4.4) w = rest > 2.6 ? (x1 - x) / 2 : x1 - x; if (w < 4.2) w = x1 - x;
      const first = x - x0 < 0.1 && !!foot[0], last = x1 - x - w < 0.1 && !!foot[1], flank = first || last, view = VIEW.some(v => v.k === K && x + w > v.x0 && x < v.x1);
      if (view || (!flank && !gap && U.chance(O.open))) { x += view ? w : Math.min(w, 7); was = null; gap = true; continue; } gap = false;
      const D = room(x, x + w), sheer = U.chance(flank ? 0.65 : 0.3), d = sheer ? D - 0.24 : Math.max(5.4, D - U.range(1.6, 3.8)), t = U(), m = x + w / 2; // sheer: alt evin önüyle bir, tek yüksek duvar
      let kat = t < O.kat[0] ? 1 : t < O.kat[0] + O.kat[1] ? 2 : 3; if (flank && K < TOP) kat = Math.max(kat, 2); if (w < 5.9 && kat > 1 && U.chance(0.4)) kat++; // dar parsel yükselir: kule ev
      const sell = U.chance(SELL[K]), storeys = Array.from({ length: kat }, (_, i) => U.range(2.8, 3.15) + (i || !sell ? 0 : 0.3)), q = U(), roof = q < 0.4 ? 'flat' : q < 0.84 ? 'gable' : 'hip';
      const h = fit({ x: m, z: zb + d / 2, w, d, yaw: Math.PI, k: K, y: LEVEL[K], storeys, seed: seed++, roof, ridge: d > w ? 'z' : 'x', on: true, vista: true, foundation: 0 }, U, sell); if (roof === 'flat') h.parapet = U.pick([0.35, 0.85, 0.85]); if (was) hug(was, h); was = h; x += w;
    }
  }
  /** Boşluğu baştan sona evle doldurur: sokağın kuzey yüzü merdivenler dışında kesintisizdir. Arada bir ev yerine bahçe ya da avlu bırakılır (slots). */
  function fill(k, x0, x1, zBack, { y, floors, deep, skip = 0.12 }) {
    for (const [a0, b0, z0] of gaps(x0, x1, zBack)) {
      const a = lean(a0, -1, zBack, z0), b = lean(b0, 1, zBack, z0); let was = null, row = [], bati = 0, dogu = 0; const close = () => { was = null; if (row.length && k < TOP) stack(k, row, z0, bati, dogu); row = []; bati = dogu = 0; }; // was: aynı sırada bir önceki ev
      let n = Math.max(1, Math.round((b - a) / R.range(7.4, 9))); const cut = [a]; for (let i = 1; i < n; i++) cut.push(a + (b - a) * (i + R.range(-0.24, 0.24)) / n); cut.push(b);
      for (let i = 0; n > 1 && i < n; i++) if (cut[i + 1] - cut[i] < 5.4) { const sag = i < n - 1 && (!i || cut[i + 2] - cut[i + 1] < cut[i] - cut[i - 1]); cut.splice(sag ? i + 1 : i, 1); n--; i = -1; } // ev sığmayan dar parça komşusuna katılır: çıkmaz aralık kalmaz
      for (let i = 0; i < n; i++) {
        const w = cut[i + 1] - cut[i], x = (cut[i] + cut[i + 1]) / 2, empty = R.chance(skip), kind = R(), sell = R.chance(SELL[k]); let d = R.pick(deep) + R.range(-0.5, 0.5);
        if (w < 4.4) { const s = [stairAt(a - 0.5, z0 + 1), stairAt(b + 0.5, z0 + 1)]; if (s[0] && s[1]) { close(); slots.push({ x, w: w + 0.5, z0, k, end: Math.min(...s.map(q => q.bottom.z)) - 0.6 }); continue; } if (w < 2.6) { close(); continue; } } // iki merdivenin arası: korkuluktan korkuluğa
        if (w < 5.2 || empty) { close(); slots.push({ x, w, z0, k, wide: w >= 5.2 }); continue; }
        while (d > 6.4 && !houseFits(x, z0 + d / 2, w, d, 1, i ? 0 : a0 - a, i < n - 1 ? 0 : b - b0)) d -= 0.6; if (d <= 6.4) { close(); slots.push({ x, w, z0, k, wide: true }); continue; }
        const at = y ? y(x, z0 + d / 2, d) : LEVEL[k], roof = k < TOP || kind < 0.3 ? 'flat' : kind < 0.8 ? 'gable' : 'hip', storeys = k < TOP ? under(LEVEL[k + 1] - at, sell, R) : Array.from({ length: R.pick(floors) }, () => R.range(2.85, 3.15));
        const h = fit({ x, z: z0 + d / 2, w, d, yaw: 0, k, y: at, storeys, seed: seed++, roof, ridge: d > w ? 'z' : 'x', hide: { back: k < TOP ? LEVEL[k + 1] : -9 } }, R, sell); if (roof === 'flat') h.parapet = k < TOP ? 0.25 : 0.6; // duvara yaslanan yüz çizilmez (kit-house hide: bu kotun altı)
        if (was) hug(was, h); was = h; row.push(h); if (!i) bati = pier(h, -1); if (i === n - 1) dogu = pier(h, 1);
      } close();
    }
  }
  // Tepe sırası yamaca sırtını verir
  const slopeY = (x, z, d) => nodeY(2 * Math.round(x / 2), 2 * Math.round((z + d / 2) / 2), baseHeight(x, z));
  fill(TOP, SIDE[TOP][0] + 2, SIDE[TOP][1] - 2, () => SLOPE_Z - 9, { y: slopeY, floors: [1, 2, 2, 3], deep: [7, 8], skip: 0.2 });
  for (let k = TOP - 1; k >= 0; k--) fill(k, SIDE[k][0] + 1.5, SIDE[k][1] - 1.5, x => edgeZ(k + 1, x) + 0.02, { deep: k === 5 ? [8, 9, 10] : [8, 9.5, 11, 13] });
  paintHouses(list); pickWalls(list);
  for (const h of list) { if (h.door < 0 || (h.special && !h.shop)) continue; const c = h.yaw ? -1 : 1, u = h.shop ? (h.shop.left ? 0.95 - h.w / 2 : h.w / 2 - 0.95) : (h.door + 0.5) * h.w / h.bays - h.w / 2, x = h.x + u * c, z = h.z + c * h.d / 2; rect(x - 0.75, Math.min(z, z + c * 1.3), x + 0.75, Math.max(z, z + c * 1.3), 'esik'); } // kapı önü: saksı, sıra, direk konmaz
  for (const s of STAIRS) { const b = s.bottom, k = levelAt(b.x, b.z + 1), z1 = k ? edgeZ(k, b.x) : 1e9; if (!b.yaw && z1 - b.z < 5.5) for (const e of [-1, 1]) { const x = b.x + e * (s.w / 2 + 0.9); rect(x - 0.8, b.z + 1.05, x + 0.8, z1, 'gecit'); } } // merdivenin ayağı alttakinin başına yakınsa yanından geçilen dar yer boş kalır
  return cache = list;
}
/** Dükkân olma payı, baktığı sokağa göre. */
const SELL = [0.6, 0.75, 0.6, 0.35, 0.35, 0.5, 0.2, 0.15, 0.1, 0.1, 0.1];

/**
 * Ev sırasında boş bırakılan aralıklar: duvar dibinde bahçe ya da avlu. Sokağın kendisi boş kalır, sürücü sonraki merdiveni ve denizi görür.
 * Bahçe: bordür 0.55 m, toprak 0.38 m (içine düşen sürerek çıkar). Avlu: 2.1 m duvar, güneyinde 2 m'lik açık kapı (gate).
 */
let gardens = null;
export function planGardens() {
  if (gardens) return gardens; planHouses(); const R = rng(907), out = [], KIND = ['narenciye', 'zeytin', 'cicek', 'bostan', 'servi', 'cicek', 'incir'];
  for (const s of slots) {
    let d = s.wide ? R.range(4.4, 7) : 13, w = s.w - (s.wide ? 0.8 : 0.5); // iki merdiven arasındaki dar aralık boydan boya tarhtır: içine düşülmez, basamakların arasından ağaç yükselir
    const x = s.end ? s.x : Math.round(s.x * 4) / 4, clear = q => { for (let a = -w / 2; a <= w / 2 + 1e-6; a += w / Math.ceil(w)) for (let b = 0; b <= q; b += q / Math.ceil(q)) if (blocked(x + a, s.z0 + 0.3 + b, 0.35)) return false; return true; };
    if (s.end) d = s.end - s.z0 - 0.3; else while (d > 2.4 && !clear(d)) d -= 0.6; if (d <= 2.4 || w < 2.2) continue;
    const yard = s.wide && w >= 7.6 && d >= 5 && s.k > 0 && s.k < TOP && R.chance(0.4); out.push({ x, z: s.z0 + 0.3 + d / 2, w, d, kind: yard ? 'avlu' : R.pick(KIND), gate: yard ? 1 : 0, tight: !!s.end, seed: out.length * 7 + 3 });
  }
  return gardens = out;
}
