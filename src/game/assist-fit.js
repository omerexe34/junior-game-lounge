import { clamp, smooth, wrap } from '../core/math.js';
import { ALL_STAIRS as STAIRS, FEAT } from '../world/macka-plan.js';

/**
 * Merdivene oturan uçuş. İyi bir sürücü merdivenin başında zıplarken nereye ineceğini bilir: ne basamakları aşıp dipteki taşa çakılır
 * ne de kenara takılır. Zıplanan anda önündeki kollara bakılır, iki tekeri de basamağa sığan inişler puanlanır (uzun uçuş iyi, sert
 * temas, büyük hız farkı, çapraz iniş kötü), en iyisi için gereken kalkış hızı bulunur. Uçuşta assist-fly.js bisikleti o basamağa taşır.
 * Hızı yetiyorsa bir sonraki kola uçar: merdivenden merdivene transfer. Basamağa yetişilmiyorsa oyuncunun zıplayışına dokunulmaz: dudakta da düz yoldaki kadar yükselir.
 */
const G = 12, HB = 0.6, HEAD = 1.1, TAIL = 1, WIDE = 0.55; // HEAD, TAIL: tekerlerin ortası kolun başına ve sonuna en çok bu kadar yaklaşır (m); WIDE: yan pay (geniş merdivende yarım metre fazlası)
const LONG = 1.3, SOFT = 4.4, FACE = 0.68, BEND = Math.tan(9 * Math.PI / 180); // LONG: bundan uzun uçuş artık daha iyi değil (sn), SOFT: bundan yumuşak temas bedelsiz (m/s), FACE: kola en çok bu kadar çapraz (kosinüs), BEND: havada merdivene doğru bükülen yol
export const PUSH = 1.75; const LATE = 0.2; export const SWAY = 0.65; // PUSH: kısa kola hızlı giren sürücü bisikleti havada bastırır, düşüş en çok bu kat hızlanır; LATE: hız düzeltmesi uçuşun başında ancak bu kadar sonra yerleşir (sn); SWAY: bisiklet havada ağırlık merkezinin çevresinde döner, burnu eğime inerken tekerleri bu boyun sinüsü kadar geride kalır (m, physics.js COM)

/** Kasabanın bütün kolları: x, y, z üst kenarın ortası, (dx, dz) iniş yönü, tan eğim, half yarım en. */
const FLIGHTS = STAIRS.flatMap(st => st._parts.filter(p => p.kind === 'flight').map((p, i) => {
  const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw), tan = (p.yTop - p.yBot) / p.len, cos = 1 / Math.hypot(1, tan);
  return { id: st.id, i, yaw: p.yaw, dx, dz, x: p.x - dx * p.len / 2, y: p.yTop, z: p.z - dz * p.len / 2, len: p.len, tan, cos, sin: tan * cos, nx: dx * tan * cos, nz: dz * tan * cos, half: p.w / 2, run: p.run, steps: p.steps, tail: FEAT.includes(st.id) && p === st._parts.at(-1) ? Math.max(TAIL, Math.min(1.9, p.len - HEAD - p.run * 1.5)) : TAIL };
}));

export function createFit({ ground, player: P }) {
  const pool = [], g = {}, c = {}, S = { edge, plan, arc, brief, inside, near: null }, hit = { x: 0, z: 0, t: 0 }; let n = 0;
  const slot = () => pool[n] || (pool[n] = { F: null, b: 0, x: 0, y: 0, z: 0, T: 0, vy: 0, v: 0, vn: 0, g: 1, score: 0, yaw: 0, step: 0, auto: false, mine: 1 });

  /** Ön tekerin, gidilen yöndeki en yakın kolun üst kenarına varmasına kalan süre (sn); yoksa 99. */
  function edge(v) {
    let best = 99; const hx = Math.sin(P.yaw), hz = Math.cos(P.yaw), w = Math.max(v, 2);
    for (const F of FLIGHTS) {
      const dx = P.pos.x - F.x, dz = P.pos.z - F.z; if (dx * dx + dz * dz > 144 || Math.abs(P.pos.y - F.y) > 0.8) continue;
      const k = hx * F.dx + hz * F.dz; if (k < FACE) continue; const d = -(dx * F.dx + dz * F.dz) / k; if (d < 0.05 || d > 9) continue;
      if (Math.abs(dx * F.dz - dz * F.dx + d * (hx * F.dz - hz * F.dx)) < F.half + 0.2) best = Math.min(best, Math.max(0, d - HB) / w);
    } return best;
  }

  /**
   * (vx, vz) yatay hızıyla, lo..hi arası bir kalkış hızıyla (m/s, düşey) varılabilen en iyi iniş; yoksa null.
   * along: hızın en çok değişen payı, side: yolun en çok bükülen payı (teğet), box: iniş bu kutunun içinde olmalı ({x, z, w, d, yaw}).
   */
  function plan(vx, vz, lo, hi, along, side, box = null) {
    const v = Math.hypot(vx, vz); n = 0; if (v < 2.5) return null; const hx = vx / v, hz = vz / v, y0 = P.pos.y;
    for (const F of FLIGHTS) {
      const dx = P.pos.x - F.x, dz = P.pos.z - F.z, k = hx * F.dx + hz * F.dz; if (dx * dx + dz * dz > 1200 || k < FACE || F.y - F.tan * F.len > y0 - 0.3) continue;
      const s0 = dx * F.dx + dz * F.dz, a0 = dx * F.dz - dz * F.dx, t = (hx * F.dz - hz * F.dx) / k, lim = F.half - Math.min(WIDE + 0.5, F.half * 0.4); if (s0 > F.len || (s0 < 0 && Math.abs(a0 - s0 * t) > F.half + 6)) continue;
      for (let i = Math.ceil(HEAD / F.run); i * F.run <= F.len - F.tail; i++) {
        const b = i * F.run, d = b - s0; if (d < 1.6) continue; const a = a0 + d * t, bend = clamp(a - a0, -d * BEND, d * BEND), a1 = clamp(a - bend, -lim, lim), D = Math.hypot(d, a1 - a0), slip = Math.abs(a1 - a) * k / D; if (slip > side) continue;
        const y = F.y - F.tan * b, dy = y - y0, L = D + SWAY * F.sin, T0 = L / v, at = u => (u + Math.sqrt(Math.max(0, u * u - 2 * G * dy))) / G; if (dy > 0.3) continue;
        let T = T0, vy = dy / T + G / 2 * T, press = 1; if (vy > hi) { T = at(hi); vy = hi; } else if (vy < lo) { T = Math.min(at(lo), (T0 - LATE * along) / (1 - along)); vy = lo; press = Math.max(1, 2 * (lo * T - dy) / (G * T * T)); } if (T < LATE + 0.1) continue;
        const dv = (T0 - T) / (T - LATE); if (dv > along || press > PUSH) continue; const u = L / T, vn = (G * press * T - vy) * F.cos - u * d / D * F.sin; if (vn > P.hard * 0.8) continue;
        const x = F.x + F.dx * b + F.dz * a1, z = F.z + F.dz * b - F.dx * a1; if (box && !inside(box, x, z)) continue;
        const q = slot(); n++; q.F = F; q.b = b; q.x = x; q.y = y; q.z = z; q.T = T; q.vy = vy; q.v = u; q.vn = vn; q.g = press; q.yaw = F.yaw; q.step = i; q.auto = false;
        q.score = Math.min(T, LONG) - 0.55 * (Math.max(0, vn - SOFT) / 2.4) ** 2 - 1.1 * Math.abs(dv) - 0.7 * (press - 1) - 1.4 * slip - 0.12 * smooth(2.4, 0.6, F.len - b) - 0.3 * smooth(1.5, 0.3, vy - Math.max(P.vel.y, 0));
      }
    }
    for (let k = 0; k < 5; k++) { let q = null; for (let i = 0; i < n; i++) if (pool[i].score > -9 && (!q || pool[i].score > q.score)) q = pool[i]; if (!q) return null; if (clear(q)) return S.near = q; q.score = -99; }
    return null;
  }
  function inside(b, x, z) { const k = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), dx = x - b.x, dz = z - b.z; return Math.abs(dx * k - dz * s) < b.w / 2 - 0.3 && Math.abs(dx * s + dz * k) < b.d / 2 - 0.3; }
  /** Yol boyunca duvar, dal ya da sahanlık yok mu? */
  function clear(q) {
    const D = Math.hypot(q.x - P.pos.x, q.z - P.pos.z), ux = (q.x - P.pos.x) / D, uz = (q.z - P.pos.z) / D, h = 0.06, w = Math.max(P.vel.x * ux + P.vel.z * uz, 0), e = SWAY * q.F.sin, L = D + e, way = t => (t < LATE ? w * t : L - (L - w * LATE) * (q.T - t) / (q.T - LATE)) - e * smooth(0.1, 0.5, t); let y = P.pos.y; // way: hız düzeltmesi geç yerleşir
    for (let t = h; t < q.T - 0.05; t += h) { // burun basamakların eğimine dönerken arka teker yükselir, ön teker alçalır
      const y0 = y, d = way(t), x = P.pos.x + ux * d, z = P.pos.z + uz * d, tip = HB * q.F.sin * Math.min(1, t / 0.35); y = P.pos.y + q.vy * t - G * q.g / 2 * t * t;
      ground.collide(x, z, 0.4, Math.max(y, ground.height(x, z, y0 + 0.3, g)) + 0.4, y + 1.5, c); if (c.hit && -(ux * c.nx + uz * c.nz) > 0.2) return false;
      if (d > 1.35 && ground.height(x - ux * HB, z - uz * HB, y0 + 0.5, g) > y + tip + 0.06 || t < q.T - 0.06 && ground.height(x + ux * HB, z + uz * HB, y0 + 0.5, g) > y - tip + (g.solid?.kind === 2 ? 0.12 : -0.03) && (g.solid?.kind !== 2 || t < q.T - 0.12)) return false; // sahanlığın kenarına ön tekerle konmaz
    } return Math.abs(ground.height(q.x, q.z, q.y + 0.8, g) - q.y) < 0.4;
  }

  /** Merdivene inmeyen işaretli atlayış: kutuya düşen uçuşların en uzunu, sertliği kadar cezalı. Kalkış hızını (m/s) döner; hiçbiri varmıyorsa 0. */
  function arc(vx, vz, lo, hi, along, b) {
    const v = Math.max(2, Math.hypot(vx, vz)), k = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0); let best = 0, top = -9;
    for (let i = 0; i <= 12; i++) {
      const vy = lo + (hi - lo) * i / 12, vn = thump(vx, vz, vy); if (!hit.t) continue; const dx = hit.x - b.x, dz = hit.z - b.z, out = Math.max(0, Math.abs(dx * s + dz * k) - b.d / 2 + 0.8), dv = out / hit.t / v; if (dv > along || Math.abs(dx * k - dz * s) > b.w / 2 + 0.6) continue;
      const n = Math.min(hit.t, LONG) - 1.4 * (Math.max(0, vn - SOFT) / 2.4) ** 2 - 1.1 * dv; if (n > top) { top = n; best = vy; }
    } return best;
  }
  /** most saniyeden önce yere dönen en yüksek zıplayışın kalkış hızı (m/s); öylesi yoksa 0. */
  function brief(vx, vz, up, full, most) { for (let v = full; v > 1.3; v -= 0.5) { thump(vx, vz, up + v); if (hit.t && hit.t < most) return up + v; } return 0; }
  /** Bu kalkışın yere dik iniş hızı (m/s); yeri ve süresi hit'e yazılır (denizse süre 0). */
  function thump(vx, vz, vy) {
    hit.t = 0; const h = 0.05; let x = P.pos.x, y = P.pos.y, z = P.pos.z; for (let i = 0; i < 50; i++) {
      const y0 = y; x += vx * h; z += vz * h; vy -= G * h; y += vy * h; const f = ground.height(x, z, y0 + 0.3, g); if (y > f) continue; if (f < 0.1) return 0; hit.x = x; hit.z = z; hit.t = (i + 1) * h; ground.deck(x, z, f + 0.5, g, 0.4); return -(vx * g.x + vy * g.y + vz * g.z);
    } return 0;
  }
  return S;
}
/** Bisikletin havada merdivene döneceği yön: yolun yönünden en çok TURN kadar ayrılır. */
const TURN = 0.42; export const faceStairs = (path, stairs) => path + clamp(wrap(stairs - path), -TURN, TURN);
