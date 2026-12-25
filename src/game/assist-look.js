import { clamp, smooth } from '../core/math.js';
import { BOUNDS } from '../world/layout.js';

/**
 * İleri bakış: bisiklet bu hızla ve verilen direksiyonla sürülürse önümüzdeki T saniyede ne olur?
 * Tek noktalı ucuz benzetim: yerde zemini izler, zemin kaçınca uçar, alçak engelin üstünden zıplanabileceğini varsayar.
 */
const G = 12, R = 0.42, FOOT = 0.36, HEAD = 1.5, RIM = 7.5, NOSE = 0.8, QUAY = 5, LEDGE = 4.2; // RIM: dünyanın kenarındaki görünmez sınır (fizikte 6 m), NOSE: suya önce ön teker varır, QUAY: rıhtımların kotu (m), LEDGE: kenarın altındaki kayalığın eni
export const CLEAR = 0, WALL = 1, DROP = 2, WATER = 3;
/** Deniz mi? Kumsalın dik ve ıslak son şeridi de sayılır: frenin tutmadığı yer orasıdır. Sudan karaya çıkarken (zemin yükselirken) sayılmaz. y: önceki adımın kotu. */
export const sea = (h, y, g) => h < y + 0.02 && (h < 0.1 || h < 1.05 && (g.mat === 'sand' || g.mat === 'grass'));

export function createLook({ ground, player: P }) {
  const g = {}, c = {}, tip = {};
  /** Araç ve yayalar da engeldir (varsa). */
  function blocked(x, z, r, lo, hi) { ground.collide(x, z, r, lo, hi, c); if (c.hit || !P.obstacles) return c.hit; P.obstacles.collide(x, z, r, lo, hi, c); if (c.hit) c.solid = null; return c.hit; }

  /** Kenarın altı kayalık mı, ardı deniz mi? Oraya inen geri çıkamaz, sonraki adımı sudur: sınır kenarın kendisidir. Gidişe ve iki yanına bakılır. */
  function ledge(x, z, yaw, y) {
    for (let k = -1; k < 2; k++) { const dx = Math.sin(yaw + k), dz = Math.cos(yaw + k); for (let d = 0.7; d <= LEDGE; d += 0.7) if (ground.height(x + dx * d, z + dz * d, y, tip) < 0.1) return true; }
    return false;
  }

  /**
   * out: { t: ilk tehlikeye kalan süre (yoksa T), kind, sev: 0..1 şiddet, hop: zıplanacak engele kalan süre (yoksa 0), solid, top, side }
   * maxHop: üstünden atlanabilecek engel yüksekliği (m), deep: bundan sert iniş (m/s) tehlike sayılır.
   */
  return function look(steer, T, out, { maxHop = 0, deep = 11 } = NONE) {
    const v = Math.max(1.6, Math.hypot(P.vel.x, P.vel.z)), ds = clamp(v * 0.1, 0.35, 0.78), dt = ds / v, n = Math.min(24, Math.ceil(T / dt)), k = 1 - Math.exp(-11 * dt), w = P.turnMax;
    let x = P.pos.x, y = P.pos.y, z = P.pos.z, yaw = P.yaw, s = P.steer, vy = 0, slope = 9, air = false, top = y, t = 0, fell = 0, hopSev = 0, brink = -9, asked = false; // asked: kenarın altı bir kez sorulur
    out.t = T; out.kind = CLEAR; out.sev = 0; out.hop = 0; out.solid = null; out.top = 0; out.side = 0;
    const stop = (at, kind, sev) => { out.t = out.hop ? Math.min(out.hop, at) : at; out.kind = kind; out.sev = out.hop ? Math.max(hopSev, sev) : sev; out.hop = 0; return out; };
    for (let i = 0; i < n || air && out.hop && i < n + 9; i++) { // atlanan engelin ardı su mu: yere değene dek bakılır
      t += dt; if (!air) { s += (steer - s) * k; yaw += s * w * dt; }
      const dx = Math.sin(yaw), dz = Math.cos(yaw); x += dx * ds; z += dz * ds;
      const rim = (x < BOUNDS.x0 + RIM ? -dx : x > BOUNDS.x1 - RIM ? dx : 0) + (z < BOUNDS.z0 + RIM ? -dz : z > BOUNDS.z1 - RIM ? dz : 0); if (rim > 0.15) return stop(t, WALL, Math.min(1, rim));
      const fly = y + vy * dt - 0.5 * G * dt * dt, h = ground.height(x, z, y + (air ? 0.3 : 0.44), g), feet = Math.max(h, fly), nose = air || y > QUAY ? y : ground.height(x + dx * NOSE, z + dz * NOSE, y + 0.44, tip); if (air ? h < 0.1 : sea(h, y, g) || nose < y && sea(nose, y, tip)) return stop(t - brink < 0.9 ? brink : t, WATER, 1); // kenardan sonra yalnız dar bir kaya ya da tekne varsa sınır, kenarın kendisidir
      if (!asked && y - nose > 0.6) { asked = true; if (ledge(x + dx * NOSE, z + dz * NOSE, yaw, y)) return stop(t, WATER, 1); }
      if (blocked(x, z, R, feet + FOOT, feet + HEAD)) {
        const into = -(dx * c.nx + dz * c.nz), q = c.solid, low = q ? q.y1 - feet : 9;
        if (into < 0.22) { x = c.x; z = c.z; out.side += dt; } // sıyırma: duvar boyunca kayar
        else if (!air && low <= maxHop && !out.hop) { out.hop = t; out.solid = q; out.top = low; hopSev = into; y = q.y1 + 0.04; vy = 1.6; air = true; top = y; continue; }
        else return stop(Math.max(0.01, t - Math.min(ds, c.depth / Math.max(into, 0.3)) / v), WALL, into);
      }
      if (maxHop && !air && !out.hop && h - y > 0.17 && g.solid?.kind === 0 && h - y > (slope < 2 ? slope * ds : 0) + 0.12) { out.hop = t; out.solid = g.solid; out.top = h - y; } // kaldırım
      if (h >= fly - 0.05) {
        const now = (h - y) / ds;
        if (air) { fell = Math.max(0, -vy); air = false; vy = v * now; slope = now; if (out.hop && top - h > 1.9) return stop(t, WALL, hopSev); }
        else { if (fell) { const vn = (fell + v * now) / Math.hypot(1, now); fell = 0; if (vn > deep) return stop(t, DROP, smooth(deep * 0.8, deep * 1.5, vn)); } vy = v * Math.min(now, slope); slope = now; } // çıkıntı fırlatmaz, rampa fırlatır
        y = h; top = h;
      } else { if (!air && brink < 0 && y - h > 0.6) brink = t; air = true; y = fly; vy -= G * dt; top = Math.max(top, y); if (-vy > deep * 1.35) return stop(t, DROP, 1); }
    }
    return out;
  };
}
const NONE = {};
