import { clamp } from '../core/math.js';
import { sea } from './assist-look.js';

/**
 * Kazadan dönüş yeri: hatanın az öncesi, doğru yöne bakarak ve yuvarlanarak. Sürüş boyunca iyi konumları biriktirir;
 * seçilen yer P.comeback'e yazılır, fizik respawn() ile oraya koyar.
 */
const EVERY = 0.2, KEEP = 150;

/** streets: sokakların üstünden noktalar ({x, y, z}); geçmişi de kapanda kalan oyuncu en yakınına alınır. */
export function createComeback({ ground, player: P, lines, flight, bus, stops = [], streets = [] }) {
  const past = Array.from({ length: KEEP }, () => ({ t: -99, x: 0, y: 0, z: 0, yaw: 0, v: 0 })), C = { ok: false, x: 0, y: 0, z: 0, yaw: 0, speed: 0 }, o = {}, c = {}, g = {};
  let n = 0, clock = 0, due = 0, tried = null, triedT = -99, trail = null, trailT = -99, trailS = 0, road = 1, ready = 0, chain = 0, chainT = -99, trap = false, tx = 0, tz = 0; P.comeback = C;

  const set = (x, y, z, yaw, speed) => { C.x = x; C.y = y; C.z = z; C.yaw = yaw; C.speed = speed; C.ok = true; return true; };
  /** (x,y,z) noktasından a yönüne sürülebilen mesafe (en çok 8 m). */
  function free(x, y, z, a) {
    const sx = Math.sin(a), sz = Math.cos(a); for (let d = 0.6; d < 8; d += 0.6) {
      const px = x + sx * d, pz = z + sz * d, h = ground.height(px, pz, y + 0.4, g); if (sea(h, y, g) || y - h > 1.6) return d; y = h; ground.collide(px, pz, 0.42, y + 0.36, y + 1.4, c); if (c.hit) return d;
    } return 8;
  }
  const clearSpot = (x, y, z) => { if (Math.abs(ground.height(x, z, y + 0.4) - y) > 0.35) return false; ground.collide(x, z, 0.5, y + 0.36, y + 1.5, c); if (c.hit) return false; if (P.obstacles) { P.obstacles.collide(x, z, 0.9, y + 0.36, y + 1.5, c); if (c.hit) return false; } return true; };
  /** Yön kapalıysa en az dönüşle açık bir yöne çevirir; kapandan çıkarılıyorsa sırtını ona verir. */
  function face(x, y, z, yaw) {
    let best = yaw, b = -99; const d = Math.hypot(tx - x, tz - z) || 1; for (let k = 0; k < 11; k++) {
      const a = yaw + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.55, to = trap ? ((tx - x) * Math.sin(a) + (tz - z) * Math.cos(a)) / d : -1, f = free(x, y, z, a) - k * (trap ? 0.15 : 0.5) - (to > 0.3 ? 6 : 0); if (f > b + 0.01) { b = f; best = a; } if (!k && f > 5) break;
    } return best;
  }

  function fromTransfer(L) { // aynı atlayışı hemen yeniden dene: pistin düz bir yerinden (basamağın üstünde durulmaz)
    for (const d of [9.5, 7, 5, 3.6]) {
      const s = Math.max(0.3, L.lipS - d); L.at(s, o); const y = ground.height(o.x, o.z, L.y(s) + 0.6); if (g.solid = null, ground.height(o.x, o.z, y + 0.4, g), g.solid?.kind === 2 || !clearSpot(o.x, y, o.z)) continue; return set(o.x, y, o.z, Math.atan2(o.tx, o.tz), clamp((L.lipS - s) * 0.7, 2.5, 6));
    } return false;
  }
  function fromTrail(L, s) {
    let at = s - 7 * road; for (const j of L.T.jumps) if (road > 0 && at > j.sA - 3 && at < j.sE) at = j.sA - 7; if (!L.closed) at = clamp(at, 1.5, L.len - 1.5);
    L.at(at, o); const y = ground.height(o.x, o.z, L.y(at) + 0.6); if (Math.abs(y - L.y(at)) > 1.2 || !clearSpot(o.x, y, o.z)) return false; return set(o.x, y, o.z, Math.atan2(o.tx * road, o.tz * road), 5);
  }
  /** Çevresi (3,2 m) kuru mu? Dar iskele ve rıhtım dudağı sayılmaz. */
  const inland = (x, y, z) => { for (let k = 0; k < 8; k++) if (ground.height(x + Math.sin(k * 0.785) * 3.2, z + Math.cos(k * 0.785) * 3.2, y + 0.5) < 0.6) return false; return true; };
  /** En az `age` saniye önceki ve `away` metre uzaktaki en yeni iyi konum; dry: çevresi kuru olmalı. */
  function fromPast(age, away = 0, dry = false) {
    for (let i = 1; i <= KEEP; i++) {
      const p = past[(n - i + KEEP * 2) % KEEP]; if (p.t < 0) break; if (clock - p.t < age) continue; if (clock - p.t > (away ? 60 : 14)) break;
      if (away && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < away || dry && !inland(p.x, p.y, p.z) || !clearSpot(p.x, p.y, p.z)) continue; return set(p.x, p.y, p.z, face(p.x, p.y, p.z, p.yaw), clamp(p.v * 0.7, 2, 4.5));
    } return false;
  }
  /** Kısa arayla yine düşülüyorsa (dar yer, deniz kenarı) her seferinde daha geriye alır. */
  function choose() {
    C.ok = trap = false; chain = clock - chainT < 9 ? chain + 1 : 0; chainT = clock; if (tried && clock - triedT < 4 && fromTransfer(tried)) return;
    if (trail && chain < 3 && clock - trailT < 4 && fromTrail(trail, trailS - road * chain * 9)) return; (chain && fromPast(1.3, chain * 9)) || fromPast(1.3) || fromPast(0.5);
  }
  /** Çıkışı bulunamayan küçük bir avlu: oraya girmeden önceki yola alır. */
  function escape() { C.ok = false; trap = true; tx = P.pos.x; tz = P.pos.z; const ok = fromPast(2, 14); trap = false; return ok; }
  /** Yerinden kıpırdayamayan: önce az önceki yer. Aynı yerde yineleniyorsa geçmişi de o kapandadır: daha geriye, olmadı en yakın sokağa. */
  let jamX = 0, jamZ = 0, jamT = -99;
  function unjam() {
    const x = P.pos.x, z = P.pos.z, again = clock - jamT < 25 && Math.hypot(x - jamX, z - jamZ) < 6; jamT = clock; if (!again) { jamX = x; jamZ = z; return; }
    if (escape()) return; let b = null, bd = 1e9; for (const s of streets) { const d = Math.hypot(s.x - x, s.z - z) + 3 * Math.abs(s.y - P.pos.y); if (d < bd && d > 6 && clearSpot(s.x, s.y, s.z)) { bd = d; b = s; } }
    if (b) { let a = 0, f = 0; for (let k = 0; k < 8; k++) { const q = free(b.x, b.y, b.z, k * 0.785); if (q > f) { f = q; a = k * 0.785; } } set(b.x, b.y, b.z, a, 2.5); }
  }
  /** Denizden: düşülen yerden en az 5 m uzağa, kıyıdan içeri, sırtı suya dönük ve yavaş; art arda düşülüyorsa her seferinde daha uzağa, olmadı en yakın durağa. */
  let falls = 0, fellT = -99;
  function ashore() {
    falls = clock - fellT < 25 ? falls + 1 : 0; fellT = clock;
    const jump = tried && clock - triedT < 4; choose(); if (falls < 2 && C.ok && (jump || trail && clock - trailT < 4)) { C.speed = Math.min(C.speed, 4); return; }
    C.ok = false; trap = true; tx = P.pos.x; tz = P.pos.z; const ok = falls < 4 && (fromPast(1.3, 5 + falls * 9, true) || fromPast(1.3, 5 + falls * 9)); trap = false; if (ok) { C.speed = 2; return; }
    let b = null, bd = 1e9; for (const s of stops) { const d = Math.hypot(s.x - tx, s.z - tz) + 2 * Math.abs(s.y - 2); if (d < bd) { bd = d; b = s; } } if (b) set(b.x, b.y, b.z, b.yaw || 0, 0);
  }
  bus?.on('takeoff', () => { triedT = -99; }); bus?.on('transfer', () => { tried = null; }); bus?.on('crash', choose); bus?.on('splash', ashore);
  bus?.on('respawn', e => { ready = 0; if (e?.travel) { n = 0; for (const p of past) p.t = -99; trail = tried = null; C.ok = false; } });

  return {
    choose, escape, unjam, /** Dönüş yerini dışarıdan verir. */ at: (q, speed) => set(q.x, q.y, q.z, q.yaw, speed),
    update(dt) {
      clock += dt; if (P.mode !== 'ride') return; if (P.airborne) { if (flight.on && flight.line) { tried = flight.line; triedT = clock; } return; }
      const L = lines.cur; if (L?.T && lines.w > 0.3) { trail = L; trailT = clock; trailS = lines.s; road = lines.way; }
      if ((due -= dt) > 0) return; due = EVERY; if (P.speed < 1.2 || P.onStairs || Math.abs(P.pitch) > 0.45 || P.pos.y < 0.5 || Math.abs(P.lean) > 0.7) return;
      const p = past[n++ % KEEP]; n %= KEEP * 1000; p.t = clock; p.x = P.pos.x; p.y = P.pos.y; p.z = P.pos.z; p.yaw = P.yaw; p.v = P.speed;
      if (++ready % 3 === 0) fromPast(1); // denize uçma gibi habersiz dönüşler için hep hazır bir yer
    },
  };
}
