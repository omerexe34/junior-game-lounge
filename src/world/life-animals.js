import { rng, clamp, damp, dampAngle, sat, wrap, TAU } from '../core/math.js';
import { hide, setRoot, skeleton, solve } from './life-rig.js';
/** Kediler ve martılar. Aynı iskelet dokusunu insanlarla paylaşır. Uzaktaki hayvan saniyede 12-20 kez düşünür, yakındaki her karede. */
// ---------------------------------------------------------------- kedi
const CAT_BONES = 9, REAR = 0, FRONT = 1, CHEAD = 2, T1 = 3, T2 = 4, LEG = 5;
const COATS = [['#b0672c', '#8a4a1c', '#f0d9b8', '#d98a45'], ['#8a8478', '#4c4840', '#d9d2c2', '#a39c8e'], ['#23211f', '#23211f', '#f1ece1', '#2d2a27'], ['#efe9dc', '#d98a3c', '#fbf7ee', '#2b2723'], ['#5b5f66', '#474b52', '#c9ccd0', '#6b7078'], ['#e9dfca', '#cdbb98', '#fbf7ee', '#efe6d4']]; // [ana, çizgi, karın, baş]
export function buildCat(R, seed) {
  R.begin(); const r = rng(seed * 131 + 5), [coat, stripe, belly, top] = COATS[seed % COATS.length], b = R.alloc(CAT_BONES);
  const ring = (z, y, rx, ry, c) => ({ z, c, p: Array.from({ length: 9 }, (_, k) => { const a = -k / 9 * TAU; return [Math.sin(a) * rx, y + Math.cos(a) * ry, z]; }) }), body = [ring(-0.2, 0.2, 0.03, 0.035, coat), ring(-0.175, 0.2, 0.062, 0.068, coat), ring(-0.1, 0.198, 0.075, 0.078, stripe), ring(-0.03, 0.196, 0.07, 0.074, coat), ring(0.04, 0.2, 0.066, 0.072, stripe), ring(0.11, 0.208, 0.062, 0.074, coat), ring(0.16, 0.218, 0.045, 0.058, belly)];
  R.part(b, (x, y, z) => (z < -0.05 ? REAR : z > 0.05 ? FRONT : [REAR, FRONT, (z + 0.05) / 0.1]), S => S.at().loft(body.map(q => q.p), { crease: 1.3, col: (i, f) => { const k = clamp(Math.floor(i / 9), 0, body.length - 2), y = (f[0][1] + f[2 % f.length][1]) / 2; S.brush(y < 0.165 ? belly : body[k].c, { gloss: 0.1 }); } }));
  R.part(b, CHEAD, S => { S.at(0, 0.292, 0.205).brush(top).blob(0.056, 0.05, 0.054, { detail: 1, kb: 0.85, kt: 1.05 }); S.at(0, 0.277, 0.246).brush(belly).blob(0.027, 0.02, 0.022, { detail: 0, kb: 0.95, kt: 1 }); S.at(0, 0.286, 0.266).brush('#c9807a').blob(0.007, 0.005, 0.005, { detail: 0, kb: 1, kt: 1 }); for (const s of [1, -1]) { S.at(s * 0.023, 0.3, 0.249, s * 0.35).brush(seed % 2 ? '#b8c04a' : '#d9a52c', { gloss: 0.9 }).blob(0.0095, 0.0095, 0.006, { detail: 0, kb: 1, kt: 1 }); S.at(s * 0.0235, 0.3, 0.2545, s * 0.35).brush('#111').blob(0.0035, 0.008, 0.003, { detail: 0, kb: 1, kt: 1 }); const a = [s * 0.05, 0.322, 0.2], c = [s * 0.012, 0.338, 0.205], t = [s * 0.043, 0.378, 0.196], k = [s * 0.034, 0.32, 0.178]; S.at().brush(stripe); s > 0 ? S.tri3(a, t, c).tri3(k, t, a).tri3(c, t, k) : S.tri3(c, t, a).tri3(a, t, k).tri3(k, t, c); } });
  R.part(b, (x, y, z) => (z > -0.32 ? T1 : [T1, T2, clamp((-0.32 - z) / 0.05, 0, 1)]), S => S.at().brush(stripe).tube([[0, 0.215, -0.18], [0, 0.225, -0.25], [0, 0.23, -0.34], [0, 0.235, -0.43], [0, 0.24, -0.49]], [0.02, 0.0175, 0.017, 0.016, 0.009], 6));
  for (let i = 0; i < 4; i++) { const s = i % 2 ? -1 : 1, z = i < 2 ? 0.115 : -0.145; R.part(b, LEG + i, S => { S.at().brush(coat).tube([[s * 0.04, 0.2, z - (i < 2 ? 0 : 0.01)], [s * 0.043, 0.11, z - (i < 2 ? 0.006 : 0.028)], [s * 0.043, 0.022, z]], [0.028, 0.0185, 0.0145], 6); S.at(s * 0.043, 0.015, z + 0.012).brush(belly).blob(0.018, 0.015, 0.026, { detail: 0, kb: 0.9, kt: 1 }); }); }
  return { id: R.end(), base: b, bones: CAT, scale: r.range(0.98, 1.2) };
}
const LEG_X = 0.04, FRONT_Z = 0.115, REAR_Z = -0.145;
const CAT = skeleton([[0, 0, 0, 0], [REAR, 0, 0.2, 0], [FRONT, 0, 0.25, 0.16], [REAR, 0, 0.215, -0.18], [T1, 0, 0.23, -0.34],
  ...Array.from({ length: 4 }, (_, i) => [i < 2 ? FRONT : REAR, i % 2 ? -LEG_X : LEG_X, 0.2, i < 2 ? FRONT_Z : REAR_Z])]);
const ANG = new Float32Array(CAT_BONES * 3), turn = (k, x, y, z) => { const j = k * 3; ANG[j] = x; ANG[j + 1] = y; ANG[j + 2] = z; };
/** C: { x,y,z,yaw, sleep, sit, run 0..1, phase, look, t } */
export function poseCat(out, D, C) {
  const sl = C.sleep, si = C.sit, w = C.walk, g = C.run, t = C.t, s = Math.sin(C.phase), c = Math.cos(C.phase), breath = Math.sin(t * 1.6 + D.base) * 0.02;
  setRoot(out, D.base * 16, C.x, C.y - (0.122 * sl + 0.02 * si) * D.scale + Math.abs(s) * 0.05 * g + (sl ? breath * 0.03 : 0), C.z, C.yaw, -0.5 * si + g * s * 0.16, 0, D.scale);
  turn(FRONT, si * 0.1 - g * s * 0.42 + breath * 0.3, sl * 0.7, 0); turn(CHEAD, sl * 0.5 + si * 0.45 - g * 0.1, sl * 0.8 + C.look * (1 - sl), sl * 0.2);
  turn(T1, (0.55 + 0.2 * Math.sin(t * 1.1)) * (1 - sl) * (1 - si) + si * 0.42 + sl * -0.12 + g * 0.2, -sl * 1.75 - si * 0.8 + Math.sin(t * 0.9 + D.base) * 0.35 * (1 - sl), 0);
  turn(T2, 0.55 * (1 - sl) * (1 - si) * (1 - g), -sl * 1.05 - si * 0.9 + Math.sin(t * 1.4 + 1) * 0.5 * (1 - sl), 0);
  for (let i = 0; i < 4; i++) {
    const fr = i < 2, trot = (i === 0 || i === 3 ? s : -s) * 0.5 * w * (1 - g), gal = (fr ? s : -s) * 1.05 * g + (i % 2 ? -0.12 : 0.12) * g * c;
    turn(LEG + i, trot + gal + si * (fr ? 0.4 : -0.95) + sl * (fr ? 1.42 : -1.45), 0, 0);
  }
  solve(out, D.base, D.bones, ANG);
}

/** Kedilerin yerleri ve davranışı: uyur, oturur; bisiklet yaklaşınca fırlar, uzakta yeniden kurulur. */
export function createCats({ ground, spots, D, mesh, sound, discs, sight, disc0 = 0 }) {
  const r = rng(77), col = {}, cats = D.map((d, i) => {
    const p = spots[i % spots.length], up = i % 3 === 2;
    return { d, id: i, x: p.x, y: p.y, z: p.z, hx: p.x, hy: p.y, hz: p.z, yaw: r() * TAU, sleep: up ? 0 : 1, sit: up ? 1 : 0, mode: up ? 'sit' : 'sleep', walk: 0, run: 0, phase: r() * 6, look: 0, t: r() * 50, timer: r.range(8, 40), v: 0, wantYaw: 0,
      wait: r() * 0.06, beat: 0, lod: 1 };
  }), kitty = { cats, limit: cats.length };
  function home(c) { c.x = c.hx; c.y = c.hy; c.z = c.hz; c.mode = 'sleep'; c.sleep = 1; c.sit = c.run = c.walk = c.v = 0; }
  /** Duvardan sıyrılarak ilerler; uçuruma ve denize gelince döner. */
  function step(c, dt) {
    c.yaw = dampAngle(c.yaw, c.wantYaw, c.mode === 'run' ? 11 : 5, dt); let nx = c.x + Math.sin(c.yaw) * c.v * dt, nz = c.z + Math.cos(c.yaw) * c.v * dt; ground.collide(nx, nz, 0.16, c.y + 0.35, c.y + 0.6, col);
    if (col.hit) { nx = col.x; nz = col.z; const out = Math.atan2(col.nx, col.nz); c.wantYaw = out + (wrap(c.yaw - out) > 0 ? 1.3 : -1.3); }
    const h = ground.height(nx, nz, c.y + 0.7); if (h > c.y - 1.3 && h > 0.6) { c.x = nx; c.z = nz; c.y = damp(c.y, h, h > c.y ? 18 : 12, dt); } else c.wantYaw += 1.7 * (c.d.base % 2 ? 1 : -1);
  }
  /** Süresi dolan davranıştan sonrakine geçer. */
  function next(c) {
    const h = Math.sqrt((c.hx - c.x) ** 2 + (c.hz - c.z) ** 2);
    if (c.mode === 'run') { c.mode = 'sit'; c.timer = r.range(5, 14); } else if (c.mode === 'sit') { if (h > 1.2) { c.mode = 'walk'; c.timer = h / 0.7 + 2; } else { c.mode = 'sleep'; c.timer = r.range(25, 80); } }
    else if (c.mode === 'walk') { c.mode = 'sit'; c.timer = r.range(6, 16); } else { c.mode = r.chance(0.5) ? 'sit' : 'sleep'; c.timer = r.range(10, 40); }
  }
  kitty.update = (frameDt, P, cam) => {
    const vx = P.vel?.x || 0, vz = P.vel?.z || 0, sp = Math.sqrt(vx * vx + vz * vz);
    for (const c of cats) {
      c.wait += frameDt; if (c.wait < c.beat) continue; const dt = c.wait; c.wait = 0; c.t += dt;
      const dx = c.x - P.pos.x, dz = c.z - P.pos.z, d = Math.sqrt(dx * dx + dz * dz), dc = Math.sqrt((c.x - cam.x) ** 2 + (c.z - cam.z) ** 2), near = d < 60 && Math.abs(c.y - P.pos.y) < 12, here = dc < 48 && c.id < kitty.limit;
      c.beat = !here ? 0.25 : d < 16 || c.mode === 'run' ? 0 : c.mode === 'sleep' ? 0.08 : 0.05;
      c.lod = here && (dc < 8 || sight.sees(c.x, c.y + 0.2, c.z, 1.2)) ? mesh.level(dc * 1.6, c.lod) : 0; mesh.show(c.d.id, c.lod);
      if (!here) { hide(mesh.boneData, c.d.base * 16, CAT_BONES); mesh.touch(); discs.drop(disc0 + c.id); if (d > 70 && c.mode !== 'sleep') home(c); continue; }
      const scare = near && Math.abs(c.y - P.pos.y) < 2.2 && c.mode !== 'run' && (sp > 2.5 ? d < 2 + sp * 0.45 && (dx * vx + dz * vz) / (sp * Math.max(d, 0.1)) > 0.2 || d < 1.6 : d < 0.75);
      if (scare) { const side = Math.sign(dx * vz - dz * vx) || 1; c.wantYaw = sp > 1 ? Math.atan2(vx, vz) + side * r.range(0.9, 1.4) : Math.atan2(dx, dz); c.mode = 'run'; c.timer = r.range(1.5, 2.5); if (r.chance(0.4)) sound('miyav', c.x, c.y + 0.3, c.z, 1); }
      c.timer -= dt; const run = c.mode === 'run', to = run ? 5.6 : c.mode === 'walk' ? 0.7 : 0; c.v = damp(c.v, to, 6, dt); if (c.timer < 0) next(c);
      if (c.mode === 'walk') { c.wantYaw = Math.atan2(c.hx - c.x, c.hz - c.z); if ((c.hx - c.x) ** 2 + (c.hz - c.z) ** 2 < 0.12) { c.mode = 'sit'; c.timer = 3; } }
      if (c.v > 0.05) step(c, dt);
      c.run = damp(c.run, c.mode === 'run' ? sat(c.v / 4) : 0, 9, dt); c.walk = damp(c.walk, c.v > 0.1 ? 1 : 0, 9, dt); c.phase += dt * (c.mode === 'run' ? 15 : 7.5) * c.walk;
      c.sleep = damp(c.sleep, c.mode === 'sleep' ? 1 : 0, c.mode === 'run' ? 16 : 2.2, dt); c.sit = damp(c.sit, c.mode === 'sit' ? 1 : 0, c.mode === 'run' ? 16 : 3, dt);
      c.look = damp(c.look, near && d < 14 ? clamp(wrap(Math.atan2(-dx, -dz) - c.yaw), -1.1, 1.1) : Math.sin(c.t * 0.4) * 0.6, 4, dt);
      if (c.lod) { poseCat(mesh.boneData, c.d, c); mesh.touch(); } discs.put(disc0 + c.id, c, 0.2, 0.32, 0.8, dc);
    }
  };
  return kitty;
}

// ---------------------------------------------------------------- martı
const GULL_BONES = 5;
export function buildGull(R) {
  R.begin(); const b = R.alloc(GULL_BONES), W = '#fbfaf6', G = '#aab4bc', K = '#2a2d31';
  R.part(b, 0, S => { const ring = (z, y, r2) => Array.from({ length: 7 }, (_, k) => { const a = -k / 7 * TAU; return [Math.sin(a) * r2, y + Math.cos(a) * r2, z]; }); S.at().brush(W, { gloss: 0.15 }).loft([ring(-0.2, 0.01, 0.012), ring(-0.12, 0, 0.045), ring(0.02, -0.005, 0.068), ring(0.13, 0.006, 0.05), ring(0.19, 0.022, 0.036), ring(0.235, 0.022, 0.026)], { crease: 1.3 }); S.brush(W).quad([-0.018, 0.012, -0.17], [0.018, 0.012, -0.17], [0.075, 0.01, -0.3], [-0.075, 0.01, -0.3]).quad([0.018, 0.01, -0.17], [-0.018, 0.01, -0.17], [-0.075, 0.008, -0.3], [0.075, 0.008, -0.3]); S.brush('#f0a51e', { gloss: 0.4 }).at(0, 0.014, 0.255).blob(0.011, 0.012, 0.038, { detail: 0, kb: 0.9, kt: 1 }); for (const s of [1, -1]) S.at(s * 0.024, 0.032, 0.215).brush('#111').blob(0.006, 0.006, 0.006, { detail: 0, kb: 1, kt: 1 }); });
  R.part(b, 0, S => { for (const s of [1, -1]) S.at().brush('#f0a51e').tube([[s * 0.025, -0.05, -0.01], [s * 0.027, -0.14, 0]], 0.006, 4).box(s * 0.027 - 0.016, s * 0.027 + 0.016, -0.146, -0.14, -0.012, 0.038); });
  for (const s of [1, -1]) { const i = s > 0 ? 1 : 3, A = [s * 0.04, 0.03, 0.08], B = [s * 0.04, 0.025, -0.08], C = [s * 0.3, 0.035, -0.055], D = [s * 0.3, 0.045, 0.1], E = [s * 0.6, 0.035, -0.09], F = [s * 0.5, 0.042, 0.06], H = [s * 0.5, 0.036, -0.075]; const two = (S, a, c, d, e) => { S.brush(G).quad(a, c, d, e); S.brush(W).quad(e, d, c, a); }; R.part(b, i, S => { S.at().brush(G); s > 0 ? two(S, A, B, C, D) : two(S, D, C, B, A); }); R.part(b, i + 1, S => { S.at().brush(G); s > 0 ? two(S, D, C, H, F) : two(S, F, H, C, D); S.brush(K); s > 0 ? S.tri3(F, H, E).tri3(E, H, F) : S.tri3(E, H, F).tri3(F, H, E); }); }
  return { id: R.end(), base: b, bones: GULL };
}
const GULL = skeleton([[0, 0, 0, 0], [0, 0.04, 0.028, 0], [1, 0.3, 0.04, 0.02], [0, -0.04, 0.028, 0], [3, -0.3, 0.04, 0.02]]), WING = new Float32Array(GULL_BONES * 3);
/** g: { x, y, z, yaw, bank, flap }; lift: yerden payı, fold: 1 tünekte kanat kapalı. */
function poseGull(out, D, g, lift, pitch, fold) {
  const o = D.base * 16, a = Math.sin(g.flap) * 0.62, b = Math.sin(g.flap - 0.9) * 0.55; setRoot(out, o, g.x, g.y + lift, g.z, g.yaw, pitch, fold ? 0 : g.bank, 1.15);
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, j = 3 + i * 6; WING[j] = fold * 0.4; WING[j + 1] = fold * s * 1.42; WING[j + 2] = s * (fold ? 0.02 : a + 0.12); WING[j + 5] = s * (b - 0.18); }
  solve(out, D.base, D.bones, WING); if (fold) { hide(out, o + 32, 1); hide(out, o + 64, 1); }
}
/** Liman üstünde dönen sürü + rıhtımda bekleyen, yaklaşınca havalananlar. */
export function createGulls({ ground, D, mesh, sound, center = { x: -10, y: 14, z: 188 }, perches = [] }) {
  const r = rng(31), G = D.map((d, i) => ({ d, id: i, a: r() * TAU, rad: r.range(14, 42), h: r.range(-5, 12), w: r.range(0.1, 0.19) * (i % 4 ? 1 : -1), e: r.range(0.55, 0.9), t: r() * 60, flap: r() * 6, glide: r() * 5, x: 0, y: 0, z: 0, yaw: r() * TAU, bank: 0, perch: perches[i] || null, air: perches[i] ? 0 : 1, back: 0, wait: r() * 0.04, lod: 1 }));
  for (const g of G) if (g.perch) { g.x = g.perch.x; g.z = g.perch.z; g.y = ground.height(g.x, g.z, g.perch.y + 0.5); g.perch.y = g.y; }
  const flock = { gulls: G, limit: G.length }, show = (g, level) => { if (g.lod !== level) { g.lod = level; mesh.show(g.d.id, level); } };
  /** Elips yörünge + yavaş salınım; tünekteki kuş yörüngeye karışarak kalkar ve döner. */
  function fly(g, dt, t) {
    const p = g.perch, landing = p && g.back < 0; g.air = clamp(g.air + (landing ? -dt * 0.16 : dt * 0.3), 0, 1); g.a += g.w * dt; const k = g.air * g.air * (3 - 2 * g.air);
    let x = center.x + Math.sin(t * 0.021) * 26 + Math.sin(g.a) * g.rad, z = center.z + Math.cos(t * 0.017) * 8 + Math.cos(g.a) * g.rad * g.e, y = center.y + g.h + Math.sin(g.t * 0.35 + g.rad) * 1.6;
    if (p) { x = p.x + (x - p.x) * k; z = p.z + (z - p.z) * k; y = p.y + (y - p.y) * k; if (landing && !g.air) { g.x = p.x; g.y = p.y; g.z = p.z; return; } }
    const T = Math.max(dt, 1e-3), dx = x - g.x, dz = z - g.z, climb = (y - g.y) / T, far = Math.sqrt(dx * dx + dz * dz), yaw = far / T > 0.3 ? Math.atan2(dx, dz) : g.yaw, old = g.yaw;
    g.yaw = far > 6 ? yaw : dampAngle(g.yaw, yaw, 6, dt); g.bank = damp(g.bank, clamp(-wrap(g.yaw - old) / T * 0.9, -0.7, 0.7), 3, dt); g.x = x; g.y = y; g.z = z; g.glide -= dt; if (g.glide < -2.2) g.glide = r.range(2, 7);
    g.flap = climb > 0.5 || g.air < 0.9 || g.glide < 0 ? g.flap + dt * (g.air < 0.9 ? 17 : 9.5) : g.flap + wrap(0.35 - g.flap) * (1 - Math.exp(-4 * dt)); poseGull(mesh.boneData, g.d, g, 0, clamp(-climb * 0.05, -0.4, 0.4), 0);
  }
  flock.update = (frameDt, P, cam, t) => {
    const far = Math.sqrt((cam.x - center.x) ** 2 + (cam.z - center.z) ** 2), seen = far < 210, vx = P.vel?.x || 0, vz = P.vel?.z || 0, flee = 5.5 + Math.sqrt(vx * vx + vz * vz) * 0.5;
    for (const g of G) {
      if (!seen || g.id >= flock.limit) { show(g, 0); continue; } g.wait += frameDt; if (g.wait < (far > 90 ? 0.045 : far > 40 ? 0.02 : 0)) continue; const dt = g.wait; g.wait = 0; g.t += dt; show(g, far > 60 ? 3 : 1); mesh.touch();
      if (g.perch && !g.air && (P.pos.x - g.x) ** 2 + (P.pos.z - g.z) ** 2 < flee * flee) { g.air = 0.001; g.back = r.range(18, 40); g.a = Math.atan2(g.x - center.x, g.z - center.z); sound('kanat', g.x, g.y, g.z, 1); }
      if (g.air) { g.back -= dt; fly(g, dt, t); continue; }
      if (Math.sin(g.t * 0.6) > 0.7) g.yaw += Math.sin(g.t * 3) * dt * 0.8; poseGull(mesh.boneData, g.d, g, 0.165, -0.12, 1);
    }
  };
  return flock;
}
