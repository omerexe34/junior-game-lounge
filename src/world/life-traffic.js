import { rng, clamp, damp, dampAngle, sat, TAU } from '../core/math.js';
import { CARS, DOLMUS, dolmus, tekne, sandal, sampleTop } from './kit-vehicles.js';
import { hide, setRoot } from './life-rig.js';
/** Ağır ağır dolaşan araçlar (oyuncunun ve yayaların önünde durur) ve körfezde salınan tekneler. Uzaktakiler seyrek düşünür. */
const FLEET = [['sahin', '#c8302a'], ['kamyonet', '#1f5f8b'], ['hatch', '#e0a526'], ['dolmus', '#f4f1e8'], ['sahin', '#8fb4c4']];
const spec = k => (k === 'dolmus' ? { build: S => dolmus(S, true), W: DOLMUS.W, L: 6.4, top: DOLMUS.top } : CARS[k]);
/** Kitin boyanabilir yüzeyleri (aFx.y) burada köşe rengine işlenir. */
function paint(R, from, hex) { const n = parseInt(hex.slice(1), 16), lin = v => Math.pow(v / 255, 2.2), c = [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255)], B = R.buf; for (let i = from; i < B.p.length / 3; i++) if (B.f[i * 4 + 1] > 0.5) for (let j = 0; j < 3; j++) B.c[i * 3 + j] *= c[j]; }

export function buildVehicles(R, count) { return FLEET.slice(0, count).map(([k, c]) => { R.begin(); const b = R.alloc(1), from = R.buf.p.length / 3, S = spec(k); R.part(b, 0, S.build); paint(R, from, c); return { id: R.end(), base: b, W: S.W, L: S.L, ys: sampleTop(S.top, S.L, 24), kind: k }; }); }
export function buildBoats(R, count) {
  const HULL = ['#1773b8', '#c8502b', '#f0d02c', '#2f6350', '#c72a78'];
  return Array.from({ length: count }, (_, i) => {
    R.begin(); const b = R.alloc(1), from = R.buf.p.length / 3, small = i % 3 === 1; R.part(b, 0, small ? sandal : tekne);
    if (small) R.part(b, 0, S => { // kürek başında balıkçı
      S.at(0, 0.62, -0.2).brush('#e9e2d0').blob(0.17, 0.3, 0.13, { detail: 1, kb: 0.8, kt: 1 }); S.at(0, 1.03, -0.16).brush('#c98f66').blob(0.095, 0.12, 0.1, { detail: 1, kb: 0.85, kt: 1 }); S.at(0, 1.1, -0.16).brush('#e4c98b').lathe([[0.22, -0.01], [0.11, 0.01], [0.09, 0.09], [0, 0.1]], 12); S.at().brush('#33475b').tube([[0.09, 0.4, -0.1], [0.11, 0.42, 0.25], [0.1, 0.1, 0.4]], 0.065, 6).tube([[-0.09, 0.4, -0.1], [-0.11, 0.42, 0.25], [-0.1, 0.1, 0.4]], 0.065, 6);
      for (const s of [1, -1]) S.at().brush('#c98f66').tube([[s * 0.17, 0.82, -0.18], [s * 0.26, 0.6, 0.0], [s * 0.3, 0.62, 0.22]], 0.04, 5).brush('#c99a62').tube([[s * 0.24, 0.66, 0.2], [s * 0.75, 0.52, 0.12], [s * 1.75, -0.02, 0.02]], 0.02, 5).beam(s * 1.7, 0.0, 0.02, s * 2.1, -0.18, 0.0, 0.14, 0.02);
    });
    paint(R, from, HULL[i % HULL.length]); return { id: R.end(), base: b, small };
  });
}

export function createTraffic({ ground, paths, D, mesh, sound, discs, say, sight, disc0 = 0 }) {
  const r = rng(404), P0 = paths.map(p => { // kapalı yolu eşit 1.5 m aralıklarla örnekler
    const pts = p.points, n = pts.length, len = []; let L = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; len.push(L); L += p.closed === false && i === n - 1 ? 0 : Math.hypot(b.x - a.x, b.z - a.z); } const N = Math.floor(L / 1.5), X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), V = new Float32Array(N); let k = 0;
    for (let i = 0; i < N; i++) { const s = i / N * L; while (k < n - 1 && len[k + 1] <= s) k++; const a = pts[k], b = pts[(k + 1) % n], t = (s - len[k]) / Math.max(1e-3, (k < n - 1 ? len[k + 1] : L) - len[k]); X[i] = a.x + (b.x - a.x) * t; Z[i] = a.z + (b.z - a.z) * t; Y[i] = a.y + (b.y - a.y) * t; }
    for (let i = 0; i < N; i++) { const a = (i + N - 2) % N, b = (i + 2) % N, y0 = Math.atan2(X[i] - X[a], Z[i] - Z[a]), y1 = Math.atan2(X[b] - X[i], Z[b] - Z[i]), d = Math.abs(Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0))) / 3; V[i] = clamp(Math.sqrt(2.6 / Math.max(d, 1e-3)), 2, 7); } // viraj hızı
    for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[(i + 1) % N] ** 2 + 2 * 1.6 * 1.5)); // önceden yavaşla
    return { N, L, X, Y, Z, V };
  }).filter(p => p.N > 20);
  const cars = !P0.length ? [] : D.map((d, i) => ({ d, id: i, wait: 0, beat: 0, lod: 1, stop: 0, p: P0[i % P0.length], s: (i + 0.3) / D.length * P0[i % P0.length].L, v: 3, cruise: r.range(4.2, 5.8), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, honk: 0, blocked: false, t: r() * 9, c: 1, sn: 0, first: true })), q = { x: 0, y: 0, z: 0 };
  const at = (p, s) => { const f = ((s / p.L) % 1 + 1) % 1 * p.N, i = Math.floor(f) % p.N, j = (i + 1) % p.N, t = f - Math.floor(f); q.x = p.X[i] + (p.X[j] - p.X[i]) * t; q.y = p.Y[i] + (p.Y[j] - p.Y[i]) * t; q.z = p.Z[i] + (p.Z[j] - p.Z[i]) * t; return i; };
  /** Yol boyunca önünde (x,z) var mı? Tampona uzaklık ya da -1. */
  function ahead(c, x, y, z, reach, half) { for (let s = 0; s <= reach; s += 1.5) { at(c.p, c.s + c.d.L / 2 + s); if (Math.abs(q.x - x) < half && Math.abs(q.z - z) < half && Math.abs(q.y - y) < 2.4 && Math.hypot(q.x - x, q.z - z) < half) return s; } return -1; }
  for (const c of cars) at(c.p, c.s), c.y = q.y;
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
  /** Dingiller zemine oturur, gövde virajda ve frende hafifçe yatar. */
  function settle(c, dt) {
    const h = c.d.L * 0.3; at(c.p, c.s - h); const ax = q.x, az = q.z, ay = ground.height(ax, az, Math.max(q.y, c.y) + 0.8); at(c.p, c.s + h); const bx = q.x, bz = q.z, by = ground.height(bx, bz, Math.max(q.y, c.y) + 0.8);
    const yaw = Math.atan2(bx - ax, bz - az), pit = -Math.atan2(by - ay, 2 * h); if (c.first) { c.yaw = yaw; c.pitch = pit; c.y = (ay + by) / 2; c.first = false; } const old = c.yaw;
    c.x = (ax + bx) / 2; c.z = (az + bz) / 2; c.y = damp(c.y, (ay + by) / 2, 14, dt); c.yaw = dampAngle(c.yaw, yaw, 9, dt); c.pitch = damp(c.pitch, pit + (c.brake ? 0.018 : 0), 10, dt);
    const turn = Math.sin(c.yaw - old) / Math.max(dt, 1e-3); c.roll = damp(c.roll, clamp(turn * c.v * 0.012, -0.05, 0.05) + Math.sin(c.t * 7) * 0.0025 * sat(c.v), 6, dt); c.c = Math.cos(c.yaw); c.sn = Math.sin(c.yaw);
  }
  const T = {
    cars,
    update(frameDt, P, walkers, cam) {
      for (const c of cars) {
        c.wait += frameDt; if (c.wait < c.beat) continue; const dt = c.wait; c.wait = 0; c.t += dt; drive(c, dt, P, walkers); settle(c, dt);
        const far = Math.sqrt((cam.x - c.x) ** 2 + (cam.z - c.z) ** 2), lod = far < 170 && (far < 16 || sight.sees(c.x, c.y + 1, c.z, 4)) ? mesh.level(far, c.lod) : 0; c.beat = far < 55 ? 0 : far < 170 ? 0.03 : 0.1;
        if (lod !== c.lod) { mesh.show(c.d.id, lod); if (!lod) hide(mesh.boneData, c.d.base * 16, 1); c.lod = lod; } if (lod) { setRoot(mesh.boneData, c.d.base * 16, c.x, c.y + 0.003 * Math.sin(c.t * 31), c.z, c.yaw, c.pitch, c.roll, 1); mesh.touch(); }
        discs.put(disc0 + c.id, c, c.d.W * 0.62, c.d.L * 0.56, lod ? 1 : 0, far);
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
      }
    },
  };
}
