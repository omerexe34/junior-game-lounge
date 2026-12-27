import { rng, clamp, damp, dampAngle, sat, wrap, TAU } from '../core/math.js';
import { people } from './life-pack.js';
import { ROOT, hide, root, setRoot, skeleton, solve } from './life-rig.js';
/** Kediler ve martılar: hazır modeller (tools/models/hayvan.py), insanlarla aynı doku ve iskelet dokusu. Uzaktaki hayvan saniyede 12-20 kez düşünür, yakındaki her karede. */
const WHITE = [1, 1, 1];
/** Hazır hayvanı iskelete ekler. up: kemik başına ebeveyn; from: en ayrıntılı kademe; tint: renk çarpanı. */
function animal(R, name, up, from = 0, tint = WHITE) { const M = people()[name], P = M.piv, base = R.alloc(up.length); return { id: R.ready(base, M.kad.slice(from), () => tint), base, bones: skeleton(up.map((u, k) => (k ? [u, P[k * 3], P[k * 3 + 1], P[k * 3 + 2]] : [0, 0, 0, 0]))) }; }
// ---------------------------------------------------------------- kedi
/** Ayaklar sol ön, sağ ön, sol arka, sağ arka; LEG üst, SHANK alt parça. Kök kemiği kalça, HIP onun dinlenme yeri (y, z). */
const FRONT = 1, CHEAD = 2, T1 = 3, T2 = 4, LEG = 5, SHANK = 9, EYE = 13, T3 = 14, CAT_UP = [0, 0, 1, 0, 3, 1, 1, 0, 0, 5, 6, 7, 8, 2, 4], CAT_BONES = CAT_UP.length, HIP = [0.2, -0.13];
const COATS = ['kedi_sarman', 'kedi_tekir', 'kedi_smokin', 'kedi_uc_renk', 'kedi_duman', 'kedi_van'];
export function buildCat(R, seed) { return { ...animal(R, COATS[seed % COATS.length], CAT_UP), scale: rng(seed * 131 + 5).range(0.95, 1.12) }; }
const ANG = new Float32Array(CAT_BONES * 3), turn = (k, x, y, z) => { const j = k * 3; ANG[j] = x; ANG[j + 1] = y; ANG[j + 2] = z; };
/** Kuyruk eklemi: kendi içinde a kadar kalkar, yatay düzlemde b kadar kıvrılır, sonra düzlem t kadar eğilir (gövde dikken bile yere yatar). */
function curl(k, t, b, a) {
  const st = Math.sin(t), ct = Math.cos(t), sb = Math.sin(b), cb = Math.cos(b), sa = Math.sin(a), ca = Math.cos(a);
  turn(k, Math.asin(ct * sa + st * cb * ca), Math.atan2(sb * ca, ct * cb * ca - st * sa), Math.atan2(st * sb, ct * ca - st * cb * sa));
}
/** C: { x,y,z,yaw, sleep, sit, wash (otururken ön patisini yalar), walk, run 0..1, phase, look, t }. Uyuyan kedi sağ yanına yatar: gövde, bacaklar ve kuyruk yere değerek karna doğru kıvrılır. */
export function poseCat(out, D, C) {
  const sl = C.sleep, si = C.sit * (1 - sl), up = 1 - sl - si, w = C.walk, g = C.run, t = C.t, s = Math.sin(C.phase), c = Math.cos(C.phase), breath = Math.sin(t * 1.6 + D.base), lap = si * (C.wash || 0), lick = Math.sin(t * 8), trot = 0.48 * w * (1 - g);
  // Kalçanın yeri (yükseklik, geri kayma), gövdenin dikliği ve yana yatışı: ayakta, oturur, uyur
  const pitch = -0.82 * si + g * s * 0.16, roll = sl * 1.4, hy = up * (HIP[0] - 0.17 * (1 - Math.cos(trot * s)) + Math.abs(s) * (0.045 * g + 0.016 * w * (1 - g))) + si * (0.09 + 0.06 * (1 - si)) + sl * (0.070 + 0.11 * (1 - sl)), hz = HIP[1] + si * 0.03, cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll) * HIP[0], k = D.scale;
  const dx = (Math.sin(roll) * HIP[0] - sl * 0.05) * k, dy = (hy - cr * cp + HIP[1] * sp) * k, dz = (hz - cr * sp - HIP[1] * cp) * k, sy = Math.sin(C.yaw), cy = Math.cos(C.yaw); ROOT[0] = C.x + sy * dz + cy * dx; ROOT[1] = C.y + dy; ROOT[2] = C.z + cy * dz - sy * dx; ROOT[3] = C.yaw; ROOT[4] = pitch; ROOT[5] = roll; ROOT[6] = ROOT[7] = ROOT[8] = k; root(out, D.base * 16);
  turn(FRONT, si * 0.65 - g * s * 0.42 + breath * 0.006 + sl * 1.05, s * 0.06 * w * (1 - g) + sl * 0.24, 0); turn(CHEAD, sl * 1.0 + si * 0.17 - g * 0.1 + s * s * 0.03 * w + lap * (0.42 + lick * 0.13), C.look * (1 - sl) * (1 - lap) + sl * 0.15 + lap * 0.2, 0);
  const wag = Math.sin(t * 0.9 + D.base) * 0.35, tip = Math.sin(t * 1.4 + 1) * 0.35;
  curl(T1, up * (0.75 + 0.2 * Math.sin(t * 1.1) - g * 0.45) - pitch * si, -si * 1.05 + wag * up + sl * 0.5, -si * 0.4 - sl * 0.9); curl(T2, up * (0.35 - g * 0.3) + si * 0.4, -si * 0.85 + tip * up, -sl * 1.0); curl(T3, up * (0.3 - g * 0.3), -si * (0.6 + tip * 0.5) + tip * up, -sl * 0.8);
  for (let i = 0; i < 4; i++) {
    const fr = i < 2, side = i % 2 ? -1 : 1, a = i === 0 || i === 3 ? 1 : -1, lift = Math.max(0, -a * c) * w * (1 - g), ph = fr ? s : -s, fold = Math.max(0, fr ? c : -c) * g; // a: çapraz ayaklar birlikte gider
    const leg = a * s * trot + ph * 1.0 * g + (i % 2 ? -0.12 : 0.12) * g * c - lift * 0.15, shank = fr ? lift * 0.9 + fold * 1.1 : lift * 0.55 + fold * 0.8;
    const paw = i ? 0 : lap; turn(LEG + i, up * leg - paw * (1.15 + lick * 0.05) + si * (fr ? 0.18 : -0.78) + sl * (fr ? 0.7 : -1.5), 0, side * si * (fr ? -0.02 : 0.08) + sl * (side > 0 ? -0.45 : fr ? 0.38 : 0.2)); turn(SHANK + i, up * shank - paw * (1.35 - lick * 0.12) + si * (fr ? 0 : 0.63) + sl * (fr ? -2.0 : 0.6), 0, 0);
  }
  solve(out, D.base, D.bones, ANG); if (sl > 0.5 || (t * 0.21 + D.base * 0.37) % 1 > 0.965) hide(out, (D.base + EYE) * 16, 1); // uyurken ve kırparken göz kapağı görünür
}

/** Kedilerin yerleri ve davranışı: uyur, oturur; bisiklet yaklaşınca fırlar, uzakta yeniden kurulur. */
export function createCats({ ground, spots, D, mesh, sound, discs, sight, disc0 = 0 }) {
  const r = rng(77), col = {}, cats = D.map((d, i) => {
    const p = spots[i % spots.length], up = i % 3 === 2;
    return { d, id: i, x: p.x, y: p.y, z: p.z, hx: p.x, hy: p.y, hz: p.z, hyaw: (p.yaw ?? r() * TAU) + r.range(-0.5, 0.5), yaw: 0, up, wash: 0, sleep: up ? 0 : 1, sit: up ? 1 : 0, mode: up ? 'sit' : 'sleep', walk: 0, run: 0, phase: r() * 6, look: 0, t: r() * 50, timer: r.range(8, 40), v: 0, wantYaw: 0, leap: 1,
      wait: r() * 0.06, beat: 0, lod: 1, gone: false };
  }), kitty = { cats, limit: cats.length };
  for (const c of cats) c.yaw = c.hyaw;
  function home(c) { c.x = c.hx; c.y = c.hy; c.z = c.hz; c.yaw = c.hyaw; c.mode = c.up ? 'sit' : 'sleep'; c.sleep = c.up ? 0 : 1; c.sit = 1 - c.sleep; c.run = c.walk = c.v = 0; c.leap = 1; }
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
  /** Bankta oturanın yanına yakındaki boş kedi gelir, oturur; kalkınca evine döner. */
  let guest = null, hx = 0.5, hy = 0.5, hz = 0.5; const wall = {};
  /** Kedinin yolu açık mı: duvar yok, yer kopmuyor. */
  const open = (c, x, y, z, d) => { let h = c.y; for (let i = 1, n = Math.ceil(d / 0.35); i <= n; i++) { const a = c.x + (x - c.x) * i / n, b = c.z + (z - c.z) * i / n, g = ground.height(a, b, h + 0.3); if (Math.abs(g - h) > 0.25) return false; h = g; ground.collide(a, b, 0.14, h + 0.12, h + 0.4, wall); if (wall.hit) return false; } return true; };
  kitty.visit = (x, y, z) => { kitty.leave(); let bd = 13; for (const c of cats) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd && Math.abs(c.y - y) < 0.8 && (c.mode === 'sit' || c.mode === 'sleep') && !c.gone && open(c, x, y, z, d)) { bd = d; guest = c; } } if (!guest) return null; hx = guest.hx; hy = guest.hy; hz = guest.hz; guest.hx = x; guest.hy = y; guest.hz = z; guest.mode = 'walk'; guest.timer = bd / 0.7 + 4; return guest; };
  kitty.leave = () => { if (guest) { guest.hx = hx; guest.hy = hy; guest.hz = hz; guest.timer = Math.min(guest.timer, 6); guest = null; } };
  kitty.update = (frameDt, P, cam) => {
    const vx = P.vel?.x || 0, vz = P.vel?.z || 0, sp = Math.sqrt(vx * vx + vz * vz);
    for (const c of cats) {
      c.wait += frameDt; if (c.wait < c.beat) continue; const dt = c.wait; c.wait = 0; c.t += dt;
      const dx = c.x - P.pos.x, dz = c.z - P.pos.z, d = Math.sqrt(dx * dx + dz * dz), dc = Math.sqrt((c.x - cam.x) ** 2 + (c.z - cam.z) ** 2), near = d < 60 && Math.abs(c.y - P.pos.y) < 12, seen = dc < 20 && sight.sees(c.x, c.y + 0.2, c.z, 1.2), here = dc < 48 && !(c.gone = c.id >= kitty.limit ? !(c.lod && seen) : c.gone && seen);
      c.beat = !here ? 0.1 : d < 16 || c.mode === 'run' ? 0 : c.mode === 'sleep' ? 0.08 : 0.05;
      c.lod = here && (dc < 8 || sight.sees(c.x, c.y + 0.2, c.z, 1.2)) ? mesh.level(dc * 1.6, c.lod) : 0; mesh.show(c.d.id, c.lod);
      if (!here) { hide(mesh.boneData, c.d.base * 16, CAT_BONES); mesh.touch(); discs.drop(disc0 + c.id); if (d > 70 && c.mode !== (c.up ? 'sit' : 'sleep')) home(c); continue; }
      const scare = near && Math.abs(c.y - P.pos.y) < 2.2 && c.mode !== 'run' && (sp > 2.5 ? d < 2 + sp * 0.45 && (dx * vx + dz * vz) / (sp * Math.max(d, 0.1)) > 0.2 || d < 1.6 : d < 0.75);
      if (scare) { const side = Math.sign(dx * vz - dz * vx) || 1; c.wantYaw = sp > 1 ? Math.atan2(vx, vz) + side * r.range(0.9, 1.4) : Math.atan2(dx, dz); c.mode = 'run'; c.timer = r.range(1.5, 2.5); c.leap = 0; c.v = 4.4; c.yaw = dampAngle(c.yaw, c.wantYaw, 1, 0.9); if (r.chance(0.6)) sound('miyav', c.x, c.y + 0.3, c.z, 1); }
      c.timer -= dt; const run = c.mode === 'run', to = run ? 5.6 : c.mode === 'walk' ? 0.7 : 0; c.v = damp(c.v, to, 6, dt); if (c.timer < 0) next(c);
      if (c.mode === 'walk') { c.wantYaw = Math.atan2(c.hx - c.x, c.hz - c.z); if ((c.hx - c.x) ** 2 + (c.hz - c.z) ** 2 < 0.12) { c.mode = 'sit'; c.timer = 3; } }
      if (c.v > 0.05) step(c, dt);
      c.run = damp(c.run, c.mode === 'run' ? sat(c.v / 4) : 0, 9, dt); c.walk = damp(c.walk, c.v > 0.1 ? 1 : 0, 9, dt); c.phase += dt * (c.mode === 'run' ? 15 : 7.5) * c.walk;
      c.sleep = damp(c.sleep, c.mode === 'sleep' ? 1 : 0, c.mode === 'run' ? 16 : 2.2, dt); c.sit = damp(c.sit, c.mode === 'sit' ? 1 : 0, c.mode === 'run' ? 16 : 3, dt);
      c.wash = damp(c.wash, c.mode === 'sit' && !(near && d < 7) && (c.t * 0.06 + c.id * 0.37) % 1 < 0.55 ? 1 : 0, 4, dt); // kimse yakınında değilken patisini yalar
      c.look = damp(c.look, near && d < 14 ? clamp(wrap(Math.atan2(-dx, -dz) - c.yaw), -1.1, 1.1) : Math.sin(c.t * 0.4) * 0.6, 4, dt);
      if (c.leap < 1) c.leap = Math.min(1, c.leap + dt / 0.4); const hop = 4 * c.leap * (1 - c.leap) * 0.42; c.y += hop; // yana, havaya sıçrayarak kaçar
      if (c.lod) { poseCat(mesh.boneData, c.d, c); mesh.touch(); } c.y -= hop; discs.put(disc0 + c.id, c, 0.2, 0.32, c.lod ? 0.8 : 0, dc); // çizilmeyen kedinin lekesi de çizilmez
    }
  };
  return kitty;
}

// ---------------------------------------------------------------- martı
/** Kemikler: gövde, sol kanat iç-dış, sağ kanat iç-dış, kapalı kanatlarla ayaklar (yalnız tünekte görünür). */
const GULL_UP = [0, 0, 1, 0, 3, 0], WING = new Float32Array(GULL_UP.length * 3);
export const buildGull = R => animal(R, 'marti', GULL_UP);
/** Güvercin (hayvan.py): kemikleri martınınki, bir de başı. Aralarında koyusu ve kızılı var. */
const DOVE_UP = [...GULL_UP, 0], HEAD = 18, PECK = new Float32Array(DOVE_UP.length * 3), DOVE = [[1, 1, 1], [0.8, 0.82, 0.88], [0.42, 0.43, 0.5], [0.95, 0.97, 1], [1, 0.99, 0.95], [0.7, 0.74, 0.84], [0.95, 0.62, 0.5]];
export const buildDove = (R, i) => ({ ...animal(R, 'guvercin', DOVE_UP, 0, DOVE[i % DOVE.length]), scale: 0.94 + (i * 7 % 5) * 0.03 });
/** Yerdeki güvercin: gövde lean kadar öne eğilir, baş nod kadar iner, look kadar yana bakar. */
export function poseDove(out, D, g, lift, lean, nod, look) { const o = D.base * 16; setRoot(out, o, g.x, g.y + lift, g.z, g.yaw, lean, 0, D.scale); PECK[HEAD] = nod; PECK[HEAD + 1] = look; solve(out, D.base, D.bones, PECK); hide(out, o + 16, 4); }
/** g: { x, y, z, yaw, bank, flap }; lift: yerden payı, perch: 1 tünekte. */
export function poseGull(out, D, g, lift, pitch, perch) {
  const o = D.base * 16, a = Math.sin(g.flap) * 0.62, b = Math.sin(g.flap - 0.9) * 0.55; setRoot(out, o, g.x, g.y + lift, g.z, g.yaw, pitch, perch ? 0 : g.bank, D.scale || 1);
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, j = 3 + i * 6; WING[j + 2] = s * (a + 0.12); WING[j + 5] = s * (b - 0.18); }
  solve(out, D.base, D.bones, WING); if (perch) hide(out, o + 16, 4); else hide(out, o + 80, 1);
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
      if (!seen || g.id >= flock.limit) { show(g, 0); continue; } g.wait += frameDt; if (g.wait < (far > 90 ? 0.045 : far > 40 ? 0.02 : 0)) continue; const dt = g.wait; g.wait = 0; g.t += dt; { const d = Math.hypot(cam.x - g.x, cam.y - g.y, cam.z - g.z); show(g, d > (g.lod > 2 ? 40 : 44) ? 3 : d > (g.lod > 1 ? 15 : 17) ? 2 : 1); } mesh.touch();
      if (g.perch && !g.air && (P.pos.x - g.x) ** 2 + (P.pos.z - g.z) ** 2 < flee * flee) { g.air = 0.001; g.back = r.range(18, 40); g.a = Math.atan2(g.x - center.x, g.z - center.z); sound('kanat', g.x, g.y, g.z, 1); }
      if (g.air) { g.back -= dt; fly(g, dt, t); continue; }
      if (Math.sin(g.t * 0.6) > 0.7) g.yaw += Math.sin(g.t * 3) * dt * 0.8; poseGull(mesh.boneData, g.d, g, 0.173, 0, 1);
    }
  };
  return flock;
}
