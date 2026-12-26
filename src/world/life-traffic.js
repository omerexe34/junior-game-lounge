import { rng, clamp, damp, dampAngle, sat, TAU } from '../core/math.js';
import { CARS, DOLMUS, HANG, hangAt, tekne, sandal, sampleTop } from './kit-vehicles.js';
import { Sculpt, toFxGeometry } from './kit-mesh.js';
import { parkBike } from './park-bikes.js';
import { axles, parkCar } from './park-cars.js';
import { parkPerson } from './park-people.js';
import { POSES } from './crowd-looks.js';
import { hide, setRoot, skeleton, solve } from './life-rig.js';
/** Ağır ağır dolaşan araçlar (oyuncunun ve yayaların önünde durur) ve körfezde salınan tekneler. Uzaktakiler seyrek düşünür. */
const FLEET = [['sahin', '#c8302a', 'SC 26 JF'], ['kamyonet', '#1f5f8b', 'SC 71 KA'], ['hatch', '#e0a526', 'SC 48 TA'], ['dolmus', '#f4f1e8', 'SC 2026'], ['sahin', '#8fb4c4', 'SC 09 FT']];
const spec = k => (k === 'dolmus' ? { W: DOLMUS.W, L: 6.4, top: DOLMUS.top, plate: [[2.7, 0.42]] } : CARS[k]);
/** Kitin boyanabilir yüzeyleri (aFx.y) burada köşe rengine işlenir. */
function paint(B, from, hex) { const n = parseInt(hex.slice(1), 16), lin = v => Math.pow(v / 255, 2.2), c = [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255)]; for (let i = from; i < B.p.length / 3; i++) if (B.f[i * 4 + 1] > 0.5) for (let j = 0; j < 3; j++) B.c[i * 3 + j] *= c[j]; }

/** Plaka ve hat yazısı: çizgi çizgi harfler (0..1 x 0..1.6), yalnız burada geçenler. Hat adı dağın adıdır, her dilde aynı kalır. Hareketli araca tabela dokusu bağlanmaz. */
const GLYPH = {
  0: '0,.3 0,1.3 .25,1.6 .75,1.6 1,1.3 1,.3 .75,0 .25,0 0,.3', 1: '.2,1.3 .55,1.6 .55,0', 2: '0,1.35 .25,1.6 .75,1.6 1,1.3 1,1 0,0 1,0', 3: '0,1.4 .3,1.6 .8,1.6 1,1.25 .7,.85 1,.4 .75,0 .25,0 0,.25', 4: '.8,0 .8,1.6 0,.45 1,.45', 5: '1,1.6 .1,1.6 .05,.95 .7,.98 1,.6 .9,.15 .6,0 0,.15', 6: '.9,1.5 .4,1.5 0,.9 0,.3 .3,0 .7,0 1,.3 .95,.75 .5,.95 0,.7', 7: '0,1.6 1,1.6 .4,0', 8: '.5,.85 .1,1.2 .3,1.6 .7,1.6 .9,1.2 .5,.85 0,.4 .25,0 .75,0 1,.4 .5,.85', 9: '.1,.1 .6,.1 1,.7 1,1.3 .7,1.6 .3,1.6 0,1.3 .05,.85 .5,.65 1,.9',
  A: '0,0 .5,1.6 1,0/.2,.55 .8,.55', C: '1,1.25 .75,1.6 .25,1.6 0,1.25 0,.35 .25,0 .75,0 1,.35', E: '.95,1.6 0,1.6 0,0 .95,0/0,.82 .8,.82', F: '0,0 0,1.6 .95,1.6/0,.85 .8,.85', J: '0,.3 .25,0 .6,0 .85,.3 .85,1.6', K: '0,1.6 0,0/.9,1.6 0,.65/.3,.9 1,0', R: '0,0 0,1.6 .7,1.6 .95,1.3 .95,1.05 .7,.8 0,.8/.5,.8 1,0', S: '.95,1.4 .7,1.6 .25,1.6 0,1.35 .1,1 .9,.65 1,.3 .75,0 .25,0 0,.25', T: '0,1.6 1,1.6/.5,1.6 .5,0',
};
/** Ortalanmış yazı; o anki çerçevede +z yüzü. q: harf eni (m), w: çizgi yarı kalınlığı. */
function script(S, text, cx, z, q, w) {
  const g = q * 1.42, wide = c => (c === ' ' ? 0.6 : 1), n = [...text].reduce((a, c) => a + wide(c), 0); let x = cx - (n * g - q * 0.42) / 2;
  for (const c of text) { if (c !== ' ') for (const line of GLYPH[c].split('/')) { const P = line.split(' ').map(v => v.split(',')).map(([a, b]) => [x + a * q, (b - 0.8) * q]); for (let k = 1; k < P.length; k++) { const [a, b] = P[k - 1], [d, e] = P[k], l = Math.hypot(d - a, e - b), u = (d - a) / l * w, v = (e - b) / l * w; S.quad([a - u + v, b - v - u, z], [d + u + v, e + v - u, z], [d + u - v, e + v + u, z], [a - u - v, b - v + u, z]); } } x += g * wide(c); }
}
function plate(S, text, z, y) {
  const W = 0.24, H = 0.055, pane = (c, x0, x1, d) => S.brush(c, { gloss: 0.6 }).quad([x0, -H, d], [x1, -H, d], [x1, H, d], [x0, H, d]); S.at(0, y, z, z > 0 ? 0 : Math.PI).brush('#14181c', { gloss: 0.3 }).box(-W - 0.006, W + 0.006, -H - 0.006, H + 0.006, -0.02, 0, 'k');
  pane('#f3f4f1', -W, W, 0.002); pane('#1b3f9c', -W, -W + 0.036, 0.003); S.brush('#15181b', { gloss: 0.3 }); script(S, text, 0.018, 0.004, Math.min(0.04, 0.4 / (text.length * 1.32 - 0.42)), 0.0058); S.at();
}
/** Minibüsün tavan tabelası: iki yüzünde hat adı (park hâlindekinde aynı yazı kit tabelasıdır). */
function route(S, text) { for (const s of [1, -1]) { S.at(0, 2.58, s > 0 ? 1.018 : 0.922, s > 0 ? 0 : Math.PI).brush('#1747a6', { gloss: 0.6 }).quad([-0.62, -0.13, 0], [0.62, -0.13, 0], [0.62, 0.13, 0], [-0.62, 0.13, 0]); S.brush('#ffffff', { gloss: 0.4 }); script(S, text, 0, 0.003, 0.072, 0.0095); } S.at(); }
/** Bir kademe: hazır gövde ve tekerlekler, minibüsün askısında bisikletler, yakında plakalar. Gövde son kemiktedir (yaylanır), tekerlekler 1..4. */
function kademe(k, lod, color, text) {
  const S = new Sculpt(), marks = []; parkCar(S, k, lod, marks); paint(S.buf, 0, color); marks.push([S.buf.p.length / 3, 0]);
  if (k === 'dolmus' && lod < 2) for (const h of HANG) { const from = S.buf.p.length / 3; parkBike(S.at(...hangAt(h)), h.id, lod + 1, h.color).at(); paint(S.buf, from, h.color); }
  if (k === 'dolmus' && lod < 2) route(S, 'CRESTA'); if (!lod) for (const [z, y] of spec(k).plate) plate(S, text, z, y);
  const g = toFxGeometry(S.buf), A = g.attributes, nv = A.position.count, bone = new Uint8Array(nv), f = A.aFx.array; for (let i = 0; i < marks.length; i++) bone.fill(marks[i][1] || BODY, marks[i][0], marks[i + 1] ? marks[i + 1][0] : nv);
  for (let v = 0; v < nv; v++) f[v * 4 + 1] = f[v * 4 + 3] = 0; return { nv, p: A.position.array, n: A.normal.array, c: A.color.array, f, bone, i: g.index.array };
}
const BODY = 5;
export function buildVehicles(R, count) {
  return FLEET.slice(0, count).map(([k, color, text]) => {
    const S = spec(k), { r, at } = axles(k), base = R.alloc(BODY + 1), id = R.ready(base, [0, 1, 2].map(lod => kademe(k, lod, color, text)), null);
    return { id, base, W: S.W, L: S.L, ys: sampleTop(S.top, S.L, 24), kind: k, r, at, axle: at[0][2] - at[2][2], bones: skeleton([[0, 0, 0, 0], ...at.map(p => [0, ...p]), [0, 0, r, 0]]) };
  });
}
/** Kayıkçı: arkası pruvaya dönük oturur, iki kürek. Kemikler: 1 gövde (belden), 2-3 sol ve sağ kürek (ıskarmozdan). */
const LOCK = [0.69, 0.5, -0.28], ROWER = POSES.findIndex(p => p[1] === 'otur3'), MATE = [4, 8].map(l => POSES.findIndex(p => p[0] === l && (p[1] === 'alkis' || p[1] === 'bel'))), SHIRT = ['#e6dfcf', '#c9785a', '#4a6f96'];
const kurek = s => S => S.at().brush('#c99a62').tube([[s * 0.07, 0.6, -0.62], [s * LOCK[0], LOCK[1], LOCK[2]], [s * 1.75, 0.02, 0.06]], 0.02, 5).beam(s * 1.7, 0.03, 0.05, s * 2.15, -0.16, 0.18, 0.14, 0.02);
export function buildBoats(R, count) {
  const HULL = ['#1773b8', '#c8502b', '#f0d02c', '#2f6350', '#c72a78'];
  return Array.from({ length: count }, (_, i) => {
    R.begin(); const small = i % 3 === 1, b = R.alloc(small ? 4 : 1), from = R.buf.p.length / 3; R.part(b, 0, small ? S => sandal(S, false, false) : tekne); paint(R.buf, from, HULL[i % HULL.length]);
    const kisi = R.buf.p.length / 3; if (small) R.part(b, (x, y) => [0, 1, clamp((y - 0.36) / 0.26, 0, 1)], S => parkPerson(S.at(0, -0.1, -0.2, Math.PI), ROWER)).part(b, 2, kurek(1)).part(b, 3, kurek(-1)); else R.part(b, 0, S => parkPerson(S.at(0.5, 0.38, -1.75, i ? 2.2 : 0.6), MATE[(i >> 1) % 2]));
    paint(R.buf, kisi, SHIRT[i % SHIRT.length]); return { id: R.end(), base: b, small, bones: small && skeleton([[0, 0, 0, 0], [0, 0, 0.36, -0.2], [0, ...LOCK], [0, -LOCK[0], LOCK[1], LOCK[2]]]) };
  });
}

export function createTraffic({ ground, paths, D, mesh, sound, discs, say, sight, disc0 = 0 }) {
  const spot = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0 }, r = rng(404), P0 = paths.map(p => { // kapalı yolu eşit 1.5 m aralıklarla örnekler
    const pts = p.points, n = pts.length, len = []; let L = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; len.push(L); L += p.closed === false && i === n - 1 ? 0 : Math.hypot(b.x - a.x, b.z - a.z); } const N = Math.floor(L / 1.5), X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), V = new Float32Array(N); let k = 0;
    for (let i = 0; i < N; i++) { const s = i / N * L; while (k < n - 1 && len[k + 1] <= s) k++; const a = pts[k], b = pts[(k + 1) % n], t = (s - len[k]) / Math.max(1e-3, (k < n - 1 ? len[k + 1] : L) - len[k]); X[i] = a.x + (b.x - a.x) * t; Z[i] = a.z + (b.z - a.z) * t; Y[i] = a.y + (b.y - a.y) * t; }
    for (let i = 0; i < N; i++) { const a = (i + N - 2) % N, b = (i + 2) % N, y0 = Math.atan2(X[i] - X[a], Z[i] - Z[a]), y1 = Math.atan2(X[b] - X[i], Z[b] - Z[i]), d = Math.abs(Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0))) / 3; V[i] = clamp(Math.sqrt(2.6 / Math.max(d, 1e-3)), 2, 7); } // viraj hızı
    for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[(i + 1) % N] ** 2 + 2 * 1.6 * 1.5)); // önceden yavaşla
    return { N, L, X, Y, Z, V };
  }).filter(p => p.N > 20);
  const cars = !P0.length ? [] : D.map((d, i) => ({ d, id: i, wait: 0, beat: 0, lod: 1, stop: 0, p: P0[i % P0.length], s: (i + 0.3) / D.length * P0[i % P0.length].L, v: 3, cruise: r.range(4.2, 5.8), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, up: 0, roll: 0, honk: 0, blocked: false, t: r() * 9, c: 1, sn: 0, first: true, spin: 0, steer: 0, dive: 0, ang: new Float64Array((BODY + 1) * 3) })), q = { x: 0, y: 0, z: 0 };
  const at = (p, s) => { const f = ((s / p.L) % 1 + 1) % 1 * p.N, i = Math.floor(f) % p.N, j = (i + 1) % p.N, t = f - Math.floor(f); q.x = p.X[i] + (p.X[j] - p.X[i]) * t; q.y = p.Y[i] + (p.Y[j] - p.Y[i]) * t; q.z = p.Z[i] + (p.Z[j] - p.Z[i]) * t; return i; };
  /** Yol boyunca önünde (x,z) var mı? Tampona uzaklık ya da -1. */
  function ahead(c, x, y, z, reach, half) { for (let s = 0; s <= reach; s += 1.5) { at(c.p, c.s + c.d.L / 2 + s); if (Math.abs(q.x - x) < half && Math.abs(q.z - z) < half && Math.abs(q.y - y) < 2.4 && Math.hypot(q.x - x, q.z - z) < half) return s; } return -1; }
  /** Önündekine göre hız: oyuncu, yola bırakılmış bisiklet, yaya, öndeki araç. */
  function drive(c, dt, P, walkers) {
    const i = at(c.p, c.s + c.d.L / 2), reach = 3.5 + c.v * c.v / 6, half = c.d.W / 2, B = P.mode === 'walk' && P.bikePos; let to = Math.min(c.cruise, c.p.V[i]), gap = -1, who = 0;
    if ((P.pos.x - c.x) ** 2 + (P.pos.z - c.z) ** 2 < 676 && (!P.airborne || P.height < 1.2)) { gap = ahead(c, P.pos.x, P.pos.y, P.pos.z, reach + 2, half + 0.95); who = gap >= 0 ? 1 : 0; }
    if (gap < 0 && B && (B.x - c.x) ** 2 + (B.z - c.z) ** 2 < 676) { gap = ahead(c, B.x, B.y, B.z, reach + 2, half + 0.95); if (gap >= 0) who = 1; }
    for (const w of walkers) if (gap < 0 && !w.gone && Math.abs(w.x - c.x) < 14 && Math.abs(w.z - c.z) < 14) { gap = ahead(c, w.x, w.y, w.z, reach, half + 0.6); if (gap >= 0) { who = 2; w.honked = 1.2; } }
    for (const o of cars) if (o !== c && o.p === c.p) { const g = ((o.s - c.s) % c.p.L + c.p.L) % c.p.L - (o.d.L + c.d.L) / 2; if (g < 22) to = Math.min(to, Math.max(0, (g - 3) * 0.6)); }
    if (gap >= 0) to = Math.min(to, Math.max(0, (gap - 1.8) * 0.9)); c.v += clamp(to - c.v, -(gap >= 0 ? 7.5 : 4) * dt, 1.5 * dt); if (c.v < 0.02) c.v = 0; c.s = (c.s + c.v * dt) % c.p.L; c.blocked = who > 0; c.brake = to < c.v - 0.3;
    if (who !== 1 || c.v >= 0.4) { c.stop = 0; c.honk = Math.max(0, c.honk - dt); return; }
    c.stop += dt; c.honk -= dt; if (c.stop > 2.2 && c.honk < 0) { c.honk = 7 + r() * 5; sound('korna', c.x, c.y + 1, c.z, 1); say(c); }
  }
  /** Aracın tabanına göre u yanda, v önde zeminin yüksekliği. Çeyrek metreden yükseği yol değildir: üstünden geçen parkur toprağı sayılmaz. */
  const bump = (c, u, v) => { const y = c.y + Math.tan(c.bank) * u - Math.tan(c.pitch) * v; return ground.height(c.x + u * c.c + v * c.sn, c.z - u * c.sn + v * c.c, y + 0.25) - y; };
  /** Taban ilerlediği kadar kendi eğiminde kayar, sonra dört tekerin altındaki zemine oturur (pitch: boyuna, bank: enine eğim). up: altında kalan en yüksek tümsek, leke onun üstüne serilir. Gövde virajda ve frende hafifçe yatar. */
  function settle(c, dt) {
    const v = c.d.L * 0.3, u = c.d.W * 0.42; at(c.p, c.s - v); const ax = q.x, az = q.z, ay = q.y; at(c.p, c.s + v); const yaw = Math.atan2(q.x - ax, q.z - az); if (c.first) { c.first = false; c.yaw = yaw; c.y = (ay + q.y) / 2; c.pitch = -Math.atan2(q.y - ay, 2 * v); }
    const old = c.yaw; c.x = (ax + q.x) / 2; c.z = (az + q.z) / 2; c.y -= Math.tan(c.pitch) * c.v * dt; c.yaw = dampAngle(old, yaw, 9, dt); c.c = Math.cos(c.yaw); c.sn = Math.sin(c.yaw);
    const a = bump(c, u, v), b = bump(c, -u, v), d = bump(c, u, -v), e = bump(c, -u, -v), k = 1 - Math.exp(-12 * dt); c.up = clamp(Math.max(bump(c, 0, 0), a, b, d, e), 0, 0.1);
    c.y += (a + b + d + e) / 4 * k; c.pitch -= (a + b - d - e) / (4 * v) * k; c.bank += (a - b + d - e) / (4 * u) * k; c.dive = damp(c.dive, c.brake ? 0.02 : 0, 7, dt);
    const turn = Math.sin(c.yaw - old) / Math.max(dt, 1e-3); c.roll = damp(c.roll, clamp(turn * c.v * 0.012, -0.05, 0.05) + Math.sin(c.t * 7) * 0.0025 * sat(c.v), 6, dt);
    c.spin = (c.spin + c.v * dt / c.d.r) % TAU; if (c.v > 0.3) c.steer = damp(c.steer, clamp(Math.atan2(c.d.axle * turn, c.v), -0.55, 0.55), 6, dt); // duran aracın direksiyonu olduğu gibi kalır
  }
  /** Kemikler: 0 şasi, 1..4 tekerlekler (dönüş ve direksiyon), 5 gövde (motor titremesi, fren dalması, viraj yatması). */
  function pose(c) {
    const a = c.ang, B = BODY * 3; for (let k = 3; k < B; k += 3) { a[k] = c.spin; a[k + 1] = k < 9 ? c.steer : 0; } a[B] = c.dive; a[B + 2] = c.roll;
    setRoot(mesh.boneData, c.d.base * 16, c.x, c.y, c.z, c.yaw, c.pitch, c.bank, 1); solve(mesh.boneData, c.d.base, c.d.bones, a); mesh.boneData[(c.d.base + BODY) * 16 + 13] += 0.003 * Math.sin(c.t * 31); mesh.touch();
  }
  const T = {
    cars,
    update(frameDt, P, walkers, cam) {
      for (const c of cars) {
        c.wait += frameDt; if (c.wait < c.beat) continue; const dt = c.wait; c.wait = 0; c.t += dt; drive(c, dt, P, walkers); settle(c, dt);
        const far = Math.sqrt((cam.x - c.x) ** 2 + (cam.z - c.z) ** 2), lod = far < 170 && (far < 16 || sight.sees(c.x, c.y + 1, c.z, 4)) ? mesh.level(far, c.lod) : 0; c.beat = far < 55 ? 0 : far < 170 ? 0.03 : 0.1;
        if (lod !== c.lod) { mesh.show(c.d.id, lod); if (!lod) hide(mesh.boneData, c.d.base * 16, BODY + 1); c.lod = lod; } if (lod) pose(c);
        discs.put(disc0 + c.id, c, c.d.W * 0.6, c.d.L * 0.55, lod ? 1 : 0, far, 3);
        for (let i = 0; i < 4; i++) { const a = c.d.at[i][0], b = c.d.at[i][2]; spot.x = c.x + a * c.c + b * c.sn; spot.z = c.z - a * c.sn + b * c.c; spot.y = c.y + Math.tan(c.bank) * a - Math.tan(c.pitch) * b; spot.yaw = c.yaw; spot.pitch = c.pitch; spot.bank = c.bank; discs.put(disc0 + cars.length + c.id * 4 + i, spot, 0.2, 0.44, lod ? 1 : 0, far, 1.5); } // her tekerin yere bastığı koyu iz: güneş alan yanda araç bunsuz havada durur
      }
    },
    /** Ground.collide ile aynı imza; yalnız araçlar. */
    collide(x, z, rad, yLo, yHi, out) {
      out.hit = false; out.depth = 0; out.solid = null; out.nx = out.nz = 0;
      for (const c of cars) {
        const hw = c.d.W / 2, hd = c.d.L / 2, dx = x - c.x, dz = z - c.z, R = hd + rad + 0.5; if (dx > R || dx < -R || dz > R || dz < -R) continue;
        const lx = dx * c.c - dz * c.sn, lz = dx * c.sn + dz * c.c, qx = clamp(lx, -hw, hw), qz = clamp(lz, -hd, hd), base = c.y - Math.sin(c.pitch) * qz, ys = c.d.ys, f = (qz + hd) / (2 * hd) * (ys.length - 1), i = Math.min(ys.length - 2, f | 0), top = base + ys[i] + (ys[i + 1] - ys[i]) * (f - i); if (top <= yLo || base >= yHi) continue;
        let ex = lx - qx, ez = lz - qz, depth; const l = Math.hypot(ex, ez); if (l > 1e-5) { if (l >= rad) continue; depth = rad - l; ex /= l; ez /= l; } else { const a = hw - Math.abs(lx), b = hd - Math.abs(lz); if (a < b) { ex = lx < 0 ? -1 : 1; ez = 0; depth = a + rad; } else { ex = 0; ez = lz < 0 ? -1 : 1; depth = b + rad; } depth = Math.min(depth, 0.3); } // üstüne düşeni ışınlamadan kenara kaydırır
        const nx = ex * c.c + ez * c.sn, nz = -ex * c.sn + ez * c.c; x += nx * depth; z += nz * depth; out.hit = true; if (depth > out.depth) { out.depth = depth; out.nx = nx; out.nz = nz; out.solid = c; }
      }
      out.x = x; out.z = z; return out;
    },
  };
  return T;
}

const OAR = new Float32Array(12);
export function createBoats({ D, mesh, sight }) {
  const r = rng(55), B = D.map((d, i) => ({
    d, id: i, a: r() * TAU, w: (d.small ? 0.004 : 0.011) * (i % 2 ? 1 : -1), cx: -150 + i / Math.max(1, D.length - 1) * 300 + r.range(-20, 20), cz: 232 + (i % 3) * 20, rx: d.small ? 5 : r.range(26, 50), rz: d.small ? 3 : r.range(8, 14), t: r() * 40, x: 0, z: 0, yaw: 0, lod: 1, wait: i * 0.012,
  }));
  return {
    boats: B,
    /** Dalga sallantısı ağırdır: saniyede 20 kez yeter. */
    update(frameDt, cam) {
      for (const b of B) {
        b.wait += frameDt; if (b.wait < 0.045) continue; const dt = b.wait; b.wait = 0; b.t += dt; b.a += b.w * dt; const s = Math.sign(b.w); b.x = b.cx + Math.sin(b.a) * b.rx; b.z = b.cz + Math.cos(b.a) * b.rz; b.yaw = Math.atan2(Math.cos(b.a) * b.rx * s, -Math.sin(b.a) * b.rz * s);
        const lod = sight.sees(b.x, 1, b.z, 6) ? mesh.level(Math.sqrt((cam.x - b.x) ** 2 + (cam.z - b.z) ** 2) * 0.8, b.lod) : 0; if (lod !== b.lod) { mesh.show(b.d.id, lod); b.lod = lod; } if (!lod) continue; mesh.touch();
        setRoot(mesh.boneData, b.d.base * 16, b.x, 0.04 + Math.sin(b.t * 0.9) * 0.07 + Math.sin(b.t * 1.43) * 0.04, b.z, b.yaw, Math.sin(b.t * 0.8 + 1) * 0.028, Math.sin(b.t * 1.05) * 0.055 + Math.sin(b.t * 0.47) * 0.03, 1);
        if (b.d.small) { const p = b.t * TAU / 2.6, q = Math.sin(p) * 0.36, up = Math.max(0, -Math.cos(p)) * 0.16; OAR[3] = Math.sin(p) * 0.2; OAR[7] = q; OAR[8] = up; OAR[10] = -q; OAR[11] = -up; solve(mesh.boneData, b.d.base, b.d.bones, OAR); } // çekerken gövde pruvaya yatar, kürekler suda; dönerken sudan çıkar
      }
    },
  };
}
