import { rng } from '../core/math.js';
import { LEVEL, TOP, SIDE, PATCHES, STAIRS, LINES, SLOPE_Z, edgeZ, layoutStair, levelAt, roadDist, nodeY } from './town-plan.js';
import { baseHeight } from './layout.js';
import { TRANSFERS, SPECIAL, DELIVERIES } from './town-data.js';
/**
 * Ev yerleşimi. Önce yasak alanlar (yol, merdiven, iniş hattı, transfer koridoru, özel yapı) toplanır,
 * sonra her kademenin duvar dibi evlerle doldurulur: evin sırtı istinat duvarına yaslanır, damı üst sokağın hizasındadır. Hiçbir ev yasak alana giremez.
 */
/** Kapsül koridorlar: [ax, az, bx, bz, yarıçap] */
const lanes = [], rects = [];
for (const l of LINES) for (let i = 1; i < l.pts.length; i++) lanes.push([...l.pts[i - 1], ...l.pts[i], l.w]);
for (const q of TRANSFERS) {
  const t = q.lane || q, s = Math.sin(t.yaw || 0), c = Math.cos(t.yaw || 0), back = t.yaw ? 1 : 13, far = Math.hypot(t.to.x - t.at[0], t.to.z - t.at[1]) + (t.yaw ? 5 : t.to.d / 2 + 5);
  lanes.push([t.at[0] - s * back, t.at[1] - c * back, t.at[0] + s * far, t.at[1] + c * far, 2.3]);
}
// Merdiven ağzı ve başı: düz inen de, sokaktan hızlanıp gelen de boş zemin bulur
for (const s of STAIRS) { layoutStair(s); const b = s.bottom, n = Math.sin(b.yaw), c = Math.cos(b.yaw), k = levelAt(s.x, s.z - 0.5); lanes.push([b.x, b.z, b.x + n * 6, b.z + c * 6, s.w / 2 - 0.2]); if (!s.yaw && Math.abs(s.y - LEVEL[k]) < 0.01) lanes.push([s.x, s.z, s.x, s.z - 6, s.w / 2 - 0.2]); }
for (const [, x, z] of DELIVERIES) lanes.push([x, z, x, z + 0.01, 1.2]);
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
 * Badana renkleri ve her birine yakışan panjur ile kapılar. share: kasabadaki payı; beyaz ve krem birlikte evlerin en çok beşte ikisi,
 * gerisi Ege'nin toprak boyaları. Taş evin duvarı boyanmaz, yalnız doğraması renklenir.
 */
const TONES = [
  { ad: 'badana', share: 1.5, wall: ['#fbf7ee', '#f8f2e4'], shut: ['#2d6ea6', '#23608f', '#2f6f9a'], door: ['#2d6ea6', '#1f4f74', '#a8432c'] },
  { ad: 'krem', share: 0.9, wall: ['#f4e4c0', '#f2ddb4'], shut: ['#3f7a5c', '#7d5232', '#2f6350'], door: ['#335a4a', '#6b4429', '#7c2f34'] },
  { ad: 'aşı', share: 1.1, wall: ['#e9c383', '#e6b86e'], shut: ['#2f6350', '#f1ebdd', '#7c2f34'], door: ['#335a4a', '#7c2f34', '#6b4429'] },
  { ad: 'gül', share: 1.1, wall: ['#e6b09c', '#dea08f'], shut: ['#f1ebdd', '#4c7d73', '#7c2f34'], door: ['#3f6b62', '#7c2f34', '#6b4429'] },
  { ad: 'gök', share: 1.1, wall: ['#bcd3dc', '#a5c4d3'], shut: ['#f4f1e8', '#23608f', '#f1ebdd'], door: ['#1f4f74', '#8a5a35', '#a8432c'] },
  { ad: 'kayısı', share: 1, wall: ['#e3a877', '#dd9a66'], shut: ['#2d6ea6', '#f1ebdd', '#2f6350'], door: ['#1f4f74', '#6b4429', '#335a4a'] },
  { ad: 'adaçayı', share: 0.9, wall: ['#cfd6b4', '#bfcaa0'], shut: ['#7c2f34', '#f1ebdd', '#7d5232'], door: ['#7c2f34', '#6b4429', '#8f4038'] },
], STONE = { ad: 'taş', shut: ['#2d6ea6', '#3f7a5c', '#7c2f34', '#4b8bb0', '#2f6350'], door: ['#2d6ea6', '#335a4a', '#7c2f34', '#6b4429', '#8a5a35'] };
/** Komşu evler ayrı renk ailesinden: her ev, yakınındakilerin ve kasabanın en az kullandığı rengi alır. Yerleşimin çekilişine dokunmaz. */
function paintHouses(list) {
  const R = rng(5077), used = new Map(), total = TONES.reduce((n, t) => n + t.share, 0); let n = 0;
  for (const h of list) {
    if (h.color) continue; let tone = STONE;
    if (h.wall !== 'stoneWall') {
      let best = Infinity; n++;
      for (const t of TONES) { let c = (used.get(t) || 0) / (t.share / total * n) + R() * 0.35; for (const o of list) if (o !== h && o.tone?.ad === t.ad) { const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < 34) c += d < 18 ? 6 : 1.6; } if (c < best) { best = c; tone = t; } }
      used.set(tone, (used.get(tone) || 0) + 1);
    }
    h.tone = { ad: tone.ad, wall: tone.wall && R.pick(tone.wall), shut: R.pick(tone.shut), door: R.pick(tone.door) };
  }
}

/** Evle eğri giden merdivenin arasında kalan yarığı kapatan taş ayaklar: { x, z, w, d, y0, y1 }. planHouses doldurur, town-masonry.js örer. */
export const PIERS = [];
let cache = null, slots = [];
export function planHouses() {
  if (cache) return cache;
  const R = rng(4821), list = SPECIAL.map(h => ({ yaw: 0, special: true, y: h.k === undefined ? h.y : LEVEL[h.k], ...h })); let seed = 11, shop = 0; slots = [];
  /** Duvar dibinde [x0, x1] arasında, derinliği en az DEP olan kesintisiz boşluklar. zBack(x): duvarın dibi; kademe kenarı yer değiştirince boşluk bölünür. */
  const DEP = 6.6, gaps = (x0, x1, zBack) => { const out = []; let a = null, was = null; for (let x = x0; x <= x1 + 1e-6; x += 0.25) {
    const zb = zBack(x); let ok = !overlaps(list, x, zb + DEP / 2, 0.3, DEP); for (let q = 0; ok && q <= DEP; q += 1.1) if (blocked(x, zb + q, 0.4)) ok = false;
    if (a !== null && (!ok || zb !== was)) { out.push([a, x - 0.25, was]); a = null; } if (ok && a === null) a = x; was = zb; } if (a !== null) out.push([a, x1, was]); return out; };
  const stairAt = (x, z) => { const q = rects.find(q => STAIR_IDS.has(q.tag) && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1); return q && STAIRS.find(s => s.id === q.tag); };
  /** Boşluğun ucunu komşusuna yaslar: merdivenin yan duvarına, kademenin istinat duvarına ya da hazır eve kadar. Araya teker sıkışacak yarık kalmaz. */
  const WALL = 0.32, touch = (x, z) => list.some(h => Math.abs(x - h.x) < h.w / 2 && Math.abs(z - h.z) < h.d / 2) || STAIRS.some(s => Math.abs(s.x - x) < 24 && layoutStair(s).some(p => { if (p.kind === 'fan') return Math.hypot(x - p.x, z - p.z) < p.r + WALL; const c = Math.cos(p.yaw), n = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z; return Math.abs(dx * c - dz * n) < p.w / 2 + WALL && Math.abs(dx * n + dz * c) < p.len / 2; }));
  const lean = (x, dir, zBack, zb) => { for (let q = 0; q <= 1.3; q += 0.02) { const a = x + dir * q; if (zBack(a) !== zb) return a - dir * 0.02; if ([0.4, 1.6, 3, 4.6, 6.2].some(d => touch(a, zb + d))) return a; } return x; };
  /** Evin yan yüzüyle komşusu arasında kalan yarık (teker sığar, bisiklet sığmaz) taşla dolar. Önü kapanan cep, ne kadar geniş olursa olsun onunla birlikte dolar: içine düşen çıkamazdı. */
  const pier = (h, e) => {
    const x = h.x + e * h.w / 2, z0 = h.z - h.d / 2, n = Math.floor(h.d / 0.25), G = []; let top = h.y + h.floors * 3 - 0.06; for (let i = 0; i <= n; i++) { let g = 0; while (g < 3.2 && !touch(x + e * (g + 0.02), z0 + i * 0.25)) g += 0.04; G.push(g); }
    const zb = h.k < TOP && G[0] > 0.05 && G[0] < 3.1 ? edgeZ(h.k + 1, x + e * G[0] / 2) : z0, geri = zb < z0 - 0.1; if (geri) top = LEVEL[h.k + 1]; // komşu kademenin duvarı daha geride: aradaki kuyu da dolar, ayak üst sokağın devamı olur (merdivenin yanında dar bir set)
    let from = 0, to = n; while (to >= 0 && G[to] > 2.2) to--; if (G.slice(0, to + 1).some(g => g > 3.1)) { to = 0; while (to <= n && G[to] < 1) to++; to--; } // içeride geniş yer varsa ağzı kapatılmaz, yalnız dipteki kama dolar
    for (let i = 0; i <= to + 1; i++) if (i > to || G[i] < 0.05) { if (i > from) { const far = Math.max(...G.slice(from, i)); PIERS.push({ x: x + e * (far + 0.12) / 2 - e * 0.02, z: z0 + (from + i - 0.5) * 0.125, w: far + 0.12, d: (i - from) * 0.25, y0: h.y - 0.6, y1: top }); } from = i + 1; }
    if (geri && PIERS.at(-1)?.y1 === top) { PIERS.at(-1).d -= 0.25; PIERS.at(-1).z -= 0.125; } // ucu evin önünü geçmez: setin sonundan aşağı inilir
    if (geri) PIERS.push({ x: x + e * (G[0] + 0.12) / 2 - e * 0.02, z: (zb + z0) / 2, w: G[0] + 0.12, d: z0 - zb + 0.04, y0: h.y - 0.6, y1: top });
  };
  /** Boşluğu baştan sona evle doldurur: sokağın kuzey yüzü merdivenler dışında kesintisizdir. Arada bir ev yerine bahçe ya da avlu bırakılır (slots). */
  function fill(k, x0, x1, zBack, { y, floors, deep, shops = 0, skip = 0.12 }) {
    for (const [a0, b0, z0] of gaps(x0, x1, zBack)) {
      const a = lean(a0, -1, zBack, z0), b = lean(b0, 1, zBack, z0); let was = null; // was: aynı sırada bir önceki ev
      const n = Math.max(1, Math.round((b - a) / R.range(7.6, 9.2))), cut = [a]; for (let i = 1; i < n; i++) cut.push(a + (b - a) * (i + R.range(-0.14, 0.14)) / n); cut.push(b);
      for (let i = 0; i < n; i++) {
        const w = cut[i + 1] - cut[i], prev = was, x = (cut[i] + cut[i + 1]) / 2, empty = R.chance(skip), fl = R.pick(floors), kind = R(), wall = R.chance(0.24) ? 'stoneWall' : 'plaster', sell = R.chance(shops); let d = R.pick(deep) + R.range(-0.5, 0.5); was = null;
        if (w < 4.4) { const s = [stairAt(a - 0.5, z0 + 1), stairAt(b + 0.5, z0 + 1)]; if (s[0] && s[1]) { slots.push({ x, w: w + 0.5, z0, k, end: Math.min(...s.map(q => q.bottom.z)) - 0.6 }); continue; } if (w < 2.6) continue; } // iki merdivenin arası: korkuluktan korkuluğa
        if (w < 5.2 || empty) { slots.push({ x, w, z0, k, wide: w >= 5.2 }); continue; }
        while (d > 6.4 && !houseFits(x, z0 + d / 2, w, d, 1, i ? 0 : a0 - a, i < n - 1 ? 0 : b - b0)) d -= 0.6; if (d <= 6.4) { slots.push({ x, w, z0, k, wide: true }); continue; }
        const roof = kind < 0.36 ? 'flat' : kind < 0.86 ? 'gable' : 'hip', h = { x, z: z0 + d / 2, w, d, yaw: 0, k, y: y ? y(x, z0 + d / 2, d) : LEVEL[k], floors: fl, seed: seed++, roof, ridge: d > w ? 'z' : 'x', wall }; // mahya uzun kenar boyunca: dam alçak kalır, üst sokaktan deniz görünür
        if (roof === 'flat') h.parapet = 0.25;
        // Duvara ve komşuya yaslanan yüz görünmez, çizilmez (kit-house hide: bu kotun altı). left doğu, right batı yüzü
        h.hide = { back: k < TOP ? LEVEL[k + 1] : -9 }; if (prev) { const [p, q] = [prev, h].map(o => o.y + o.floors * 3 - 0.2); if (prev.d <= h.d + 0.05) prev.hide.left = q; if (h.d <= prev.d + 0.05) h.hide.right = p; } was = h; if (!i) pier(h, -1); if (i === n - 1) pier(h, 1); if (sell) h.shop = { sign: SHOPS[shop++ % SHOPS.length] }; list.push(h);
      }
    }
  }
  // Tepe sırası yamaca sırtını verir
  const slopeY = (x, z, d) => nodeY(2 * Math.round(x / 2), 2 * Math.round((z + d / 2) / 2), baseHeight(x, z));
  fill(TOP, SIDE[TOP][0] + 2, SIDE[TOP][1] - 2, () => SLOPE_Z - 9, { y: slopeY, floors: [1, 2, 2], deep: [7, 8], skip: 0.2 });
  for (let k = TOP - 1; k >= 0; k--) fill(k, SIDE[k][0] + 1.5, SIDE[k][1] - 1.5, x => edgeZ(k + 1, x) + 0.02, { floors: k < 3 ? [2, 2, 2, 3] : [2, 2, 2, 2, 2, 3], deep: k === 5 ? [8, 9, 10] : [8, 9.5, 11, 13], shops: [0.6, 0.75, 0.6, 0.35, 0.35, 0.5, 0.2, 0.15, 0.1, 0.1][k] });
  paintHouses(list); return cache = list;
}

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
    const yard = s.wide && w >= 7 && d >= 5 && s.k > 0 && s.k < TOP && R.chance(0.4); out.push({ x, z: s.z0 + 0.3 + d / 2, w, d, kind: yard ? 'avlu' : R.pick(KIND), gate: yard ? 1 : 0, tight: !!s.end, seed: out.length * 7 + 3 });
  }
  return gardens = out;
}
