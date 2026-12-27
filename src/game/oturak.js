import { wrap } from '../core/math.js';
import { HIP } from '../models/sit.js';

/**
 * Dünyanın oturulacak yerleri. Liste kitten gelir (kit.js seat, world.oturaklar): burada tek bir yer adı yazmaz, sonradan eklenen semtin bankı da kendiliğinden buradadır.
 * Her oturak kişi kişi yerlere bölünür. Bir yerin gerçekten kullanılabilir olduğu (önü açık ve düz, üstü boş, kimse oturmuyor) oyuncu yanına ilk geldiğinde bir kez ölçülür: açılış bunun bedelini ödemez.
 *   yer: { x, y, z (kalçanın değdiği nokta), yaw, h (yerden yüksekliği), sx, sy, sz (önünde ayakta durulan nokta), fx, fz (otururken ayakların arası), side (0 önden, 1 solundan, -1 sağından geçilir), on, back, tip, ok }
 */
const CELL = 6, LOW = 0.33, HIGH = 0.64, BODY = 0.26, STEP = 0.27; // m: kare; oturağın en alçağı, en yükseği; bedenin yarıçapı; adımla çıkılan
const NEAR = { walk: 1.7, ride: 2.3 }, WALL = 1; // m: ne kadar yakındayken önerilir; alçak duvar yalnız dibindeyken
const col = {};

export function createSeats({ ground, world }) {
  const grid = new Map(), all = [], key = (a, b) => a * 4096 + b, crowd = world.seyirci || [];
  for (const o of world.oturaklar || []) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); for (let i = 0; i < o.n; i++) {
    const u = (i - (o.n - 1) / 2) * o.gap, q = { x: o.x + c * u, y: o.y, z: o.z - s * u, yaw: o.yaw, h: 0.455, sx: 0.5, sy: 0.5, sz: 0.5, fx: 0.5, fz: 0.5, side: 0, on: o.on, back: o.back, tip: o.tip, ok: null, end: o.n < 3 ? (o.n - 1) / 2 * o.gap + 0.55 : 0, u }; all.push(q);
    const k = key(Math.floor(q.x / CELL), Math.floor(q.z / CELL)), L = grid.get(k); if (L) L.push(q); else grid.set(k, [q]);
  } }
  const open = (x, z, y, r = BODY, lo = 0.4) => { ground.collide(x, z, r, y + lo, y + 1.7, col); return !col.hit; };
  /** Seyirci listesindekilerden biri burada mı (oturan ya da ayağının bastığı yerde duran)? */
  function crowded(q) { for (const p of crowd) { const dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(p.y - q.y + 0.455) > 0.25 || dx * dx + dz * dz > 2) continue; /* tribünde alt sıradaki ayak ucunda oturur, engel değildir */ const c = Math.cos(q.yaw), s = Math.sin(q.yaw), a = Math.abs(dx * c - dz * s), f = dx * s + dz * c; if (f > -0.45 && f < 0.95 && a < (f < 0.35 ? 0.5 : 0.35)) return true; } return false; }
  function check(q) {
    if (q.ok !== null) return q.ok; q.ok = false; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), d = q.on + 0.33, floor = ground.height(q.x + s * d, q.z + c * d, q.y + 0.1), h = q.y - floor; if (h < LOW || h > HIGH || floor < 0.3) return false;
    const foot = ground.height(q.x + s * (q.on + 0.1), q.z + c * (q.on + 0.1), q.y - 0.1); if (Math.abs(foot - floor) > 0.07) return false; // ayak basılan yer düz
    if (Math.abs(ground.height(q.x, q.z, q.y + 0.2) - q.y) > 0.06 || !open(q.x + s * 0.06, q.z + c * 0.06, q.y, 0.2, 0.46) || crowded(q)) return false; q.h = h; q.fx = q.x + s * HIP; q.fz = q.z + c * HIP;
    for (const side of [0, 1, -1]) { // önü masayla kapalıysa yanından
      const x = side ? q.x + c * side * 0.62 + s * 0.1 : q.x + s * d, z = side ? q.z - s * side * 0.62 + c * 0.1 : q.z + c * d, y = ground.height(x, z, q.y + 0.05); if (side && q.tip !== 'masa' && q.tip !== 'sandalye' || Math.abs(y - floor) > 0.07 || !open(x, z, y)) continue;
      q.side = side; q.sx = x; q.sy = y; q.sz = z; return q.ok = true;
    } return false;
  }
  /** (x, y, z)'den yerin önüne yürünür mü? Duvar, uçurum ve oturağın kendisi yolu keser; tribünün sırası basamak gibi çıkılır. */
  function clear(x0, y0, z0, x1, z1, step) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.22); let y = y0; for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, h = ground.height(x, z, y + step + 0.02); if (y - h > step + 0.1 || !open(x, z, h, 0.22, step + 0.1)) return false; y = h; } return true; }
  const turn = { x: 0.5, z: 0.5, on: false };
  /** Yol: doğrudan ya da bankın ucundan dolanarak. turn doldurulur. */
  function way(q, p) {
    const step = q.tip === 'tribun' ? 0.44 : STEP; turn.on = false; if (clear(p.x, p.y, p.z, q.sx, q.sz, step)) return true; if (!q.end) return false; const s = Math.sin(q.yaw), c = Math.cos(q.yaw);
    for (const e of (p.x - q.x) * c - (p.z - q.z) * s > 0 ? [1, -1] : [-1, 1]) { const u = e * q.end - q.u + e * 0.35, x = q.x + c * u + s * (q.on + 0.33), z = q.z - s * u + c * (q.on + 0.33); if (clear(p.x, p.y, p.z, x, z, step) && clear(x, ground.height(x, z, p.y + 0.4), z, q.sx, q.sz, step)) { turn.on = true; turn.x = x; turn.z = z; return true; } } return false;
  }
  return {
    all, check, way, turn,
    /** Oyuncunun yanındaki en uygun yer ya da null. busy(yer): orada şimdi biri var mı. */
    near(P, busy, last = null) {
      const walk = P.mode === 'walk', p = P.pos, R = walk ? NEAR.walk : NEAR.ride, a = Math.floor(p.x / CELL), b = Math.floor(p.z / CELL); let best = null, bd = 1e9, first = true; /* bir çağrıda en çok bir yeni yer ölçülür: 144 karelik ekranda takılmasın */
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const L = grid.get(key(a + i, b + j)); if (L) for (const q of L) {
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz), wall = q.tip === 'duvar'; if (d > (wall ? WALL + 0.25 : R) || wall && !walk || q.ok === false || Math.abs(p.y - q.y + 0.45) > 0.75) continue;
        const k = d + (wall ? 0.7 : 0) + 0.35 * Math.abs(wrap(Math.atan2(dx, dz) - P.yaw)) / Math.PI - (q === last ? 0.25 : 0); if (k >= bd) continue; if (q.ok === null) { if (!first) continue; first = false; } if (check(q) && !busy(q) && way(q, p)) { bd = k; best = q; }
      } } return best;
    },
  };
}
