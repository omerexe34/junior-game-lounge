import { rng, clamp, damp, dampAngle, sat, wrap, TAU } from '../core/math.js';
import { posePerson, BONES } from './life-people.js';
import { hide } from './life-rig.js';
/**
 * Yayaların aklı. Rotada yürür, durur, sohbet eder; bisikletin yolunu kestirir ve hep kenara kaçar.
 * Konum her karede ground.collide ile duvardan, ground.height ile zeminden geçer; 0.55 m'den fazla düşülen yere adım atılmaz.
 */
const FAR = 92, RAD = 0.27, SAFE = 0.95;
const line = p => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)); return { p, s, L: s[s.length - 1] }; };

export function createWalkers({ ground, paths, D, mesh, sound, discs, say }) {
  const r = rng(2024), lines = paths.map(line).filter(l => l.L > 4), col = {}, info = {}, at = { x: 0, y: 0, z: 0, dx: 0, dz: 1 };
  /** Rota üzerindeki nokta ve yön. */
  function along(l, s) { let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; const a = l.p[i - 1], b = l.p[i], d = l.s[i] - l.s[i - 1] || 1, t = clamp((s - l.s[i - 1]) / d, 0, 1); at.x = a.x + (b.x - a.x) * t; at.y = a.y + (b.y - a.y) * t; at.z = a.z + (b.z - a.z) * t; at.dx = (b.x - a.x) / d; at.dz = (b.z - a.z) / d; return at; }
  const W = !lines.length ? [] : D.map((d, i) => ({ d, id: i, l: lines[i % lines.length], s: r() * lines[i % lines.length].L, dir: r.chance(0.5) ? 1 : -1, lat: r.range(-0.35, 0.35), x: 0, y: 0, z: 0, yaw: 0, v: 0, vx: 0, vz: 0, mode: 'walk', timer: r.range(4, 25), hopT: 0, mate: null, cool: 0, cheer: 0, honked: 0, stuck: 0, greet: r.range(2, 10), face: null, pace: d.speed * r.range(0.92, 1.1), rest: r.range(0.3, 1),
    walk: 0, run: 0, hop: 0, clap: 0, wave: 0, point: 0, talk: 0, fear: 0, look: 0, nod: 0, phase: r() * TAU, t: r() * 90, hopY: 0, seen: true, wClap: 0, wWave: 0, wPoint: 0, wTalk: 0, wFear: 0, act: 0 }));
  function put(w) { const a = along(w.l, w.s); w.x = a.x - a.dz * w.lat; w.z = a.z + a.dx * w.lat; ground.collide(w.x, w.z, RAD, a.y + 0.5, a.y + 1.6, col); if (col.hit) { w.x = a.x; w.z = a.z; } w.y = ground.height(w.x, w.z, a.y + 0.6); w.yaw = Math.atan2(a.dx * w.dir, a.dz * w.dir); w.v = w.vx = w.vz = 0; w.mode = 'walk'; w.mate = null; w.hopT = 0; w.stuck = 0; w.face = null; w.hopY = 0; }
  W.forEach(put);
  /** Duvara ve boşluğa saygılı adım. Dönüş: ilerleyebildi mi. */
  function move(w, dx, dz) {
    ground.collide(w.x + dx, w.z + dz, RAD, w.y + 0.45, w.y + 1.6, col); const nx = col.x, nz = col.z, h = ground.height(nx, nz, w.y + 0.62, info); if (h < w.y - 0.55 || h < 0.55) return false; const ok = Math.hypot(nx - w.x - dx, nz - w.z - dz) < 0.04 + Math.hypot(dx, dz) * 0.5; w.x = nx; w.z = nz; w.gy = h; w.mat = info.mat; return ok;
  }
  /** (nx,nz) yönünde d metre açık mı? */
  function free(w, nx, nz, d) { for (let k = 0.5; k <= d + 0.01; k += 0.5) { const x = w.x + nx * k, z = w.z + nz * k; ground.collide(x, z, RAD, w.y + 0.45, w.y + 1.6, col); if (col.hit && col.depth > 0.05) return k - 0.5; const h = ground.height(x, z, w.y + 0.8); if (Math.abs(h - w.y) > 0.6 || h < 0.55) return k - 0.5; } return d; }
  const near = { x: 0, z: 0, ex: 0, ez: 0 };
  /** Bisikletin kapladığı doğru parçasına (iki teker arası) en yakın nokta. */
  function bikeGap(P, w) { const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), h = P.mode === 'walk' ? 0 : 0.62, k = clamp((w.x - P.pos.x) * fx + (w.z - P.pos.z) * fz, -h, h); near.x = P.pos.x + fx * k; near.z = P.pos.z + fz * k; const dx = w.x - near.x, dz = w.z - near.z, d = Math.hypot(dx, dz); near.ex = d > 1e-3 ? dx / d : fz; near.ez = d > 1e-3 ? dz / d : -fx; return d; }

  function jump(w, nx, nz, dist, scared) { w.mode = 'hop'; w.hopT = 0; w.hopD = 0.42; w.vx = nx * dist / 0.42; w.vz = nz * dist / 0.42; w.scared = scared; w.mate = null; if (scared) sound('pat', w.x, w.y, w.z, 0.8); }
  /** Bisiklet üstüne geliyorsa en açık yana kaç. */
  function dodge(w, P, vx, vz, sp) {
    const ux = vx / sp, uz = vz / sp, rx = w.x - P.pos.x, rz = w.z - P.pos.z, front = rx * ux + rz * uz, side = rx * uz - rz * ux; if (front < -0.4 || front > sp * 1.05 + 1.2 || Math.abs(side) > 1.45) return false; if (P.pos.y > w.y + 2.3 || P.pos.y < w.y - 2.5) return false;
    let s = side >= 0 ? 1 : -1; const need = 1.75 - Math.abs(side), a = free(w, uz * s, -ux * s, need); if (a < need * 0.7 && front > 1) { const back = 1.75 + Math.abs(side), b = free(w, -uz * s, ux * s, back); if (b >= back * 0.8) { jump(w, -uz * s, ux * s, back, true); return true; } if (b > a + 1) s = -s; }
    const d = Math.max(0.4, s === (side >= 0 ? 1 : -1) ? a : 1); jump(w, uz * s, -ux * s, Math.max(d, 0.5), true); return true;
  }
  /** Kesin kural: bisiklet hiçbir yayanın içine giremez; yaya çevredeki en yakın boş yere sıyrılır. */
  function clear(w, P, dt) {
    if (P.pos.y > w.y + 1.75 || P.pos.y < w.y - 1.6) return; const d = bikeGap(P, w), min = P.mode === 'walk' ? 0.62 : SAFE; if (d >= min) return; const a0 = Math.atan2(near.ex, near.ez), nx = near.x, nz = near.z;
    for (let k = 0; k < 9; k++) { const a = a0 + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.62, tx = nx + Math.sin(a) * min, tz = nz + Math.cos(a) * min; ground.collide(tx, tz, RAD * 0.9, w.y + 0.45, w.y + 1.6, col); if (col.hit) continue; const h = ground.height(tx, tz, w.y + 0.9); if (Math.abs(h - w.y) > 0.8 || h < 0.55) continue; const m = Math.hypot(tx - w.x, tz - w.z), q = k < 2 ? 1 : Math.min(1, 14 * dt / Math.max(m, 1e-3)); w.x += (tx - w.x) * q; w.z += (tz - w.z) * q; w.gy = ground.height(w.x, w.z, w.y + 0.9); return; }
  }
  /** Uzakta kalanı, oyuncunun yakınında ama gözden ırak bir rotaya taşır: kasaba hep dolu görünür. */
  function recycle(w, P, cam) {
    for (let n = 0; n < 5; n++) { const l = r.pick(lines), s = r() * l.L, a = along(l, s), d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z); if (d < 26 || d > 74 || Math.abs(a.y - P.pos.y) > 16) continue; const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], vx = a.x - e[12], vz = a.z - e[14], dc = Math.hypot(vx, vz); if ((vx * fx + vz * fz) / dc > 0.45 && dc < 60) continue; let crowd = 0; for (const o of W) if (o !== w && Math.hypot(o.x - a.x, o.z - a.z) < 9) crowd++; if (crowd > 1) continue; w.l = l; w.s = s; w.dir = r.chance(0.5) ? 1 : -1; put(w); return; }
  }
  let turn = 0;
  const api = {
    list: W,
    /** Çevredekiler alkışlar. */
    applaud(P, power) { let n = 0; for (const w of W) { const d = Math.hypot(w.x - P.pos.x, w.z - P.pos.z); if (d > 30 || Math.abs(w.y - P.pos.y) > 9 || w.mode === 'hop') continue; w.cheer = 2 + power * 1.6 + r(); w.face = P.pos; if (!n++) sound('alkis', w.x, w.y + 1, w.z, 0.6 + 0.4 * power); if (n < 4 && r.chance(0.35 + 0.4 * power)) say('alkis', w, n === 1); } return n; },
    pity(P) { let n = 0; for (const w of W) { const d = Math.hypot(w.x - P.pos.x, w.z - P.pos.z); if (d > 20 || Math.abs(w.y - P.pos.y) > 6) continue; w.act = 2.4; w.actK = 'fear'; w.face = P.pos; if (n++ < 2) say('kaza', w, n === 1); } },
    /** Zil: öndekiler baştan kenara çekilir. */
    bell(P) { for (const w of W) { const dx = w.x - P.pos.x, dz = w.z - P.pos.z, d = Math.hypot(dx, dz), f = dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw); if (w.mode === 'hop' || d > 22 || f < 1 || Math.abs(dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) > 2.2 || Math.abs(w.y - P.pos.y) > 3) continue; const s = dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw) >= 0 ? 1 : -1, nx = Math.cos(P.yaw) * s, nz = -Math.sin(P.yaw) * s, m = free(w, nx, nz, 1.2); if (m >= 0.5) jump(w, nx, nz, m, false); w.act = 1.2; w.actK = 'wave'; w.face = P.pos; } },
    update(dt, P, cam, traffic) {
      const vx = P.vel?.x || 0, vz = P.vel?.z || 0, sp = Math.hypot(vx, vz), riding = P.mode !== 'walk' && sp > 1.6, cx = cam.position.x, cz = cam.position.z; turn = (turn + 1) % Math.max(1, W.length);
      for (const w of W) {
        const dx = P.pos.x - w.x, dz = P.pos.z - w.z, d = Math.hypot(dx, dz), dc = Math.hypot(cx - w.x, cz - w.z), seen = dc < FAR; w.t += dt; if (w.id === turn && d > FAR + 6 && dc > FAR) recycle(w, P, cam);
        w.coarse = dc > mesh.coarseAt * (w.coarse ? 0.92 : 1); mesh.show(w.d.id, seen, w.coarse); if (seen !== w.seen) { w.seen = seen; if (!seen) hide(mesh.boneData, w.d.base * 16, BONES); }
        w.cool -= dt; w.honked -= dt; w.greet -= dt; w.cheer -= dt; w.act -= dt; const aware = d < 24 && Math.abs(P.pos.y - w.y) < 5; let tx = 0, tz = 0, face = null;
        // 1) Tehlike
        if (riding && aware && w.mode !== 'hop' && dodge(w, P, vx, vz, sp)) { if (w.cool < 0) { w.cool = 5; if (r.chance(0.8)) say('yakin', w, true); } w.after = 1.1 + r(); }
        else if (w.mode !== 'hop' && traffic && w.honked > 0) { const c = nearest(traffic.cars, w); if (c) { const s = (w.x - c.x) * c.c - (w.z - c.z) * c.sn >= 0 ? 1 : -1; if (free(w, c.c * s, -c.sn * s, 1) >= 1) jump(w, c.c * s, -c.sn * s, 1.6, false); else jump(w, -c.c * s, c.sn * s, 2.4, false); w.honked = 0; } }
        // 2) Hareket
        if (w.mode === 'hop') {
          w.hopT += dt; const k = w.hopT / w.hopD; move(w, w.vx * dt, w.vz * dt); w.hopY = k < 1 ? 4 * k * (1 - k) * (w.scared ? 0.3 : 0.1) : 0; if (k >= 1) { w.mode = 'stand'; w.timer = w.scared ? w.after || 1.2 : 0.3; if (w.scared) { w.act = w.timer; w.actK = r.chance(0.6) ? 'point' : 'fear'; w.face = P.pos; } w.scared = false; }
        } else if (w.mode === 'stand' || w.mode === 'chat') {
          w.timer -= dt; w.v = damp(w.v, 0, 9, dt); if (w.mode === 'chat') { face = w.mate; if (!w.mate || w.mate.mate !== w || Math.hypot(w.mate.x - w.x, w.mate.z - w.z) > 2.6) w.timer = 0; } if (w.timer < 0) { if (w.mate) { w.mate.mate = null; w.mate.mode = 'walk'; w.mate.timer = r.range(12, 30); w.mate = null; } w.mode = 'walk'; w.timer = r.range(8, 34); }
        } else {
          const a = along(w.l, clamp(w.s + w.dir * 0.9, 0, w.l.L)), gx = a.x - a.dz * w.lat, gz = a.z + a.dx * w.lat, ex = gx - w.x, ez = gz - w.z, e = Math.hypot(ex, ez); const slow = w.cheer > 0 || w.act > 0 ? 0 : 1; w.v = damp(w.v, w.pace * slow, 5, dt);
          if (e > 0.05) { tx = ex / e; tz = ez / e; const m = w.v * dt; const x0 = w.x, z0 = w.z; const ok = move(w, tx * m, tz * m); w.stuck = slow && Math.hypot(w.x - x0, w.z - z0) < m * 0.25 ? w.stuck + dt : ok ? 0 : w.stuck; }
          if (e < 1.5) w.s += w.dir * w.v * dt * (e < 0.6 ? 0.6 : 1.05); if (w.stuck > 1.2) { w.stuck = 0; w.dir *= -1; w.lat = 0; w.s = clamp(w.s + w.dir * 1.2, 0, w.l.L); if (e > 3 && dc > 45) put(w); }
          if (w.s <= 0.02 || w.s >= w.l.L - 0.02) { w.s = clamp(w.s, 0.03, w.l.L - 0.03); w.dir *= -1; w.lat = r.range(-0.35, 0.35); if (w.mat !== 'asphalt') { w.mode = 'stand'; w.timer = r.range(2, 7) * w.rest + 1; } }
          w.timer -= dt; if (w.timer < 0) { w.timer = r.range(8, 30); if (w.mat !== 'asphalt' && !w.d.armUp) { w.mode = 'stand'; w.timer = r.range(2, 6); } }
          if (!w.mate && w.mat !== 'asphalt' && (w.id + turn) % 7 === 0) for (const o of W) if (o !== w && o.mode === 'walk' && !o.mate && o.mat !== 'asphalt' && Math.abs(o.x - w.x) < 1.7 && Math.abs(o.z - w.z) < 1.7 && Math.abs(o.y - w.y) < 0.5 && w.chatT !== o.id) { w.mode = o.mode = 'chat'; w.mate = o; o.mate = w; w.timer = o.timer = r.range(6, 15); w.chatT = o.id; o.chatT = w.id; w.lead = 1; o.lead = 0; break; }
        }
        clear(w, P, dt); w.y = damp(w.y, w.gy ?? w.y, 16, dt); if (Math.abs((w.gy ?? w.y) - w.y) > 0.8) w.y = w.gy;
        // 3) Tavır
        if (w.greet < 0 && d < 4.2 && sp < 1.2 && Math.abs(P.pos.y - w.y) < 1.5 && w.mode !== 'hop') { w.greet = r.range(14, 30); if (P.mode !== 'crash') { w.face = P.pos; w.act = 2.2; w.actK = 'wave'; if (w.mode === 'walk') { w.mode = 'stand'; w.timer = 2.6; } say('selam', w, false); } } else if (w.d.voice === 'simitci' && w.greet < -6 && d < 18) { w.greet = r.range(10, 20); say('selam', w, false); }
        if (w.act > 0 || w.cheer > 0) face = w.face; const moving = w.mode === 'walk' && w.v > 0.2, want = face ? Math.atan2(face.x - w.x, face.z - w.z) : moving ? Math.atan2(tx, tz) : w.yaw; w.yaw = dampAngle(w.yaw, want, face ? 7 : 6, dt); if (!seen) continue;
        const act = w.act > 0 ? w.actK : ''; w.walk = damp(w.walk, moving ? sat(w.v / (w.d.scale * 1.05)) : 0, 9, dt); w.run = damp(w.run, sat((w.v - 1.9) / 2), 8, dt); w.hop = damp(w.hop, w.mode === 'hop' && w.scared ? 1 : 0, 16, dt); w.clap = damp(w.clap, w.cheer > 0 ? 1 : 0, 8, dt); w.wave = damp(w.wave, act === 'wave' && w.cheer < 0 ? 1 : 0, 7, dt); w.point = damp(w.point, act === 'point' ? 1 : 0, 8, dt); w.fear = damp(w.fear, act === 'fear' ? 1 : 0, 8, dt); w.talk = damp(w.talk, w.mode === 'chat' && Math.sin(w.t * 0.9 + (w.lead ? 0 : Math.PI)) > -0.15 ? 1 : 0, 4, dt);
        const head = aware && d > 0.4 && (sp > 1 || w.act > 0) ? clamp(wrap(Math.atan2(dx, dz) - w.yaw), -1.15, 1.15) : w.mode === 'stand' ? Math.sin(w.t * 0.5 + w.id) * 0.6 : 0; w.look = damp(w.look, head, 6, dt); w.nod = damp(w.nod, aware && P.pos.y > w.y + 2 ? -0.35 : w.d.held[1] === 'telefon' && w.mode === 'stand' && !act ? 0.3 : 0, 5, dt);
        w.phase += w.v * dt / (w.d.scale * 0.23) * (w.walk > 0.05 ? 1 : 0); const y = w.y; w.y += w.hopY; posePerson(mesh.boneData, w.d, w); w.y = y; if (dc < 45) discs.put(w.x, w.y, w.z, 0.3 * w.d.scale, 0.26 * w.d.scale, w.yaw, 1 - w.hopY * 2);
      }
    },
  };
  function nearest(cars, w) { let b = null, m = 9; for (const c of cars) { const d = Math.hypot(c.x - w.x, c.z - w.z); if (d < m) { m = d; b = c; } } return b; }
  return api;
}
