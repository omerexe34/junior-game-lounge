import { clamp, damp, dampAngle, lerp, smooth, wrap } from '../core/math.js';
import { t } from '../i18n/index.js';
import { ACTS, HIP, RISE, act, createSit } from '../models/sit.js';
import { MAN, TALL, createSight, past } from './gorus.js';
import { createSeats } from './oturak.js';
import { createEye } from './telefon-goz.js';
import { READ, thing } from './telefon.js';

/**
 * Oturma ve izleme. Yayan oyuncu bir oturağın yanına gelince öneri "Sit" olur: sürücü son adımları kendisi atar, döner, oturur; bisiklet bırakıldığı yerde bekler.
 *   phase: 'off' | 'push' (indi, bisikleti ayağın yerinden itiyor) | 'go' (yürüyor) | 'turn' | 'seat' | 'rise'
 * Otururken fizik işlemez (step onun yerine çağrılır), kamera sakindir: parmakla dönülür, yaklaştırınca oturanın gözüne geçer ve geçen sürücüleri televizyondaki gibi izler.
 * Duruş models/sit.js'te, yerler oturak.js'te, ekranı ui/oturma.js'te. Arkadaşa ağdan giden tek şey P.crouch'tur (yayan kullanılmayan dört bit): tavrın sırası.
 */
const PACE = 1.35, STILL = 1, FAR = 2.7, SIDE = 0.42, WIDE = 54 * Math.PI / 180, ORBIT = 1.7; // m/s; m/s: bundan yavaş süren de oturabilir; m: kameranın uzaklığı, yana payı; rad: dikey görüş; parmağın döndürme gücü
const SEE = 150, CROWD = 32, SUN = 5; // m: izlenecek sürücü, izlenecek kasabalı; dinlenirken güneş bu kadar kat hızlı yürür
const LIFTS = [0.32, 0.85, 1.4], PITCH = -0.2, DIP = 0.26; // m, rad: kamera bankın arkasındaki çitin üstünden bakar; arkası insanla doluysa (tribün) daha yukarıdan, metre başına bu kadar aşağı eğik
const ASIDE = 1.8, AHEAD = 5, NEARBY = 1.4; // m: kameranın yanında ve önünde açık olması istenen; bundan yakın yaprak ekranı kaplar
const WIDER = 1.3, OWN = 1.6; // bundan çok yaklaştırılmış sayılır; bu yakınlıkta kamera oturanın gözündedir, arası parmağı izler
const BINS = 144, BIN = Math.PI * 2 / BINS, SLOPE = 2.1; // çevrenin dilimleri; m/rad: kamera dönerken engele bu kadar yumuşak yaklaşır
const WINDOW = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9], SHOW = 90, HID = 0.45; // rad: karenin eni; m: izlerken önünü kesenlerin arandığı çevre; sn: bu kadar kapalı kalan sürücü için göz yer değiştirir
const PERCH = [[0, 0.55, 0], [0.75, 0.25, 0.1], [-0.75, 0.25, 0.1], [0, 1.1, 0.2], [0.6, 0.9, 0.6], [-0.6, 0.9, 0.6], [0, 1.7, 0.3]]; // m: yana, yukarı, öne; izlerken gözün kayabileceği yerler

const ZERO = { x: 0, y: 0, z: 0 };
export function createOturma({ camera, ground, world, life, player: P, ph, avatar, cam, bus, view, tel, others, room, closed = () => false, cat = life?.cats, sight = createSight({ ground, world }) }) {
  const seats = createSeats({ ground, world, sight }), sit = avatar.sit = createSit(), eye = createEye(), target = thing(), probe = thing(), pivot = { x: 0.5, y: 0.5, z: 0.5 }, hit = {}, seatOf = { h: 0.455, x: 0.5, y: 0.5, z: 0.5 };
  let phase = 'off', q = null, offer = null, scan = 0.001, tm = 0.001, leg = 0, late = 3.6, push = 0.001, pushT = 0.001, blend = 0.001, inn = 0.001, room0 = FAR, code = act.rest, codeT = 6.5, clapT = 0.001, following = false, seen = false, want = false, show = false, lostT = 0.001, held = 0.001, busyT = 0.001, hour = false;

  /** Yerde şimdi biri var mı: yanından geçen kasabalı, ayakta duran ya da oturan arkadaş. */
  const taken = (s, x, y, z) => { const a = x - s.x, b = z - s.z, c = x - s.fx, d = z - s.fz; return Math.abs(y - s.y) < 1.2 && (a * a + b * b < 0.2 || c * c + d * d < 0.2); };
  function busy(s) { const L = others()?.list; if (L) for (const o of L) { const v = o.r?.track.view; if (v && !v.hidden && taken(s, v.x, v.y, v.z)) return true; } const W = life?.walkers?.list; if (W) for (let i = 0; i < W.length; i++) if (!W[i].gone && taken(s, W[i].x, W[i].y, W[i].z)) return true; return false; }
  const able = () => (P.mode === 'walk' ? P.grounded : P.mode === 'ride' && P.grounded && Math.abs(P.speed) < STILL);
  /** Ekrandaki öneri: { text, run } ya da null. */
  const prompt = { get text() { return t('Sit'); }, run: () => begin() };

  /** Yol: oturağa kadar ara duraklar; from: bisikletin üstünden inilen yer ve itme payı. */
  const route = []; const from0 = { x: 0.5, z: 0.5, bx: 0.5, bz: 0.5, by: 0.5 };
  function begin(s = offer) {
    if (phase !== 'off' || !s || !able()) return false; const riding = P.mode === 'ride', plan = riding ? seats.leave(s, P) : null; if (riding ? !plan : !seats.walk(s, P)) { offer = null; return false; } // yolu olmayan oturak için bisikletten inilmez
    route.length = 0; for (const p of riding ? plan.path : seats.path) route.push(p); push = 0; if (riding) { P.speed = 0; if (!ph.dismount(plan)) return false; push = plan.roll; const B = P.bikePos; from0.x = P.pos.x; from0.z = P.pos.z; from0.bx = B.x; from0.by = B.y; from0.bz = B.z; P.yaw = P.bikeYaw; pushT = 0.3 + Math.abs(push) * 0.75; }
    let l = 0, x = P.pos.x + Math.sin(P.yaw) * push, z = P.pos.z + Math.cos(P.yaw) * push; for (const p of route) { l += Math.hypot(p[0] - x, p[1] - z); x = p[0]; z = p[1]; } l += Math.hypot(s.sx - x, s.sz - z); late = 2.4 + route.length * 0.3 + l / PACE * 1.2;
    q = s; leg = 0; phase = push ? 'push' : 'go'; tm = 0; offer = null; bus.emit('sit', { what: 'go' }); return true;
  }
  /** Bisiklet ayağın yerindeydi: yanında yürüyerek ekseni boyunca iter. */
  function shove(dt) {
    const k = smooth(0, 1, tm / pushT), d = push * k, B = P.bikePos, s = Math.sin(P.bikeYaw), c = Math.cos(P.bikeYaw), was = (B.x - from0.bx) * s + (B.z - from0.bz) * c, x = B.x, z = B.z; B.x = from0.bx + s * d; B.z = from0.bz + c * d; const yf = ground.height(B.x + s * 0.55, B.z + c * 0.55, from0.by + 0.5), yr = ground.height(B.x - s * 0.55, B.z - c * 0.55, from0.by + 0.5); B.y = damp(B.y, (yf + yr) / 2, 20, dt); P.bikePitch = Math.atan2(yf - yr, 1.1);
    P.wheelF += (d - was) / 0.36; P.wheelR += (d - was) / 0.36; const p = P.pos; p.x += B.x - x; p.z += B.z - z; const g = ground.height(p.x, p.z, p.y + 0.26); if (g > p.y - 0.4) p.y = damp(p.y, g, 20, dt); P.yaw = P.bikeYaw; P.walk.turn = 0; P.walk.speed = damp(P.walk.speed, dt > 0 ? Math.abs(d - was) / dt : 0, 14, dt); if (k >= 1) { phase = 'go'; tm = 0; }
  }
  /** Bir adım: hedefe doğru; duvardan sıyrılır, yeri izler. Kalan yolu verir. */
  function pace(dt, x, z, v) {
    const p = P.pos, W = P.walk, dx = x - p.x, dz = z - p.z, d = Math.sqrt(dx * dx + dz * dz), old = P.yaw, step = q.tip === 'tribun' ? 0.44 : 0.3; if (d > 0.12) P.yaw = dampAngle(P.yaw, Math.atan2(dx, dz), 11, dt); W.turn = dt > 0 ? wrap(P.yaw - old) / dt : 0; W.speed = damp(W.speed, v, 9, dt);
    const m = Math.min(d, W.speed * dt); if (d > 1e-4) { let nx = p.x + dx / d * m, nz = p.z + dz / d * m; ground.collide(nx, nz, 0.24, p.y + step + 0.08, p.y + 1.7, hit); if (hit.hit) { nx = hit.x; nz = hit.z; } p.x = nx; p.z = nz; }
    const g = ground.height(p.x, p.z, p.y + step); if (g > p.y - step - 0.15) p.y = damp(p.y, g, 20, dt); /* döşemeler arasındaki yarıktan aşağı inmez */ return Math.hypot(x - p.x, z - p.z);
  }
  function settle() { const s = q; gather(); phase = 'seat'; tm = 0; sit.h = s.h; sit.back = s.back; code = act.rest; codeT = 5 + Math.random() * 4; clapT = 0; seatOf.h = s.h; seatOf.x = s.x; seatOf.y = s.sy; seatOf.z = s.z; view.seat = seatOf; following = seen = want = false; inn = 0; post = null; perch.x = perch.y = perch.z = 0; aimAt(0); frame0(); if (cat?.visit) cat.visit(s.fx + Math.sin(s.yaw) * 0.5 + Math.cos(s.yaw) * 0.8, s.sy, s.fz + Math.cos(s.yaw) * 0.5 - Math.sin(s.yaw) * 0.8); bus.emit('sit', { what: 'down' }); }
  /** Kalk. Yürürken çağrılırsa vazgeçer. */
  function stand() { if (phase === 'go' || phase === 'turn' || phase === 'push') return off(); if (phase !== 'seat') return; unwatch(); P.yaw = eye.yaw; cam.snap(P); P.yaw = q.yaw; /* yayanın kamerası bakılan yöne kurulur */ phase = 'rise'; tm = 0; P.crouch = 0; cat?.leave?.(); bus.emit('sit', { what: 'up' }); }
  function off() { if (phase === 'off') return; if (view.seat) { view.seat = null; view.star = null; if (!tel?.up) { view.zoom = 1; world.setZoom?.(1); } cat?.leave?.(); } if (show) endShow(); phase = 'off'; following = want = false; post = null; sit.k = sit.w = sit.hand = 0; sit.going = false; blend = 0; P.crouch = 0; P.walk.speed = P.walk.turn = 0; q = null; scan = 0.3; flowOn(false); }
  const flowOn = on => { if (hour !== on && world.env) { hour = on; world.env.pace = on ? SUN : 1; } };

  /** Fizik adımının yerine: yürüyüş, dönüş, oturuş. inp: oyuncunun girdisi (çubuk kalkma demektir). */
  function step(dt, inp, dev = null) {
    if (dev && phase === 'seat') { if (dev.lookX || dev.lookY) turn(dev.lookX / 700, dev.lookY / 700); if (dev.zoom && dev.zoom !== 1) pinch(1 / dev.zoom); dev.lookX = dev.lookY = 0; dev.zoom = 1; } // fare ve oyun kolu
    if (P.mode !== 'walk') return off(); const p = P.pos, W = P.walk; tm += dt; const push = Math.hypot(inp.steer || 0, inp.moveY || 0) > 0.5 || inp.jump; held = push && !tel?.up ? held + dt : 0; W.grounded = P.grounded = true; W.vy = 0; W.run = false;
    if (phase === 'push') { if (held > 0.12 && tm > 0.35) return off(); shove(dt); } else if (phase === 'go') { // son adımlar; çubuğa dokunan vazgeçmiştir
      if (held > 0.12 && tm > 0.35 || tm > late) return off(); if (leg < route.length) { if (pace(dt, route[leg][0], route[leg][1], PACE) < 0.05) leg++; } else { const d = pace(dt, q.sx, q.sz, clamp(Math.hypot(q.sx - p.x, q.sz - p.z) * 3.2, 0.4, PACE)); if (d < 0.05) { phase = 'turn'; tm = 0; } }
    } else if (phase === 'turn') { const e = wrap(q.yaw - P.yaw), m = clamp(e * 7, -4.6, 4.6) * dt; P.yaw += Math.abs(m) > Math.abs(e) ? e : m; W.turn = dt > 0 ? m / dt : 0; W.speed = damp(W.speed, Math.abs(e) > 0.25 ? 0.5 : 0, 10, dt); p.x = damp(p.x, q.sx, 9, dt); p.z = damp(p.z, q.sz, 9, dt); if (Math.abs(e) < 0.06) { P.yaw = q.yaw; settle(); } }
    if (phase === 'seat' || phase === 'rise') {
      if (Math.hypot(p.x - q.x, p.z - q.z) > 1.2 || Math.abs(p.y - q.sy) > 0.4) return off(); // ışınlandı
      const up = phase === 'rise'; if (!up && held > 0.1 && tm > 0.6) { stand(); return; } if (busyT > 0) busyT -= dt; sit.update(dt, !up, tel?.up ? act.rest : code); const k = smooth(0.05, 0.8, sit.k); p.x = lerp(q.sx, q.fx, k); p.z = lerp(q.sz, q.fz, k); p.y = q.sy; W.speed = damp(W.speed, 0, 9, dt); W.turn = 0; P.yaw = q.yaw; if (!up) manners(dt);
      if (up && sit.k <= 0) return off();
    }
    P.vel.set(phase === 'go' ? Math.sin(P.yaw) * W.speed : 0, 0, phase === 'go' ? Math.cos(P.yaw) * W.speed : 0); P.speed = W.speed;
  }
  /** Arada bir tavır değiştirir: çoğu zaman oturur, bazen içer, telefonuna bakar, etrafa bakınır. Alkış öne geçer. */
  function manners(dt) {
    if (clapT > 0) { clapT -= dt; code = act.clap; if (clapT <= 0) { code = act.rest; codeT = 3; } } else if ((codeT -= dt) < 0) {
      const r = Math.random(), was = code; code = was >= act.drink ? act.rest : r < 0.2 ? act.back : r < 0.42 ? act.lean : r < 0.58 ? act.look : r < 0.74 ? (closed() ? act.lean : act.drink) : r < 0.9 ? act.phone : act.rest; codeT = code === act.drink ? 3.4 : code === act.phone ? 9 + Math.random() * 5 : 8 + Math.random() * 9;
    }
    P.crouch = (tel?.up ? act.phone : code) / 15; flowOn(sit.k >= 1 && !room());
  }

  /* ---- Kamera ---- */
  let lift = LIFTS[0], view0 = 0.001, view1 = PITCH; const edge = new Float32Array(BINS), edgeP = new Float32Array(BINS).fill(9), leafy = []; let slim = FAR;
  /** Yerin çevresindeki çalılar, taçlar, duran seyirciler ve bezler otururken bir kez toplanır: çarpışmazlar ama kamera hiçbirinin içinde kalmasın. */
  function gather() { sight.near(q.x, q.sy + 1, q.z, FAR + AHEAD, leafy, 4); far.length = 0; }
  const hinge = () => { pivot.x = q.x + Math.sin(q.yaw) * 0.1; pivot.y = q.sy + q.h + 0.78; pivot.z = q.z + Math.cos(q.yaw) * 0.1; }, tip = l => PITCH - (l - LIFTS[0]) * DIP;
  /** Bakışın başı: oturanın omzunun üstünden, iki yanı ve önü en açık yönden, oturağın yönünden en çok bir radyan uzağa. Arkası kapalıysa kamera yükselir; o da olmazsa kendi gözünden karşıya bakar. */
  function frame0() {
    let best = 0, top = -9, up = LIFTS[0], room = 0; hinge(); for (const l of LIFTS) { lift = l; for (const o of [0.45, -0.45, 0.2, -0.2, 0.7, -0.7, 0.95, -0.95]) { const y = q.yaw + o, f = Math.min(FAR, tidy(y, tip(l))), d = f * 1.2 - Math.abs(o) * 0.45 - (l - LIFTS[0]) * 0.5 - cramped(y, tip(l), f) - (f < 0.9 ? 1.5 : 0); if (d > top) { top = d; best = o; up = l; room = f; } } if (top > 1.9) break; }
    lift = up; if (room < 0.8) { best = 0; lift = LIFTS[0]; } view0 = q.yaw + best; view1 = tip(lift); eye.aspect = camera.aspect; eye.start(view0, view1); edgeP.fill(9); for (let i = 0; i < BINS; i++) edge[i] = tidy(i * BIN, edgeP[i] = view1); room0 = clamp(ease(view0, view1), 0.05, FAR);
  }
  /** Kameranın yeri (d kadar geride) spot'a yazılır. */
  const spot = { x: 0.5, y: 0.5, z: 0.5 }; function seatCam(yaw, pitch, d) { const c = Math.cos(pitch), u = d / FAR; spot.x = pivot.x - Math.sin(yaw) * c * d - Math.cos(yaw) * SIDE * u; spot.y = pivot.y - Math.sin(pitch) * d + lift * u; spot.z = pivot.z - Math.cos(yaw) * c * d + Math.sin(yaw) * SIDE * u; return spot; }
  /** Kameranın iki yanı ve önü: dibindeki direk, bez ya da insan görüşün yarısını kapatacaksa, karşısını biri örtecekse o yan ucuza gitmez. */
  function cramped(yaw, pitch, d) {
    const c = Math.cos(pitch), { x, y, z } = seatCam(yaw, pitch, d), dy = Math.sin(pitch); let k = 0; for (const a of [0.62, 0.34, -0.34, -0.62]) { const dx = Math.sin(yaw + a) * c, dz = Math.cos(yaw + a) * c; k += 1 - Math.min(ASIDE, ground.ray(x, y, z, dx, dy, dz, ASIDE, 0.1), ground.shade(x, y, z, dx, dy, dz, ASIDE), sight.hit(leafy, x, y, z, dx, dy, dz, ASIDE)) / ASIDE; }
    for (const a of [0.36, 0.18, 0, -0.18, -0.36]) { const dx = Math.sin(yaw + a) * 0.99, dz = Math.cos(yaw + a) * 0.99, l = d + AHEAD; if (sight.hit(leafy, x, y, z, dx, -0.13, dz, l) < l) k += 0.7; } return k * 0.6;
  }
  /** Karenin ne kadarını NEARBY'den yakın yaprak kaplıyor (0..1)? */
  function leaves(yaw, pitch, d) { let n = 0; const { x, y, z } = seatCam(yaw, pitch, d); for (const v of [-0.3, 0, 0.3]) { const c = Math.cos(pitch + v), dy = Math.sin(pitch + v); for (const a of WINDOW) if (sight.hit(leafy, x, y, z, Math.sin(yaw + a) * c, dy, Math.cos(yaw + a) * c, NEARBY) < NEARBY) n++; } return n / 21; }
  /** Başın yanından geriye, duran engellere kadar; dibi yaprak dolu kalıyorsa daha yakın. */
  function tidy(yaw, pitch) { let d = back(yaw, pitch), l = leafy.length ? leaves(yaw, pitch, d) : 0, best = d; for (let e = d; l > 0.3 && e > 0.05;) { e = Math.max(0, e - 0.45); const k = leaves(yaw, pitch, e); if (k < l - 0.05) { l = k; best = e; } } return best; }
  /** Başın yanından geriye, engele kadar (m, en çok FAR). */
  function back(yaw, pitch) { const c = Math.cos(pitch), rx = -Math.cos(yaw) * SIDE, rz = Math.sin(yaw) * SIDE; let dx = -Math.sin(yaw) * c * FAR + rx, dy = -Math.sin(pitch) * FAR + lift, dz = -Math.cos(yaw) * c * FAR + rz; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; return Math.max(0, Math.min(ground.ray(pivot.x, pivot.y, pivot.z, dx, dy, dz, l + 0.3, 0.16), ground.shade(pivot.x, pivot.y, pivot.z, dx, dy, dz, l + 0.3), sight.hit(leafy, pivot.x, pivot.y, pivot.z, dx, dy, dz, l + 0.3)) - 0.3) / l * FAR; }
  /** Yanından geçen kasabalıya kadar: r kalınlığında. */
  function passer(yaw, pitch, r) { const W = life?.walkers?.list; let l = FAR + 0.3; if (!W || !W.length) return FAR; const c = Math.cos(pitch), dx = -Math.sin(yaw) * c, dy = -Math.sin(pitch), dz = -Math.cos(yaw) * c; for (let i = 0; i < W.length; i++) { const w = W[i]; if (!w.gone && Math.abs(w.x - pivot.x) < 5 && Math.abs(w.z - pivot.z) < 5) l = past(pivot.x, pivot.y, pivot.z, dx, dy, dz, l, w.x, w.y, w.z, r, TALL); } return Math.max(0, l - 0.3); }
  /**
   * Bu yönde kameranın uzaklığı. Engel dönülen yönde beklenir: çevre BINS dilime bölünmüştür, her dilimin payı bir kez ölçülür (bakışın eğimi değişince karede birkaçı yenilenir) ve kamera engele varmadan radyan başına en çok SLOPE yaklaşır; hiçbir karede sıçramaz. İki dilimin arasına sığan ince direk (şemsiye, lamba) dönerken geçip gider; bakış onun üstünde durursa kamera öne yumuşakça geçer (slim).
   */
  function ease(yaw, pitch, dt = 9) {
    let d = slim = damp(slim, back(yaw, pitch), 8, dt), left = 7; const m = Math.round(yaw / BIN); for (let n = 0; n < 55; n++) { const j = m + (n % 2 ? (n + 1) / 2 : -n / 2), i = (j % BINS + BINS) % BINS, w = Math.abs(j * BIN - yaw) * SLOPE; if (w >= d && n > 2) break; if (left && Math.abs(edgeP[i] - pitch) > 0.05) { left--; edge[i] = tidy(j * BIN, edgeP[i] = pitch); } if (edge[i] + w < d) d = edge[i] + w; } return d;
  }
  let soft = FAR; // geçen kasabalıya payı: sıçramadan
  /** cam.update'ten sonra, telefondan önce: kamerayı oturanın yanına alır. */
  function look(dt, real) {
    if (phase !== 'seat' && phase !== 'rise') return; const down = phase === 'seat', L = tel?.up; blend = clamp(blend + (down ? real / 1 : -real / (RISE * 0.9)), 0, 1); hinge(); if (down) track(real); if (eye.want < 1) eye.want = 1; // otururken en geniş 1x
    const to = !down ? 0 : following || want ? 1 : clamp(Math.log(Math.max(1, eye.zoom)) / Math.log(OWN), 0, 1); inn += clamp(to - inn, -real / 0.55, real / 0.55); if (post) inn = 1; const k = inn * (1.6 - 0.6 * inn), b = smooth(0, 1, blend); // parmak kıpırdadığı anda resim de kıpırdar
    perch.x = damp(perch.x, following ? goal.x : 0, 3.2, real); perch.y = damp(perch.y, following ? goal.y : 0, 3.2, real); perch.z = damp(perch.z, following ? goal.z : 0, 3.2, real); const bx = post ? post.x : pivot.x + perch.x, by = post ? post.y : pivot.y + perch.y, bz = post ? post.z : pivot.z + perch.z;
    eye.aspect = camera.aspect; eye.update(real, following && seen ? target : null, bx, by, bz, 0); const yaw = eye.lookYaw, pitch = eye.lookPitch; let x = bx, y = by, z = bz;
    if (k < 1) { const free = ease(yaw, pitch, real), hard = passer(yaw, pitch, MAN); soft = damp(soft, passer(yaw, pitch, MAN + 0.5), 7, real); room0 = Math.min(free, damp(room0, free, 2.4, real)); const p = seatCam(yaw, pitch, Math.min(room0, soft, hard) * (1 - k)); x = p.x + (bx - pivot.x) * k; y = p.y + (by - pivot.y) * k; z = p.z + (bz - pivot.z) * k; const g = ground.height(x, z, Math.max(y + 0.02, Math.min(y + 0.4, pivot.y + 0.25))) + 0.22; /* başının üstündeki tente yer sayılmaz */ if (y < g) y = g; if (ground.inside(x, y, z)) { x = pivot.x; y = pivot.y; z = pivot.z; room0 = 0; } }
    const C = camera.position; C.set(lerp(C.x, x, b), lerp(C.y, y, b), lerp(C.z, z, b)); aim.set(eye.lookPitch, eye.lookYaw + Math.PI, 0); quat.setFromEuler(aim); camera.quaternion.slerp(quat, b); camera.fov = lerp(camera.fov, lerp(WIDE, eye.fov, k) * 57.2958, b); camera.updateProjectionMatrix();
    const head = Math.hypot(C.x - pivot.x, C.y - pivot.y, C.z - pivot.z); avatar.rider.group.visible = head > (inn > 0 && !post ? 0.85 : 0.62); if (!L) { const zoom = down ? Math.max(1, lerp(1, eye.zoom, k)) : 1; view.zoom = zoom; world.setZoom?.(zoom); view.star = following && target.kind === 'rider' ? target.ref : null; }
    const a = wrap((L ? tel.eye.yaw : post && seen ? Math.atan2(target.x - pivot.x, target.z - pivot.z) : eye.yaw) - q.yaw); sit.look = damp(sit.look, Math.abs(a) > 2.1 ? 0 : clamp(a, -1.1, 1.1), 5, dt); sit.tilt = damp(sit.tilt, Math.abs(a) > 2.1 ? 0 : clamp(L ? tel.eye.pitch : eye.pitch, -0.6, 0.6), 5, dt);
  }
  const aim = camera.rotation.clone(), quat = camera.quaternion.clone(); aim.order = 'YXZ';

  /* ---- İzleme ---- */
  /** Gözün izlerken kaydığı yer (perch, goal: oturanın başından) ve gösterinin yanındaki kamera (post: dünya; televizyondaki gibi kesmeyle geçilir). */
  const perch = { x: 0.001, y: 0.001, z: 0.001 }, goal = { x: 0.001, y: 0.001, z: 0.001 }, far = [], spots = []; let post = null, hid = 0.001, askT = 0.001, spotsOf = null;
  /** Oturanın başından varılabilen yerler; oturak başına bir kez. */
  function perches() { if (spotsOf === q) return spots; spotsOf = q; spots.length = 0; const s = Math.sin(q.yaw), c = Math.cos(q.yaw); hinge(); for (const [u, h, f] of PERCH) { const x = c * u + s * f, z = -s * u + c * f, l = Math.hypot(x, h, z) + 0.25; if (Math.min(ground.ray(pivot.x, pivot.y, pivot.z, x / l, h / l, z / l, l, 0.12), ground.shade(pivot.x, pivot.y, pivot.z, x / l, h / l, z / l, l), sight.hit(leafy, pivot.x, pivot.y, pivot.z, x / l, h / l, z / l, l)) > l - 0.13) spots.push({ x, y: h, z }); } return spots; }
  function aimAt(p) { goal.x = p ? p.x : 0; goal.y = p ? p.y : 0; goal.z = p ? p.z : 0; hid = askT = 0; }
  const around = () => { if (!far.length) sight.near(pivot.x, pivot.y, pivot.z, SHOW, far, 60); return far; }, sees = (g, dt = 0) => sight.clear(around(), pivot.x + g.x, pivot.y + g.y, pivot.z + g.z, target.x + target.vx * dt, target.y + 0.2, target.z + target.vz * dt, 1, 0.4);
  /** İzlenenin önüne bir şey girip kalırsa göz, onu gören en yakın yere kayar. */
  function peek(dt) { if (post || !seen || (askT += dt) < 0.15) return; const t = askT; askT = 0; if (sees(goal)) return hid = 0; if ((hid += t) < HID) return; hid = 0; const Z = perches(); if ((goal.x || goal.y || goal.z) && sees(ZERO, 0.4)) return aimAt(0); for (const p of Z) if (p !== goal && sees(p) && sees(p, 0.4)) return aimAt(p); for (const p of Z) if (sees(p)) return aimAt(p); }
  const at0 = (o, k, ref) => { o.kind = k; o.ref = ref; return READ[k](0, o); }, dist = o => Math.hypot(o.x - pivot.x, o.y - pivot.y, o.z - pivot.z);
  /** İzlenebilecekler, sırayla: sürenler yakından uzağa, sonra görünen kasabalılar. */
  function cast() { const R = [], F = []; for (const o of others()?.list || []) if (o.r && at0(probe, 'rider', o.r) && dist(probe) < SEE) R.push({ k: 'rider', ref: o.r, d: dist(probe) }); const W = life?.walkers?.list || []; for (const w of W) if (w.lod && at0(probe, 'person', w) && dist(probe) < CROWD) F.push({ k: 'person', ref: w, d: dist(probe) }); const by = (a, b) => a.d - b.d; return [...R.sort(by), ...F.sort(by)]; }
  function follow(k, ref) { target.name = ref.name || ''; seen = at0(target, k, ref); following = true; want = false; lostT = 0; hid = askT = 0; if (post && ref !== tel?.stunt?.rider) { post = null; perch.x = perch.y = perch.z = 0; } if (show && ref !== tel?.stunt?.rider) aimAt(0); eye.lose(); if (k === 'rider' || eye.want < WIDER) eye.pick(k === 'rider' ? 1.5 : 2.2); bus.emit('sit', { what: 'follow', name: target.name }); }
  /** İzlemeye başla: geçen biri varsa o; kimse sürmüyorsa Kai en yakın atlayışı yapar; o da yoksa gelip geçen. */
  function watch() {
    if (phase !== 'seat') return; if (following || want) return unwatch(); const L = cast(), r = L[0]; if (r?.k === 'rider') return follow('rider', r.ref);
    want = true; const none = () => { want = false; if (L[0]) follow(L[0].k, L[0].ref); else bus.emit('sit', { what: 'none' }); }; if (!tel?.show) return none();
    tel.show(pivot, () => phase === 'seat' && want, q.show ||= { perches: [...perches()], list: [...around()] }).then(r => { if (phase !== 'seat' || !want) return; if (!r) return none(); show = true; follow('rider', r.ref); if (r.post) { post = r.post; inn = 1; } else aimAt(r.perch); const F = tel.stunt.jump.from, e = post || pivot; eye.yaw = Math.atan2(F.x - e.x, F.z - e.z); if (post) eye.lookYaw = eye.yaw; });
  }
  function endShow() { show = false; if (tel?.cast && !tel.up) tel.endStunt(); }
  function unwatch() { following = want = seen = false; eye.lose(); eye.pick(1); if (post) { post = null; inn = 0; perch.x = perch.y = perch.z = 0; eye.start(view0, view1); } aimAt(0); if (show) endShow(); view.star = null; }
  /** Yana kaydırınca sıradaki. */
  function next(way = 1) { if (!following) return watch(); const L = cast(), i = L.findIndex(o => o.ref === target.ref), n = L[(i + way + L.length) % L.length]; if (!n || n.ref === target.ref) return bus.emit('sit', { what: 'only' }); follow(n.k, n.ref); }
  const here = r => { const L = others()?.list; if (L) for (let i = 0; i < L.length; i++) if (L[i].r === r) return true; return false; }; // odada mı
  function track(dt) {
    if (!following) return; seen = READ[target.kind](dt, target); if (target.kind === 'rider' && target.ref !== tel?.stunt?.rider && !here(target.ref)) seen = false; if (seen && dist(target) > SEE * 1.2) seen = false; lostT = seen ? 0 : lostT + dt;
    if (lostT > (show ? 14 : 2)) { const L = cast(), n = L.find(o => o.k === 'rider' && o.ref !== target.ref); if (n) follow(n.k, n.ref); else unwatch(); } peek(dt); // gitti: sıradaki geçen
  }
  /** Parmak: ekran yüksekliğinin payı. Dışarıdan bakarken bol, gözünden bakarken yakınlığa göre ince döner. */
  function turn(kx, ky) { const g = lerp(ORBIT, 1, inn); eye.drag(kx * g, ky * g); }
  function pinch(k) { eye.pinch(k); if (eye.want < 1) eye.want = 1; }
  /** Dokunulan kişi izlenir. */
  function tap(x, y) { const r = tel?.at(x, y); if (!r || r.k === 'gull') return false; follow(r.k, r.ref); return true; }
  /** Bir dokunuş, bir alkış: arkadaşlar da görür. */
  function clap() { if (phase !== 'seat' || busyT > 0) return; busyT = 0.5; if (clapT <= 0) { const C = life?.cues; if (C && C.n < C.list.length) { const s = C.list[C.n++]; s.name = 'alkis'; s.x = pivot.x; s.y = pivot.y; s.z = pivot.z; s.g = 0.9; } } clapT = 2.4; code = act.clap; }

  bus.on('respawn', () => off());
  return {
    seats, sit, eye, target, prompt, perches, begin, stand, off, step, look, turn, pinch, watch, next, tap, clap, ACTS,
    get phase() { return phase; }, get on() { return phase !== 'off'; }, /** Oturuyor: ekran sakinleşir. */ get seated() { return phase === 'seat'; }, get spot() { return q; }, get offer() { return offer; }, get following() { return following; }, /** İzlenebilecek kaç sürücü var. */ get many() { return cast().filter(o => o.k === 'rider').length; }, get post() { return post; }, perch, get waiting() { return want || show && !seen; }, get watching() { return following || want; }, get seen() { return seen; }, get code() { return code; }, set code(v) { code = v; codeT = 9; },
    /** Yakında oturulacak yer var mı: saniyede altı kez. Dönen: öneri. */
    scan(dt, free = true) { if (phase !== 'off') return null; if (!free) return offer = null; /* görevde ve yarışta sürerken önerilmez, inen oturabilir */ if ((scan -= dt) <= 0) { scan = 0.16; offer = able() && !tel?.up ? seats.near(P, busy, offer) : null; } return offer ? prompt : null; },
  };
}
