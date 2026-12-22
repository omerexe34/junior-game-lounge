import { rng, clamp, damp, dampAngle, sat, wrap, TAU } from '../core/math.js';
import { joint, setRoot, hide } from './life-rig.js';
/** Kediler ve martılar. Aynı iskelet dokusunu insanlarla paylaşır. */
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
  return { id: R.end(), base: b, scale: r.range(0.98, 1.2) };
}
/** C: { x,y,z,yaw, sleep, sit, run 0..1, phase, look, t } */
export function poseCat(out, D, C) {
  const o = D.base * 16, B = i => o + i * 16, sl = C.sleep, si = C.sit, w = C.walk, g = C.run, s = Math.sin(C.phase), c = Math.cos(C.phase), breath = Math.sin(C.t * 1.6 + D.base) * 0.02;
  setRoot(out, o, C.x, C.y - (0.122 * sl + 0.02 * si) * D.scale + Math.abs(s) * 0.05 * g + (sl ? breath * 0.03 : 0), C.z, C.yaw, -0.5 * si + g * s * 0.16, 0, D.scale);
  joint(out, B(FRONT), o, 0, 0.2, 0, si * 0.1 - g * s * 0.42 + breath * 0.3, sl * 0.7, 0); joint(out, B(CHEAD), B(FRONT), 0, 0.25, 0.16, sl * 0.5 + si * 0.45 - g * 0.1, sl * 0.8 + C.look * (1 - sl), sl * 0.2);
  joint(out, B(T1), o, 0, 0.215, -0.18, (0.55 + 0.2 * Math.sin(C.t * 1.1)) * (1 - sl) * (1 - si) + si * 0.42 + sl * -0.12 + g * 0.2, -sl * 1.75 - si * 0.8 + Math.sin(C.t * 0.9 + D.base) * 0.35 * (1 - sl), 0); joint(out, B(T2), B(T1), 0, 0.23, -0.34, 0.55 * (1 - sl) * (1 - si) * (1 - g), -sl * 1.05 - si * 0.9 + Math.sin(C.t * 1.4 + 1) * 0.5 * (1 - sl), 0);
  for (let i = 0; i < 4; i++) { const fr = i < 2, d = i % 2 ? -1 : 1, z = fr ? 0.115 : -0.145, trot = (i === 0 || i === 3 ? s : -s) * 0.5 * w * (1 - g), gal = (fr ? s : -s) * 1.05 * g + (d > 0 ? 0.12 : -0.12) * g * c; joint(out, B(LEG + i), fr ? B(FRONT) : o, d * 0.04, 0.2, z, trot + gal + si * (fr ? 0.4 : -0.95) + sl * (fr ? 1.42 : -1.45), 0, 0); }
}

/** Kedilerin yerleri ve davranışı: uyur, oturur; bisiklet yaklaşınca fırlar, uzakta yeniden kurulur. */
export function createCats({ ground, spots, D, mesh, sound, discs }) {
  const r = rng(77), col = {}, cats = D.map((d, i) => { const p = spots[i % spots.length]; return { d, x: p.x, y: p.y, z: p.z, hx: p.x, hy: p.y, hz: p.z, yaw: r() * TAU, sleep: i % 3 === 2 ? 0 : 1, sit: i % 3 === 2 ? 1 : 0, mode: i % 3 === 2 ? 'sit' : 'sleep', walk: 0, run: 0, phase: r() * 6, look: 0, t: r() * 50, timer: r.range(8, 40), v: 0, wantYaw: 0 }; });
  return {
    cats,
    update(dt, P, cam) {
      const vx = P.vel?.x || 0, vz = P.vel?.z || 0, sp = Math.hypot(vx, vz);
      for (const c of cats) {
        c.t += dt; const dx = c.x - P.pos.x, dz = c.z - P.pos.z, d = Math.hypot(dx, dz), near = d < 60 && Math.abs(c.y - P.pos.y) < 12, seen = Math.hypot(c.x - cam.x, c.z - cam.z) < 48; mesh.show(c.d.id, seen, d > 20 && seen); if (!seen) { hide(mesh.boneData, c.d.base * 16, CAT_BONES); if (d > 70 && c.mode !== 'sleep') { c.x = c.hx; c.y = c.hy; c.z = c.hz; c.mode = 'sleep'; c.sleep = 1; c.sit = c.run = c.walk = c.v = 0; } continue; }
        const scare = near && Math.abs(c.y - P.pos.y) < 2.2 && c.mode !== 'run' && (sp > 2.5 ? d < 2 + sp * 0.45 && (dx * vx + dz * vz) / (sp * Math.max(d, 0.1)) > 0.2 || d < 1.6 : d < 0.75);
        if (scare) { const side = Math.sign(dx * vz - dz * vx) || 1, a = sp > 1 ? Math.atan2(vx, vz) + side * r.range(0.9, 1.4) : Math.atan2(dx, dz); c.wantYaw = a; c.mode = 'run'; c.timer = r.range(1.5, 2.5); if (r.chance(0.4)) sound('miyav', c.x, c.y + 0.3, c.z, 1); }
        c.timer -= dt; const to = c.mode === 'run' ? 5.6 : c.mode === 'walk' ? 0.7 : 0; c.v = damp(c.v, to, 6, dt);
        if (c.timer < 0) { if (c.mode === 'run') { c.mode = 'sit'; c.timer = r.range(5, 14); } else if (c.mode === 'sit') { const h = Math.hypot(c.hx - c.x, c.hz - c.z); if (h > 1.2) { c.mode = 'walk'; c.timer = h / 0.7 + 2; } else { c.mode = 'sleep'; c.timer = r.range(25, 80); } } else if (c.mode === 'walk') { c.mode = 'sit'; c.timer = r.range(6, 16); } else { c.mode = r.chance(0.5) ? 'sit' : 'sleep'; c.timer = r.range(10, 40); } }
        if (c.mode === 'walk') { c.wantYaw = Math.atan2(c.hx - c.x, c.hz - c.z); if (Math.hypot(c.hx - c.x, c.hz - c.z) < 0.35) { c.mode = 'sit'; c.timer = 3; } }
        if (c.v > 0.05) {
          c.yaw = dampAngle(c.yaw, c.wantYaw, c.mode === 'run' ? 11 : 5, dt); let nx = c.x + Math.sin(c.yaw) * c.v * dt, nz = c.z + Math.cos(c.yaw) * c.v * dt; ground.collide(nx, nz, 0.16, c.y + 0.35, c.y + 0.6, col); if (col.hit) { nx = col.x; nz = col.z; c.wantYaw = Math.atan2(col.nx, col.nz) + (wrap(c.yaw - Math.atan2(col.nx, col.nz)) > 0 ? 1.3 : -1.3); }
          const h = ground.height(nx, nz, c.y + 0.7); if (h > c.y - 1.3 && h > 0.6) { c.x = nx; c.z = nz; c.y = h > c.y ? damp(c.y, h, 18, dt) : damp(c.y, h, 12, dt); } else c.wantYaw += 1.7 * (c.d.base % 2 ? 1 : -1);
        }
        c.run = damp(c.run, c.mode === 'run' ? sat(c.v / 4) : 0, 9, dt); c.walk = damp(c.walk, c.v > 0.1 ? 1 : 0, 9, dt); c.sleep = damp(c.sleep, c.mode === 'sleep' ? 1 : 0, c.mode === 'run' ? 16 : 2.2, dt); c.sit = damp(c.sit, c.mode === 'sit' ? 1 : 0, c.mode === 'run' ? 16 : 3, dt); c.phase += dt * (c.mode === 'run' ? 15 : 7.5) * c.walk;
        c.look = damp(c.look, near && d < 14 ? clamp(wrap(Math.atan2(-dx, -dz) - c.yaw), -1.1, 1.1) : Math.sin(c.t * 0.4) * 0.6, 4, dt); poseCat(mesh.boneData, c.d, c); discs.put(c.x, c.y, c.z, 0.2, 0.32, c.yaw, 0.8);
      }
    },
  };
}

// ---------------------------------------------------------------- martı
const GULL_BONES = 5;
export function buildGull(R) {
  R.begin(); const b = R.alloc(GULL_BONES), W = '#fbfaf6', G = '#aab4bc', K = '#2a2d31';
  R.part(b, 0, S => { const ring = (z, y, r2) => Array.from({ length: 7 }, (_, k) => { const a = -k / 7 * TAU; return [Math.sin(a) * r2, y + Math.cos(a) * r2, z]; }); S.at().brush(W, { gloss: 0.15 }).loft([ring(-0.2, 0.01, 0.012), ring(-0.12, 0, 0.045), ring(0.02, -0.005, 0.068), ring(0.13, 0.006, 0.05), ring(0.19, 0.022, 0.036), ring(0.235, 0.022, 0.026)], { crease: 1.3 }); S.brush(W).quad([-0.018, 0.012, -0.17], [0.018, 0.012, -0.17], [0.075, 0.01, -0.3], [-0.075, 0.01, -0.3]).quad([0.018, 0.01, -0.17], [-0.018, 0.01, -0.17], [-0.075, 0.008, -0.3], [0.075, 0.008, -0.3]); S.brush('#f0a51e', { gloss: 0.4 }).at(0, 0.014, 0.255).blob(0.011, 0.012, 0.038, { detail: 0, kb: 0.9, kt: 1 }); for (const s of [1, -1]) S.at(s * 0.024, 0.032, 0.215).brush('#111').blob(0.006, 0.006, 0.006, { detail: 0, kb: 1, kt: 1 }); });
  R.part(b, 0, S => { for (const s of [1, -1]) S.at().brush('#f0a51e').tube([[s * 0.025, -0.05, -0.01], [s * 0.027, -0.14, 0]], 0.006, 4).box(s * 0.027 - 0.016, s * 0.027 + 0.016, -0.146, -0.14, -0.012, 0.038); });
  for (const s of [1, -1]) { const i = s > 0 ? 1 : 3, A = [s * 0.04, 0.03, 0.08], B = [s * 0.04, 0.025, -0.08], C = [s * 0.3, 0.035, -0.055], D = [s * 0.3, 0.045, 0.1], E = [s * 0.6, 0.035, -0.09], F = [s * 0.5, 0.042, 0.06], H = [s * 0.5, 0.036, -0.075]; const two = (S, a, c, d, e) => { S.brush(G).quad(a, c, d, e); S.brush(W).quad(e, d, c, a); }; R.part(b, i, S => { S.at().brush(G); s > 0 ? two(S, A, B, C, D) : two(S, D, C, B, A); }); R.part(b, i + 1, S => { S.at().brush(G); s > 0 ? two(S, D, C, H, F) : two(S, F, H, C, D); S.brush(K); s > 0 ? S.tri3(F, H, E).tri3(E, H, F) : S.tri3(E, H, F).tri3(F, H, E); }); }
  return { id: R.end(), base: b };
}
function poseGull(out, D, x, y, z, yaw, bank, pitch, flap, fold) {
  const o = D.base * 16; setRoot(out, o, x, y, z, yaw, pitch, bank, 1.15); const a = Math.sin(flap) * 0.62, b = Math.sin(flap - 0.9) * 0.55;
  for (const s of [1, -1]) { const i = s > 0 ? 1 : 3; joint(out, o + i * 16, o, s * 0.04, 0.028, 0, fold * 0.4, fold * s * 1.42, s * (a * (1 - fold) + 0.12 - fold * 0.1)); if (fold > 0.5) hide(out, o + (i + 1) * 16, 1); else joint(out, o + (i + 1) * 16, o + i * 16, s * 0.3, 0.04, 0.02, 0, 0, s * (b - 0.18)); }
}
/** Liman üstünde dönen sürü + rıhtımda bekleyen, yaklaşınca havalananlar. */
export function createGulls({ ground, D, mesh, sound, center = { x: -10, y: 14, z: 188 }, perches = [] }) {
  const r = rng(31), G = D.map((d, i) => ({ d, a: r() * TAU, rad: r.range(14, 42), h: r.range(-5, 12), w: r.range(0.1, 0.19) * (i % 4 ? 1 : -1), e: r.range(0.55, 0.9), t: r() * 60, flap: r() * 6, glide: r() * 5, x: 0, y: 0, z: 0, yaw: r() * TAU, bank: 0, perch: perches[i] || null, air: perches[i] ? 0 : 1, back: 0 })); let on = 1;
  for (const g of G) if (g.perch) { g.x = g.perch.x; g.z = g.perch.z; g.y = ground.height(g.x, g.z, g.perch.y + 0.5); g.perch.y = g.y; }
  return {
    gulls: G,
    update(dt, P, cam, t) {
      const seen = Math.hypot(cam.x - center.x, cam.z - center.z) < 210; if (seen !== !!on) { on = seen; for (const g of G) mesh.show(g.d.id, seen); } if (!seen) return;
      for (const g of G) {
        g.t += dt; const p = g.perch; if (p && !g.air && Math.hypot(P.pos.x - g.x, P.pos.z - g.z) < 5.5 + Math.hypot(P.vel?.x || 0, P.vel?.z || 0) * 0.5) { g.air = 0.001; g.back = r.range(18, 40); g.a = Math.atan2(g.x - center.x, g.z - center.z); sound('kanat', g.x, g.y, g.z, 1); }
        if (!g.air) { const look = Math.sin(g.t * 0.6) > 0.7 ? 1 : 0; g.yaw += look * Math.sin(g.t * 3) * dt * 0.8; poseGull(mesh.boneData, g.d, g.x, g.y + 0.165, g.z, g.yaw, 0, -0.12, 0, 1); continue; }
        // Uçuş: elips yörünge + yavaş salınım; tünekteki kuş yörüngeye karışarak kalkar ve döner
        g.back -= dt; const landing = p && g.back < 0; g.air = clamp(g.air + (landing ? -dt * 0.16 : dt * 0.3), 0, 1); g.a += g.w * dt; const k = g.air * g.air * (3 - 2 * g.air), cx = center.x + Math.sin(t * 0.021) * 26, cz = center.z + Math.cos(t * 0.017) * 8; let x = cx + Math.sin(g.a) * g.rad, z = cz + Math.cos(g.a) * g.rad * g.e, y = center.y + g.h + Math.sin(g.t * 0.35 + g.rad) * 1.6;
        if (p) { x = p.x + (x - p.x) * k; z = p.z + (z - p.z) * k; y = p.y + (y - p.y) * k; if (landing && !g.air) { g.x = p.x; g.y = p.y; g.z = p.z; continue; } }
        const dx = x - g.x, dy = y - g.y, dz = z - g.z, h = Math.hypot(dx, dz) / Math.max(dt, 1e-3); const yaw = h > 0.3 ? Math.atan2(dx, dz) : g.yaw, old = g.yaw; g.yaw = Math.hypot(dx, dz) > 6 ? yaw : dampAngle(g.yaw, yaw, 6, dt); g.bank = damp(g.bank, clamp(-wrap(g.yaw - old) / Math.max(dt, 1e-3) * 0.9, -0.7, 0.7), 3, dt); g.x = x; g.y = y; g.z = z;
        g.glide -= dt; const climb = dy / Math.max(dt, 1e-3), beat = climb > 0.5 || g.air < 0.9 || g.glide < 0; if (g.glide < -2.2) g.glide = r.range(2, 7); g.flap = beat ? g.flap + dt * (g.air < 0.9 ? 17 : 9.5) : g.flap + wrap(0.35 - g.flap) * (1 - Math.exp(-4 * dt)); poseGull(mesh.boneData, g.d, x, y, z, g.yaw, g.bank, clamp(-climb * 0.05, -0.4, 0.4), g.flap, 0);
      }
    },
  };
}
