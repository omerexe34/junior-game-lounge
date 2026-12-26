/**
 * Rakiplerin inişlerini kaydeder: usta robot her yarışı altından çok yavaşa kadar birkaç hızda, bazen kenarlardan zıplayıp hareket yaparak iner; saniyede on örnek assets/yaris.bin'e yazılır.
 * Çalıştır (hatlar değişince, 5 dk): node --import ./tools/node-assets.mjs dev/rakip.mjs [yarış,yarış: yalnız bunları yeniler]
 * Dosya eskidiyse tests/rakip.test.mjs söyler (lineMark).
 */
import { writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { makeWorld } from '../tests/feel-world.mjs';
import { createGame, DT, PRO_LOADOUT, clamp, wrap } from '../tests/feel-bots.mjs';
import { blankPose, poseOf } from '../src/net/pose.js';
import { TRICKS } from '../src/net/codec.js';
import { COLS, FLAG, HZ, encode, rides } from '../src/game/rivals-data.js';

/** Altının katı, biniş biçimi. Oyun aradaki süreleri en yakın inişi biraz hızlı ya da yavaş oynatarak bulur; air: kenarlardan zıplar, trick: havada hareket, wild: direksiyonu savrulur. */
const PLAN = [[0.985, {}], [1, { air: 1, trick: 1, bike: 'kartal' }], [1.15, { bike: 'kackar' }], [1.2, { air: 1, trick: 1, bike: 'kartal' }], [1.36, { wild: 1, bike: 'sahin' }], [1.42, {}], [1.62, { air: 1, bike: 'kartal' }], [1.75, { wild: 1, bike: 'sahin' }], [2.05, {}], [2.4, { bike: 'marti' }]];
const HIT = [4.5, 2.6], CALM = 6, SOFT = 4.2; // m/s: hız bir anda ilkinden ikincinin altına düştüyse duvara dayandı; bir sonraki iniş oraya CALM m kala SOFT hıza iner
const TAIL = 3; // sn: bitişten sonra kaydedilen kaçış
const DEEP = 2.5; // m: yanlarda ölçülen en geniş boşluk

/** Hattın izi: taklar ve aralarındaki zemin. Biri oynarsa kayıtlar eskimiştir. */
export function lineMark({ world, ground }) {
  let h = 7; const put = v => { h = Math.imul(h ^ Math.round(v * 5), 16777619) >>> 0; };
  for (const r of world.races) r.points.forEach((p, i) => { put(p.x); put(p.y); put(p.z); const q = r.points[i + 1]; if (q) for (const k of [0.25, 0.5, 0.75]) put(ground.height(p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k, Math.max(p.y, q.y) + 1)); }); return h.toString(36);
}

/** Bir iniş: cap hız sınırı (m/s), race.soft: duvara dayanılan yerler, orada önceden yavaşlanır. -> { time, gate, start, rows } ya da null (bitiremedi, düştü, kapı kaçırdı, geri alındı) */
function descend(W, race, cap, { air = 0, trick = 0, wild = 0, bike = 'firtina' }) {
  const g = createGame(W, { level: 'kolay', auto: true, guide: true, stay: true, lo: { ...PRO_LOADOUT, bike } }), { P, ground } = g, M = g.guide.marks; while (!g.guide.net.ready) g.guide.net.build(9999); g.store.data.done['in:' + race.id] = 9; g.lift(race.id); g.missions.rivals.end(); // ilk inişlerin hoşgörüsü kapalı: kapı kaçıran iniş kayda girmez
  let skipped = false, done = null, clock = 0, acc = 0, over = 0, hop = 0, edge = 0, start = null, started = false; const gate = [], rows = [], run = g.missions.active.run, pace = g.missions.pace; g.missions.pace = p => Math.min(cap, pace(p), tight(CALM) ? SOFT : 99); g.bus.on('mission', e => { if (e.state !== 'start') done = e; }); g.bus.on('checkpoint', e => { if (e.i) { if (e.i !== gate.length + 1) skipped = true; gate.push(e.time); } });
  const tight = d => race.soft?.some(o => Math.hypot(o.x - P.pos.x, o.z - P.pos.z) < d && Math.abs(o.y - P.pos.y) < 4);
  const snap = () => { const o = poseOf(P, blankPose()); return { ...o, trick: Math.max(0, TRICKS.indexOf(o.trick)), flags: (o.air ? FLAG.air : 0) | (o.pedal ? FLAG.pedal : 0) | (o.brake ? FLAG.brake : 0) | (o.stairs ? FLAG.stairs : 0) | (o.skid ? FLAG.skid : 0) }; };
  while (g.t < race.times0.gold * 4 + 20 && over < TAIL) {
    const look = 4 + P.speed * 0.35; let b = -1, bs = 1e9; for (let i = 0; i < M.live.length; i++) { const d = Math.hypot(M.x[i] - P.pos.x, M.z[i] - P.pos.z); if (M.live[i] && d > look && d < 22 && M.s[i] < bs) { bs = M.s[i]; b = i; } }
    const H = g.missions.hud(), t = b >= 0 ? { x: M.x[b], z: M.z[b] } : H?.x != null ? H : null, e = t ? wrap(Math.atan2(t.x - P.pos.x, t.z - P.pos.z) - P.yaw) + wild * 0.16 * Math.sin(g.t * 2.1) * Math.sin(g.t * 0.83) : 0;
    if (air && P.grounded && (edge -= DT) <= 0) { const f = 1.2 + P.speed * 0.12, h = ground.height(P.pos.x + Math.sin(P.yaw) * f, P.pos.z + Math.cos(P.yaw) * f, P.pos.y + 0.6); if (P.pos.y - h > 0.45 && !tight(CALM * 2)) { hop = 0.18; edge = 1.3; } } hop -= DT;
    g.frame({ steer: P.airborne ? 0 : clamp(e * 2.5, -1, 1), jump: hop > 0, trick: trick && P.airborne && P.airTime > 0.12 && P.airTime < 0.5 ? 'oto' : null });
    if (skipped || g.count.crash || done && done.state !== 'win' || g.finale.phase === 'sea' && !done) return null;
    if (!started && run.phase === 'run') { started = true; start = clock; } clock += DT; if (done) over += DT; if (g.card || g.finale.phase === 'sea') break;
    acc += DT; if (acc >= 1 / HZ - 1e-6) { acc -= 1 / HZ; rows.push(snap()); rows.at(-1).c = clock; }
  }
  if (!done || done.fine || rows.some((r, i) => i && Math.hypot(r.x - rows[i - 1].x, r.y - rows[i - 1].y, r.z - rows[i - 1].z) > 2.4)) return null; /* kapıya geri alınan iniş kayda girmez */ rows.forEach(r => { r.c -= start; }); return { id: race.id, time: done.time, gate: [0, ...gate], start: rows[0].c, rows };
}

/** Her örnekte iki yanda ne kadar yer var (m)? Yerde: zemin sürer, duvar yok, takın içi. Havada: kalkışla inişin darı. */
function measure({ ground }, race, rows) {
  const c = {}; for (const r of rows) for (const [side, k] of [['left', -1], ['right', 1]]) {
    if (r.flags & FLAG.air) { r[side] = DEEP; continue; } const ax = Math.cos(r.yaw) * k, az = -Math.sin(r.yaw) * k; let y = ground.height(r.x, r.z, r.y + 0.5), w = 0; const y0 = y;
    for (let d = 0.25; d <= DEEP + 0.36; d += 0.25) { const x = r.x + ax * d, z = r.z + az * d, h = ground.height(x, z, y + 0.4); if (Math.abs(h - y) > 0.16 || Math.abs(h - y0) > 0.45) break; ground.collide(x, z, 0.3, h + 0.4, h + 1.5, c); if (c.hit) break; y = h; w = d; } r[side] = Math.max(0, w - 0.25);
    for (const g of race.points) { const s = Math.sin(g.yaw), n = Math.cos(g.yaw), f = (r.x - g.x) * s + (r.z - g.z) * n; if (Math.abs(f) > 1.4 || Math.abs(r.y - g.y) > 3) continue; const u = (r.x - g.x) * n - (r.z - g.z) * s, dir = Math.cos(r.yaw - g.yaw) >= 0 ? k : -k; r[side] = clamp(Math.min(r[side], (g.w || 4) / 2 - 0.35 - u * dir), 0, DEEP); }
  }
  for (const side of ['left', 'right']) { // yan yer yavaş değişsin: daralan yeri önceden, uçuşu iki ucundan okur
    for (let i = 0; i < rows.length; i++) if (rows[i].flags & FLAG.air) { let j = i; while (j < rows.length && rows[j].flags & FLAG.air) j++; const w = Math.min(rows[i - 1]?.[side] ?? 0, rows[j]?.[side] ?? 0, rows[j + 1]?.[side] ?? DEEP); for (; i < j; i++) rows[i][side] = w; }
    const step = 0.2; for (let i = rows.length - 2; i >= 0; i--) rows[i][side] = Math.min(rows[i][side], rows[i + 1][side] + step); for (let i = 1; i < rows.length; i++) rows[i][side] = Math.min(rows[i][side], rows[i - 1][side] + step);
    for (const r of rows) r[side] = Math.floor(r[side] * 4) / 4;
  }
}

/** İnişte duvara dayanılan örnekler. */
const bumps = L => { const v = k => Math.hypot(L[k + 1].x - L[k].x, L[k + 1].z - L[k].z) * HZ, out = []; for (let i = 3; i < L.length - 3; i++) if (v(i - 1) > HIT[0] && v(i + 1) < HIT[1]) out.push(L[i]); return out; };
/** Yavaşlanacak yerler: köşede duvara dayanan robot, hızını kesmiş bir usta gibi görünmez. */
function corners(W, race) {
  race.soft = []; for (const cap of [15, 15, 10, 7]) for (const q of bumps(descend(W, race, cap, {})?.rows || [])) if (!race.soft.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 3)) race.soft.push({ x: q.x, y: q.y, z: q.z });
  console.log(race.id, 'yavaş köşe', race.soft.length);
}

if (process.argv[1]?.endsWith('rakip.mjs')) {
  const W = makeWorld(), only = process.argv[2]?.split(','), out = []; let bad = 0;
  for (const race of W.world.races) if (!only || only.includes(race.id)) { corners(W, race); const todo = [...PLAN]; while (todo.length) { let [q, how] = todo.shift();
    const want = race.times0?.gold * q || race.times.gold * q; race.times0 ||= { ...race.times }; let lo = 1.6, hi = 16, best = null; // hız sınırı ikiye bölünerek aranır: süre onunla kısalır
    for (let n = 0; n < 9 && !(best && best.off / want < 0.012); n++) { const cap = n > 0 ? (lo + hi) / 2 : 15, r = descend(W, race, cap, how); if (r) { r.off = Math.abs(r.time - want) + bumps(r.rows).length * want * 0.06; if (!best || r.off < best.off) best = r; } // duvara dayanan iniş ancak başkası yoksa
      if (n === 0 && r && r.time > want * 1.04 && how.air) { how = { ...how, air: 0, bike: 'firtina' }; best = null; n = -1; continue; } if (n === 0 && r && r.time > want) break; if (!r ? cap > 9 : r.time < want) hi = cap; else lo = cap; }
    if (!best && how.air) { todo.push([q, { ...how, air: 0, bike: 'firtina' }]); console.log(race.id, q, 'zıplamadan yeniden'); continue; } if (!best) { bad++; console.log(race.id, q, 'BİTMEDİ'); continue; } measure(W, race, best.rows); out.push(best); const n = best.rows.length, free = best.rows.filter(r => r.left + r.right > 1).length;
    console.log(race.id.padEnd(14), q.toFixed(2), 'istenen', want.toFixed(1), 'oldu', best.time.toFixed(1), JSON.stringify(how), 'yan yer', (free / n * 100).toFixed(0) + '%', 'hava', (best.rows.filter(r => r.flags & 1).length / n * 100).toFixed(0) + '%', 'hareket', new Set(best.rows.map(r => TRICKS[r.trick])).size - 1);
  } }
  if (only) for (const [id, L] of Object.entries(rides().of)) if (!only.includes(id)) for (const r of L) out.push({ id, gate: r.gate, start: r.start, rows: Array.from({ length: r.n }, (_, i) => Object.fromEntries(COLS.map(([c]) => [c, r[c][i]]))) });
  out.sort((a, b) => W.world.races.findIndex(r => r.id === a.id) - W.world.races.findIndex(r => r.id === b.id)); out.mark = lineMark(W); const b = encode(out, u => deflateRawSync(u, { level: 9 })); console.log(out.length, 'iniş,', (out.reduce((s, r) => s + r.rows.length, 0) / HZ).toFixed(0), 'sn,', (b.length / 1024).toFixed(0), 'KB', bad ? bad + ' eksik' : ''); writeFileSync('assets/yaris.bin', b);
}
