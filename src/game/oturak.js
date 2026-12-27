import { wrap } from '../core/math.js';
import { HIP } from '../models/sit.js';

/**
 * Dünyanın oturulacak yerleri. Liste kitten gelir (kit.js seat, world.oturaklar): burada tek bir yer adı yazmaz, sonradan eklenen semtin bankı da kendiliğinden buradadır.
 * Her oturak kişi kişi yerlere bölünür. Bir yerin gerçekten kullanılabilir olduğu (önü açık ve düz, üstü boş, çiçeğin içinde değil, kimse oturmuyor) oyuncu yanına ilk geldiğinde bir kez ölçülür: açılış bunun bedelini ödemez.
 *   yer: { x, y, z (kalçanın değdiği nokta), yaw, h (yerden yüksekliği), sx, sy, sz (önünde ayakta durulan nokta), fx, fz (otururken ayakların arası), side (0 önden, 1 solundan, -1 sağından geçilir), on, back, tip, ok }
 */
const CELL = 6, LOW = 0.33, HIGH = 0.64, BODY = 0.26, STEP = 0.27; // m: kare; oturağın en alçağı, en yükseği; bedenin yarıçapı; adımla çıkılan
const NEAR = { walk: 1.7, ride: 2.3 }, WALL = 1; // m: ne kadar yakındayken önerilir; alçak duvar yalnız dibindeyken
const PAST = 0.36, KNEE = 0.42, LONG = 0.85, FURTHEST = 6; // m: yürüyenin bisikletten payı; oturanın bacağından payı; bisikletin yarı boyu; yürünecek en uzun yol
const SIDES = [[0.75, 0], [-0.75, 0], [0.6, -0.45], [-0.6, -0.45], [0.6, 0.45], [-0.6, 0.45], [0.5, 0], [-0.5, 0], [0, -1.1], [0, 1.15]]; // m: inilen yer (sağa, öne)
const STAGES = [[0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2], [0], [0.8], [-0.8], [0.4], [-0.4]]; // m: bisiklet ayağın yerindeyse inerken bu kadar itilir; ilk sıra yalnız dümdüz yollar içindir, ötekiler dolanır (pahalıdır, taramada birer birer)
const col = {};

export function createSeats({ ground, world, sight }) {
  const grid = new Map(), all = [], key = (a, b) => a * 4096 + b, crowd = world.seyirci || [];
  for (const o of world.oturaklar || []) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); for (let i = 0; i < o.n; i++) {
    const u = (i - (o.n - 1) / 2) * o.gap, q = { x: o.x + c * u, y: o.y, z: o.z - s * u, yaw: o.yaw, h: 0.455, sx: 0.5, sy: 0.5, sz: 0.5, fx: 0.5, fz: 0.5, side: 0, on: o.on, back: o.back, tip: o.tip, ok: null, k: 0.5, far: null, plan: null, end: o.n < 3 ? (o.n - 1) / 2 * o.gap + 0.55 : 0, u }; all.push(q);
    const k = key(Math.floor(q.x / CELL), Math.floor(q.z / CELL)), L = grid.get(k); if (L) L.push(q); else grid.set(k, [q]);
  } }
  const open = (x, z, y, r = BODY, lo = 0.4) => { ground.collide(x, z, r, y + lo, y + 1.7, col); return !col.hit; };
  /** Seyirci listesindekilerden biri burada mı (oturan ya da ayağının bastığı yerde duran)? */
  function crowded(q) { for (const p of crowd) { const dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(p.y - q.y + 0.455) > 0.25 || dx * dx + dz * dz > 2) continue; /* tribünde alt sıradaki ayak ucunda oturur, engel değildir */ const c = Math.cos(q.yaw), s = Math.sin(q.yaw), a = Math.abs(dx * c - dz * s), f = dx * s + dz * c; if (f > -0.45 && f < 0.95 && a < (f < 0.35 ? 0.5 : 0.35)) return true; } return false; }
  /** Tribünde önünde ya da arkasında biri var mı: pisti o kapatır, kamera ona sığmaz. */
  function hemmed(q) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw); for (const p of crowd) { const dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(dx * c - dz * s) < 0.45 && Math.abs(dx * s + dz * c) < 3 && Math.abs(p.y - q.y) < 2) return true; } return false; }
  /** Bedeni ya da bacağı begonvilin, çalının içinde mi? */
  const green = [], BODYPARTS = [[-0.02, 0, 0.14], [0, 0.17, 0.14], [0, -0.17, 0.14], [-0.02, 0, 0.35], [-0.02, 0, 0.7], [0, -0.2, 0.55], [0, 0.2, 0.55], [0.1, 0, 0.9], [0.32, 0.12, 0.1], [0.32, -0.12, 0.1], [0.5, 0.12, -0.2], [0.5, -0.12, -0.2]]; // öne, yana, yukarı (kalçanın değdiği yerden)
  function thorny(q) { sight.near(q.x, q.y, q.z, 1, green, 2); const s = Math.sin(q.yaw), c = Math.cos(q.yaw); for (const b of green) if (b.leaf) for (const [f, u, h] of BODYPARTS) { const x = q.x + s * f + c * u, z = q.z + c * f - s * u, y = q.y + h; if (y > b.y - 0.05 && y < b.y + b.h && Math.hypot(x - b.x, z - b.z) < b.r + 0.06) return true; } return false; }
  function check(q) {
    if (q.ok !== null) return q.ok; q.ok = false; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), d = q.on + 0.33, floor = ground.height(q.x + s * d, q.z + c * d, q.y + 0.1), h = q.y - floor; if (h < LOW || h > HIGH || floor < 0.3) return false;
    const foot = ground.height(q.x + s * (q.on + 0.1), q.z + c * (q.on + 0.1), q.y - 0.1); if (Math.abs(foot - floor) > 0.07) return false; // ayak basılan yer düz
    if (Math.abs(ground.height(q.x, q.z, q.y + 0.2) - q.y) > 0.06 || !open(q.x + s * 0.06, q.z + c * 0.06, q.y, 0.2, 0.46) || crowded(q) || thorny(q) || q.tip === 'tribun' && hemmed(q)) return false; q.h = h; q.fx = q.x + s * HIP; q.fz = q.z + c * HIP;
    for (const side of [0, 1, -1]) { // önü masayla kapalıysa yanından
      const x = side ? q.x + c * side * 0.62 + s * 0.1 : q.x + s * d, z = side ? q.z - s * side * 0.62 + c * 0.1 : q.z + c * d, y = ground.height(x, z, q.y + 0.05); if (side && q.tip !== 'masa' && q.tip !== 'sandalye' || Math.abs(y - floor) > 0.07 || !open(x, z, y)) continue;
      q.side = side; q.sx = x; q.sy = y; q.sz = z; return q.ok = true;
    } return false;
  }
  /** Duran bisiklet: yolu ve ayağın yerini kapatır. */
  const bike = { on: false, x: 0.5, z: 0.5, s: 0.5, c: 0.5 }, park = (x, z, yaw) => { bike.on = true; bike.x = x; bike.z = z; bike.s = Math.sin(yaw); bike.c = Math.cos(yaw); };
  /** Bisikletin orta çizgisine uzaklık. */
  const apart = (x, z) => { if (!bike.on) return 9; const a = x - bike.x, b = z - bike.z, t = Math.max(-LONG, Math.min(LONG, a * bike.s + b * bike.c)); return Math.hypot(a - bike.s * t, b - bike.c * t); };
  /** (x0, y0, z0)'dan (x1, z1)'e yürünür mü? Duvar, uçurum, oturağın kendisi ve bisiklet yolu keser; tribünün sırası basamak gibi çıkılır. */
  function clear(x0, y0, z0, x1, z1, step) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.22); let y = y0, was = apart(x0, z0); for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, h = ground.height(x, z, y + step + 0.02), a = apart(x, z); if (y - h > step + 0.1 || a < PAST && a < was - 0.004 || !open(x, z, h, 0.26, step + 0.04)) return false; /* yokuşta gövde geriden gelir: pay */ y = h; was = a; } return true; }
  /** Bulunan yolun ara durakları: [x, z]; sonu yerin önüdür. */
  const path = []; let by0 = 0.5; // bisikletin durduğu yükseklik
  /**
   * Yol: doğrudan, bankın ucundan ya da masanın, bisikletin çevresinden dolanarak. path doldurulur. deep: dolanmayı da dene (pahalıdır; bir taramada en çok bir kez).
   */
  function way(q, p, deep = true) {
    const step = q.tip === 'tribun' ? 0.44 : STEP; path.length = 0; if (clear(p.x, p.y, p.z, q.sx, q.sz, step)) return true; if (!deep) return false; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), N = [], put = (x, z) => { const y = ground.height(x, z, q.sy + 0.4); if (Math.abs(y - q.sy) < 0.5 && open(x, z, y, 0.22, step + 0.1) && apart(x, z) > PAST) N.push({ x, z, y, g: 1e9, from: null, done: false }); };
    if (q.end) for (const e of [1, -1]) { const u = e * q.end - q.u + e * 0.35; put(q.x + c * u + s * (q.on + 0.33), q.z - s * u + c * (q.on + 0.33)); } if (bike.on) for (const a of [1.3, -1.3, 0]) for (const b of [0.62, -0.62]) put(bike.x + bike.s * a + bike.c * b, bike.z + bike.c * a - bike.s * b);
    for (const r of [0.95, 1.5]) for (let i = 0; i < 8; i++) put(q.x + Math.sin(q.yaw + i * 0.785) * r, q.z + Math.cos(q.yaw + i * 0.785) * r);
    const end = { x: q.sx, z: q.sz, y: q.sy, g: 1e9, from: null, done: false }; N.push(end); let at = { x: p.x, z: p.z, y: p.y, g: 0, from: null, done: true }; const home = at;
    for (let k = 0; k < 14; k++) {
      for (const n of N) { if (n.done) continue; const g = at.g + Math.hypot(n.x - at.x, n.z - at.z) + 0.12; if (g < n.g && g < FURTHEST && !(at === home && n === end) && clear(at.x, at.y, at.z, n.x, n.z, step)) { n.g = g; n.from = at; } }
      let best = null, bd = 1e8; for (const n of N) if (!n.done && n.g < 1e8) { const f = n.g + Math.hypot(n.x - q.sx, n.z - q.sz); if (f < bd) { bd = f; best = n; } } if (!best) return false; best.done = true; at = best; if (at === end) { for (let n = end.from; n !== home; n = n.from) path.unshift([n.x, n.z]); return true; }
    } return false;
  }
  const length = (q, x, z) => { let l = 0; for (const [a, b] of path) { l += Math.hypot(a - x, b - z); x = a; z = b; } return l + Math.hypot(q.sx - x, q.sz - z); }, legs = q => apart(q.fx + Math.sin(q.yaw) * 0.15, q.fz + Math.cos(q.yaw) * 0.15);
  /** Bisiklet (x, z) boyunca itilebilir mi? */
  const rolls = (P, s, c, r) => { for (let k = 0.2; k <= Math.abs(r) + 0.01; k += 0.2) { const m = Math.sign(r) * (k + 0.75), x = P.pos.x + s * m, z = P.pos.z + c * m, y = ground.height(x, z, P.pos.y + 0.4); if (Math.abs(y - P.pos.y) > 0.16 || !open(x, z, y, 0.24, 0.3)) return false; } return true; };
  /**
   * Bisikletin üstünden: hangi yana inilir, bisiklet ne kadar itilir, oradan nasıl yürünür? Yerin yanına inilir ki bisikletin içinden geçilmesin; bisiklet ayağın yerindeyse itilir.
   * Dönen: { x, z: inilen yer, roll: ileri itilen, path } ya da null. Duran bisiklette hesap yinelenmez; bulunamadıysa sonraki çağrı aramayı sürdürür.
   */
  /** İtilen bisikletin yanında (x, z)'den r kadar yürünebiliyor mu? Vardığı yerin yüksekliği ya da null. */
  function alongside(x, z, s, c, r) { let y = 0; const n = Math.ceil(Math.abs(r) / 0.2); for (let i = 0; i <= n; i++) { const k = n ? r * i / n : 0, h = ground.height(x + s * k, z + c * k, (i ? y + 0.24 : by0 + 0.4)); if (Math.abs(h - (i ? y : by0)) > (i ? 0.24 : 0.38) || !open(x + s * k, z + c * k, h, 0.24, i ? 0.32 : 0.4)) return null; y = h; } return y; }
  const same = (n, P) => Math.hypot(P.pos.x - n.px, P.pos.z - n.pz) < 0.03 && Math.abs(wrap(P.yaw - n.pa)) < 0.03, known = (q, P) => !!q.plan && same(q.plan, P) && (q.plan.ok || q.plan.stage >= STAGES.length);
  function leave(q, P) {
    const plan = q.plan ||= { x: 0.5, z: 0.5, roll: 0.001, px: 1e9, pz: 0.5, pa: 0.5, ok: false, path: [], stage: 0 }; if (!same(plan, P)) { plan.px = P.pos.x; plan.pz = P.pos.z; plan.pa = P.yaw; plan.ok = false; plan.stage = 0; } if (plan.ok || plan.stage >= STAGES.length) return plan.ok ? plan : null;
    const s = Math.sin(P.yaw), c = Math.cos(P.yaw); by0 = P.pos.y;
    const now = STAGES[plan.stage++], deep = now.length === 1; for (const r of now) { if (r && !rolls(P, s, c, r)) continue; park(P.pos.x + s * r, P.pos.z + c * r, P.yaw); if (legs(q) < KNEE) continue; let top = 1e9, tried = 0;
      for (const [a, b] of SIDES) { const x = P.pos.x + c * a + s * b, z = P.pos.z - s * a + c * b, ex = x + s * r, ez = z + c * r, y = alongside(x, z, s, c, r); if (y === null || deep && ++tried > 3 || !way(q, { x: ex, y, z: ez }, deep)) continue; const l = length(q, ex, ez) + (Math.abs(b) > 0.9 ? 0.6 : 0); if (l < top) { top = l; plan.ok = true; plan.x = x; plan.z = z; plan.roll = r; plan.path = path.slice(); } }
      if (plan.ok) { bike.on = false; return plan; } } bike.on = false; return null;
  }
  /** Yayan: elinin altındaki bisiklet de yolu keser. */
  function walk(q, P, deep = true) { bike.on = false; const B = P.bikePos; if (B && Math.hypot(B.x - q.x, B.z - q.z) < 4 && Math.abs(B.y - q.sy) < 1.2) { park(B.x, B.z, P.bikeYaw); if (legs(q) < 0.2) { bike.on = false; return false; } } const ok = way(q, P.pos, deep); bike.on = false; return ok; }
  const found = [], byK = (a, b) => a.k - b.k;
  return {
    all, check, way, walk, leave, path,
    /** Oyuncunun yanındaki en uygun yer ya da null. busy(yer): orada şimdi biri var mı. Bir çağrıda en çok bir yeni yer ölçülür ve bir dolambaçlı yol aranır: 144 karelik ekranda takılmasın. */
    near(P, busy, last = null) {
      const foot = P.mode === 'walk', p = P.pos, R = foot ? NEAR.walk : NEAR.ride, a = Math.floor(p.x / CELL), b = Math.floor(p.z / CELL); found.length = 0;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const L = grid.get(key(a + i, b + j)); if (L) for (const q of L) {
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz), wall = q.tip === 'duvar'; if (d > (wall ? WALL + 0.25 : R) || wall && !foot || q.ok === false || Math.abs(p.y - q.y + 0.45) > 0.75) continue;
        q.k = d + (wall ? 0.7 : 0) + 0.35 * Math.abs(wrap(Math.atan2(dx, dz) - P.yaw)) / Math.PI - (q === last ? 0.25 : 0); found.push(q);
      } }
      found.sort(byK); let first = true, deep = true; for (const q of found) {
        if (q.ok === null) { if (!first) continue; first = false; } if (!check(q) || busy(q)) continue;
        if (!foot) { if (!known(q, P)) { if (!deep) continue; deep = false; } if (leave(q, P)) return q; if (!known(q, P)) return null; continue; } // en yakınınki bitmeden uzaktakine geçilmez
        if (walk(q, P, false)) return q; const f = q.far ||= { x: 1e9, z: 0.5, ok: false }; if (Math.hypot(f.x - p.x, f.z - p.z) > 0.2) { if (!deep) continue; deep = false; f.x = p.x; f.z = p.z; f.ok = walk(q, P); } if (f.ok) return q;
      } return null;
    },
  };
}
