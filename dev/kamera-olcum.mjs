/**
 * Takip kamerası ölçümü (tarayıcısız): sürücü ne kadar görünüyor, burnunun dibindeki duvar ya da tente ekranı ne kadar kaplıyor, kamera ne kadar sıçrıyor?
 * node --import ./tools/node-assets.mjs dev/kamera-olcum.mjs [sokak|gezi|yaris|merdiven|hepsi] [--n 4] [--kam ./src/game/camera.js] [--ayrinti]
 * görünen: kameradan sürücünün dokuz noktasına çekilen doğruların engelsiz payı. örtülü: payı üçte birin altına düşen süre. yakın örtü: ekrandaki 15 doğrunun beşten çoğu 1,2 m içinde bir yüzeye çarpıyor.
 * kesik: bakış bir karede bir buçuk dereceden çok eğildi ya da kamera sürücüye göre 20 cm'den çok yükseldi, alçaldı (oyuncu bunu takılma sanır). merdiven: 45 merdivenin hepsi, ortanın iki yanından girilerek.
 * sıçrama: uzaklık bir karede yarım metreden çok değişti. sarsıntı: uzaklığın değişme hızı bir karede 7 m/sn'den çok değişti.
 */
import * as THREE from 'three'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { makeWorld } from '../tests/feel-world.mjs'; import { casual, createGame, DT, wrap } from '../tests/feel-bots.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, what = A[0] && !A[0].startsWith('--') ? A[0] : 'hepsi', N = +opt('n', 4), more = A.includes('--ayrinti');
const { createCamera } = await import(pathToFileURL(resolve(opt('kam', './src/game/camera.js')))), W = makeWorld(), { ground, world } = W;
const CELL = 6, T = 10, key = (i, j) => (i + 4096) * 8192 + (j + 4096);

/** a'dan b'ye ilk engele kadar pay (1: açık). Katılar sık örneklenir, ince yüzeyler (şemsiye, çatı, tente) üçgen üçgen sınanır. */
function open(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz), n = Math.ceil(L / 0.06); let best = 1; const seen = new Set();
  for (let i = 1; i < n; i++) { const t = i / n, x = ax + dx * t, z = az + dz * t; if (ground.inside(x, ay + dy * t, z)) { best = t; break; } seen.add(key(Math.floor(x / CELL), Math.floor(z / CELL))); }
  const q = ground.tris; for (const c of seen) for (const id of ground.triGrid.get(c) || []) {
    const o = id * T, e1x = q[o + 3], e1y = q[o + 4], e1z = q[o + 5], e2x = q[o + 6], e2y = q[o + 7], e2z = q[o + 8], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
    const sx = ax - q[o], sy = ay - q[o + 1], sz = az - q[o + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x, v = (dx * rx + dy * ry + dz * rz) / det; if (v < 0 || u + v > 1) continue;
    const t = (e2x * rx + e2y * ry + e2z * rz) / det; if (t > 0.001 && t < best) best = t;
  }
  return best;
}
/** Sürücünün noktaları: [öne, sağa, yukarı] */
const BODY = [[0.1, 0, 1.62], [0, 0.22, 1.3], [0, -0.22, 1.3], [-0.1, 0, 1.05], [0.1, 0.16, 0.7], [0.1, -0.16, 0.7], [0.62, 0, 0.4], [-0.55, 0, 0.4], [0.35, 0, 0.95]];
const v = new THREE.Vector3(), SCREEN = []; for (const y of [-0.7, 0, 0.7]) for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) SCREEN.push([x, y]);

export function meter(P) {
  const camera = new THREE.PerspectiveCamera(56, 844 / 390, 0.1, 100), C = createCamera({ camera, ground, input: { lookX: 0, lookY: 0 } }), M = { n: 0, vis: 0, bad: 0, half: 0, near: 0, jump: 0, jerk: 0, cut: 0, big: 0, dist: 0, work: 0, times: 0, cpu: 0, where: [], cuts: [], walls: [] }; let last = null, pit = null, high = 0, was0 = 0, k = 0, was = false, wasNear = false;
  C.snap(P);
  return { M, C, snap() { C.snap(P); last = pit = null; was0 = 0; }, frame(id, t) {
    const t0 = performance.now(); C.update(DT, P); M.cpu += performance.now() - t0; const c = camera.position, d = Math.hypot(c.x - P.pos.x, c.y - P.pos.y - 1, c.z - P.pos.z), p = Math.asin(camera.getWorldDirection(v).y) * 57.3, h = c.y - P.pos.y;
    if (pit !== null && (Math.abs(p - pit) > DT * 90 || Math.abs(h - high) > DT * 12)) M.cut++; pit = P.mode === 'ride' ? p : null; high = h;
    if (last !== null) { const j = d - last; if (Math.abs(j) > 0.5) { M.jump++; M.cuts.push([id, +t.toFixed(1), +last.toFixed(1) + '→' + d.toFixed(1), Math.round(P.pos.x), Math.round(P.pos.y), Math.round(P.pos.z), P.airborne ? 'havada' : '', P.mode, 'hız ' + P.speed.toFixed(1), 'kalkış ' + C.lift.toFixed(2)]); } if (Math.abs(j - was0) > 0.12) M.jerk++; was0 = j; M.big = Math.max(M.big, Math.abs(j)); M.work += Math.abs(j); } last = d; if (k++ % 4 || P.mode !== 'ride') return; // görünürlük saniyede 15 kez
    camera.updateMatrixWorld(); const s = Math.sin(P.yaw), q = Math.cos(P.yaw); let see = 0; for (const [f, r, u] of BODY) if (open(c.x, c.y, c.z, P.pos.x + s * f + q * r, P.pos.y + u, P.pos.z + q * f - s * r) > 0.995) see++;
    see /= BODY.length; M.n++; M.vis += see; M.dist += d; if (see < 0.34) { M.bad++; if (!was) { M.times++; M.where.push([id, +t.toFixed(1), +see.toFixed(2), Math.round(P.pos.x), Math.round(P.pos.y), Math.round(P.pos.z), +d.toFixed(1)]); } } was = see < 0.34; if (see < 0.67) M.half++;
    let cover = 0; for (const [x, y] of SCREEN) { v.set(x, y, 0.5).unproject(camera).sub(c).normalize().multiplyScalar(1.2); if (open(c.x, c.y, c.z, c.x + v.x, c.y + v.y, c.z + v.z) < 1) cover++; } if (cover > 5) { M.near++; if (!wasNear) M.walls.push([id, +t.toFixed(1), cover + '/15', Math.round(P.pos.x), Math.round(P.pos.y), Math.round(P.pos.z), 'uzaklık ' + d.toFixed(1), 'hız ' + P.speed.toFixed(1), 'kalkış ' + C.lift.toFixed(2), P.airborne ? 'havada' : '']); } wasNear = cover > 5;
  } };
}
function report(name, M) {
  const s = M.n * 4 * DT, pc = x => (100 * x / M.n).toFixed(2) + '%';
  console.log(`${name.padEnd(7)} ${(s / 60).toFixed(0).padStart(3)} dk | görünen ${(100 * M.vis / M.n).toFixed(1)}% | örtülü ${pc(M.bad)} (${(M.times / s * 60).toFixed(2)}/dk) | yarım ${pc(M.half)} | yakın örtü ${pc(M.near)} | kesik ${(M.cut / s * 60).toFixed(1)}/dk | sıçrama ${(M.jump / s * 60).toFixed(1)}/dk, sarsıntı ${(M.jerk / s * 60).toFixed(1)}/dk, en büyük ${M.big.toFixed(1)} m | gidip gelme ${(M.work / s).toFixed(2)} m/sn | uzaklık ${(M.dist / M.n).toFixed(2)} m | ${(M.cpu / (M.n * 4) * 1000).toFixed(1)} µs`);
  if (more) { for (const w of M.where) console.log('    örtülü', w.join(' ')); for (const w of M.cuts) console.log('    sıçrama', w.join(' ')); for (const w of M.walls) console.log('    yakın', w.join(' ')); }
}
const add = (a, b) => { for (const k in a) if (k === 'big') a[k] = Math.max(a[k], b[k]); else if (Array.isArray(a[k])) a[k].push(...b[k]); else a[k] += b[k]; return a; };

const RUNS = {
  /** Bütün yaya yolları iki yönde, 23 km/sa: dar sokaklar, köşeler, meydanlar. Yolun sonunda süre bitene kadar dar daireler çizer. */
  sokak() {
    let S = null; world.walkPaths.forEach((path, i) => { for (const dir of [1, -1]) {
      const p = dir > 0 ? path : [...path].reverse(), g = createGame(W, { level: 'kolay', auto: false }), P = g.P; if (p.length < 3) continue; g.ph.place(p[0].x, p[0].y + 0.05, p[0].z, Math.atan2(p[1].x - p[0].x, p[1].z - p[0].z), 3); const m = meter(P); let q = 1, L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z);
      for (let t = 0; t < Math.min(60, L / 6.5 * 1.3); t += DT) { while (q < p.length - 1 && Math.hypot(p[q].x - P.pos.x, p[q].z - P.pos.z) < 3.2) q++; const e = wrap(Math.atan2(p[q].x - P.pos.x, p[q].z - P.pos.z) - P.yaw); g.frame({ steer: Math.max(-1, Math.min(1, e * 2)), pedal: P.speed < 6.5, brake: P.speed > 8 ? 0.6 : 0 }); m.frame(`y${i}${dir > 0 ? 'i' : 'g'}`, t); }
      S = S ? add(S, m.M) : m.M;
    } }); return S;
  },
  /** Acemi, kolay düzey, okları izleyerek serbest gezi: on dakika. */
  gezi() {
    let S = null; for (let seed = 1; seed <= N; seed++) { const g = createGame(W, { level: 'kolay', guide: true }), P = g.P, sp = world.spawn; g.ph.place(sp.x, sp.y, sp.z, sp.yaw); const drive = casual(g, { seed: seed * 7 }), m = meter(P); g.bus.on('respawn', () => m.snap()); while (!g.guide.net.ready) g.guide.net.build(9999); for (; g.t < 600;) { g.frame(drive()); m.frame('g' + seed, g.t); } S = S ? add(S, m.M) : m.M; } return S;
  },
  /** Bütün merdivenler: girişin sağından ve solundan, hafif çapraz. */
  merdiven() {
    let S = null; const o = {}, lines = createGame(W).assist.lines.lines.filter(l => l.kind === 'stairs');
    for (const l of lines) for (const side of [-1.6, -0.8, 0.8, 1.6]) { const g = createGame(W, { level: 'kolay' }), P = g.P; l.at(-4, o); g.ph.place(o.x + o.tz * side, l.y(-4) + 0.1, o.z - o.tx * side, Math.atan2(o.tx, o.tz) + 0.12 * Math.sign(side), 7); const m = meter(P); for (let t = 0, off = 0; t < 9 && off < 0.5; t += DT) { g.frame({}); m.frame(l.id + side, t); if (!P.stair.on && P.stair.n) off += DT; } S = S ? add(S, m.M) : m.M; }
    return S;
  },
  /** Bütün yarışlar, acemi, kolay düzey. */
  yaris() {
    let S = null; for (const r of world.races) for (let seed = 1; seed <= Math.max(1, N >> 1); seed++) { const g = createGame(W, { level: 'kolay', guide: true }), P = g.P, a = g.missions.startPoint(r.id); if (!a) continue; g.ph.place(a.x, a.y, a.z, a.yaw); const drive = casual(g, { seed: seed * 11, roam: 0, buy: false }), m = meter(P); g.bus.on('respawn', () => m.snap()); while (!g.guide.net.ready) g.guide.net.build(9999); g.missions.start(r.id); for (let t = 0; t < 150 && (g.missions.active || t < 1); t += DT) { g.frame(drive()); m.frame(r.id + seed, t); } S = S ? add(S, m.M) : m.M; } return S;
  },
};
if (process.argv[1]?.endsWith('kamera-olcum.mjs')) for (const k in RUNS) if (what === k || what === 'hepsi') report(k, RUNS[k]());
