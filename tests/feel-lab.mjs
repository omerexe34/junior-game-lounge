/**
 * Sürüş deneyleri: acemi bot kasabada gezer, hatları iner, transferlere eğri büğrü yaklaşır, puan bölgesinde zıplar.
 * Hem dev/feel-olcum.mjs (uzun ölçüm) hem tests/feel-assist.test.mjs (kısa denetim) buradan kullanır.
 */
import { mountainField } from '../src/world/mountain-field.js';
import { LINES } from '../src/world/town-plan.js';
import { linesOf } from '../src/game/assist-lines.js';
import { casual, createGame, novice, roamer, follower, DEFAULT_LOADOUT, DT, rng, clamp, wrap } from './feel-bots.mjs';

export const DESCENTS = ['cam', 'sarikiz', 'kaz', 'patika', 'buyuk', 'orta', 'kucuk', 'hatA', 'hatB', 'hatC', 'hatD'];
/** Atlayış zincirleri: dört ana hat ve kasabanın üç yan zinciri; iyi bir sürücü hepsini frensiz iner. */
const row = (id, a, b) => Array.from({ length: a - b + 1 }, (_, i) => id + (a - i));
export const CHAINS = { 'A Cascade': row('c', 10, 1), 'B Zipper': row('zip', 10, 1), 'C Overpass': row('over', 10, 2), 'D Elbows': ['elbow10', 'e9', 'elbow8', 'e7', 'elbow5', 'e4', 'elbow3', 'e2'], 'High Road': [...row('high', 10, 3), 'c2', 'c1'], 'Garden Steps': ['garden7', 'garden5', 'garden4', 'garden3', 'garden2'] };
const tally = (o, k) => { o[k] = (o[k] || 0) + 1; };

export function createLab(W) {
  const { ground, world } = W, trails = mountainField().trails;
  const starts = [world.spawn, ...world.shuttleStops.filter(s => s.z > -130)];

  /** Kasabada amaçsız gezinti. each(g): her kare. -> { sec, crash, splash, dist, stuck (sn), money, why, g } */
  function roam(level, k, { seconds = 300, lo, auto, each, wet } = {}) {
    const g = createGame(W, { level, lo, auto, wet }), P = g.P, s = starts[k % starts.length], why = {}; g.ph.place(s.x, s.y, s.z, s.yaw);
    const drive = novice(g, roamer(g, k + 1), { seed: 100 + k }); let still = 0, dist = 0, stuck = 0;
    for (let t = 0; t < seconds; t += DT) {
      const x = P.pos.x, z = P.pos.z; g.frame(drive()); const d = Math.hypot(P.pos.x - x, P.pos.z - z);
      if (d < 1.5) dist += d; still = d < 0.004 ? still + DT : 0; if (still > 3) stuck += DT; each?.(g);
    }
    for (const e of g.log) if (e.k === 'crash') tally(why, e.reason);
    return { sec: seconds, crash: g.count.crash || 0, splash: g.count.splash || 0, dist, stuck, money: g.store.data.stats.earned, why, g };
  }

  /** Bir hattı baştan sona iner. id: DESCENTS'ten. -> { done, crash, time, why, spots } */
  function descend(level, id, k, { lo, auto, wet } = {}) {
    const T = trails.find(t => t.id === id) || LINES.find(l => 'hat' + l.id === id).pts, g = createGame(W, { level, lo, auto, wet }), f = follower(T, T.path ? 8 : 6), why = {}; let a, y;
    if (T.path) { a = T.point(1.5); y = a.y + 0.1; } else { a = { x: T[0][0], z: T[0][1], yaw: Math.atan2(T[1][0] - T[0][0], T[1][1] - T[0][1]) }; y = ground.height(a.x, a.z, 53); }
    g.ph.place(a.x, y, a.z, a.yaw, 2); const drive = novice(g, f, { seed: 500 + k * 17 }), limit = f.L / 3.2 + 60; let t = 0;
    for (; t < limit && f.s <= f.L - 7; t += DT) g.frame(drive());
    const falls = g.log.filter(e => e.k === 'crash'); for (const e of falls) tally(why, e.reason);
    return { done: f.s > f.L - 7, crash: falls.length, time: t, why, spots: falls.map(e => [e.pos.x, e.pos.y, e.pos.z, e.reason]) };
  }

  /** a'dan b'ye düz sürülebilir mi: zemin kesintisiz, engel yok. */
  function rideable(ax, ay, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25), o = {}; let y = ay;
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, h = ground.height(x, z, y + 0.35); if (Math.abs(h - y) > 0.34) return false;
      ground.collide(x, z, 0.36, h + 0.36, h + 1.4, o); if (o.hit) return false; y = h;
    } return true;
  }
  let stairs = null;
  /** Yaklaşma: dudaktan geriye en çok L m düz pist; sahanlıktan kırılan transferlerde oraya inen merdivenin tepesinden. */
  function approach(t, L) {
    const all = linesOf(world, ground), bent = all.find(l => l.id === t.id && l.side); if (bent) { const o = {}, at = Math.max(0.5, bent.lipS - L - 5); bent.at(at, o); return { x: o.x, y: bent.y(at) + 0.1, z: o.z, yaw: Math.atan2(o.tx, o.tz), d: L, line: bent }; }
    const s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw), y0 = ground.height(t.from.x, t.from.z, t.from.y + 0.6); let best = null;
    for (let d = Math.min(L, 2); d <= L; d += 0.5) {
      const x = t.from.x - s * d, z = t.from.z - c * d; let y = y0; for (let q = 0.25; q <= d; q += 0.25) y = ground.height(t.from.x - s * q, t.from.z - c * q, y + 0.35);
      if (rideable(x, y, z, t.from.x, t.from.z)) best = { x, y, z, yaw: t.from.yaw, d };
    }
    if (best && best.d >= Math.min(L, 5)) return best; stairs ??= all.filter(l => l.kind === 'stairs');
    for (const l of stairs) {
      const q = l.nearest(t.from.x, t.from.z, {}), o = {}; if (q.d > 2.6 || Math.abs(l.y(q.s) - t.from.y) > 1.2 || q.s < 3) continue;
      const at = Math.max(0.5, q.s - L); l.at(at, o); return { x: o.x, y: l.y(at) + 0.1, z: o.z, yaw: Math.atan2(o.tx, o.tz), d: L, line: l };
    } return best || { x: t.from.x - s * 2, y: y0 + 0.3, z: t.from.z - c * 2, yaw: t.from.yaw, d: 2 };
  }

  /**
   * Bir transfer denemesi: L m geriden, da kadar eğri, off kadar yana kaçık, v hızıyla. perfect: düzgün sürücü (hop: dudakta zıplar).
   * job: oyuncu bu transferi görev edinmiş. Yalnız ilk deneme sayılır. -> { ok, why, g }
   */
  function attempt(t, level, { lo = DEFAULT_LOADOUT, L = 7, v = t.minSpeed, da = 0, off = 0, seed = 1, hop = false, perfect = false, tricks = true, jumps = true, job = false, skill = null, late = null } = {}) {
    const g = createGame(W, { level, lo, skill }), P = g.P, s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw), A = approach(t, L), as = Math.sin(A.yaw), ac = Math.cos(A.yaw), col = {}; let k = A.line?.side ? 0.5 : 1, x, y, z; // merdivenin başındaki kapı dar: oraya bakan oyuncu daha az kaçırır
    for (;; k -= 0.2) { // yana kaçık başlangıç duvara denk geliyorsa kaçıklık azaltılır
      x = A.x + ac * off * k; z = A.z - as * off * k; y = ground.height(x, z, A.y + 0.5); ground.collide(x, z, 0.45, y + 0.35, y + 1.4, col);
      if (k <= 0 || !col.hit && Math.abs(y - A.y) < 0.6 && (A.line || rideable(x, y, z, t.from.x, t.from.z))) break;
    }
    g.ph.place(x, y, z, A.yaw + da, v); if (job) g.missions.start(g.missions.list.find(m => m.kind === 'transfer' && m.src?.id === t.id).id); const aim = { x: t.from.x + s * 3, z: t.from.z + c * 3 }, near = { x: t.from.x, z: t.from.z }, before = q => (q.x - t.from.x) * s + (q.z - t.from.z) * c;
    const drive = perfect ? null : novice(g, q => (before(q) > -0.5 ? null : before(q) < -2.5 && A.line ? near : aim), { seed, tricks, jumps, rescue: false });
    function ideal(d) {
      const line = clamp(((P.pos.x - t.from.x) * c - (P.pos.z - t.from.z) * s) * 0.3, -0.4, 0.4), tl = (0.9 - d) / Math.max(2, P.speed);
      const e = d < -2.5 && A.line ? wrap(Math.atan2(near.x - P.pos.x, near.z - P.pos.z) - P.yaw) : wrap(t.from.yaw - line - P.yaw);
      return { pedal: d < 0.6 && (!v || P.speed < v), steer: P.airborne ? 0 : clamp(e * 4, -1, 1), jump: hop && tl < 0.4 && tl > 0.03 };
    }
    let jumped = 0, end = 0, why = '', gone = false; // late: el dudaktan bu kadar sn önce zıplar (eksi: sonra); basınca zıplayan düzende basar, öbüründe bırakır
    for (let q = 0; q < 9; q += DT) {
      const d = before(P.pos), i = perfect ? ideal(d) : drive(); if (late !== null) { const tl = (-d - 0.6) / Math.max(2, P.speed) - late; i.jump = !gone && (P.rules.pop ? tl < 0 && tl > -0.15 : tl < 0.4 && tl > 0); if (tl < (P.rules.pop ? -0.15 : 0)) gone = true; } if (!perfect && d > 1.5) i.jump = false; g.frame(i);
      if (g.last('crash')) { why = g.last('crash').reason; break; } if (g.last('splash')) { why = 'deniz'; break; }
      if (g.log.some(e => e.k === 'transfer' && e.id === t.id)) { end += DT; if (end > 1.2) return { ok: true, g }; continue; }
      const l = g.last('land'); if (l && l.airTime > 0.3 && before(l.pos) > 1.6) { jumped += DT; if (jumped > 0.4) { why = 'kutu dışı'; break; } }
    } return { ok: false, why: why || 'kalkmadı', g };
  }
  const possible = new Map();
  /** Kusursuz sürücü yardımsız kurallarla bu transferi bu bisikletle yapabiliyor mu? */
  function can(t, lo = DEFAULT_LOADOUT) {
    const key = t.id + lo.bike; if (possible.has(key)) return possible.get(key); let ok = false;
    for (const L of [5, 3, 16]) for (const hop of [false, true]) for (const k of L === 16 ? [0] : [0.86, 0.93, 1, 1.08, 1.18, 1.3]) ok ||= attempt(t, 'pro', { lo, hop, v: k * t.minSpeed, L, perfect: true }).ok;
    possible.set(key, ok); return ok;
  }
  /** Acemice n deneme: ±15° yön, ±%30 hız, ±1,5 m yana. each(sonuç): her deneme. -> { ok, n, why } */
  function sloppy(t, level, n, { each, first = 0, ...opt } = {}) {
    const R = rng(99), why = {}; let ok = 0; for (let k = 0; k < first + n; k++) {
      const o = { da: R.range(-15, 15) * Math.PI / 180, off: R.range(-1.5, 1.5), v: t.minSpeed * R.range(0.7, 1.3), seed: 900 + k * 13, L: 7, ...opt }; if (k < first) continue;
      const r = attempt(t, level, o); if (r.ok) ok++; else tally(why, r.why); each?.(r);
    } return { ok, n, why };
  }

  /** Dudakta zıplamayı bilen ama eli şaşan sürücü: ±12° yön, 1,2 m yana, hızı en az hızın 0,75-1,3 katı. Kurmalı düzende Zıpla'yı 0,16 sn'ye dek erken ya da geç bırakır; basınca zıplayan düzende (kolay) heyecanla 0,6 sn'ye dek erken basar. -> { ok, n, why } */
  function aimed(t, level, n, { each, first = 0, ...opt } = {}) {
    const R = rng(41 + Math.round(Math.abs(t.from.x * 7 + t.from.z * 13))), why = {}; let ok = 0; for (let k = 0; k < first + n; k++) {
      const o = { da: R.range(-12, 12) * Math.PI / 180, off: R.range(-1.2, 1.2), v: t.minSpeed * R.range(0.75, 1.3), late: level === 'kolay' ? R.range(-0.1, 0.6) : R.range(-0.16, 0.16), seed: 300 + k * 7, L: 7, jumps: false, tricks: false, ...opt }; if (k < first) continue;
      const r = attempt(t, level, o); if (r.ok) ok++; else tally(why, r.why); each?.(r);
    } return { ok, n, why };
  }

  /** Puan bölgesi: içeride öylesine gezer, 2,6 sn'de bir zıplar, havada Hareket'e basar. -> görevin son olayı ({ state, medal, score }) */
  function zone(level, z, k) {
    const g = createGame(W, { level }), P = g.P, wander = roamer(g, k + 3), auto = level === 'kolay' ? 'oto' : ['tailwhip', 'barspin'][k % 2]; let hop = 0, end = null;
    g.ph.place(z.x, ground.height(z.x, z.z, z.y + 1.5), z.z, k); g.missions.start(g.missions.list.find(i => i.src === z).id); g.bus.on('mission', e => { if (e.state !== 'start') end = e; });
    const drive = novice(g, s => (Math.hypot(s.x - z.x, s.z - z.z) > z.r ? z : wander(s)), { seed: k + 40 });
    for (let t = 0; t < 120 && !end; t += DT) { const i = drive(); hop = (hop + DT) % 2.6; if (P.grounded) i.jump = hop > 0.4 && hop < 0.8; else i.trick = P.airTime < 0.3 ? auto : null; g.frame(i); } return end;
  }

  /** Yarış: yerdeki okları izleyen acemi. -> görevin son olayı ({ state, medal, time, reason }) */
  function race(level, r, k, { limit = 260, auto } = {}) {
    const g = createGame(W, { level, guide: true, auto }), q = r.points[0], x = q.x - Math.sin(q.yaw) * 2.5, z = q.z - Math.cos(q.yaw) * 2.5; let end = null;
    g.ph.place(x, ground.height(x, z, q.y + 1), z, q.yaw);
    g.missions.start(g.missions.list.find(i => i.src === r).id); g.bus.on('mission', e => { if (e.state !== 'start') end = e; });
    const drive = onArrows(g, k + 11); for (let t = 0; t < limit && !end; t += DT) g.frame(drive()); return end;
  }
  /** Yer oklarını izleyen acemi: aim(s) sıradaki ok, ok yoksa hedefin kendisi. */
  function onArrows(g, seed, o = {}, free = null) { // free: o an hedefi yok
    const M = g.guide.marks, out = { x: 0, z: 0 }; while (!g.guide.net.ready) g.guide.net.build(9999);
    return novice(g, s => { if (free?.()) return null; const i = nextMark(M, s); if (i >= 0) { out.x = M.x[i]; out.z = M.z[i]; return out; } const H = g.missions.hud(); return H?.x != null ? H : null; }, { seed, wobble: 18, ...o });
  }
  /** Görevi olan acemi okları izleyip a'dan b'ye gider (servissiz). -> süre (sn); varamazsa limit */
  function errand(level, a, b, k, { limit = 260, soft = false, ...o } = {}) { // soft: hedef yalnız öneri, yolu servise çıkıyorsa durağa varmak yeter; o: acemi ayarları (reaction: tepki süresi)
    const g = createGame(W, { level, guide: true }), P = g.P, job = { x: b.x, y: b.y, z: b.z, kind: soft ? 'goal' : 'delivery' }; let bus = null; g.ph.place(a.x, ground.height(a.x, a.z, a.y + 1), a.z, k);
    if (soft) g.missions.setShuttle = s => { bus = s; }; else Object.defineProperty(g.missions, 'active', { get: () => job }); g.missions.hud = () => job; g.missions.route = () => null; const drive = onArrows(g, k + 5, o);
    for (let t = 0; t < limit; t += DT) { g.frame(drive()); if (bus || Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 6 && Math.abs(P.pos.y - b.y) < 3.5) return t; } return limit;
  }
  /** Acemi doğuş yerinde transferi listeden seçer, okları izleyip oraya gider ve atlar. -> süre (sn); yapamazsa limit */
  function pick(level, id, k, { limit = 200 } = {}) {
    const g = createGame(W, { level, guide: true }), s = world.spawn; let done = false, t = 0; g.ph.place(s.x, s.y, s.z, s.yaw); g.bus.on('transfer', e => { done ||= e.id === id; });
    g.missions.start(g.missions.list.find(m => m.kind === 'transfer' && m.src?.id === id).id); const drive = onArrows(g, k + 5); for (; t < limit && !done; t += DT) g.frame(drive()); return done ? t : limit;
  }
  /**
   * İlk oturum: Oyna'ya basan sıradan acemi, kartlarda büyük düğmeye basarak. passive: hiç zıplamaz, hareket yapmaz (dersler kendiliğinden biter).
   * -> { down, stairs: ilk metrenin ve ilk basamağın inildiği an (sn), kmh, kmh40: ortalama hız ve ilk 40 sn'si, up, air: yokuş yukarı ve havada geçen pay, lines: [{ id, t, medal }], crash, splash, money, lessons: [{ id, t, bad }], g }
   */
  function session(level, k, { seconds = 120, teach = true, passive = false } = {}) {
    const g = createGame(W, { level, guide: true, teach }), P = g.P, v = [], ys = [], lines = [], lessons = []; let down = Infinity, stairs = Infinity, air = 0, up = 0, now = null;
    g.bus.on('mission', e => { if (e.state === 'win' && e.kind === 'race') lines.push({ id: e.id, t: g.t, medal: e.medal }); }); g.begin(); const y0 = P.pos.y, drive = casual(g, { seed: k + 1, roam: 0, buy: false });
    while (g.t < seconds) {
      const i = drive(); if (passive) { i.jump = false; i.trick = null; } g.frame(i); if (g.card) continue; v.push(Math.abs(P.speed) * 3.6); ys.push(P.pos.y); if (P.mode === 'ride' && P.airTime > 0.14) air++; if (P.pos.y < y0 - 1) down = Math.min(down, g.t); if (P.onStairs && P.vel.y < -0.3) stairs = Math.min(stairs, g.t);
      const l = g.lessons.now; if (l !== now) { now = l; if (l) lessons.push({ id: l, t: g.t, bad: l !== 'steer' && (P.rub > 0 || P.mode !== 'ride' || P.airTime > 0.35) }); }
    }
    for (let i = 60; i < ys.length - 60; i++) if ((ys[i + 60] - ys[i - 60]) / 2 > 0.25) up++; const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    return { down, stairs, kmh: mean(v), kmh40: mean(v.slice(0, 40 / DT)), up: up / v.length, air: air / v.length, lines, lessons, crash: g.count.crash || 0, splash: g.count.splash || 0, money: g.store.data.stats.earned, g };
  }
  /** Yukarı çıkıp bir hattı yuvarlanarak baştan sona inen acemi. -> { ok, time, crash, splash, dive: denize uçtu, g } */
  function rolling(level, id, k, { limit = 200, ...o } = {}) {
    const g = createGame(W, { level, guide: true, stay: true }); while (!g.guide.net.ready) g.guide.net.build(9999); g.lift(id); const drive = onArrows(g, k * 17 + 3, o); while (g.t < limit && !g.card) g.frame(drive()); return { ok: !!g.card, time: g.t, crash: g.count.crash || 0, splash: g.count.splash || 0, dive: !!g.count.dive, g };
  }
  /** Denizde biten hattın sonu: son merdivenin başından v hızıyla, eğri büğrü gelen acemi. -> { ok: kart açıldı, lip: rampadan uçuş hızı ya da 0, dive, out: dudaktan suya kadar (m), said: sudayken gelen yazı, crash, splash } */
  function finish(level, id, k, v, o = {}) {
    const g = createGame(W, { level, guide: true, stay: true }), P = g.P, r = rng(k * 31 + 7), run = world.races.find(q => q.id === id), G = run.points, sea = run.sea, s = Math.sin(sea.yaw), c = Math.cos(sea.yaw), far = p => (p.x - sea.x) * s + (p.z - sea.z) * c; let lip = 0, out = 0, said = 0; g.begin(); g.frame({});
    for (const q of G.slice(0, -3)) for (const d of [-0.3, 0.3]) { P.pos.set(q.x + Math.sin(q.yaw) * d, q.y + 0.05, q.z + Math.cos(q.yaw) * d); g.missions.active.run.update(DT, P, 0); } // önceki kapılar geçilmiş sayılır
    const q = G.at(-3), a = r.range(-2.5, 2.5), x = q.x + Math.cos(q.yaw) * a, z = q.z - Math.sin(q.yaw) * a; g.bus.emit('respawn', {}); g.ph.place(x, ground.height(x, z, q.y + 1), z, q.yaw + r.range(-0.5, 0.5), v);
    g.bus.on('takeoff', () => { if (Math.abs(far(P.pos)) < 2) lip = Math.hypot(P.vel.x, P.vel.z); }); g.bus.on('dive', e => { out = far(e.pos); }); g.bus.on('toast', () => { said += +(g.finale.phase === 'sea'); }); const drive = onArrows(g, k * 17 + 3, o); for (let t = 0; t < 45 && !g.card; t += DT) g.frame(drive());
    return { ok: !!g.card, lip, dive: !!g.count.dive, out, said, crash: g.count.crash || 0, splash: g.count.splash || 0 };
  }
  /** Duvarlı avluya giren, hedefi b olan acemi dışarı ne kadar sürede çıkar? y: world.yards'tan biri. -> sn; çıkamazsa limit */
  function leave(level, y, b, k, { limit = 60 } = {}) {
    const g = createGame(W, { level, guide: true }), P = g.P, r = rng(k * 13 + 5), job = { x: b.x, y: b.y, z: b.z, kind: 'delivery' }, z0 = Math.min(y.z, y.back), z1 = Math.max(y.z, y.back), x = y.x0 + (y.x1 - y.x0) * r.range(0.3, 0.7), z = z0 + (z1 - z0) * r.range(0.35, 0.65);
    g.ph.place(x, y.y + 0.1, z, r() * 6.28); Object.defineProperty(g.missions, 'active', { get: () => job }); g.missions.hud = () => job; g.missions.route = () => null; const drive = onArrows(g, k + 5);
    for (let t = 0; t < limit; t += DT) { g.frame(drive()); const p = P.pos; if (p.x < y.x0 - 1 || p.x > y.x1 + 1 || p.z < z0 - 1 || p.z > z1 + 1) return t; } return limit;
  }
  /** Simit teslimatı, baştan sona. done: tamamlanmış teslimat sayısı (rotayı seçer). -> { ok, time, limit, stops } */
  function deliver(level, done, k) {
    const g = createGame(W, { level, guide: true }), it = g.missions.list.find(m => m.kind === 'delivery'), c = it.at; let end = null, t = 0; g.store.data.stats.deliveries = done; g.ph.place(c.x, ground.height(c.x, c.z, c.y + 1), c.z + 1, c.yaw || 0);
    g.bus.on('mission', e => { if (e.state !== 'start') end = e; }); g.missions.start(it.id); const { plan } = g.missions.active.run, drive = onArrows(g, k + 5); for (; t < 700 && !end; t += DT) g.frame(drive());
    return { ok: end?.state === 'win', time: t, limit: plan.limit, stops: plan.stops.map(s => s.name) };
  }
  /**
   * İyi bir sürücü: verilen transferleri sırayla, her birinin yardım çizgisinden geçerek iner; frene basmaz, hızı azalınca pedal çevirir. Dönen: { links: [{ n, stair, t, y }], landed: transfer olayları (link: kaçıncı halka), runs: biten zincirlerin boyları, done, t, crash }.
   */
  function master(ids, level = 'kolay', { lo, most = 90, v } = {}) {
    const lines = linesOf(world, ground), T = ids.map(id => ({ l: lines.find(l => l.kind === 'transfer' && l.id === id), t: world.transfers.find(t => t.id === id) })), g = createGame(W, { level, lo }), P = g.P, o = {}, q = {};
    const r = { links: [], runs: [], landed: [], done: 0, t: 0, crash: '', g }; T[0].l.at(0, o); g.ph.place(o.x, ground.height(o.x, o.z, T[0].l.y(0) + 1), o.z, Math.atan2(o.tx, o.tz), v ?? T[0].t.minSpeed);
    g.bus.on('chain', e => (e.phase === 'link' ? r.links.push({ n: e.n, stair: e.stair, t: r.t, y: e.pos.y }) : r.runs.push(e.n))); g.bus.on('crash', e => { r.crash ||= e.reason; }); g.bus.on('transfer', e => r.landed.push(e)); let i = 0, lip = 0;
    for (; r.t < most && !r.crash && !(i === T.length && r.t > lip + 2.5); r.t += DT) {
      const { l, t } = T[Math.min(i, T.length - 1)]; l.nearest(P.pos.x, P.pos.z, q); const d = (P.pos.x - l.lipX) * Math.sin(t.from.yaw) + (P.pos.z - l.lipZ) * Math.cos(t.from.yaw); l.at(Math.min(q.s + 2.2 + P.speed * 0.32, l.len), o);
      const e = wrap(Math.atan2(o.x - P.pos.x, o.z - P.pos.z) - P.yaw), inp = { steer: P.airborne ? 0 : clamp(e * 3, -1, 1), pedal: P.speed < t.minSpeed * 1.05 && !P.airborne }; if (level !== 'kolay' && d > -0.6 - P.speed * DT && d < -0.2) inp.jump = true;
      if (i < T.length && d > 0 && Math.abs(P.pos.y - l.lipY) < 3 && ++i === T.length) lip = r.t; g.frame(inp);
    }
    r.done = i; if (g.missions.chain) r.runs.push(g.missions.chain); return r;
  }
  return { master, roam, descend, approach, attempt, can, sloppy, aimed, zone, race, errand, deliver, pick, session, rolling, finish, leave, trails };
}

/** Oyuncunun 5-22 m önündeki, yolun en gerisindeki ok (yoksa -1). */
export function nextMark(M, s, near = 5, far = 22) {
  let b = -1, bs = 1e9; for (let i = 0; i < M.live.length; i++) { if (!M.live[i] || M.s[i] >= bs) continue; const d = Math.hypot(M.x[i] - s.x, M.z[i] - s.z); if (d > near && d < far) { bs = M.s[i]; b = i; } } return b;
}
