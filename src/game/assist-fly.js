import { clamp, damp, smooth } from '../core/math.js';
import { gain } from '../data/skills.js';
import { faceStairs, PUSH, SWAY } from './assist-fit.js';
import { sea } from './assist-look.js';

/**
 * Uçuş yardımı: kalkışta önümüzde merdiven varsa seçilen basamağa (assist-fit.js), bir transferdeysek iniş kutusunun içine, değilsek
 * kenarsız ve engelsiz bir yere inecek küçük hız düzeltmesini bulur, uçuşun ilk yarısına yumuşakça yayar. Oyuncu bunu "tam denk getirdim" diye yaşar.
 * Yardım tamken zıplayan suya ve duvara uçmaz: önünde yol bitiyorsa oradan önce inip durabileceği hıza havada düşer.
 */
export const SIDE = Math.tan(12 * Math.PI / 180), ALONG = 0.2; const G = 12;
const SHORE = 8, HALT = 4.5, REIN = 16, LIGHT = 0.86, LIP = 1.1; // SHORE: denize yalnız bundan alçakta bakılır (m), HALT: inişten sonra güvenilen fren, REIN: havada en çok yavaşlama (m/s²), LIGHT: uçuşu uzatan sürücünün en hafif hâli (yer çekiminin payı), LIP: iki tekeri de basamağa sığdıran pay (m, assist-fit.js HEAD)
/** Dudaktan bu kadar saniye önce istenen zıplayış dudağa saklanır (assist.js). pop: basınca zıplayan düzen; öbüründe bırakınca zıplanır. */
export const waitOf = (pop, k) => (pop ? 0.15 + 0.6 * Math.sqrt(gain('transfer', k)) : 0.5 * gain('transfer', k));
/** Uçuş en çok ne kadar düzeltilir: düzeyin yardımı (fly) ve üstüne transfer ustalığı (data/skills.js). Boya dokunmaz: usta daha yükseğe değil, daha doğru yere uçar. */
const HAND = 0.9; export const reachOf = (P, fly) => { const g = gain('transfer', P.rules.skill?.transfer); return fly + HAND * (fly < 1 ? g : Math.sqrt(g)); }; // tam yardımın üstünde pay daha zor duyulur: ilk basamaklar büyük
// Denenecek düzeltmeler, küçükten büyüğe: [ileri, yana] (-1..1)
const TRY = []; for (const a of [0, -0.5, 0.5, -1, 1]) for (const b of [0, -0.5, 0.5, -1, 1]) TRY.push([a, b]);
TRY.sort((p, q) => Math.abs(p[0]) + Math.abs(p[1]) - Math.abs(q[0]) - Math.abs(q[1]));

/** Kutunun yerel ekseninde nokta (missions.js inBox ile aynı). */
const toBox = (b, x, z, o) => { const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), dx = x - b.x, dz = z - b.z; o.a = dx * c - dz * s; o.b = dx * s + dz * c; return o; };
const fromBox = (b, a, d, o) => { const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0); o.x = b.x + a * c + d * s; o.z = b.z - a * s + d * c; return o; };

export function createFlight({ ground, player: P, lines, fit }) {
  const F = { on: false, lipD: 0, match, line: null, plan: null, due: null, begin, update, end, wanted }, q = {}, r = {}, c = {}, g = {};
  let vx = 0, vz = 0, v0 = 0, da = 0, dl = 0, lift = 0, much = 1, full = true, maxLift = 0, k = 0, ga = 0, gl = 0, cost = 0, base = 0, trail = null, room = 99, roomT = 0, own = false;

  /** p bir transferin dudağında mı ve ona doğru mu gidiyor? ahead: dudaktan önce en çok bu kadar geride (m). Dudağa kalan yol F.lipD'dir. */
  function match(p = P.from, ahead = 4.6) {
    let best = null, bd = 9; const sp = Math.hypot(P.vel.x, P.vel.z), far = Math.max(7, ahead + 1) ** 2; if (sp < 2) return null;
    for (const L of lines.transfers) {
      if (L.t.el) continue; // elden zıplanan kenar sürücünün kendi işidir
      const dx = p.x - L.lipX, dz = p.z - L.lipZ; if (dx * dx + dz * dz > far) continue;
      const a = dx * L.dirX + dz * L.dirZ, b = Math.abs(dx * L.dirZ - dz * L.dirX), dir = (P.vel.x * L.dirX + P.vel.z * L.dirZ) / sp;
      if (a < -ahead || a > 1.6 || b > L.t.from.w / 2 + 1.3 || Math.abs(p.y - L.lipY) > 1.6 || dir < (L.side && a < -2 ? 0.9 : 0.72)) continue; const d = b + (1 - dir) * 6; if (d < bd) { bd = d; best = L; F.lipD = -a; }
    } return best;
  }
  /** Kutunun içinde, doğal inişe en yakın hedef nokta. */
  function target(b, x, z) { toBox(b, x, z, q); const w = b.w * 0.28, d = b.d * 0.27; fromBox(b, clamp(q.a, -w, w), clamp(q.b, -d, d), r); r.y = ground.height(r.x, r.z, (b.hi ?? b.y) + 2.2); if (r.y > (b.hi ?? b.y) + 2.4 || r.y < (b.lo ?? b.y) - 2.4) r.y = b.y; return r; }

  function begin(power, up) {
    const bare = !power; full = power >= 1; power = reachOf(P, power); /* yardımsız düzeyde yalnız ustanın kendi eli vardır, o da yalnız transferde */ F.on = power > 0; const due = P.lift.t < 0.4 || F.due?.auto ? F.due : null; F.due = null; if (!F.on) return; much = power; maxLift = up; vx = P.vel.x; vz = P.vel.z; v0 = Math.max(0.1, Math.hypot(vx, vz)); vx /= v0; vz /= v0; da = dl = lift = 0; k = 0; ga = gl = 0; cost = 1e9; room = 99; roomT = 0;
    P.aim.on = false; P.aim.g = 1; if (own = elde()) { F.line = F.plan = trail = null; F.on = !bare; P.aim.left = 0; return; } F.line = match(); if (F.line && !reach(F.line.t.to, up)) F.line = null; if (bare) { F.on = !!F.line; F.plan = trail = null; return; } F.plan = due || fit.plan(P.vel.x, P.vel.z, P.vel.y - 1.2 * power, P.vel.y + up * 0.8, ALONG * power, SIDE * power, F.line?.t.to); if (F.plan) { F.plan.mine = due ? 1 : 0; P.aim.g = F.plan.g; } const C = lines.cur; trail = C && (C.T || C.side && !F.line) && lines.w > 0.3 ? C : null; // merdivenden erken kopan, sahanlıkta dudağa giden yola konar
  }
  /** Elden zıplanan bir kenarın (macka-data.js el) üstünden mi uçuluyor? */
  const elde = () => { const { x, z } = P.from; return lines.transfers.some(({ t, lipX, lipZ, lipY, dirX, dirZ }) => { if (!t.el || Math.abs(P.from.y - lipY) > 2.5) return false; const dx = x - lipX, dz = z - lipZ, a = dx * dirX + dz * dirZ; return a > -9 && a < 6 && Math.abs(dx * dirZ - dz * dirX) < t.from.w / 2 + 1; }); };
  /** Orada uçuşun kendisine hiç dokunulmaz: ne hız, ne yön, ne yer çekimi. Yardım yalnız gövdeyi inilecek yerin eğimine çevirir; yer, uçuş sürerken yeniden bakılır. */
  function free(dt) {
    if ((roomT -= dt) > 0) { P.aim.left = Math.max(0, P.aim.left - dt); return; } roomT = 0.05; let x = P.pos.x, y = P.pos.y, z = P.pos.z, vy = P.vel.y; const h = 0.04;
    for (let t = h; t < 2.4; t += h) {
      const y0 = y; x += P.vel.x * h; z += P.vel.z * h; vy -= G * h; y += vy * h; const f = ground.height(x, z, y0 + 0.3, g); if (y > f) continue;
      const sp = Math.max(0.5, Math.hypot(P.vel.x, P.vel.z)), dx = P.vel.x / sp, dz = P.vel.z / sp, k = (ground.height(x + dx * 0.75, z + dz * 0.75, f + 0.7) - ground.height(x - dx * 0.75, z - dz * 0.75, f + 0.7)) / 1.5, c = 1 / Math.hypot(1, k);
      P.aim.on = P.airTime > 0.05; P.aim.left = t; P.aim.nx = -dx * k * c; P.aim.ny = c; P.aim.nz = -dz * k * c; P.aim.yaw = Math.atan2(P.vel.x, P.vel.z); P.aim.g = 1; return;
    } P.aim.on = false;
  }
  /** Bu hızla, en çok kaldırmayla bile kutunun yakın kenarına varılmıyorsa transfer değildir: uçuş yakına, denizden önce iner. */
  function reach(b, up) {
    toBox(b, P.pos.x, P.pos.z, q); fromBox(b, clamp(q.a, -b.w * 0.4, b.w * 0.4), clamp(q.b, -b.d * 0.42, b.d * 0.42), r); const vy = P.vel.y + up, d = vy * vy + 2 * G * (P.pos.y - b.y); if (d < 0) return false;
    return Math.hypot(r.x - P.pos.x, r.z - P.pos.z) < (vy + Math.sqrt(d)) / G * v0 * (1 + ALONG * much) + 0.3;
  }
  function end() { F.on = false; F.plan = null; P.aim.on = false; P.aim.g = 1; }

  /** Kalkıştan önce: v hızıyla bu transferin kutusuna inmek için dudakta gereken dikey hız. */
  function wanted(L, v) {
    const b = L.t.to; toBox(b, L.lipX, L.lipZ, q); fromBox(b, clamp(q.a, -b.w * 0.25, b.w * 0.25), clamp(q.b, -b.d * 0.24, b.d * 0.24), r); // kutunun yakın kenarından içeride
    const D = Math.hypot(r.x - L.lipX, r.z - L.lipZ), y = ground.height(r.x, r.z, b.y + 2.2), T = D / Math.max(2, v); return (Math.max(b.y - 1.5, y) - L.lipY + 0.5 * G * T * T) / T;
  }

  function steer(ax, az, dt) { // istenen hız farkını (m/s) sınırlar içinde ve yumuşakça uygular
    const a = clamp(ax * vx + az * vz, -ALONG * v0 * much - da, ALONG * v0 * much - da), l = clamp(ax * vz - az * vx, -SIDE * v0 * much - dl, SIDE * v0 * much - dl), f = 1 - Math.exp(-7.5 * dt), pa = a * f, pl = l * f;
    da += pa; dl += pl; P.vel.x += vx * pa + vz * pl; P.vel.z += vz * pa - vx * pl;
  }
  /** Bu doğrultuda, yolun bittiği yerden (deniz, duvar) önce inip durmaya yeten hız; önü açıksa 99. */
  function ahead() {
    const sp = Math.hypot(P.vel.x, P.vel.z); if (sp < 0.8) return 99; const dx = P.vel.x / sp, dz = P.vel.z / sp, wet = P.from.y < SHORE, far = sp * 0.9 + sp * sp / 2 / HALT + 1; let y = P.from.y, e = 0;
    const stop = d => { const T = Math.max(0.1, (P.vel.y + Math.sqrt(Math.max(0, P.vel.y * P.vel.y + 2 * G * (P.pos.y - y)))) / G); return HALT * (Math.sqrt(T * T + 2 * Math.max(0, d) / HALT) - T); };
    for (let d = 0.35; d < far; d += 0.35) {
      const t = d / sp, px = P.pos.x + dx * d, pz = P.pos.z + dz * d, fly = P.pos.y + P.vel.y * t - G / 2 * t * t, h = ground.height(px, pz, Math.max(y, fly) + 0.3, g);
      if (wet && (h < 0.1 || sea(h, y, g))) return stop(e - 0.5);
      const feet = Math.max(h, fly); ground.collide(px, pz, 0.42, feet + 0.4, feet + 1.4, c); if (c.hit && -(dx * c.nx + dz * c.nz) > 0.55) return stop(d - 0.8);
      if (h > y - 0.6 || d - e > 3.5) { y = h; e = d; } // kenarın altındaki dar kaya ya da tekne kara sayılmaz
    } return 99;
  }
  function update(dt) {
    if (!F.on) return; if (own) return free(dt);
    if (!F.line && !F.plan && !trail && full) { if ((roomT -= dt) <= 0) { roomT = 0.06; room = ahead(); } const sp = Math.hypot(P.vel.x, P.vel.z); if (sp > room) { const q = Math.max(room, sp - REIN * dt) / sp; P.vel.x *= q; P.vel.z *= q; return; } }
    if (F.plan) return ride(F.plan, dt);
    if (F.line) {
      const b = F.line.t.to, dy = P.pos.y - b.y, d0 = P.vel.y * P.vel.y + 2 * G * dy; let T = d0 > 0 ? (P.vel.y + Math.sqrt(d0)) / G : 0.4; if (T < 0.06) return;
      target(b, P.pos.x + P.vel.x * T, P.pos.z + P.vel.z * T); const d1 = P.vel.y * P.vel.y + 2 * G * (P.pos.y - r.y); T = d1 > 0 ? Math.max(0.1, (P.vel.y + Math.sqrt(d1)) / G) : T;
      const ax = (r.x - P.pos.x) / T - P.vel.x, az = (r.z - P.pos.z) / T - P.vel.z, need = ax * vx + az * vz; steer(ax, az, dt);
      // Hız yetmiyorsa uçuşu uzatan bir kaldırma; ilk anlarda verilir
      const spare = ALONG * v0 * much - da; if (maxLift > lift && need > spare + 0.25 && P.airTime < 0.45) {
        const D = Math.hypot(r.x - P.pos.x, r.z - P.pos.z), t = D / Math.max(2, Math.hypot(P.vel.x, P.vel.z) + spare), up = clamp((r.y - P.pos.y + 0.5 * G * t * t) / t - P.vel.y, 0, maxLift - lift) * (1 - Math.exp(-11 * dt)); lift += up; P.vel.y += up;
      } else if (maxLift && need < -ALONG * v0 * much - da - 0.25 && P.airTime < 0.4 && lift > -1.6) { const cut = Math.min(P.vel.y + 1.5, 1.6 + lift, -need * 0.5) * (1 - Math.exp(-9 * dt)); if (cut > 0) { lift -= cut; P.vel.y -= cut; } } // fazla uzun uçuş: daha alçaktan gider
      return;
    }
    for (let i = 0; i < 3 && k < TRY.length; i++) { const t = TRY[k], n = weigh(t[0] * ALONG * v0 * much, t[1] * SIDE * v0 * much) + 0.22 * (Math.abs(t[0]) + Math.abs(t[1])); if (!k) base = n; if (n < cost - 0.05) { cost = n; ga = t[0] * ALONG * v0 * much; gl = t[1] * SIDE * v0 * much; } k++; if (base < 0.25) k = TRY.length; }
    if (ga || gl) { const a = ga - da, l = gl - dl; steer(vx * a + vz * l, vz * a - vx * l, dt); }
  }

  /** Merdivene oturan uçuş: kalan yol planlanan sürede alınır. Hızın yetmediği yerde süreyi yol belirler; sürücü bisikleti bastırarak ya da hafifletip bekleyerek aynı anda basamağa değdirir. */
  function ride(p, dt) {
    const x = p.x - P.pos.x, z = p.z - P.pos.z, R = Math.hypot(x, z), D = R + SWAY * (p.F.sin + Math.sin(clamp(P.pitch, -0.8, 0))) * (Math.abs(P.flip) < 1 ? 1 : 0), left = p.T - P.lift.t * p.mine - P.airTime * (1 - p.mine); P.aim.on = P.airTime > 0.05; P.aim.left = Math.max(left, 0); P.aim.nx = p.F.nx; P.aim.ny = p.F.cos; P.aim.nz = p.F.nz; P.aim.yaw = faceStairs(Math.atan2(P.vel.x, P.vel.z), p.yaw); if (R < 0.35 || x * vx + z * vz < 0) return;
    const u = clamp(D / Math.max(left, 0.05), v0 * (1 - ALONG * much), v0 * (1 + ALONG * much)), T = D / u, g = 2 * (P.vel.y * T + P.pos.y - p.y) / (T * T); steer(x / R * u - P.vel.x, z / R * u - P.vel.z, dt);
    if (F.line && g < G * LIGHT && maxLift > lift && P.airTime < 0.45 && u * (T - (P.vel.y + Math.sqrt(Math.max(0, P.vel.y ** 2 + 2 * G * LIGHT * (P.pos.y - p.y)))) / G / LIGHT) > p.b - LIP) {
      const need = (p.y - P.pos.y) / T + 0.5 * G * LIGHT * T - P.vel.y; if (need < maxLift - lift && v0 > 7) { const up = Math.max(0, need) * (1 - Math.exp(-11 * dt)); lift += up; P.vel.y += up; } // hızlı gelinen transferde kısa basış seçilen kolun başına bile yetmiyor: sahanlığa burnu aşağıda çakılmasın diye ilk anlarda biraz kaldırılır
    }
    P.aim.left = T; if (T > 0.07) P.aim.g = damp(P.aim.g, clamp(g / G, LIGHT, PUSH + 0.1), 25, dt);
  }

  /** Bu düzeltmeyle nereye ineriz ve orası ne kadar kötü? 0 iyi. */
  function weigh(a, l) {
    const h = 0.06, ux = P.vel.x + vx * (a - da) + vz * (l - dl), uz = P.vel.z + vz * (a - da) - vx * (l - dl), sp = Math.max(0.5, Math.hypot(ux, uz)), dx = ux / sp, dz = uz / sp; let x = P.pos.x, y = P.pos.y, z = P.pos.z, vy = P.vel.y;
    for (let i = 1; i <= 45; i++) {
      const y0 = y; x += ux * h; z += uz * h; vy -= G * h; y += vy * h; const f = ground.height(x, z, y0 + 0.3, g); if (y < -0.3) return 4;
      ground.collide(x, z, 0.42, Math.max(f, y) + 0.36, y + 1.5, c); if (c.hit && -(dx * c.nx + dz * c.nz) > 0.3) return 3 - Math.min(1, i * h);
      if (y > f + 0.02) continue;
      // İndik: kenar, eğim, önü kapalı mı, sertlik
      let bad = 0; const lo = f - 0.6, hi = f + 0.5; for (let s = 0; s < 4; s++) { const e = ground.height(x + (s < 2 ? dx * (s ? 0.9 : -0.7) : dz * (s === 2 ? 0.6 : -0.6)), z + (s < 2 ? dz * (s ? 0.9 : -0.7) : -dx * (s === 2 ? 0.6 : -0.6)), f + 0.9); if (e < lo || e > hi) bad += 0.45; }
      ground.deck(x, z, f + 0.5, g, 0.4); if (g.y < 0.68) bad += 0.7; const vn = -(ux * g.x + vy * g.y + uz * g.z); bad += 0.8 * smooth(P.hard * 0.55, P.hard * 0.95, vn);
      for (let s = 1; s <= 3; s++) { ground.collide(x + dx * s, z + dz * s, 0.42, f + 0.6, f + 1.6, c); if (c.hit) { bad += 0.9 - s * 0.2; break; } }
      if (trail && trail.nearest(x, z, q)) { const w = trail.T ? trail.half(q.s) : 0.4; bad += 0.8 * smooth(w - 0.5, w + 1.4, Math.abs(q.u)); } return bad;
    }
    return 0.6;
  }
  return F;
}
