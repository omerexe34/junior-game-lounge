/**
 * Sürüş hissi ölçümleri: main.js döngüsünün tarayıcısız karşılığı ve "acemi" sürücü.
 * Acemi: 300 ms geç görür, yönü ±25° savrulur, frene hiç zamanında basmaz, kenarlarda rastgele zıplar, atlayışların yarısında hareket düğmesine basar.
 */
import { createBus } from '../src/core/events.js';
import { clamp, rng, wrap } from '../src/core/math.js';
import { byId, deriveStats, DEFAULT_LOADOUT, PRO_LOADOUT } from '../src/data/catalog.js';
import { createAssist } from '../src/game/assist.js';
import { createBeceri } from '../src/game/beceri.js';
import { createFinale } from '../src/game/finale.js';
import { createGuide } from '../src/game/guide.js';
import { createLessons } from '../src/game/lessons.js';
import { createMissions } from '../src/game/missions.js';
import { createPhysics } from '../src/game/physics.js';
import { createStore } from '../src/game/store.js';
import { createTricks } from '../src/game/tricks.js';

export { DEFAULT_LOADOUT, PRO_LOADOUT, clamp, rng, wrap };
export const DT = 1 / (+process.env.KARE || 60); // KARE=30: zayıf telefonun kare hızıyla ölçer
const DEG = Math.PI / 180, BUTTONS = ['tailwhip', 'barspin', 'superman', 'tabletop'];

/**
 * Görselsiz oyun. level: yardım düzeyi; auto: kendiliğinden pedal (ayardan açılır). Hiç verilmezse kolayda oyunun kendi hâli: pedal oyuncuda, girdi başka bir şey demedikçe çubuk ileri itili (push). frame(girdi) bir kare ilerletir, olayları log'a yazar.
 * begin(): başlıktaki Oyna; lift(hat): yukarı çıkış. Biten koşunun kartı G.card olur, CARD sn sonra büyük düğmeye basılmış gibi sıradaki hat başlar (stay: kart kapanır, sürücü yerinde kalır).
 * teach: yazısız dersler açık (lessons.js). wet: yolun ıslaklığı 0..1.
 */
const CARD = 2.5;
export function createGame({ ground, world }, { level = 'kolay', auto: self, lo = DEFAULT_LOADOUT, obstacles = null, guide = false, stay = false, teach = false, wet = 0, skill = null } = {}) {
  const bus = createBus(), store = createStore(bus, { storage: null }), log = [], count = {}, auto = !!self, push = self === undefined && level === 'kolay'; let st = deriveStats(lo);
  store.data.settings.assist = level; store.data.settings.pedal = auto ? 'oto' : 'elle'; store.data.settings.controls = auto || push ? 'basit' : 'klasik'; store.data.loadout = { ...lo }; Object.assign(store.data.skills, skill);
  const ph = createPhysics({ ground, bus, stats: () => st, geo: () => byId[store.data.loadout.bike].geo, obstacles, wet: wet ? () => wet : null }), P = ph.player;
  bus.on('equip', () => { st = deriveStats(store.data.loadout); });
  for (const k of ['takeoff', 'land', 'crash', 'bump', 'respawn', 'splash', 'jump', 'transfer', 'combo', 'mission', 'money', 'trick', 'toast', 'dive', 'result', 'chain']) {
    bus.on(k, d => { count[k] = (count[k] || 0) + 1; if (k !== 'bump' && k !== 'money' && k !== 'toast') log.push({ k, t: G.t, ...d }); });
  }
  let odd = ''; bus.on('toast', d => { if (!d.text || typeof d.text !== 'string' || typeof (d.sub ?? '') !== 'string' || /undefined|null|NaN|true|false/.test(d.text + (d.sub ?? ''))) odd = `bozuk bildirim: ${d.text} | ${d.sub}`; }); // ekrana giden her bildirim düz yazıdır
  const missions = createMissions({ world, ground, store, bus }), tricks = createTricks({ bus, player: P }), finale = createFinale({ player: P, bus, missions, store }), lessons = createLessons({ player: P, ground, store, bus });
  if (!teach) for (const id of ['pedal', 'steer', 'hop', 'trick', 'teker', 'stoppie']) store.data.done['ders:' + id] = 1;
  const way = guide ? createGuide({ scene: null, player: P, ground, world, missions, store, bus, quality: { level: 'mid' } }) : null;
  const assist = createAssist({ player: P, ground, world, missions, store, bus, guide: way });  createBeceri({ store, bus, player: P, now: () => G.t });
  bus.on('goto', d => { const q = d.stop ? world.shuttleStops.find(s => s.id === d.stop) : d; missions.active && missions.abort(); ph.clearSafe?.(); ph.place(q.x, q.y, q.z, q.yaw || 0); bus.emit('respawn', { travel: true }); });
  const S = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, auto }; let wake = 0;
  const G = {
    bus, store, missions, tricks, assist, finale, lessons, guide: way, ph, P, log, count, ground, world, level, auto, push, S, t: 0, marker: null, out: null, card: null, cardT: 0,
    lift(id) { const q = missions.rollPoint(id); G.card = null; ph.clearSafe?.(); ph.place(q.x, q.y, q.z, q.yaw, q.v); bus.emit('respawn', { travel: true }); return missions.fly(id); },
    begin() { while (way && !way.net.ready) way.net.build(9999); lessons.begin(); return G.lift(missions.nextLine().id); },
    /** main.js karesi: yardım, bitiş, fizik, hareketler, görevler, kazadan kalkış (perde 150 ms). Kart açıkken oyun durur. */
    frame(inp, real = DT) {
      Object.assign(S, { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, auto }, inp); if (push && inp.pedal === undefined) S.pedal = !S.brake; G.t += real;
      if (G.card) { if ((G.cardT -= real) > 0) return; if (stay) { G.card = null; if (finale.phase === 'sea') ph.respawn(2); finale.clear(); } else G.lift(G.card.up.id); }
      finale.update(real); if (finale.ready) { G.card = missions.result(); G.cardT = CARD; return; } lessons.update(real, S, !finale.phase); const dt = real * Math.min(finale.slow, lessons.slow, missions.beat(real));
      assist.update(dt); if (finale.step(dt)) { G.out = assist.filter(S, dt); finale.steer(G.out, S); lessons.steer(G.out); ph.step(dt, G.out, P.yaw); } tricks.update(dt); missions.update(dt, P);
      if (P.mode === 'crash') { if (wake) { if ((wake -= dt) <= 0) { wake = 0; ph.respawn(1); } } else if (assist.recover(S, Math.max(0, P.crashT - 1.5))) wake = 0.15; } else wake = 0;
      way?.update(dt, G.marker); missions.hud(); missions.blips(); missions.prompt(P);
      if (!Number.isFinite(P.pos.x + P.pos.y + P.pos.z + P.yaw + P.pitch + P.vel.x + P.vel.y + P.vel.z)) throw new Error('NaN: ' + JSON.stringify(P.pos)); if (odd) throw new Error(odd);
    },
    last: (k, from = 0) => { for (let i = log.length; i-- > from;) if (log[i].k === k) return log[i]; return null; },
  };
  return G;
}

/** Acemilerin tepki süresi (sn): dokunmatik ekranda yeni oyuncu 0,3-0,5; 0,6 çok yavaş. Ölçümler değiştirebilir (--tepki). */
export const HAND = { reaction: 0.3 };
/**
 * Acemi sürücü. aim(gördüğü durum): gitmek istediği nokta {x, z} ya da null (düz git).
 * reaction sn, wobble derece. Döndürdüğü fonksiyon her kare çağrılır ve girdi nesnesi verir.
 */
export function novice(g, aim, { seed = 1, reaction = HAND.reaction, wobble = 25, jumps = true, tricks = true, rescue = true } = {}) {
  const R = rng(seed), N = Math.max(1, Math.round(reaction / DT)), past = Array.from({ length: N }, () => ({ x: g.P.pos.x, y: g.P.pos.y, z: g.P.pos.z, yaw: g.P.yaw, v: 0 }));
  const inp = { steer: 0, pedal: false, brake: 0, jump: false, trick: null }; let n = 0, noise = 0, to = 0, nT = 0, thumb = 0, jumpAt = 9, jumpFor = 0, edgeT = 0, air = false, trickAt = 9, trickFor = 0, id = null, still = 0, back = 0, side = 1, ox = 0, oz = 0, way = 0, wayT = 0;
  const soft = g.auto || g.push; return function drive() {
    const P = g.P, seen = past[n % N]; const s = { ...seen }; wayT -= DT; Object.assign(seen, { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, v: P.speed }); n++;
    if ((nT -= DT) <= 0) { nT = R.range(0.35, 1); to = R.range(-1, 1) * wobble * DEG; } noise += (to - noise) * Math.min(1, DT * 6);
    const q = aim(s, P), e = (wayT > 0 ? wrap(way - s.yaw) : q ? wrap(Math.atan2(q.x - s.x, q.z - s.z) - s.yaw) : 0) + noise; thumb += (clamp(e * 2.2, -1, 1) - thumb) * Math.min(1, DT * 11);
    inp.steer = Math.abs(thumb) < 0.08 ? 0 : thumb; inp.pedal = !g.auto; inp.brake = 0; inp.trick = null;
    // Kenar görünce (ya da arada bir öylesine) rastgele bir anda zıplar
    if (jumps && P.grounded && P.mode === 'ride' && (edgeT -= DT) <= 0) {
      const f = 2.5 + Math.max(0, s.v) * 0.2, h = g.ground.height(s.x + Math.sin(s.yaw) * f, s.z + Math.cos(s.yaw) * f, s.y + 0.6);
      if (s.y - h > 0.35 || R() < DT / 10) { edgeT = 1.4; if (R() < 0.7) { jumpAt = R.range(0, 0.6); jumpFor = R.range(0.08, 0.4); } }
    }
    jumpAt -= DT; if (jumpAt <= 0) { jumpFor -= DT; if (jumpFor <= 0) jumpAt = 9; } inp.jump = jumpAt <= 0 && jumpFor > 0;
    if (P.airborne && !air) { air = true; trickAt = tricks && R() < 0.5 ? R.range(0.02, 0.35) : 9; trickFor = R.range(0.1, 0.7); id = g.level === 'kolay' || soft ? 'oto' : BUTTONS[R.int(0, 3)]; } else if (!P.airborne) air = false;
    if (air) { trickAt -= DT; if (trickAt <= 0 && trickFor > 0) { trickFor -= DT; inp.trick = id; } }
    // İlerleyemiyorsa: kolayda etrafına bakıp açık yöne sürer, yardımsızken frene basılı tutup geri çıkar
    if (rescue && P.mode === 'ride') { if (Math.hypot(P.pos.x - ox, P.pos.z - oz) > 3) { ox = P.pos.x; oz = P.pos.z; still = 0; } else still += DT; if (still > (soft ? 4 : 2)) { still = -2; if (soft) { way = widest(g.ground, P, R); wayT = 3.5; } else { back = 1.3; side = R() < 0.5 ? -1 : 1; } } }
    if (back > 0) { back -= DT; inp.brake = 1; inp.pedal = false; inp.steer = side; }
    if (P.mode === 'crash') { inp.jump = P.crashT > 0.8 && P.crashT % 0.5 < 0.2; }
    return inp;
  };
}

/** Etrafına bakan gözün seçeceği çıkış: 16 ışından, uzun olanlar daha olası. */
function widest(G, P, R) {
  const c = {}; let best = 0, b = -1;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * 6.283, sx = Math.sin(a), sz = Math.cos(a); let y = P.pos.y, d = 0.7;
    for (; d < 25; d += 0.7) { const x = P.pos.x + sx * d, z = P.pos.z + sz * d, h = G.height(x, z, y + 0.5); if (y - h > 7 || h < 0.8) break; y = h; G.collide(x, z, 0.45, y + 0.4, y + 1.5, c); if (c.hit) break; }
    const v = d * R.range(0.3, 1); if (v > b) { b = v; best = a; }
  } return best;
}

/** Kasabada amaçsız gezen acemi: önündeki yelpazede en uzun açık yönü seçer. */
export function roamer(g, seed = 1, reach = 26) {
  const R = rng(seed * 31 + 7), G = g.ground, c = {}, out = { x: 0, z: 0 }; let t = 0;
  const open = (x, y, z, a) => { const sx = Math.sin(a), sz = Math.cos(a); for (let d = 0.7; d < reach; d += 0.7) { const px = x + sx * d, pz = z + sz * d, h = G.height(px, pz, y + 0.5); if (y - h > 7 || h < 0.8) return d; y = h; G.collide(px, pz, 0.45, y + 0.4, y + 1.5, c); if (c.hit) return d; } return reach; };
  return s => {
    if ((t -= DT) <= 0) { t = R.range(0.7, 1.6); let b = -1; for (let k = 0; k < 11; k++) { const a = s.yaw + (k - 5) * 0.34, d = open(s.x, s.y, s.z, a) * (1 - Math.abs(k - 5) * 0.075) * R.range(0.75, 1.15); if (d > b) { b = d; out.x = s.x + Math.sin(a) * 12; out.z = s.z + Math.cos(a) * 12; } } }
    return out;
  };
}

/** Bir çizgiyi (Trail ya da [x,z] dizisi) izleyen acemi: look metre ilerisine bakar. prog(): ilerleme 0..1. */
export function follower(line, look = 9) {
  const T = line.path ? line : null, near = {}, o = {}, out = { x: 0, z: 0 }; let s = 0, acc = null, L = 0;
  if (!T) { acc = [0]; for (let i = 1; i < line.length; i++) acc.push(acc[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); L = acc[acc.length - 1]; } else L = T.length;
  const at = d => { d = clamp(d, 0, L); if (T) { T.path.at(d, o); out.x = o.x; out.z = o.z; return out; } let i = 1; while (i < acc.length - 1 && acc[i] < d) i++; const k = (d - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]); out.x = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k; out.z = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k; return out; };
  const f = q => {
    if (T) { const r = T.index.nearest(q.x, q.z, near); if (r && (Math.abs(r.s - s) < 40 || r.s > s && r.s - s < 60)) s = r.s; }
    else { let b = 1e9, bs = s; for (let d = Math.max(0, s - 12); d < Math.min(L, s + 24); d += 0.5) { const a = at(d), e = Math.hypot(a.x - q.x, a.z - q.z); if (e < b) { b = e; bs = d; } } s = bs; }
    f.s = s; return at(s + look + Math.max(0, q.v) * 0.25);
  };
  f.s = 0; f.L = L; f.at = at; f.from = d => { s = f.s = d; }; return f;
}

/**
 * Sıradan oyuncu: yerdeki okları izler, önüne çıkan görevi çoğunlukla alır, parası yetince sonuç kartındaki Garaj'dan ya da önünden geçtiği
 * dükkândan sıradaki bisikleti alıp biner; arada canı ister, öylesine gezer. createGame({ guide: true }) ister. bought: [{ id, t }]
 */
export function casual(g, { seed = 1, roam = 0.3, wobble = 18, buy = true } = {}) {
  const R = rng(seed * 77 + 5), wander = roamer(g, seed), M = g.guide.marks, out = { x: 0, z: 0 }; let mood = 0, moodT = R.range(40, 90), look = 0, hop = 0, from = null;
  function aim(s) {
    if (mood > 0) return wander(s); let b = -1, bs = 1e9; for (let i = 0; i < M.live.length; i++) { const d = Math.hypot(M.x[i] - s.x, M.z[i] - s.z); if (M.live[i] && d > 4.5 && d < 22 && M.s[i] < bs) { bs = M.s[i]; b = i; } }
    if (b >= 0) { out.x = M.x[b]; out.z = M.z[b]; return out; } const H = g.missions.hud(); if (H && H.x != null && Math.hypot(H.x - s.x, H.z - s.z) < 26) { out.x = H.x; out.z = H.z; return out; } return wander(s);
  }
  const shop = id => { if (g.store.buy(id).ok) { g.store.equip(id); f.bought.push({ id, t: g.t }); } }, drive = novice(g, aim, { seed, wobble }), f = () => {
    const P = g.P, run = g.missions.active; if (mood > 0) mood -= DT; else if ((moodT -= DT) <= 0) { moodT = R.range(50, 110); if (!run && R() < roam * 2) mood = R.range(15, 45); }
    if ((look -= DT) <= 0) {
      look = 0.6; const p = g.card ? null : g.missions.prompt(P), next = g.missions.nextBuy; if (buy && g.card && next?.ok) shop(next.id); if (p && P.grounded && P.mode === 'ride') {
        if (!run && /^(Yarış|60 saniye): |^Simitleri al/.test(p.text) && p !== from) { from = p; if (R() < 0.75) p.run(); }
        else if (buy && /Dükkân/.test(p.text) && next?.ok) shop(next.id);
        else if (/Servise bin:/.test(p.text) && !run) p.run();
      }
    }
    const inp = drive(); if (run?.kind === 'zone' && run.phase !== 'goto') { hop = (hop + DT) % 2.6; if (P.grounded) inp.jump = hop > 0.4 && hop < 0.8; else inp.trick = P.airTime < 0.3 ? 'oto' : null; } return inp;
  };
  f.bought = []; return f;
}
