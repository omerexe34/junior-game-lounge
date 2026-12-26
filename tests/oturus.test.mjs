// Merdivene oturan iniş: merdivenin başında ya da işaretli bir transferde zıplayan bisiklet basamağa iki tekeriyle, eğime paralel iner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, createGame, wrap } from './feel-bots.mjs';
import { makeWorld } from './feel-world.mjs';
import { STAIRS } from '../src/world/town-plan.js';

const W = makeWorld(), { ground, world } = W, DEG = 180 / Math.PI, BASE = 1.2;
const flights = STAIRS.flatMap(s => s._parts.filter(p => p.kind === 'flight').map((p, i) => ({ id: `${s.id} ${i + 1}`, w: s.w, p, i }))).filter(({ p }) => { const b = p.len / 2 + 1.5; return Math.abs(ground.height(p.x - Math.sin(p.yaw) * b, p.z - Math.cos(p.yaw) * b, p.yTop + 0.6) - p.yTop) < 0.4; }); // başı boşlukta olan üst geçit bloklarına üstten girilmez
/** Noktanın üstünde durduğu kol. */
const flightAt = q => flights.find(({ w, p }) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = q.x - p.x, dz = q.z - p.z, b = dx * s + dz * c + p.len / 2, a = dx * c - dz * s; return b > -0.2 && b < p.len + 0.2 && Math.abs(a) < w / 2 + 0.3 && Math.abs(q.y - p.yTop - (p.yBot - p.yTop) * b / p.len) < 0.6; });
/** İki tekerin altındaki yüzeyin sürüş yönündeki eğimi. */
const under = P => { const s = Math.sin(P.yaw) * BASE / 2, c = Math.cos(P.yaw) * BASE / 2, h = k => ground.height(P.pos.x + s * k, P.pos.z + c * k, P.pos.y + 0.8); return Math.atan2(h(1) - h(-1), BASE); };

/** Oyunu iniş sonrası yarım saniyeye kadar oynatır. input(P, t) her karede; dönüş: iniş kaydı ya da kaza nedeni. */
function fly(g, input, sec = 6) {
  const P = g.P; let land = null, air = false; for (let t = 0; t < sec; t += DT) {
    const pitch = P.pitch; g.frame(input(P, t)); const c = g.last('crash'); if (c) return { crash: c.reason }; const L = g.log.find(e => e.k === 'land' && e.airTime > 0.15);
    if (!land && L) { const on = flightAt(P.pos); land = { t, on, q: L.quality, seat: L.seat, nose: (pitch - under(P)) * DEG, yaw: on ? wrap(P.yaw - on.p.yaw) * DEG : 0, hops: 0, L }; }
    if (land) { if (P.airborne && !air && t - land.t > 0.03) land.hops++; air = P.airborne; if (t - land.t > 0.5) return land; }
  } return land || { crash: 'uçmadı' };
}
/** Kolun başına düz gelip dudakta zıplar. */
function drop({ p, i }, v) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), at = d => [p.x - s * (p.len / 2 + d), p.z - c * (p.len / 2 + d)], q = {}; let free = 1; for (; free < 7; free += 0.25) { const [x, z] = at(free), h = ground.height(x, z, p.yTop + 0.8); ground.collide(x, z, 0.5, h + 0.4, h + 1.4, q); if (q.hit || Math.abs(h - p.yTop) > 0.5) break; }
  const [x, z] = at(Math.min(free - 0.4, i ? Math.min(3.2, 1.4 + v * 0.1) : 7)), y = ground.height(x, z, p.yTop + 0.8), g = createGame(W, {}); g.ph.place(x, y, z, p.yaw, v); let from = 0;
  return fly(g, (P, t) => ({ jump: from ? t - from < 0.08 : (P.pos.x - p.x) * s + (P.pos.z - p.z) * c + p.len / 2 > -Math.max(0.7, v * 0.12) && (from = t || DT) > 0 }));
}

test('kolay: merdivenin başında zıplayan basamağa iki tekeriyle oturur, sekmez, düşmez', () => {
  let n = 0, on = 0; const bad = []; for (const F of flights) for (const v of [5.5, 7.5, 9.5]) {
    const r = drop(F, v), at = `${F.id} ${v} m/sn`; n++; if (r.crash) { bad.push(`${at}: ${r.crash}`); continue; } if (!r.on) continue; on++; // düze inen: kısa kolu bu hızla aşmıştır
    if (Math.abs(r.nose) > 10) bad.push(`${at}: burun ${r.nose.toFixed(0)}°`); if (Math.abs(r.yaw) > 12) bad.push(`${at}: yön ${r.yaw.toFixed(0)}°`); if (r.hops > 1) bad.push(`${at}: ${r.hops} kez sekti`); if (r.q === 'sketchy') bad.push(`${at}: savruk indi`);
  }
  assert.ok(n > 190 && on / n > 0.92, `${n} zıplayışın ${on} tanesi basamağa oturdu`); assert.ok(bad.length <= 3, bad.join(', '));
});
test('kolay: kasabanın transferleri çarpmadan, burnu yere uyarak iner; merdivene inenler tam oturur', () => {
  const bad = [], seats = []; for (const t of world.transfers) {
    if (t.id.startsWith('dag_')) continue; const g = createGame(W, {}), it = g.missions.list.find(m => m.kind === 'transfer' && m.src?.id === t.id), s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw); g.bus.emit('goto', g.missions.runUp(it.id)); g.missions.start(it.id); let from = 0;
    const r = fly(g, (P, q) => ({ jump: from ? q - from < 0.08 : (P.pos.x - t.from.x) * s + (P.pos.z - t.from.z) * c > -Math.max(0.6, P.speed * 0.12) && P.speed > 3 && (from = q || DT) > 0 }), 14);
    if (r.crash) bad.push(`${t.id}: ${r.crash}`); else if (r.q === 'sketchy' || Math.abs(r.nose) > 8) bad.push(`${t.id}: ${r.q}, burun ${r.nose.toFixed(0)}°`); else if (r.on) { seats.push(t.id); if (!r.seat) bad.push(`${t.id}: oturmadı`); }
  }
  assert.deepEqual(bad, []); assert.ok(seats.length >= 9, 'merdivene inen: ' + seats.join(' '));
});
test('tam oturan iniş hızı yemez; sahanlıkta yeniden zıplayan zinciri uzatır', () => {
  const fl = flights.filter(f => f.id.startsWith('c1 ')), { p } = fl[0], s = Math.sin(p.yaw), c = Math.cos(p.yaw), g = createGame(W, {}), P = g.P, lands = []; let hit = -9, v0 = 0, v1 = 0; g.bus.on('land', e => e.airTime > 0.2 && lands.push(e)); g.ph.place(p.x - s * (p.len / 2 + 5), p.yTop, p.z - c * (p.len / 2 + 5), p.yaw, 5.5); // daha hızlı gelen ilk kolu bütün aşar, ikinciye oturur
  for (let t = 0; t < 4; t += DT) {
    const top = fl.some(({ p: q }) => { const d = (P.pos.x - q.x) * s + (P.pos.z - q.z) * c + q.len / 2; return d > -1.1 && d < 0 && Math.abs(P.pos.y - q.yTop) < 0.5; }); if (top && P.grounded && t - hit > 0.6) hit = t;
    const n = lands.length, v = Math.hypot(P.vel.x, P.vel.z); g.frame({ jump: t - hit < 0.08 }); if (!n && lands.length) { v0 = v; v1 = Math.hypot(P.vel.x, P.vel.z); }
  }
  const seats = lands.filter(e => e.seat); assert.deepEqual(seats.map(e => e.chain), [1, 2], lands.map(e => `${e.quality} ${e.seat}`).join(' | ')); assert.ok(seats.every(e => e.quality === 'perfect' && e.tricks.some(q => q.name === 'Tam oturdu'))); assert.ok(v1 > v0 * 0.97, `iniş hızı yedi: ${v0.toFixed(1)} -> ${v1.toFixed(1)}`);
});
