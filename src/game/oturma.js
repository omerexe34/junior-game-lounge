import { clamp, damp, dampAngle, lerp, smooth, wrap } from '../core/math.js';
import { t } from '../i18n/index.js';
import { ACTS, HIP, RISE, act, createSit } from '../models/sit.js';
import { createSeats } from './oturak.js';
import { createEye } from './telefon-goz.js';
import { READ, thing } from './telefon.js';

/**
 * Oturma ve izleme. Yayan oyuncu bir oturağın yanına gelince öneri "Sit" olur: sürücü son adımları kendisi atar, döner, oturur; bisiklet bırakıldığı yerde bekler.
 *   phase: 'off' | 'go' (yürüyor) | 'turn' | 'seat' | 'rise'
 * Otururken fizik işlemez (step onun yerine çağrılır), kamera sakindir: parmakla dönülür, yaklaştırınca oturanın gözüne geçer ve geçen sürücüleri televizyondaki gibi izler.
 * Duruş models/sit.js'te, yerler oturak.js'te, ekranı ui/oturma.js'te. Arkadaşa ağdan giden tek şey P.crouch'tur (yayan kullanılmayan dört bit): tavrın sırası.
 */
const PACE = 1.35, LATE = 3.6, STILL = 1, FAR = 2.7, SIDE = 0.42, WIDE = 54 * Math.PI / 180, ORBIT = 1.7; // m/s; sn; m/s: bundan yavaş süren de oturabilir; m: kameranın uzaklığı, yana payı; rad: dikey görüş; parmağın döndürme gücü
const SEE = 150, CROWD = 32, SUN = 5; // m: izlenecek sürücü, izlenecek kasabalı; dinlenirken güneş bu kadar kat hızlı yürür
const LIFT = 0.32, PITCH = -0.2; // m, rad: kamera bankın arkasındaki çitin üstünden bakar
const ASIDE = 1.8, BODY = 0.4, TALL = 1.8; // m: kameranın yanında açık olması istenen; kameranın girmediği insanın yarıçapı, boyu
const WIDER = 1.3; // bundan çok yaklaştırınca oturanın gözünden bakılır

export function createOturma({ camera, ground, world, life, player: P, ph, avatar, cam, bus, view, tel, others, room, closed = () => false, cat = life?.cats }) {
  const seats = createSeats({ ground, world }), sit = avatar.sit = createSit(), eye = createEye(), target = thing(), probe = thing(), pivot = { x: 0.5, y: 0.5, z: 0.5 }, hit = {}, seatOf = { h: 0.455, x: 0.5, y: 0.5, z: 0.5 };
  let phase = 'off', q = null, offer = null, scan = 0.001, tm = 0.001, bend = false, tx = 0.5, tz = 0.5, blend = 0.001, inn = 0.001, room0 = FAR, code = act.rest, codeT = 6.5, clapT = 0.001, following = false, seen = false, want = false, show = false, lostT = 0.001, held = 0.001, busyT = 0.001, tell = '', hour = false;

  /** Yerde şimdi biri var mı: yanından geçen kasabalı, ayakta duran ya da oturan arkadaş. */
  const taken = (s, x, y, z) => { const a = x - s.x, b = z - s.z, c = x - s.fx, d = z - s.fz; return Math.abs(y - s.y) < 1.2 && (a * a + b * b < 0.2 || c * c + d * d < 0.2); };
  function busy(s) { const L = others()?.list; if (L) for (const o of L) { const v = o.r?.track.view; if (v && !v.hidden && taken(s, v.x, v.y, v.z)) return true; } const W = life?.walkers?.list; if (W) for (let i = 0; i < W.length; i++) if (!W[i].gone && taken(s, W[i].x, W[i].y, W[i].z)) return true; return false; }
  const able = () => (P.mode === 'walk' ? P.grounded : P.mode === 'ride' && P.grounded && Math.abs(P.speed) < STILL);
  /** Ekrandaki öneri: { text, run } ya da null. */
  const prompt = { get text() { return t('Sit'); }, run: () => begin() };

  function begin(s = offer) {
    if (phase !== 'off' || !s || !able()) return false; if (P.mode === 'ride') { P.speed = 0; if (!ph.dismount()) return false; } if (!seats.way(s, P.pos)) { offer = null; return false; }
    q = s; bend = seats.turn.on; tx = seats.turn.x; tz = seats.turn.z; phase = 'go'; tm = 0; offer = null; bus.emit('sit', { what: 'go' }); return true;
  }
  /** Bir adım: hedefe doğru; duvardan sıyrılır, yeri izler. Kalan yolu verir. */
  function pace(dt, x, z, v) {
    const p = P.pos, W = P.walk, dx = x - p.x, dz = z - p.z, d = Math.sqrt(dx * dx + dz * dz), old = P.yaw, step = q.tip === 'tribun' ? 0.44 : 0.3; if (d > 0.12) P.yaw = dampAngle(P.yaw, Math.atan2(dx, dz), 11, dt); W.turn = dt > 0 ? wrap(P.yaw - old) / dt : 0; W.speed = damp(W.speed, v, 9, dt);
    const m = Math.min(d, W.speed * dt); if (d > 1e-4) { let nx = p.x + dx / d * m, nz = p.z + dz / d * m; ground.collide(nx, nz, 0.24, p.y + step + 0.08, p.y + 1.7, hit); if (hit.hit) { nx = hit.x; nz = hit.z; } p.x = nx; p.z = nz; }
    const g = ground.height(p.x, p.z, p.y + step); if (g > p.y - step - 0.15) p.y = damp(p.y, g, 20, dt); /* döşemeler arasındaki yarıktan aşağı inmez */ return Math.hypot(x - p.x, z - p.z);
  }
  function settle() { const s = q; gather(); phase = 'seat'; tm = 0; sit.h = s.h; sit.back = s.back; code = act.rest; codeT = 5 + Math.random() * 4; clapT = 0; seatOf.h = s.h; seatOf.x = s.x; seatOf.y = s.sy; seatOf.z = s.z; view.seat = seatOf; following = seen = want = false; inn = 0; frame0(); if (cat?.visit) cat.visit(s.fx + Math.sin(s.yaw) * 0.5 + Math.cos(s.yaw) * 0.8, s.sy, s.fz + Math.cos(s.yaw) * 0.5 - Math.sin(s.yaw) * 0.8); bus.emit('sit', { what: 'down' }); }
  /** Kalk. Yürürken çağrılırsa vazgeçer. */
  function stand() { if (phase === 'go' || phase === 'turn') return off(); if (phase !== 'seat') return; unwatch(); P.yaw = eye.yaw; cam.snap(P); P.yaw = q.yaw; /* yayanın kamerası bakılan yöne kurulur */ phase = 'rise'; tm = 0; P.crouch = 0; cat?.leave?.(); bus.emit('sit', { what: 'up' }); }
  function off() { if (phase === 'off') return; if (view.seat) { view.seat = null; view.star = null; if (!tel?.up) { view.zoom = 1; world.setZoom?.(1); } cat?.leave?.(); } if (show) endShow(); phase = 'off'; following = want = false; sit.k = sit.w = sit.hand = 0; sit.going = false; blend = 0; P.crouch = 0; P.walk.speed = P.walk.turn = 0; q = null; scan = 0.3; flowOn(false); }
  const flowOn = on => { if (hour !== on && world.env) { hour = on; world.env.pace = on ? SUN : 1; } };

  /** Fizik adımının yerine: yürüyüş, dönüş, oturuş. inp: oyuncunun girdisi (çubuk kalkma demektir). */
  function step(dt, inp, dev = null) {
    if (dev && phase === 'seat') { if (dev.lookX || dev.lookY) turn(dev.lookX / 700, dev.lookY / 700); if (dev.zoom && dev.zoom !== 1) eye.pinch(1 / dev.zoom); dev.lookX = dev.lookY = 0; dev.zoom = 1; } // fare ve oyun kolu
    if (P.mode !== 'walk') return off(); const p = P.pos, W = P.walk; tm += dt; const push = Math.hypot(inp.steer || 0, inp.moveY || 0) > 0.5 || inp.jump; held = push && !tel?.up ? held + dt : 0; W.grounded = P.grounded = true; W.vy = 0; W.run = false;
    if (phase === 'go') { // son adımlar; çubuğa dokunan vazgeçmiştir
      if (held > 0.12 && tm > 0.35 || tm > LATE) return off(); if (bend) { if (pace(dt, tx, tz, PACE) < 0.3) bend = false; } else { const d = pace(dt, q.sx, q.sz, clamp(Math.hypot(q.sx - p.x, q.sz - p.z) * 3.2, 0.4, PACE)); if (d < 0.05) { phase = 'turn'; tm = 0; } }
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
  /** Bakışın başı: oturanın omzunun üstünden, arkası en açık yandan. Her yan kapalıysa kendi gözünden. */
  function frame0() { let best = 0, top = -1; hinge(); for (const o of [0.5, -0.5, 0.95, -0.95, 0.15, 1.6, -1.6, 2.6, -2.6]) { const f = Math.min(FAR, back(q.yaw + o, PITCH, FAR)), d = f - Math.abs(o) * 0.35 - cramped(q.yaw + o, f); if (d > top) { top = d; best = o; } } if (back(q.yaw + best, PITCH, FAR) < 0.6) best = 0; /* gözünden: karşıya */ eye.aspect = camera.aspect; eye.start(q.yaw + best, PITCH); room0 = clamp(back(eye.yaw, PITCH, FAR), 0.3, FAR); }
  /** Kameranın iki yanı: dibindeki direk, bez ya da insan görüşün yarısını kapatacaksa o yan ucuza gitmez. */
  function cramped(yaw, d) { const c = Math.cos(PITCH), u = d / FAR, x = pivot.x - Math.sin(yaw) * c * d - Math.cos(yaw) * SIDE * u, y = pivot.y - Math.sin(PITCH) * d + LIFT * u, z = pivot.z - Math.cos(yaw) * c * d + Math.sin(yaw) * SIDE * u; let k = 0; for (const a of [0.62, 0.34, -0.34, -0.62]) { const dx = Math.sin(yaw + a) * c, dy = Math.sin(PITCH), dz = Math.cos(yaw + a) * c; k += 1 - Math.min(ASIDE, ground.ray(x, y, z, dx, dy, dz, ASIDE, 0.1), ground.shade(x, y, z, dx, dy, dz, ASIDE), leaves(x, y, z, dx, dy, dz, ASIDE)) / ASIDE; } return k * 0.6; }
  const hinge = () => { pivot.x = q.x + Math.sin(q.yaw) * 0.1; pivot.y = q.sy + q.h + 0.78; pivot.z = q.z + Math.cos(q.yaw) * 0.1; };
  /** Yerin çevresindeki çalılar ve duran seyirciler otururken bir kez toplanır: çarpışmazlar ama kamera yaprağın ya da birinin içinde kalmasın. */
  const leafy = []; function gather() { leafy.length = 0; for (const b of world.calilar || []) if (Math.hypot(b.x - q.x, b.z - q.z) < FAR + SIDE + b.r + 0.3 && Math.abs(b.y - q.sy) < 2.5) leafy.push(b); for (const c of world.seyirci || []) if (Math.hypot(c.x - q.x, c.z - q.z) < FAR + ASIDE && Math.abs(c.y - q.sy) < 3) leafy.push({ x: c.x, y: c.y, z: c.z, r: BODY, h: TALL }); }
  /** (px, py, pz)'den (dx, dy, dz) yönünde l kadar giderken ilk çalıya ya da insana uzaklık. */
  function leaves(px, py, pz, dx, dy, dz, l) {
    for (let i = 0; i < leafy.length; i++) { const b = leafy[i]; l = past(px, py, pz, dx, dy, dz, l, b.x, b.y, b.z, b.r, b.h); } const W = life?.walkers?.list; if (W) for (let i = 0; i < W.length; i++) { const w = W[i]; if (!w.gone && Math.abs(w.x - px) < 5 && Math.abs(w.z - pz) < 5) l = past(px, py, pz, dx, dy, dz, l, w.x, w.y, w.z, BODY, TALL); } return l;
  }
  /** Dik bir silindire (x, y, z; r, h) kadar yol; önünde değilse l. */
  function past(px, py, pz, dx, dy, dz, l, x, y, z, r, tall) {
    const f = dx * dx + dz * dz; if (f < 1e-6) return l; const ox = px - x, oz = pz - z, h = (ox * dx + oz * dz) / f, c = (ox * ox + oz * oz - r * r) / f, D = h * h - c; if (D <= 0) return l; const R = Math.sqrt(D), out = Math.min(l, -h + R), top = y + tall + 0.12; let a = Math.max(0, -h - R); if (out <= a || Math.max(py + dy * a, py + dy * out) < y) return l;
    if (py + dy * a > top) { if (py + dy * out > top) return l; a = (top - py) / dy; } return a < l ? a : l;
  }
  /** Başın yanından geriye, engele kadar. */
  function back(yaw, pitch, max) { const c = Math.cos(pitch), rx = -Math.cos(yaw) * SIDE, rz = Math.sin(yaw) * SIDE; let dx = -Math.sin(yaw) * c * max + rx, dy = -Math.sin(pitch) * max + LIFT, dz = -Math.cos(yaw) * c * max + rz; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; return Math.max(0, Math.min(ground.ray(pivot.x, pivot.y, pivot.z, dx, dy, dz, l + 0.3, 0.16), ground.shade(pivot.x, pivot.y, pivot.z, dx, dy, dz, l + 0.3), leaves(pivot.x, pivot.y, pivot.z, dx, dy, dz, l + 0.3)) - 0.3) / l * max; }
  /** cam.update'ten sonra, telefondan önce: kamerayı oturanın yanına alır. */
  function look(dt, real) {
    if (phase !== 'seat' && phase !== 'rise') return; const down = phase === 'seat', L = tel?.up; blend = clamp(blend + (down ? real / 1 : -real / (RISE * 0.9)), 0, 1); hinge(); if (down) track(real);
    const near = following || want || eye.want > WIDER; inn = clamp(inn + (near && down ? real / 0.55 : -real / 0.55), 0, 1); const k = smooth(0, 1, inn), b = smooth(0, 1, blend);
    eye.aspect = camera.aspect; eye.update(real, following && seen ? target : null, pivot.x, pivot.y, pivot.z, 0); const cp = Math.cos(eye.lookPitch), sy = Math.sin(eye.lookYaw), cy = Math.cos(eye.lookYaw), sp = Math.sin(eye.lookPitch), free = Math.min(FAR, back(eye.lookYaw, eye.lookPitch, FAR)); room0 = free < room0 ? damp(room0, free, 26, real) : damp(room0, free, 2.4, real); const d = Math.min(room0, free) * (1 - k), u = d / FAR;
    let x = pivot.x - sy * cp * d - cy * SIDE * u, y = pivot.y - sp * d + LIFT * u, z = pivot.z - cy * cp * d + sy * SIDE * u; const g = ground.height(x, z, Math.max(y + 0.02, Math.min(y + 0.4, pivot.y + 0.25))) + 0.22; /* başının üstündeki tente yer sayılmaz */ if (y < g) y = g; if (ground.inside(x, y, z)) { x = pivot.x; y = pivot.y; z = pivot.z; room0 = 0; }
    const C = camera.position; C.set(lerp(C.x, x, b), lerp(C.y, y, b), lerp(C.z, z, b)); aim.set(eye.lookPitch, eye.lookYaw + Math.PI, 0); quat.setFromEuler(aim); camera.quaternion.slerp(quat, b); camera.fov = lerp(camera.fov, lerp(WIDE, eye.fov, k) * 57.2958, b); camera.updateProjectionMatrix();
    const head = Math.hypot(C.x - pivot.x, C.y - pivot.y, C.z - pivot.z); avatar.rider.group.visible = head > 0.62; if (!L) { const zoom = down ? Math.max(1, lerp(1, eye.zoom, k)) : 1; view.zoom = zoom; world.setZoom?.(zoom); view.star = following && target.kind === 'rider' ? target.ref : null; }
    const a = wrap((L ? tel.eye.yaw : eye.yaw) - q.yaw); sit.look = damp(sit.look, Math.abs(a) > 2.1 ? 0 : clamp(a, -1.1, 1.1), 5, dt); sit.tilt = damp(sit.tilt, Math.abs(a) > 2.1 ? 0 : clamp(L ? tel.eye.pitch : eye.pitch, -0.6, 0.6), 5, dt);
  }
  const aim = camera.rotation.clone(), quat = camera.quaternion.clone(); aim.order = 'YXZ';

  /* ---- İzleme ---- */
  const at0 = (o, k, ref) => { o.kind = k; o.ref = ref; return READ[k](0, o); }, dist = o => Math.hypot(o.x - pivot.x, o.y - pivot.y, o.z - pivot.z);
  /** İzlenebilecekler, sırayla: sürenler yakından uzağa, sonra görünen kasabalılar. */
  function cast() { const R = [], F = []; for (const o of others()?.list || []) if (o.r && at0(probe, 'rider', o.r) && dist(probe) < SEE) R.push({ k: 'rider', ref: o.r, d: dist(probe) }); const W = life?.walkers?.list || []; for (const w of W) if (w.lod && at0(probe, 'person', w) && dist(probe) < CROWD) F.push({ k: 'person', ref: w, d: dist(probe) }); const by = (a, b) => a.d - b.d; return [...R.sort(by), ...F.sort(by)]; }
  function follow(k, ref) { target.name = ref.name || ''; seen = at0(target, k, ref); following = true; want = false; lostT = 0; eye.lose(); if (k === 'rider' || eye.want < WIDER) eye.pick(k === 'rider' ? 1.5 : 2.2); bus.emit('sit', { what: 'follow', name: target.name }); }
  /** İzlemeye başla: geçen biri varsa o; kimse sürmüyorsa Kai en yakın atlayışı yapar; o da yoksa gelip geçen. */
  function watch() {
    if (phase !== 'seat') return; if (following || want) return unwatch(); const L = cast(), r = L[0]; if (r?.k === 'rider') return follow('rider', r.ref);
    want = true; const none = () => { want = false; if (L[0]) follow(L[0].k, L[0].ref); else bus.emit('sit', { what: 'none' }); }; if (!tel?.show) return none();
    tel.show(pivot, () => phase === 'seat' && want).then(ref => { if (phase !== 'seat' || !want) return; if (!ref) return none(); show = true; follow('rider', ref); eye.yaw = Math.atan2(tel.stunt.jump.from.x - pivot.x, tel.stunt.jump.from.z - pivot.z); });
  }
  function endShow() { show = false; if (tel?.cast && !tel.up) tel.endStunt(); }
  function unwatch() { following = want = seen = false; eye.lose(); eye.pick(1); if (show) endShow(); view.star = null; }
  /** Yana kaydırınca sıradaki. */
  function next(way = 1) { if (!following) return watch(); const L = cast(), i = L.findIndex(o => o.ref === target.ref), n = L[(i + way + L.length) % L.length]; if (!n || n.ref === target.ref) return bus.emit('sit', { what: 'only' }); follow(n.k, n.ref); }
  const here = r => { const L = others()?.list; if (L) for (let i = 0; i < L.length; i++) if (L[i].r === r) return true; return false; }; // odada mı
  function track(dt) {
    if (!following) return; seen = READ[target.kind](dt, target); if (target.kind === 'rider' && target.ref !== tel?.stunt?.rider && !here(target.ref)) seen = false; if (seen && dist(target) > SEE * 1.2) seen = false; lostT = seen ? 0 : lostT + dt;
    if (lostT > (show ? 14 : 2)) { const L = cast(), n = L.find(o => o.k === 'rider' && o.ref !== target.ref); if (n) follow(n.k, n.ref); else unwatch(); } // gitti: sıradaki geçen
  }
  /** Parmak: ekran yüksekliğinin payı. Dışarıdan bakarken bol, gözünden bakarken yakınlığa göre ince döner. */
  function turn(kx, ky) { const g = lerp(ORBIT, 1, inn); eye.drag(kx * g, ky * g); }
  /** Dokunulan kişi izlenir. */
  function tap(x, y) { const r = tel?.at(x, y); if (!r || r.k === 'gull') return false; follow(r.k, r.ref); return true; }
  /** Bir dokunuş, bir alkış: arkadaşlar da görür. */
  function clap() { if (phase !== 'seat' || busyT > 0) return; busyT = 0.5; if (clapT <= 0) { const C = life?.cues; if (C && C.n < C.list.length) { const s = C.list[C.n++]; s.name = 'alkis'; s.x = pivot.x; s.y = pivot.y; s.z = pivot.z; s.g = 0.9; } } clapT = 2.4; code = act.clap; }

  bus.on('respawn', () => off());
  return {
    seats, sit, eye, target, prompt, begin, stand, off, step, look, turn, watch, next, tap, clap, ACTS,
    get phase() { return phase; }, get on() { return phase !== 'off'; }, /** Oturuyor: ekran sakinleşir. */ get seated() { return phase === 'seat'; }, get spot() { return q; }, get offer() { return offer; }, get following() { return following; }, get waiting() { return want || show && !seen; }, get watching() { return following || want; }, get seen() { return seen; }, get code() { return code; }, set code(v) { code = v; codeT = 9; },
    /** Yakında oturulacak yer var mı: saniyede altı kez. Dönen: öneri. */
    scan(dt, free = true) { if (phase !== 'off') return null; if (!free) return offer = null; /* görevde ve yarışta sürerken önerilmez, inen oturabilir */ if ((scan -= dt) <= 0) { scan = 0.16; offer = able() && !tel?.up ? seats.near(P, busy, offer) : null; } return offer ? prompt : null; },
  };
}
