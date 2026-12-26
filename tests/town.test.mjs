import test from 'node:test'; import assert from 'node:assert/strict';
import { buildHeadless, fly } from '../dev/town-headless.mjs';
import { createStubKit } from '../dev/town-stubkit.js';
import { createKit } from '../src/world/kit.js';
import { GATES } from '../src/world/layout.js';
import { ROADS, ROAD, STAIRS, LINES, LEVEL, cliffs, layoutStair, roadDist } from '../src/world/town-plan.js';
import { blocked, planHouses } from '../src/world/town-houses.js';
import { WALKS, createWalker, findWalks } from '../src/world/town-routes.js';
import { dress } from '../src/world/town-dressing.js';
const { ground, town } = buildHeadless(createKit), o = {}, c = {};
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a.toFixed(2)} ~ ${b.toFixed(2)}`);
const collect = (list, f) => { const bad = list.map(f).filter(Boolean); assert.deepEqual(bad, []); };

test('kapı kotları yolla ve araziyle tutar', () => {
  for (const [g, r] of [['parkRoad', 0], ['oliveRoad', 1], ['mountainRoad', 2]]) { const G = GATES[g], e = ROADS[r].pts.at(-1); near(e.x, G.x, 0.01, g); near(e.z, G.z, 0.01, g); near(e.y, G.y, 0.01, g); near(ground.terrainY(G.x, G.z), G.y, 0.3, g + ' arazi'); }
});
test('hazır yaya yolları, gerçek zeminde aranan yollarla aynı (değilse: tools/yaya-yollari.mjs)', () => { assert.deepEqual(town.walkPaths, findWalks(ground)); });
test('yaya yolları bütün uğraklara varır ve tarhların üstünden geçmez', () => {
  const w = createWalker(ground), bad = []; WALKS.forEach((p, n) => { for (let i = 1; i < p.length; i++) { const r = w.route([p[i - 1], p[i]]), e = r.at(-1); if (!e || Math.hypot(e.x - p[i][0], e.z - p[i][1]) > 3) bad.push(`yol ${n}: ${p[i - 1]} → ${p[i]} bulunamadı`); } });
  town.walkPaths.forEach((p, n) => { for (let i = 1, y = p[0].y; i < p.length; i++) { const a = p[i - 1], b = p[i], m = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 8); for (let k = 1; k <= m; k++) { const x = a.x + (b.x - a.x) * k / m, z = a.z + (b.z - a.z) * k / m, h = ground.height(x, z, y + 0.62); if (Math.abs(h - y) > 0.45) bad.push(`yol ${n}: ${x.toFixed(1)},${z.toFixed(1)} basamağı ${(h - y).toFixed(2)}`); y = h; } } });
  assert.deepEqual(bad, []);
});
test('yol eğimi en çok %14, yüzey kesintisiz ve boş', () => {
  for (const { pts } of ROADS) for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(Math.abs(b.y - a.y) / l <= 0.14, `eğim ${JSON.stringify(b)}`);
    for (const e of [-2.4, 0, 2.4]) { const x = b.x - (b.z - a.z) / l * e, z = b.z + (b.x - a.x) / l * e, y = ground.height(x, z, b.y + 0.6, o); if (x < 133) near(y, b.y, 0.45, `yol ${x.toFixed(0)},${z.toFixed(0)}`); ground.collide(x, z, 0.5, y + 0.3, y + 2.6, c); assert.ok(!c.hit, `yolda engel ${x.toFixed(1)},${z.toFixed(1)}`); }
  }
});
test('süs hatların önünü kesmez: katı eşya hat kıyısından en az 2 m ötede, sokağı aşan ip en az 4 m yukarıda', () => {
  const houses = planHouses(), bad = [], used = [], HALF = { cafeTable: 1.1, tree: 0.25, net: 0.8, crate: 0.3, barrel: 0.31, bench: 0.9, planter: 0.8, pot: 0.25 }; let n = 0;
  const gap = (x, z) => Math.min(...LINES.flatMap(l => l.pts.slice(1).map(([c, d], i) => { const [a, b] = l.pts[i], vx = c - a, vz = d - b, t = Math.max(0, Math.min(1, ((x - a) * vx + (z - b) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a - vx * t, z - b - vz * t) - l.w; })));
  const kit = new Proxy({}, { get: (_, k) => (k === 'lite' ? false : q => {
    if (HALF[k]) { n++; const d = gap(q.x, q.z) - HALF[k]; if (d < 2 && q.kind !== 'oleander') bad.push(`${k} ${q.x.toFixed(1)},${q.z.toFixed(1)} hatta ${d.toFixed(1)} m`); }
    if (k === 'laundry' || k === 'bunting') for (let i = 0; i <= 20; i++) { const [x, y, z] = [0, 1, 2].map(a => q.from[a] + (q.to[a] - q.from[a]) * i / 20); if (gap(x, z) < 0.6 && y - ground.height(x, z, y) < 4) bad.push(`${k} ${x.toFixed(1)},${z.toFixed(1)} hattın üstünde ${(y - ground.height(x, z, y)).toFixed(1)} m`); }
  }) });
  const close = (x, z, r) => used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + r), take = (x, z, r) => used.push([x, z, r]);
  dress({ batch: { box() {} }, ground, kit }, { near: close, take, put: (r, x, z, fn, q) => !close(x, z, r) && !blocked(x, z, r, { houses, plazas: false, lane: 0.25, ...q }) && (take(x, z, r), fn(x, LEVEL[0], z), true) }, houses);
  assert.ok(n > 60, `yalnız ${n} eşya`); assert.deepEqual(bad, []);
});
test('sokak eşyasının ayağı boşluğa taşmaz', () => {
  const FOOT = { lamp: 0.14, bin: 0.2, bench: 0.6, cafeTable: 0.9 }, bad = [];
  for (const [level, foliage] of [['low', 0.35], ['mid', 0.65], ['high', 1]]) {
    const L = [], make = o => new Proxy(createStubKit(o), { get: (t, k) => (FOOT[k] ? a => { L.push([k, a]); return t[k](a); } : t[k]) }), { ground: G } = buildHeadless(make, { level, foliage }); assert.ok(L.length > 200, 'eşya sayısı ' + L.length);
    for (const [k, { x, y, z }] of L) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const r = FOOT[k], g = Math.max(G.terrainY(x + a * r, z + b * r), G.height(x + a * r, z + b * r, y + 0.06)); if (y - g > 0.4) bad.push(`${level} ${k} ${x.toFixed(1)},${z.toFixed(1)} ayağı ${(y - g).toFixed(2)} m havada`); }
  } assert.deepEqual(bad, []);
});
test('merdiven uçları zemine oturur', () => {
  assert.ok(new Set(STAIRS.map(s => s.name)).size >= 9);
  collect(STAIRS, s => {
    const f = s._parts[0], b = s.bottom, yaw = s.yaw || 0, top = Math.min(...[0, 0.4, -0.4].map(q => ground.height(s.x - Math.sin(yaw) * 0.35 + Math.cos(yaw) * s.w * q, s.z - Math.cos(yaw) * 0.35 - Math.sin(yaw) * s.w * q, s.y + 0.5))), bot = ground.height(b.x + Math.sin(b.yaw) * 0.35, b.z + Math.cos(b.yaw) * 0.35, b.y + 0.5);
    // dudağında rampa olan merdivenin eşiği rampanın yanında ölçülür
    const free = STAIRS.some(q => q.id + 'b' === s.id && s.id[0] === 'e'); // merdiven bloğunun üstü boştadır, dam terasının ucu da
    return (!free && Math.abs(top - s.y) > f.rise + 0.02) || (!s.roof && Math.abs(bot - b.y) > f.rise + 0.02) ? `${s.id} üst ${(top - s.y).toFixed(2)} alt ${(bot - b.y).toFixed(2)}` : null;
  });
  assert.ok(STAIRS.some(s => layoutStair(s).reduce((a, p) => a + (p.steps || 0), 0) >= 30));
});
test('evler yola, merdivene ve birbirine girmez', () => {
  const H = planHouses(); assert.ok(H.length >= 220 && H.length <= 300, 'ev ' + H.length);
  collect(H, h => { for (let a = -h.w / 2; a <= h.w / 2; a += 0.5) for (let b = -h.d / 2; b <= h.d / 2; b += 0.5) if (roadDist(h.x + a, h.z + b) < 0.4) return 'yolda ' + JSON.stringify(h);
    for (const s of STAIRS) for (const p of s._parts) { const c = Math.cos(p.yaw), n = Math.sin(p.yaw); if (Math.hypot(p.x - h.x, p.z - h.z) < 40) for (let a = -h.w / 2; a <= h.w / 2 + 0.01; a += h.w / 24) for (let b = -h.d / 2; b <= h.d / 2 + 0.01; b += h.d / 24) { const x = h.x + a - p.x, z = h.z + b - p.z; if (p.kind === 'fan' ? Math.hypot(x, z) < p.r : Math.abs(x * c - z * n) < p.w / 2 && Math.abs(x * n + z * c) < p.len / 2) return `${s.id} içinde ev ${h.x},${h.z}`; } }
    for (const q of H) if (q !== h && q.y < h.top - 0.01 && h.y < q.top - 0.01 && Math.abs(q.x - h.x) < (q.w + h.w) / 2 - 0.01 && Math.abs(q.z - h.z) < (q.d + h.d) / 2 - 0.01) return `iç içe ${h.x},${h.z}`; return null; });
});
test('dükkânın önünde müşterinin duracağı yer var: vitrin merdiven duvarına bakmaz', () => {
  const S = planHouses().filter(h => h.shop); assert.ok(S.length >= 15, 'dükkân ' + S.length);
  collect(S, h => { const s = Math.sin(h.yaw), c = Math.cos(h.yaw), d = h.d / 2, w = h.w / 2, side = Math.abs(s) > 0.5, out = (side ? w : d) + 1.6; for (const t of [-0.3, 0, 0.3]) { const x = h.x + s * out + (side ? 0 : t * h.w), z = h.z + c * out + (side ? t * h.d : 0), y = ground.height(x, z, h.y + 1.2); if (Math.abs(y - h.y) > 0.6) return `${h.shop.sign} önü ${(y - h.y).toFixed(1)} m (${x.toFixed(1)}, ${z.toFixed(1)})`; } return null; });
});
test('dört iniş hattı tepeden limana engelsiz sürülür', () => {
  for (const l of LINES) {
    let y = ground.height(l.pts[0][0], l.pts[0][1], 52); assert.ok(y > 47);
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
      for (let k = 1; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, h = ground.height(x, z, y + 0.29); assert.ok(y - h < 0.34, `${l.id} hattında düşme ${(y - h).toFixed(2)} @${x.toFixed(1)},${z.toFixed(1)}`); y = h;
        ground.collide(x, z, 0.4, y + 0.3, y + 1.8, c); assert.ok(!c.hit, `${l.id} hattında engel @${x.toFixed(1)},${z.toFixed(1)} y${y.toFixed(1)} kind${c.solid?.kind}`);
      }
    }
    assert.ok(y < 3.2, l.id + ' limana inmedi ' + y);
  }
});
test('transferler gerçek çarpışmayla iner', () => {
  assert.ok(town.transfers.length >= 18); const limit = [0, 8, 9, 11.5, 12, 14];
  for (const d of [1, 2, 3, 4, 5]) assert.ok(town.transfers.some(t => t.difficulty === d), 'zorluk ' + d);
  collect(town.transfers, t => {
    for (const k of t.difficulty > 4 ? [1, 1.1, 1.18] : [1, 1.1, 1.2, 1.35]) { // en zor atlayışın hız payı dardır
      const v = t.minSpeed * k, flat = fly(ground, t, v), hop = fly(ground, t, v, 3.8), good = r => r.ok && r.vn <= limit[t.difficulty]; if (!good(flat) && !good(hop)) return `${t.id} v${v.toFixed(1)}: düz ${flat.reason} vn${flat.vn?.toFixed(1)} | hop ${hop.reason} vn${hop.vn?.toFixed(1)}`; }
    // İnişten sonra en az 8 m kaçış: ±60° yelpazede en az bir yön açık olmalı
    const r = [fly(ground, t, t.minSpeed * 1.1), fly(ground, t, t.minSpeed * 1.1, 3.8)].find(q => q.ok); let clear = false;
    for (let a = -60; a <= 60 && !clear; a += 10) { const w = t.from.yaw + a * Math.PI / 180; let y = r.y, ok = true, fell = 0; for (let s = 0.2; s <= 8 && ok; s += 0.2) { const x = r.x + Math.sin(w) * s, z = r.z + Math.cos(w) * s, h = ground.height(x, z, y + 0.29); if (y - h > 3.2 || h < 1) ok = false; if (y - h > 1) fell = s + 0.6; y = h; if (s < fell) continue; ground.collide(x, z, 0.4, y + 0.3, y + 1.6, c); if (c.hit) ok = false; } clear = ok; } // damdan inen, indiği duvarın dibinde sayılmaz
    return clear ? null : t.id + ': kaçış alanı yok';
  });
});
test('veri listeleri eksiksiz', () => {
  assert.ok(town.races.length >= 2); assert.equal(town.scoreZones.length, 4); assert.equal(town.deliveries.length, 8); assert.equal(town.simit.length, 24); assert.ok(town.walkPaths.length >= 12); assert.ok(town.zones.length >= 8); assert.ok(town.shuttleStops.length >= 3);
  for (const r of town.races) for (let i = 1; i < r.points.length; i++) { const a = r.points[i - 1], b = r.points[i], d = Math.hypot(a.x - b.x, a.z - b.z); assert.ok(d >= 11.5 && d <= 31.5, `${r.id} kapı ${i} aralık ${d.toFixed(1)}`); }
  for (const l of town.carPaths) l.points.forEach((p, i) => { near(ground.height(p.x, p.z, p.y + 0.5), p.y, 0.4, 'araç yolu ' + i); ground.collide(p.x, p.z, 0.9, p.y + 0.35, p.y + 2, c); assert.ok(!c.hit, `araç yolunda engel ${p.x.toFixed(1)},${p.z.toFixed(1)}`); });
  collect(town.deliveries.concat(Object.values(town.places), town.shuttleStops, [town.spawn]), p => { ground.collide(p.x, p.z, 0.5, p.y + 0.3, p.y + 1.8, c); return c.hit ? `${p.name || 'spawn'} dolu` : null; });
  collect(town.simit, (s, i) => (ground.inside(s.x, s.y, s.z) ? 'simit gömülü ' + i : null));
});
test('yayalar duvardan geçmez', () => {
  town.walkPaths.forEach((p, n) => { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], m = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2); for (let k = 0; k <= m; k++) { const t = k / m, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t; ground.collide(x, z, 0.2, y + 0.62, y + 1.6, c); assert.ok(!c.hit, `rota ${n} @${x.toFixed(1)},${z.toFixed(1)}`); } } });
});
test('kapana kısılma yok: her boş hücreden dükkâna yürünür', () => {
  const w = createWalker(ground, 0.4, 0.6), { W, D, hy, Z0 } = w, N = W * D, seen = new Uint8Array(N), s = w.idx(town.places.shop.x, town.places.shop.z), q = [s]; assert.ok(w.cell(s)); seen[s] = 1;
  // Ters akış: j'den i'ye geçilebiliyorsa j kurtulur (0.7 m çıkılır ya da zıplanır, istenildiği kadar inilir)
  while (q.length) { const i = q.pop(); for (const d of [1, -1, W, -W]) { const j = i + d; if (j < 0 || j >= N || seen[j] || !w.cell(j)) continue; if (hy[i] - hy[j] <= 0.72) { seen[j] = 1; q.push(j); } } }
  const lost = []; for (let i = 0; i < N; i++) { const z = Z0 + Math.floor(i / W); if (!seen[i] && z > -108 && z < 176 && w.cell(i)) lost.push(i); }
  // 1 m ızgaranın kaçırdığı tek hücrelik cepler hariç: 4 hücreden büyük kopuk ada olmamalı
  const left = new Set(lost), isles = []; while (left.size) { const a = left.values().next().value, st = [a], g = []; left.delete(a); while (st.length) { const i = st.pop(); g.push(i); for (const d of [1, -1, W, -W]) if (left.has(i + d)) { left.delete(i + d); st.push(i + d); } } if (g.length > 4) isles.push(`${g.length} hücre @${-124 + a % W},${Z0 + Math.floor(a / W)} y${hy[a].toFixed(1)} .. ${-124 + g.at(-1) % W},${Z0 + Math.floor(g.at(-1) / W)}`); }
  assert.deepEqual(isles, []);
});
void LEVEL; void ROAD;

/** Batch kutularının dolu kısımları (normal ×127). */
const bins = batch => [...batch.bins.values()].map(b => ({ mat: b.mat, p: b.p.all, n: b.n.all, i: b.i.all, w: b.w.all }));
/** Çizilen üst yüzeylerle çarpışma karşılaştırması: havada duran ya da görünmez zemin olmasın. */
test('çizim çarpışmayla örtüşür: bozuk üçgen, havada halka, görünmez basamak yok', () => {
  const { batch } = buildHeadless(), bad = []; let steps = 0;
  for (const b of bins(batch)) for (let i = 0; i < b.i.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map(k => b.i[i + k] * 3), P = b.p, N = b.n, x = (P[p] + P[q] + P[r]) / 3, y = (P[p + 1] + P[q + 1] + P[r + 1]) / 3, z = (P[p + 2] + P[q + 2] + P[r + 2]) / 3;
    if (Math.hypot(N[p], N[p + 1], N[p + 2]) < 64) bad.push(`normalsiz ${b.mat} ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`);
    const area = Math.abs((P[q] - P[p]) * (P[r + 2] - P[p + 2]) - (P[r] - P[p]) * (P[q + 2] - P[p + 2])) / 2; if (N[p + 1] < 126 || area < 0.15 || !['step', 'cobble'].includes(b.mat) || Math.max(P[p + 1], P[q + 1], P[r + 1]) - y > 0.01) continue;
    // basamağın üstüne kurulan tahta köprü (kit.perch) basamağı örter
    const pay = b.w[i / 3] < 0 ? 0.33 : 0.13; // yalnız 76 m'den sonra çizilen birleştirilmiş basamak (batch.band 'uzak') iki gerçek basamak kadar oynayabilir
    const g = ground.height(x, z, y + 0.3, o); if (o.mat === 'wood') continue; if (b.mat === 'step') steps++; if (y - g > pay || (b.mat === 'step' && g - y > pay)) bad.push(`${b.mat} ${x.toFixed(1)},${z.toFixed(1)} çizim ${y.toFixed(2)} zemin ${g.toFixed(2)}`);
  }
  assert.ok(steps > 1000, 'basamak üçgeni ' + steps); assert.deepEqual(bad.slice(0, 12), []);
});
test('kot farkı olan her kenarda taş yüz var: döşemenin eteği görünmez', () => {
  const { batch } = buildHeadless(), F = []; for (const b of bins(batch)) if (b.mat === 'stoneWall') for (let i = 0; i < b.i.length; i += 3) F.push([0, 1, 2].map(k => b.p.slice(b.i[i + k] * 3, b.i[i + k] * 3 + 3)));
  const box = F.map(t => [0, 1, 2].map(k => [Math.min(...t.map(v => v[k])) - 1e-3, Math.max(...t.map(v => v[k])) + 1e-3])), E = cliffs(0.04), low = E.filter(e => e.y - e.yLow < 0.7); assert.ok(low.length > 2, `alçak kenar ${low.length}`);
  assert.deepEqual(E.filter(e => { const p = [(e.x0 + e.x1) / 2, (e.y + e.yLow) / 2, (e.z0 + e.z1) / 2]; return !box.some(B => p.every((v, k) => v >= B[k][0] && v <= B[k][1])); }).map(e => `${e.x0},${e.z0} ${e.x1},${e.z1}`), []);
});
test('yol kaplamasını arazi delmez', () => {
  const { ground: g, batch } = buildHeadless(), bad = [];
  for (const b of bins(batch)) if (['asphalt', 'cobble'].includes(b.mat)) for (let i = 0; i < b.i.length; i += 3) {
    const v = [0, 1, 2].map(k => b.i[i + k] * 3), P = b.p, [ux, uy, uz] = [0, 1, 2].map(k => P[v[1] + k] - P[v[0] + k]), [wx, wy, wz] = [0, 1, 2].map(k => P[v[2] + k] - P[v[0] + k]), ny = uz * wx - ux * wz; if (ny < 0.9 * Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx)) continue; // yalnız gerçekten yukarı bakanlar
    for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]]) { const [x, y, z] = [0, 1, 2].map(k => P[v[0] + k] * w[0] + P[v[1] + k] * w[1] + P[v[2] + k] * w[2]), t = g.terrainY(x, z) - y; if (t > 0.05) bad.push(`${b.mat} ${x.toFixed(1)},${z.toFixed(1)} +${t.toFixed(2)}`); }
  }
  assert.deepEqual(bad, []);
});
test('teker çizilen asfaltın üstünde durur (Ground.cover)', () => {
  const { ground: g, batch } = buildHeadless(); let n = 0, ok = 0;
  for (const b of bins(batch)) if (b.mat === 'asphalt') for (let i = 0; i < b.i.length; i += 3) {
    const v = [0, 1, 2].map(k => b.i[i + k] * 3), [x, y, z] = [0, 1, 2].map(k => (b.p[v[0] + k] + b.p[v[1] + k] + b.p[v[2] + k]) / 3), h = g.height(x, z, y + 0.1); n++; if (Math.abs(h + g.cover(x, z, h) - y) < 0.003) ok++;
  }
  assert.ok(n > 400 && ok / n > 0.96, `${ok}/${n}`);
});
