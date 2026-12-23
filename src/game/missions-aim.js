/**
 * Öğretici adımının yeri ve oraya götüren kısa yol.
 * Yer, oyuncunun o anda durduğu noktaya göre seçilir: kolay, yakın, yokuş aşağı. (Baştan seçilen sabit yer, oyuncu
 * aşağı sallandıktan sonra yüz metre arkada ve tepede kalıyordu.)
 */
const UP = 5, BACK = 25, HARD = 45, STAY = 1.5, AGAIN = 2; // bir metre yokuş, tepeye geri dönmek ve bir zorluk basamağı kaç metre yol sayılır; yenisi ancak bu kadar iyiyse seçilir; bakma aralığı (sn)

/** Takip kamerası q'nun ({x, y, z, yaw}) arkasında kaç metre açık yer bulur? VIEW kadarı yetmezse kamera tepeye kalkar, yol görünmez. */
export const VIEW = 2.2;
export function viewRoom(ground, q, max = 4.5) {
  const pit = 0.3; return ground.ray ? ground.ray(q.x, q.y + 1.2, q.z, -Math.sin(q.yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(q.yaw) * Math.cos(pit), max + 0.35, 0.16) - 0.3 : max;
}

/**
 * Kalkışın gerisinde hız alınacak yer: en çok want metre geriye, engel ya da basamak çıkana dek.
 * Duvar, aynı noktaya daha yukarıdan bakılınca çıkan ikinci yüzeyden anlaşılır.
 */
export function runUp(ground, from, want = 16) {
  const fx = Math.sin(from.yaw), fz = Math.cos(from.yaw), at = d => ({ x: from.x - fx * d, y, z: from.z - fz * d, yaw: from.yaw }), hit = {}, sea = Math.min(0.3, from.y - 0.2); let y = from.y; const way = [at(0)];
  const clear = (x, z) => { const a = ground.height(x, z, y + 1), b = ground.height(x, z, y + 2.6); return a > sea && Math.abs(a - y) < 0.4 && b - a < 0.3; };
  for (let d = 0.5; d <= want; d += 0.5) {
    const p = at(d); if (!clear(p.x, p.z) || !clear(p.x + fz * 0.6, p.z - fx * 0.6) || !clear(p.x - fz * 0.6, p.z + fx * 0.6)) break;
    ground.collide?.(p.x, p.z, 0.35, y + 0.4, y + 1.5, hit); if (hit.hit) break; y = p.y = ground.height(p.x, p.z, y + 1); way.push(p);
  }
  const i = Math.max(0, way.length - (way.length > want * 2 ? 1 : 4)); // engelin dibinde değil, bir buçuk metre önünde dur
  for (let k = i; k >= 0 && k > i - 7; k--) if (viewRoom(ground, way[k]) >= VIEW) return way[k];
  return way[i];
}

export function createAim({ transfers, ground }) {
  const easy = transfers.filter(t => (t.difficulty || 1) <= 2 && !t.after && !/^dag_/.test(t.id)), sets = { // kasabadaki kolaylar: dağın dar kalkışlarında acemi hattı tutturamaz, damlara da başka bir transferle çıkılır
    transfer: (easy.length ? easy : transfers).map(t => ({ x: t.from.x, y: t.from.y, z: t.from.z, yaw: t.from.yaw, hard: ((t.difficulty || 1) - 1) * HARD })),
    stairs: (ground.solids || []).filter(s => s.kind === 2 && s.yHigh - s.yLow >= 1.5 && s.hw >= 1) // tepe basamağının bir metre gerisi, yüzü aşağı
      .map(s => ({ x: s.x + s.s * (s.hd + 1), y: s.yHigh, z: s.z + s.c * (s.hd + 1), yaw: Math.atan2(-s.s, -s.c), hard: 0 })),
  };
  const above = (o, p) => o.y - p.y > 1, cost = (o, p) => Math.hypot(o.x - p.x, o.z - p.z) + (above(o, p) ? BACK + UP * (o.y - p.y - 1) : 0) + o.hard;
  let kind = '', cur = null, t = 0;
  return {
    /** Adımın yeri ({x, y, z, yaw}) ya da null. Seçilen yer, belirgin biçimde iyisi çıkmadıkça değişmez. */
    at(k, p) {
      if (k !== kind) { kind = k; cur = null; } else if (cur && t > 0) return cur; t = AGAIN;
      let best = cur, b = cur ? cost(cur, p) / STAY - (above(cur, p) ? 0 : 15) : Infinity; // aşağısında kalınan yere geri çağırmaz
      for (const o of sets[k] || []) { const d = cost(o, p); if (d < b) { b = d; best = o; } } return cur = best;
    },
    tick(dt) { t -= dt; },
    /** Seçili yerin gerisi: oradan düz sürünce adım biter. */
    approach: () => (cur ? runUp(ground, cur, kind === 'stairs' ? 8 : 16) : null),
  };
}
