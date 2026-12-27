import { TAC } from '../world/tac.js';
import { SEATED } from '../world/crowd-looks.js';

/**
 * Gözün önünü kesen ama çarpışmayan şeyler: çalı, begonvil, ağaç tacı, duran seyirci, yarışın bezleri. Duvarı ground.ray, şemsiyeyi ve tenteyi ground.shade söyler; bu üçü birlikte "oradan görünüyor mu" sorusunun cevabıdır.
 * Oturanın kamerası (oturma.js), oturağın kendisi (oturak.js) ve dublörün izleneceği yer (telefon-dublor.js) aynı listeyi kullanır.
 *   cisim: { x, y, z, r, h, flat: 0 } dik silindir ya da { flat: 1, ax, az, bx, bz, y, h } dik bez. leaf: yaprak (kamera dibindeyken ekranı kaplar).
 */
const CELL = 12, KEY = (a, b) => a * 4096 + b;
export const MAN = 0.4, TALL = 1.8, LOW = 1.42; // m: insanın kameraya kapalı yarıçapı, boyu; oturanın boyu

export function createSight({ ground, world }) {
  const grid = new Map(), seated = new Set(SEATED); let all = 0;
  const add = (o, x, z) => { const k = KEY(Math.floor(x / CELL), Math.floor(z / CELL)), L = grid.get(k); L ? L.push(o) : grid.set(k, [o]); all++; }, body = (x, y, z, r, h, leaf) => add({ flat: 0, x, y, z, r, h, leaf }, x, z);
  for (const b of world.calilar || []) if (b.k) for (const [a, c, r] of TAC[b.k] || []) body(b.x, b.y + a * b.s, b.z, r * b.s, (c - a) * b.s, 1); else body(b.x, b.y, b.z, b.r, b.h, 1);
  for (const p of world.seyirci || []) body(p.x, p.y, p.z, MAN, (seated.has(p.tip) ? LOW : TALL) * (p.s || 1), 0);
  for (const o of world.bezler || []) if (o.t === 'bez' && o.h > 0.3) add({ flat: 1, ax: o.a[0], az: o.a[2], bx: o.b[0], bz: o.b[2], y: Math.min(o.a[1], o.b[1]) - o.h, h: o.h + Math.abs(o.a[1] - o.b[1]), leaf: 0 }, (o.a[0] + o.b[0]) / 2, (o.a[2] + o.b[2]) / 2);
  for (const o of world.bezler || []) if (o.t === 'yelken') { const h = o.h || 3.4, w = 0.24 * h, [x, y, z] = o.at; add({ flat: 1, ax: x, az: z, bx: x + Math.cos(o.yaw) * w, bz: z - Math.sin(o.yaw) * w, y: y + h * 0.2, h: h * 0.8, leaf: 0 }, x, z); }
  const S = {
    get size() { return all; },
    /** (x, y, z)'nin R kadar yakınındakiler out'a yazılır; tall: dikeyde ne kadar. */
    near(x, y, z, R, out, tall = 4) {
      out.length = 0; const w = R + 6; for (let i = Math.floor((x - w) / CELL); i <= Math.floor((x + w) / CELL); i++) for (let j = Math.floor((z - w) / CELL); j <= Math.floor((z + w) / CELL); j++) { const L = grid.get(KEY(i, j)); if (L) for (const b of L) { if (b.y > y + tall || b.y + b.h < y - tall) continue; const cx = b.flat ? (b.ax + b.bx) / 2 : b.x, cz = b.flat ? (b.az + b.bz) / 2 : b.z, r = b.flat ? Math.hypot(b.ax - b.bx, b.az - b.bz) / 2 : b.r; if (Math.hypot(cx - x, cz - z) < R + r) out.push(b); } } return out;
    },
    /** (px, py, pz)'den birim (dx, dy, dz) yönünde l kadar giderken listedeki ilk cisme uzaklık; yoksa l. */
    hit(L, px, py, pz, dx, dy, dz, l) { for (let i = 0; i < L.length; i++) { const b = L[i]; l = b.flat ? cloth(px, py, pz, dx, dy, dz, l, b) : past(px, py, pz, dx, dy, dz, l, b.x, b.y, b.z, b.r, b.h); } return l; },
    /** a noktasından b noktası görünür mü: duvar, örtü, listedekiler. gap: b'nin bu kadar yakınındaki engel sayılmaz. */
    clear(L, ax, ay, az, bx, by, bz, gap = 0.7, step = 0.25) { let dx = bx - ax, dy = by - ay, dz = bz - az; const d = Math.hypot(dx, dy, dz); if (d < gap) return true; dx /= d; dy /= d; dz /= d; return S.hit(L, ax, ay, az, dx, dy, dz, d) > d - gap && ground.shade(ax, ay, az, dx, dy, dz, d) > d - gap && ground.ray(ax, ay, az, dx, dy, dz, d - gap, step) > d - gap - step * 1.5; },
  };
  return S;
}

/** Dik bir silindire (x, y, z; r, tall) kadar yol; önünde değilse l. */
export function past(px, py, pz, dx, dy, dz, l, x, y, z, r, tall) {
  const f = dx * dx + dz * dz; if (f < 1e-6) return l; const ox = px - x, oz = pz - z, h = (ox * dx + oz * dz) / f, c = (ox * ox + oz * oz - r * r) / f, D = h * h - c; if (D <= 0) return l; const R = Math.sqrt(D), out = Math.min(l, -h + R), top = y + tall; let a = Math.max(0, -h - R); if (out <= a) return l;
  const ya = py + dy * a, yb = py + dy * out; if (ya > top) { if (yb > top) return l; a = (top - py) / dy; } else if (ya < y) { if (yb < y) return l; a = (y - py) / dy; } return a < l ? a : l;
}
/** Dik bir beze kadar yol; değmezse l. */
function cloth(px, py, pz, dx, dy, dz, l, b) {
  const ex = b.bx - b.ax, ez = b.bz - b.az, D = dx * ez - dz * ex; if (Math.abs(D) < 1e-6) return l; const qx = b.ax - px, qz = b.az - pz, t = (qx * ez - qz * ex) / D, s = (qx * dz - qz * dx) / D; if (t <= 0 || t >= l || s < 0 || s > 1) return l; const y = py + dy * t; return y > b.y && y < b.y + b.h ? t : l;
}
