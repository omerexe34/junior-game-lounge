import { clamp, sat, wrap } from '../core/math.js';
import { FACTORY, byId, deriveStats } from '../data/catalog.js';
import { blankPose, poseOf } from '../net/pose.js';
import { wearOf } from '../net/wear.js';
import { createSight } from './gorus.js';
import { RULES, createPhysics } from './physics.js';

/**
 * Yanında kimse yokken çekilecek arkadaş: "Ride for me" denince en yakın transferi oyunun kendi fiziğiyle, her seferinde başka bir hareketle yeniden yeniden atlar.
 * Çizimi game/others.js yapar: odadaki bir sürücü gibi görünür (cast, aynı biçimde bir kaynaktır). Ödül, ses ve görev olayları dışarı çıkmaz.
 */
const FEEL = { ...RULES.kolay, low: 0, lift: 1, snap: 1 }, STATS = deriveStats({ ...FACTORY, bike: 'kartal' });
/** Kai'nin takımı: karede ilk o görünsün diye doygun ve açık. */
const KIT = { bike: 'firtina', helmet: 'he_dh_yaris', goggles: 'go_mavi', armor: 'ar_yok', pads: 'pa_beyaz', jersey: 'je_junior', pants: 'pt_mavi', gloves: 'gl_kor', shoes: 'sh_dh_beyaz' };
const TRICKS = [null, { trick: 'superman', need: 0.95 }, { trick: 'tabletop', need: 0.6 }, { pitch: 1, need: 1.15 }, { trick: 'nohander', need: 0.7 }, { trick: 'tailwhip', need: 0.8 }, { steer: 1, need: 0.95 }, { trick: 'cancan', need: 0.65 }, { trick: 'barspin', need: 0.7 }, { trick: 'whip', need: 0.8 }];
const IDLE = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };
const ZERO = { x: 0, y: 0, z: 0 }, ENOUGH = 0.72, FINE = 0.88, RUN = 6, LINGER = 0.9; // m, sn: banktan izlenenin kısa koşusu, inince gözden kaybolmadan sürdüğü; yerçekimi (physics.js); gösterinin bu payı görünmüyorsa oradan izletilmez; bu kadarı görünüyorsa başka yer aranmaz
export const SIGHT = 70, CLOSE = 42; // m: filmci transfere bu kadar yakınsa yerinde kalır

export function createStunt({ ground, world, sight = createSight({ ground, world }) }) {
  const dry = { on() {}, emit() {} }, ph = createPhysics({ ground, bus: dry, stats: () => STATS, geo: () => byId[KIT.bike].geo }), P = ph.player, inp = { ...IDLE }, spots = new Map(); let T = null, turn = 0, t = 0, down = 0, run = 0, act = null, on = false, brief = false;
  const wear = wearOf({ loadout: { ...FACTORY, ...KIT } }), view = Object.assign(blankPose(), { speed: 0.5, fresh: true, hidden: false, jump: false }), rider = { s: 37, id: 'dublor', name: 'Kai', wear, look: 'dublor', call: -1, hidden: false, track: { n: 1, shown: 0.001, view } };
  /** Kalkışın gerisinde düz ve açık koşu yeri ne kadar (m). */
  function room(f, most = 11) { const s = Math.sin(f.yaw), c = Math.cos(f.yaw), col = {}; let y = f.y, L = 0; for (; L < most; L += 0.25) { const x = f.x - s * (L + 0.25), z = f.z - c * (L + 0.25), h = ground.height(x, z, y + 0.35); if (Math.abs(h - y) > 0.4) break; ground.collide(x, z, 0.5, h + 0.35, h + 1.5, col); if (col.hit) break; y = h; } return [L, y]; }
  function ready() { const f = T.from; const [L, y] = brief ? T.dash ||= room(f, RUN) : T.run ||= room(f); ph.place(f.x - Math.sin(f.yaw) * L, y, f.z - Math.cos(f.yaw) * L, f.yaw, T.minSpeed * 1.08); P.rules = FEEL; t = down = 0; view.fresh = true; rider.track.shown = 0.001; act = TRICKS[turn % TRICKS.length]; if (act && act.need > (T.airs ?? 0.8)) act = TRICKS[2]; if (turn && !act) act = TRICKS[(turn >> 1) % 3]; turn++; }
  const by = []; // bakılan yerin çevresindeki ağaçlar, insanlar, bezler
  /** Bir kare sürer. */
  function drive(dt) {
    t += dt; const f = T.from, s = Math.sin(f.yaw), c = Math.cos(f.yaw), d = (P.pos.x - f.x) * s + (P.pos.z - f.z) * c, left = P.landing ? P.landing.t : 1; Object.assign(inp, IDLE);
    if (P.airborne) { if (act && d > 0.3 && P.airTime > 0.1 && (left > 0.34 || act.pitch || act.steer)) { inp.trick = act.trick || null; inp.pitch = act.pitch || 0; inp.steer = act.steer || 0; } if (Math.abs(P.flip) > 4.2) inp.pitch = 0; if (Math.abs(P.spin) > 4) inp.steer = 0; if (d > 1 && P.airTime > 0.25) run = P.airTime + left; }
    else if (P.mode === 'ride') { const e = wrap((d > 2 ? T.to.yaw ?? f.yaw : f.yaw) - P.yaw); inp.steer = clamp(e * 3, -1, 1); inp.pedal = d < 0 && P.speed < T.minSpeed * 1.1; inp.press = d > 1; inp.jump = !!T.hop && d > -2 && d < 0; if (d > 2) { down += dt; T.airs = run || T.airs; inp.brake = down > 0.8 ? 0.45 : 0; } }
    for (let left = Math.min(dt, 0.05); left > 1e-4; left -= 1 / 60) ph.step(Math.min(left, 1 / 60), inp);
  }
  const seen = (a, b, h) => { const dx = b.x - a.x, dy = b.y + h - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz); return ground.shade(a.x, a.y, a.z, dx / d, dy / d, dz / d, d) >= d && sight.hit(by, a.x, a.y, a.z, dx / d, dy / d, dz / d, d) > d - 0.5 && ground.ray(a.x, a.y, a.z, dx / d, dy / d, dz / d, d - 0.6, 0.3) >= d - 0.8; };
  /** Bir insanın durup kalkışı, uçuşu ve inişi görebileceği yer; inişin ilerisinde, yanda. Bulunan saklanır. */
  function spot(q) {
    if (spots.has(q.id)) return spots.get(q.id); const f = q.from, o = q.to, a = o.yaw ?? f.yaw, s = Math.sin(a), c = Math.cos(a), mid = { x: (f.x + o.x) / 2, y: Math.max(f.y, o.y) + 0.8, z: (f.z + o.z) / 2 }, col = {}; let best = null, top = -1; sight.near(o.x, o.y, o.z, 30, by, 25);
    for (const along of [5, 3, 7, 1, 9, -2]) for (const side of [3.4, -3.4, 4.6, -4.6, 2.6, -2.6, 6, -6]) {
      const x = o.x + s * along + c * side, z = o.z + c * along - s * side, y = ground.height(x, z, o.y + 1.6); if (Math.abs(y - o.y) > 2.2 || y < 0.3) continue; ground.collide(x, z, 0.45, y + 0.4, y + 1.7, col); if (col.hit || Math.abs(ground.height(x + 0.4, z, y + 0.5) - y) > 0.5) continue;
      const e = { x, y: y + 1.5, z }, k = (seen(e, f, 1) ? 2 : 0) + (seen(e, mid, 0.6) ? 3 : 0) + (seen(e, o, 0.9) ? 2 : 0) - Math.abs(along - 5) * 0.1 - Math.abs(Math.abs(side) - 3.6) * 0.15; if (k > top) { top = k; best = { x, y, z, yaw: Math.atan2(mid.x - x, mid.z - z), good: k > 4.2 }; }
    } spots.set(q.id, best); return best;
  }
  /**
   * Gösterinin izi: dublör bir kez görünmeden atlar, yolu saklanır: [x, y, z, ağırlık, uçuş ya da iniş mi] (sürücünün gövdesi). Kısa koşuyla uçamıyorsa uzununu dener; hiç uçamıyorsa ya da düşüyorsa iz boştur, o atlayış izletilmez.
   */
  const trails = new Map(); function trail(q) {
    let L = trails.get(q.id); if (L || on) return L || []; trails.set(q.id, L = []); const was = [T, turn, brief];
    for (const long of [false, true]) { T = q; brief = true; turn = 0; if (long) { if (q.dash[0] < RUN) break; q.dash = q.run ||= room(q.from); } ready(); L.length = 0; let air = 0, n = 0; for (; n < 420 && down < LINGER; n++) { drive(1 / 60); if (P.mode === 'crash') break; if (P.airborne) air++; if (n % 12 === 3) L.push([P.pos.x, P.pos.y + 1.1, P.pos.z, P.airborne ? 1.4 : 1, P.airborne || down > 0 && down < 0.5]); } if (air > 14 && P.mode === 'ride' && down >= LINGER) break; L.length = 0; }
    [T, turn, brief] = was; return L;
  }
  /** (x, y, z)'den gösterinin ne kadarı görünür (0..1): bütünün ve uçuşla inişin azı. L: sight.near listesi. */
  function share(q, x, y, z, L) { let n = 0, k = 0, fn = 0, fk = 0; const Y = trail(q); if (!Y.length) return 0; for (const [a, b, c, w, fly] of Y) { const ok = sight.clear(L, x, y, z, a, b, c, 1, 0.35) ? w : 0; n += w; k += ok; if (fly) { fn += w; fk += ok; } } return Math.min(k / n, fk / fn); }
  /**
   * Oturan (e: gözü) hangi atlayışı nereden izler: önce kendi yerinden, gözü biraz kayarak (perches: göze göre { x, y, z }); hiçbiri gösterinin çoğunu görmüyorsa atlayışın yanındaki kamera. Atlayış atlayış ilerler (yield), kare takılmasın.
   * Dönen: { jump, perch } | { jump, perch: null, post } | null.
   */
  function* views(e, perches, L) {
    const N = (world.transfers || []).map(q => [far(q, e), q]).sort((a, b) => a[0] - b[0]); let best = null, top = 0;
    for (const [d, q] of N.slice(0, 8)) { if (d > SIGHT) break; for (const p of [ZERO, ...perches]) { const k = share(q, e.x + p.x, e.y + p.y, e.z + p.z, L), s = k - d * 0.002 - (p === ZERO ? 0 : 0.03); if (k >= ENOUGH && s > top) { top = s; best = { jump: q, perch: p === ZERO ? null : p, share: k }; } if (k >= FINE) break; yield; } if (top > FINE - 0.12) break; yield; }
    if (best) return best; const near = []; for (const [d, q] of N.slice(0, 10)) { if (d > SIGHT * 1.7) break; const s = spot(q); if (s?.good) { const y = s.y + 1.5; sight.near(s.x, y, s.z, 40, near, 25); const k = share(q, s.x, y, s.z, near); if (k >= ENOUGH) return { jump: q, perch: null, post: { x: s.x, y, z: s.z }, share: k }; } yield; } return null;
  }
  const far = (q, p) => Math.min(Math.hypot(q.from.x - p.x, q.from.y - p.y, q.from.z - p.z), Math.hypot(q.to.x - p.x, q.to.y - p.y, q.to.z - p.z));
  return {
    P, rider, spot, get on() { return on; }, get jump() { return T; },
    /** Oyuncuya en yakın, çekilebilir transfer: { jump, move: gidilecek yer | null }. */
    pick(p) { let best = null, bd = 1e9; for (const [d, q] of (world.transfers || []).map(q => [far(q, p), q]).sort((a, b) => a[0] - b[0])) if (spot(q)?.good && trail(q).length) { bd = d; best = q; break; } if (!best) return null; const e = { x: p.x, y: p.y + 1.5, z: p.z }, F = best.from, O = best.to, dx = O.x - F.x, dz = O.z - F.z, off = Math.abs((p.x - F.x) * dz - (p.z - F.z) * dx) / (Math.hypot(dx, dz) || 1), here = bd < CLOSE && off > 2 && (sight.near(O.x, O.y, O.z, 45, by, 40), true) && seen(e, F, 1) && seen(e, O, 0.9); // yolun üstünde duran ya da inişi göremeyen, iyi yere alınır
      return { jump: best, move: here ? null : spot(best) }; },
    share, views,
    /** short: inişten hemen sonra başa döner (banktan izleyen, kalabalığın arkasında duranı beklemesin). */
    start(q, short = false) { T = q; brief = short; turn = 0; on = true; ready(); view.hidden = false; rider.track.shown = 0.001; }, stop() { on = false; T = null; rider.track.shown = 0; },
    update(dt) {
      if (!on || !(dt > 0)) return; drive(dt);
      const over = down > (brief ? LINGER : 2.2) || t > 11 || P.mode === 'crash' && t > 4 || P.speed < 0.4 && t > 3, tr = rider.track; tr.shown = sat(tr.shown + (over ? -4 : 5) * dt); if (over && tr.shown <= 0) return ready(); poseOf(P, view); view.speed = P.speed; view.t += dt * 1000; if (t > dt * 1.5) view.fresh = false; // ilk karede yaylar sıfırlanır
    },
  };
}
