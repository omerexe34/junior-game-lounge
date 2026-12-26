import { rng } from '../core/math.js';
import { LEVEL, RAMPS, PATCHES, STAIRS, LINES, X0, X1, edgeZ, layoutStair, roadDist, nodeY } from './town-plan.js';
import { TRANSFERS, SPECIAL, DELIVERIES } from './town-data.js';
/**
 * Ev yerleşimi. Önce yasak alanlar (yol, merdiven, iniş hattı, transfer koridoru, özel yapı) toplanır,
 * sonra her terasın kuzey ve güney sıraları tohumlu üreteçle doldurulur. Hiçbir ev yasak alana giremez.
 */
/** Kapsül koridorlar: [ax, az, bx, bz, yarıçap] */
const lanes = [], rects = [];
for (const l of LINES) for (let i = 1; i < l.pts.length; i++) lanes.push([...l.pts[i - 1], ...l.pts[i], l.w]);
for (const q of TRANSFERS) {
  const t = q.lane || q, s = Math.sin(t.yaw || 0), c = Math.cos(t.yaw || 0), back = t.yaw ? 1 : 13, far = Math.hypot(t.to.x - t.at[0], t.to.z - t.at[1]) + (t.yaw ? 5 : t.to.d / 2 + 5);
  lanes.push([t.at[0] - s * back, t.at[1] - c * back, t.at[0] + s * far, t.at[1] + c * far, 2.3]);
}
// Merdiven ağzı: aşağı düz inen de en az 9 m boş zemin bulur
for (const s of STAIRS) { layoutStair(s); const b = s.bottom, n = Math.sin(b.yaw), c = Math.cos(b.yaw); lanes.push([b.x, b.z, b.x + n * 9, b.z + c * 9, s.w / 2 - 0.2]); }
for (const [, x, z] of DELIVERIES) lanes.push([x, z, x, z + 0.01, 1.2]);
const rect = (x0, z0, x1, z1, tag) => rects.push({ x0, z0, x1, z1, tag });
for (const s of STAIRS) for (const p of layoutStair(s)) {
  if (p.kind === 'fan') { rect(p.x - p.r - 0.7, p.z - p.r - 0.7, p.x + p.r + 0.7, p.z + p.r + 0.7, s.id); continue; }
  const c = Math.abs(Math.cos(p.yaw)), n = Math.abs(Math.sin(p.yaw)), hx = c * p.w / 2 + n * p.len / 2 + 0.75, hz = n * p.w / 2 + c * p.len / 2 + 0.75; rect(p.x - hx, p.z - hz, p.x + hx, p.z + hz, s.id);
}
for (const r of RAMPS) rect(Math.min(r.xLow, r.xHigh) - 5, r.z0, Math.max(r.xLow, r.xHigh) + 5, r.z1, 'rampa');
for (const p of PATCHES) if (p.id !== 'mendirek') rect(p.x0 - 0.5, p.z0 - 0.5, p.x1 + 0.5, p.z1 + 0.5, p.id);
/** Açık kalması gereken meydanlar ve yapı önleri. */
export const PLAZAS = [
  { id: 'dukkanOnu', x0: -18, z0: 118, x1: -1, z1: 128 }, { id: 'garajOnu', x0: 17, z0: -99, x1: 44, z1: -88 },
  { id: 'cinaralti', x0: -20, z0: 1, x1: 34, z1: 30 }, { id: 'saatli', x0: 0, z0: 72, x1: 38, z1: 100 }, { id: 'kordon', x0: -66, z0: 157, x1: 116, z1: 176 },
  { id: 'tepe', x0: -12, z0: -112, x1: 13, z1: -78 }, { id: 'yolBasi1', x0: 98, z0: 132, x1: 116, z1: 160 },
  { id: 'cinarKapisi', x0: 1, z0: -7, x1: 19, z1: 0 }, { id: 'limanBasi', x0: -1, z0: 134, x1: 17, z1: 140 },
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
const houseFits = (x, z, w, d, front) => {
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += w / Math.ceil(w / 1.5)) for (let b = -d / 2; b <= d / 2 + 1e-6; b += d / Math.ceil(d / 1.5)) if (blocked(x + a, z + b, 0.4)) return false;
  for (let a = -w / 2; a <= w / 2; a += 1.5) if (blocked(x + a, z + front * (d / 2 + 1), 0.1)) return false; // tente ve balkon payı
  return true;
};
/** Yan yana evler bitişir; hat boyu evlerin yanında geçilebilir aralık kalır. */
const overlaps = (list, x, z, w, d, m = 0.05) => list.some(h => Math.abs(h.x - x) < (h.w + w) / 2 + (h.side ? 1.7 : m) && Math.abs(h.z - z) < (h.d + d) / 2 + m + 1.2 * (Math.abs(h.x - x) < (h.w + w) / 2 - 0.5));
const SHOPS = ['BAKKAL HÜSEYİN', 'MANAV', 'BERBER', 'KASAP', 'AKTAR', 'ZEYTİNCİ', 'KAHVECİ', 'NALBUR', 'TUHAFİYE', 'PASTANE', 'ECZANE', 'KİTABEVİ', 'BALIK EKMEK', 'LOKANTA', 'PEYNİRCİ', 'BAHARATÇI', 'SAATÇİ', 'AYAKKABI TAMİRİ', 'EMLAK', 'DONDURMACI', 'ÇİÇEKÇİ', 'MEYHANE'];

/** Evin önü merdiven duvarına mı bakıyor? Oraya dükkân olmaz: girecek yer kalmaz, tente duvara girer. e: cephenin baktığı yön (x). */
const atStair = (x, z, w, d, e) => rects.some(q => STAIR_IDS.has(q.tag) && [-0.3, 0, 0.3].some(t => { const a = x + e * (w / 2 + 1.6), b = z + t * d; return a > q.x0 && a < q.x1 && b > q.z0 && b < q.z1; }));

/** Kasabanın kenarlarına doğru evler seyrelir, bahçeler başlar. */
const rim = x => (x < -108 || x > 92 ? 0.93 : x < -72 || x > 62 ? 0.62 : 0.4);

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

let cache = null;
export function planHouses() {
  if (cache) return cache;
  const R = rng(4821), list = SPECIAL.map(h => ({ yaw: 0, special: true, y: h.k === undefined ? h.y : LEVEL[h.k], ...h })); let seed = 11, shop = 0;
  const rampAt = (k, x, w) => RAMPS.find(r => r.k === k + 1 && x + w / 2 > Math.min(r.xLow, r.xHigh) && x - w / 2 < Math.max(r.xLow, r.xHigh));
  /** x boyunca sıra doldurur. zOf(x,w,d) ev merkezi z'sini verir, null = burada ev yok. */
  function row({ x0, x1, k, yaw, zOf, yOf, floors, dep = [7.4, 9], shops = 0, skip = 0.1, south = false }) {
    let x = x0;
    while (x < x1 - 5.5) {
      const w = Math.min(x1 - x, R.range(7.6, 11.8)), d = R.range(...dep), cx = x + w / 2, z = zOf(cx, w, d);
      if (R.chance(skip + rim(cx))) { x += R.range(5, 9); continue; }
      if (z === null || !houseFits(cx, z, w, d, yaw ? -1 : 1) || overlaps(list, cx, z, w, d)) { x += 1.2; continue; }
      const fl = R.pick(floors), kind = R(), flat = !south && fl === 2 && kind < 0.42;
      const h = { x: cx, z, w, d, yaw, k, y: yOf ? yOf(cx, z, d) : LEVEL[k], floors: fl, seed: seed++, roof: flat ? 'flat' : kind < 0.88 ? 'gable' : 'hip', ridge: R.chance(0.8) ? 'x' : 'z', wall: R.chance(0.28) ? 'stoneWall' : 'plaster' };
      if (flat) h.parapet = 0.25; if (R.chance(shops)) h.shop = { sign: SHOPS[shop++ % SHOPS.length] };
      list.push(h); x += w + (R.chance(0.5) ? 0.14 : R.range(1.9, 3.2));
    }
  }
  const north = k => (x, w, d) => { const a = edgeZ(k + 1, x - w / 2), b = edgeZ(k + 1, x + w / 2); if (a !== b) return null; return a + (rampAt(k, x, w) ? 8.35 : 0.35) + d / 2; };
  const south = k => (x, w, d) => { const a = edgeZ(k, x - w / 2), b = edgeZ(k, x + w / 2); return a === b ? a - 3.4 - d / 2 : null; };
  const E = X0 + 2, W = X1 - 3;
  // Hat boyu evleri: kapıları iniş hattına bakar, hattı dar sokağa çevirir. w/d hep dünya eksenindeki taban ölçüsüdür.
  for (const l of LINES) for (let i = 1; i < l.pts.length; i++) {
    const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], len = Math.hypot(bx - ax, bz - az); if (len < 7 || Math.abs(bz - az) / len < 0.75) continue;
    for (const e of R.chance(0.5) ? [1, -1] : [-1, 1]) for (let s = 1 + R() * 3; s < len; s += 2.5) {
      const w = R.range(6.6, 8), d = R.range(7, 9.4), t = s / len, x = ax + (bx - ax) * t + e * (l.w + 1.35 + w / 2 + Math.abs(bx - ax) / len * d / 2), z = az + (bz - az) * t; let k = 0; for (let q = 7; q > 0; q--) if (z < edgeZ(q, x)) { k = q; break; }
      if (Math.abs(x) > 100 || z < -97 || (k < 7 && z - d / 2 < Math.max(edgeZ(k + 1, x - w / 2), edgeZ(k + 1, x + w / 2)) + (rampAt(k, x, w) ? 8.4 : 0.35)) || (k && z + d / 2 > Math.min(edgeZ(k, x - w / 2), edgeZ(k, x + w / 2)) - 2.6)) continue;
      if (!houseFits(x, z, w, d, 1) || overlaps(list, x, z, w + 3.4, d + 0.6, 0)) continue;
      const fl = R.pick([1, 2, 2]), h = { x, z, w, d, side: true, yaw: -e * Math.PI / 2, k, y: LEVEL[k], floors: fl, seed: seed++, roof: R.chance(0.8) ? 'gable' : 'hip', ridge: R.chance(0.6) ? 'x' : 'z', wall: R.chance(0.35) ? 'stoneWall' : 'plaster' };
      if (R.chance(k < 4 ? 0.45 : 0.12)) { const sign = SHOPS[shop++ % SHOPS.length]; if (!atStair(x, z, w, d, -e)) h.shop = { sign }; } list.push(h); s += d + 1.5;
    }
  }
  // 7: Yukarı Mahalle, yamaca sırtını veren sıra ve batı sokağı
  const slopeY = (x, z, d) => Math.min(nodeY(x, 2 * Math.round((z + d / 2) / 2), 50), 60);
  row({ x0: E, x1: W, k: 7, yaw: 0, zOf: (x, w, d) => -107 - d / 2, yOf: slopeY, floors: [1, 2, 2], skip: 0.02 });
  row({ x0: E, x1: W, k: 7, yaw: Math.PI, zOf: south(7), floors: [1, 1, 2], south: true, skip: 0.06 });
  for (let k = 6; k >= 0; k--) {
    row({ x0: E, x1: W, k, yaw: 0, zOf: north(k), floors: k === 1 ? [2, 2, 3] : [2, 2, 2, 3], shops: [0.5, 0.75, 0.6, 0.35, 0.3, 0.1, 0.1][k], skip: 0.02 });
    // Ara sıra: iki sokağı daraltan tek katlı evler
    row({ x0: -70, x1: 90, k, yaw: k % 2 ? 0 : Math.PI, zOf: (x, w, d) => { const a = edgeZ(k + 1, x), b = k ? edgeZ(k, x) : 157; return rampAt(k, x, w) || b - a < 30 ? null : a + 12.2 + d / 2; }, floors: [1, 1, 2], south: true, shops: k < 4 ? 0.3 : 0.05, skip: 0.12, dep: [6.4, 7.4] });
    if (k) row({ x0: E, x1: W, k, yaw: Math.PI, zOf: south(k), floors: [1, 1, 2], south: true, shops: k < 4 ? 0.25 : 0.08, skip: 0.04, dep: [7, 8.2] });
  }
  paintHouses(list); return cache = list;
}

/**
 * Sokak aralarını dolduran bahçe ve avlular; evlerle aralarında 2-3 m'lik dar sokaklar bırakır.
 * Bahçe: bordür 0.55 m, toprak 0.38 m (içine düşen sürerek çıkar). Avlu: 2.1 m duvar, 2 m'lik açık kapı (gate: +1 güney, -1 kuzey).
 */
let gardens = null;
export function planGardens() {
  if (gardens) return gardens;
  const R = rng(907), houses = planHouses(), out = [], KIND = ['narenciye', 'zeytin', 'cicek', 'bostan', 'servi', 'cicek', 'incir'];
  const near = (x, z, w, d) => houses.some(h => Math.abs(h.x - x) < (h.w + w) / 2 + 1.7 && Math.abs(h.z - z) < (h.d + d) / 2 + 2.3) || out.some(h => Math.abs(h.x - x) < (h.w + w) / 2 + 2 && Math.abs(h.z - z) < (h.d + d) / 2 + 2);
  const inner = x => Math.abs(x - 2) < 100;
  /** Avlu kapısının önü: en az 2 m açık sokak (duvar dibine ya da uçuruma açılan kapı olmaz). */
  const gateFree = (x, z, w, d, g) => { const q = z + g * (d / 2 + 1.1); return !houses.some(h => Math.abs(h.x - x) < (h.w + w) / 2 && Math.abs(h.z - q) < h.d / 2 + 1.2) && ![1, 2, 3, 4, 5, 6, 7].some(k => q > edgeZ(k, x) - 2.6 && z < edgeZ(k, x)); };
  function tryPlace(x, z, w, d, kind, seed) {
    if (near(x, z, w, d)) return false;
    for (let a = -w / 2; a <= w / 2; a += 1) for (let b = -d / 2; b <= d / 2; b += 1) if (blocked(x + a, z + b, 1.2, { lane: -0.95 })) return false;
    for (let k = 1; k < 8; k++) for (const e of [-w / 2, w / 2]) { const q = edgeZ(k, x + e); if (z + d / 2 > q - 2 && z - d / 2 < q + 1.9) return false; }
    const side = R.chance(0.5) ? 1 : -1, gate = gateFree(x, z, w, d, side) ? side : gateFree(x, z, w, d, -side) ? -side : 0;
    out.push({ x, z, w, d, kind: kind === 'avlu' && !(gate && z > -96 && z < 138 && w >= 7 && d >= 5) ? 'cicek' : kind, gate, seed }); return true;
  }
  // Önce iniş hatlarının iki yanı: yüksek avlu duvarları hattı dar bir sokağa çevirir
  let n = 0;
  for (let pass = 0; pass < 6; pass++) for (const l of LINES) for (let i = 1; i < l.pts.length; i++) {
    const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
    for (let s = R() * 3; s < len; s += 3) for (const e of [1, -1]) {
      n++; const w = R.pick(pass < 3 ? [7, 8, 9, 10] : [4, 5, 6, 7]), d = R.pick(pass < 3 ? [5, 6, 7, 9] : [3, 4, 5]), off = l.w + 0.45 + Math.abs(tz) * w / 2 + Math.abs(tx) * d / 2 + R() * 0.6;
      tryPlace(Math.round((ax + tx * s + tz * off * e) * 2) / 2, Math.round((az + tz * s - tx * off * e) * 2) / 2, w, d, R.chance(0.8) ? 'avlu' : R.pick(KIND), n);
    }
  }
  for (let q = 0; q < 9000 && out.length < 135; q++) {
    const big = q < 5000, w = 2 * (big ? R.int(4, 6) : R.int(2, 4)), d = 2 * (big ? R.int(2, 4) : R.int(1, 2)) + 1, x = Math.round(R.range(X0 + 4, X1 - 4)), z = Math.round(R.range(-100, 154));
    tryPlace(x, z, w, d, inner(x) && R.chance(0.5) ? 'avlu' : R.pick(KIND), n + q);
  }
  return gardens = out;
}
