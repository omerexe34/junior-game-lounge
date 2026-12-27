import { Euler, Matrix4, Object3D, Vector3 } from 'three';
import { clamp, damp, dampAngle, sat, smooth, wrap } from '../core/math.js';
import { byId } from '../data/catalog.js';
import { createWheels, raise } from './wheels.js';
import { HIP, act, createSit } from '../models/sit.js';
import { createLying } from './yatis.js';
import { layBar } from '../models/trick-shape.js';
import { TURN, swingBar, swingCrank } from '../models/whip-shape.js';

const SAG = 0.006, G = 12, GEAR = 1 / 2.4, CADENCE = 11; // avatar.js: lastiğin yayılan payı; physics.js: yerçekimi; krankın tekere oranı ve en çok dönüşü (rad/sn)
const _e = new Euler(0, 0, 0, 'YXZ'), _m = new Matrix4(), _v = new Vector3(), ONE = new Vector3(1, 1, 1);

/**
 * Başka telefondaki bir sürücünün duruşu: ağdan akan durumu (net/remotes.js view) oyuncununkiyle aynı modellere (bike.update, rider.update, ragdoll) çevirir. avatar.js'in kardeşidir;
 * o, fizikten okur, bu yirmi altı bayttan: hattan gelmeyenleri (krank, teker, yük, inişe kalan süre) kendisi yürütür.
 * wrecks: { on: ayar, list } ortak kırılma cisimleri (kirik.js); savrulan bedenle birlikte alınır, onunla geri verilir.
 * vf: bisikletin, body: bedenin dünya matrisi. pair: { bike, rider } yakındayken tam model, uzaktayken yalnız duruşu hesaplayan sade çift; değişince yaylar sıfırlanır.
 */
export function createOtherPose({ ground, deck, wrecks = null }) {
  const o3 = new Object3D(), vf = o3.matrix, body = new Matrix4(), bp = { dt: 0 }, walk = { speed: 0, run: false, turn: 0, grounded: true, vy: 0 }, trick = { id: '', k: 0.5, swing: 0.001 }, rp = { dt: 0, mode: 'ride', walk, vel: new Vector3(), trick: null };
  /** Tek teker giden arkadaşın altındaki yolun eğimi (ağdan gelmez): arka teker yere ona göre oturur. */
  const under = v => { const x = Math.sin(v.yaw) * 0.55, z = Math.cos(v.yaw) * 0.55, y = v.y + 0.45; return clamp(Math.atan2(ground.height(v.x + x, v.z + z, y) - ground.height(v.x - x, v.z - z, y), 1.1), -0.9, 0.9); };
  const Q = { pos: new Vector3(), vel: new Vector3(), yaw: 0.5, turn: 0, pitch: 0.5, speed: 0.5, lean: 0.5, grounded: true, airborne: false, mat: 'stone', stair: { on: false, k: 0.001 }, slam: { n: 0, v: 0.5, f: 0.5, air: true }, wheelie: { on: false, k: 0.001, slope: 0.001 }, stoppie: { k: 0.001, slope: 0.001 } }, wheels = createWheels({ ground, player: Q }), lying = createLying(ground), spin = new Vector3(), bikeAt = { x: 0.5, y: 0.5, z: 0.5, yaw: 0.5, on: false };
  let pair = null, crank = 0.001, wheelF = 0.001, wheelR = 0.001, coast = 0.001, air = 0.001, rise = 0.001, pitchP = 0.001, vyP = 0.001, swing = 0.001, flat = 0.001, pushed = 0.001, coverT = 0.001, lid = 0.001, impact = 0.001, lift = 9.5, toLand = 9.5, landT = 0.001, gaze = -0.12, sway = 0.001, yawP = 0.001, by = { f: 0.001, r: 0.001, k: 0.001 }, turns = { f: 0.001, r: 0.001, k: 0.001 }, doll = false, fresh = true, up = false, crashV = false; o3.matrixAutoUpdate = false; o3.rotation.order = 'YXZ';

  /** Bankta oturan arkadaş (game/oturma.js): yayanın çömelme baytı tavrın sırasıdır; oturağın boyunu bu telefon kendi dünyasından ölçer. Matarası ve telefonu görünmez, o sırada düz oturur. */
  const Z = createSit(), wall = {}; let clapped = false, tone = 0, toneT = 0.001;
  function seat(v, dt, hs) {
    let c = hs < 0.4 && !v.air ? Math.round(v.crouch * 15) : 0; if (c && Z.k < 0.02) { const x = v.x - Math.sin(v.yaw) * HIP, z = v.z - Math.cos(v.yaw) * HIP, h = ground.height(x, z, v.y + 0.75) - v.y; if (h > 0.3 && h < 0.68) { Z.h = h; ground.collide(x - Math.sin(v.yaw) * 0.12, z - Math.cos(v.yaw) * 0.12, 0.15, v.y + h + 0.2, v.y + h + 0.4, wall); Z.back = wall.hit ? 1 : 0; } else c = 0; }
    if (fresh) { Z.k = c ? 1 : 0; tone = c; } if (c !== tone && c && (toneT += dt) < 0.12) c = tone || act.rest; else { tone = c; toneT = 0; } /* iki durum arasında karışan sayı başka bir tavır sanılmaz */ const t = c === act.drink || c === act.phone ? act.rest : c; A.clap = t === act.clap && !clapped; clapped = t === act.clap; return Z.update(dt, c > 0, t || act.rest) ? Z : null;
  }
  let fellT = 0.01; // düşeli kaç sn oldu
  let wreck = null; const hurt = { grade: 0, part: 0, seed: 0 };
  function undoll() { if (doll) pair.rider.stopRagdoll(); doll = false; if (wreck) { wreck.end(); wreck.busy = false; wreck = null; } }
  /** Arkadaşın bisikleti de onunkiyle aynı yerinden kırılır. */
  function smash(v) { const c = Math.round(v.k * 15); hurt.grade = c & 3; hurt.part = c >> 2; hurt.seed = Math.round(v.crouch * 15); if (!wrecks?.on || !hurt.grade) return; for (const w of wrecks.list) if (!w.busy) { wreck = w; w.busy = true; w.use(pair.bike); w.start(vf, _v.set(v.vx, v.vy, v.vz), hurt); return; } }
  const A = {
    vf, body, rp, /** Tekerlerin ve krankın açısı, son duruşta döndükleri (other-flow.js). */ turns, by, /** Yürüyenin bisikletinin yeri bilinmiyorsa çizilmez. */ get bikeless() { return rp.mode === 'walk' && !bikeAt.on; }, get doll() { return doll; }, /** Bu karede alkışa başladı. */ clap: false, get rag() { return A.at; }, at: new Vector3(),
    /** Işınlandı, yeni belirdi: hiçbir yay eskiyi hatırlamaz. keep: bıraktığı bisikletin yeri ve savrulan bedeni kalsın. */
    reset(keep = false) { fresh = true; if (!keep) { undoll(); bikeAt.on = false; } },
    /** Görüşten çıktı: yayları bekleyecek kimse yok, savrulan bedenin yeri başkasına kalır; bıraktığı bisiklet durur. */
    away() { undoll(); fresh = true; },
    use(p) { if (p === pair) return; undoll(); pair = p; fresh = true; },
    release() { undoll(); pair = null; },
    /** Yeri: her karede. near: teker basamağa kadar oturur. */
    place(v, dt, near, bike) {
      const w = v.mode === 'walk', hs = Math.abs(v.speed), k = 1 - Math.exp(-dt * (8 + 4 * hs)), h = near ? ground.height(v.x, v.z, v.y + 0.4) : v.y, up = v.air ? 0 : near || fresh || (coverT -= dt) < 0 ? (coverT = 0.06, lid = ground.cover(v.x, v.z, h)) : lid; /* yolun örtüsü: uzaktakinde saniyede on altı kez sorulur, yay zaten yumuşatır */ rise = fresh ? up : rise + (up - rise) * k;
      if (w) { body.compose(_v.set(v.x, v.y + rise, v.z), o3.quaternion.setFromEuler(_e.set(0, v.yaw, 0)), ONE); if (bikeAt.on) { o3.position.set(bikeAt.x, bikeAt.y, bikeAt.z); o3.quaternion.setFromEuler(_e.set(0, bikeAt.yaw, 0.13)); o3.updateMatrix(); } return; }
      bikeAt.on = true; bikeAt.x = v.x + Math.cos(v.yaw) * 0.5; bikeAt.z = v.z - Math.sin(v.yaw) * 0.5; bikeAt.y = v.y + rise - SAG; bikeAt.yaw = v.yaw; o3.position.set(v.x, v.y + rise - SAG, v.z); o3.quaternion.setFromEuler(_e.set(-v.pitch, v.yaw, -v.lean));
      if (v.manual > 0.02) Q.wheelie.slope = under(v);
      const E = Q.stoppie; if (v.pitch < -0.12 && !v.air && !v.stairs && v.manual < 0.02 && v.mode === 'ride') { E.slope = under(v); E.k = smooth(0.1, 0.34, E.slope - v.pitch); } else E.k = 0; // ön tekerin üstünde: ayrıca yollanmaz, yerdeki bisikletin yoldan dik burnu söyler
      if (near && v.mode === 'ride') { // tekerler gerçek basamakta, kadro yayda (wheels.js)
        Q.pos.set(v.x, v.y, v.z); Q.vel.set(v.vx, v.vy, v.vz); Q.yaw = v.yaw; Q.pitch = v.pitch; Q.manual = Q.wheelie.k = v.manual; Q.speed = v.speed; Q.airborne = v.air; Q.grounded = !v.air; Q.stair.k = rp.stairs || 0; if (fresh) wheels.reset(); const W = wheels.update(dt, byId[bike].geo, hs, v.crouch, pair.bike.points.axleF, pair.bike.points.axleR, rise);
        o3.translateY(W.heave); o3.rotateX(-W.shake); o3.rotateZ(W.roll + sway); rp.heave = W.fastH; rp.shake = W.fastS; rp.roll = W.roll + sway; rp.accel = W.accel; bp.compF = W.compF; bp.compR = W.compR; bp.bar = W.bar; rp.level = W.pitch;
      } else { if (v.manual > 0.02 && !v.air) o3.translateY(raise(wrap(v.pitch - Q.wheelie.slope)) * v.manual); else if (E.k) o3.translateY(raise(E.slope - v.pitch)); rp.heave = rp.shake = rp.roll = rp.accel = bp.bar = 0; bp.compF = v.compF; bp.compR = v.compR; rp.level = v.pitch; }
      if (v.mode !== 'crash') lying.reset(); else if (near && !fresh && pair) lying.rest(dt, o3, pair.bike, wreck, v.x, v.y, v.z, v.yaw, v.lean); // arkadaşın bisikleti de basamağa gömülmez
      o3.updateMatrix(); if (!doll) body.copy(vf);
    },
    /** Duruş: yakındakinde her karede, uzaktakinde seyrek. dt: son duruştan beri geçen süre. dolls: başka ragdoll'a yer var mı. */
    pose(v, dt, near, dolls) {
      const { bike, rider } = pair, ride = v.mode === 'ride', crash = v.mode === 'crash', w = v.mode === 'walk', hs = Math.abs(v.speed), S = bike.spec, turning = v.pedal && !v.air && hs > 0.2; bp.dt = rp.dt = dt;
      // Hattan gelmeyenler: tekerin ve krankın dönüşü, havada geçen süre, inişin yükü
      by.f = v.speed / S.R * dt; by.r = (v.skid && hs > 1 ? 0.15 : 1) * v.speed / S.Rr * dt; const was = crank; wheelF = wrap(wheelF + by.f); wheelR = wrap(wheelR + by.r); coast = turning ? 0 : coast + dt;
      if (turning) crank = wrap(crank + Math.min(CADENCE, v.speed / S.Rr * GEAR) * dt); else if (coast > 0.1) crank = dampAngle(crank, !v.air && Math.abs(v.lean) > 0.35 ? -Math.sign(v.lean) * Math.PI / 2 : Math.round(crank / Math.PI) * Math.PI, 9, dt);
      by.k = turning ? Math.min(CADENCE, v.speed / S.Rr * GEAR) * dt : wrap(crank - was); turns.f = wheelF; turns.r = wheelR; turns.k = crank;
      if (v.air) { if (!up) lift = 0; air += dt; } else if (up && ride) { const k = Math.max(0, -vyP); Q.slam.n++; Q.slam.v = k; impact = sat(k / 14); } if (!v.air) air = 0; up = v.air; lift += dt; impact = damp(impact, 0, 5, dt); vyP = v.air ? v.vy : 0;
      if (!v.air) toLand = 9; else if (near) { if ((landT -= dt) <= 0) { landT = 0.1; const h = v.y - ground.height(v.x + v.vx * 0.3, v.z + v.vz * 0.3, v.y + 0.4); toLand = h > 0 ? (v.vy + Math.sqrt(v.vy * v.vy + 2 * G * h)) / G : 0; } else toLand = Math.max(0, toLand - dt); }
      sway = near && turning ? damp(sway, sat((8.5 - hs) / 6) * 0.055 * clamp((bike.points.pedalL.z - bike.points.pedalR.z) / 0.34, -1, 1), 12, dt) : damp(sway, 0, 7, dt);
      const T = v.trick; bp.steer = v.steer + (bp.bar || 0) + (T === 'xup' ? v.k * 2.5 : T === 'tabletop' ? layBar(v.spin) : 0) + (w ? 0.45 : 0) + (crash ? clamp(v.lean / 1.2, -1, 1) * 0.45 : 0); bp.barspin = T === 'barspin' ? v.spin : 0; bp.whip = T === 'tailwhip' ? v.spin : 0; bp.table = T === 'tabletop' ? v.spin : 0;
      const thrown = T === 'whip'; swing = fresh ? (thrown ? v.spin : 0) : damp(swing, thrown ? v.spin : 0, thrown ? 30 : 13, dt); if (!thrown && Math.abs(swing) < 0.004) swing = 0; flat = v.air || !swing ? 0 : damp(flat, 1, 22, dt); bp.swing = swing; bp.flat = flat; bp.steer += swingBar(swing); // yamuk inen arkadaşın bisikleti de kısa bir kayışla düzelir
      bp.crank = swingCrank(crank, swing); { const k = wrap(bp.crank - crank); by.k += k - pushed; pushed = k; turns.k = bp.crank; } bp.wheelF = wheelF; bp.wheelR = wheelR; bp.brakeF = bp.brakeR = v.brake ? 0.8 : 0; if (w) bp.compF = bp.compR = 0.12; bike.update(bp);
      if (crash) return A.fall(v, dt, dolls); crashV = false; if (doll) { undoll(); fresh = true; }
      rp.mode = v.mode; rp.bike = bike; rp.vel.set(v.vx, v.vy, v.vz); rp.yaw = v.yaw; rp.pitch = rp.level ?? v.pitch; rp.lean = v.lean; rp.steer = v.steer; rp.turn = clamp(v.steer / clamp(0.62 - hs * 0.045, 0.1, 0.62), -1, 1); rp.speed = hs; rp.grounded = !v.air; rp.airTime = air; rp.toLand = toLand; rp.lip = 9; rp.crouch = v.crouch; rp.manual = v.manual; rp.nose = Q.stoppie.k;
      if (T) { trick.id = T; trick.k = v.k; trick.swing = swing; if (thrown) trick.k = Math.min(1, Math.abs(swing) / TURN); } rp.trick = T ? trick : null; rp.impact = impact; rp.flipRate = v.air && dt > 0 && Math.abs(v.pitch) > 0.7 ? wrap(v.pitch - pitchP) / dt : 0; pitchP = v.pitch; rp.slams = Q.slam.n; rp.slamV = Q.slam.v; rp.lift = lift; rp.stairs = damp(rp.stairs || 0, v.stairs && ride ? 1 : 0, 8, dt);
      gaze = rp.gaze = damp(gaze, v.air ? -0.4 : -0.12 - 0.3 * rp.stairs, 7, dt); rp.pedaling = turning; rp.sprint = turning && hs < 7; rp.brake = v.brake ? 0.8 : 0; rp.look = 0; rp.idle = ride && hs < 0.3 && !v.air;
      if (w) { walk.speed = Math.hypot(v.vx, v.vz); walk.run = walk.speed > 3; walk.turn = dt > 0 ? clamp(wrap(v.yaw - yawP) / dt, -4, 4) : 0; walk.grounded = !v.air; walk.vy = v.vy; rp.sit = seat(v, dt, walk.speed); } else { rp.sit = null; Z.k = 0; } yawP = v.yaw; if (fresh) { rider.snap(); rp.slams = Q.slam.n; } rider.update(rp); fresh = false;
    },
    /** Düşüş: bedeni bu telefon kendisi savurur; her telefonda biraz başka yuvarlanır, bisikletin durduğu yer aynıdır. Yer kalmadıysa (dolls) beden bisikletle yatar. */
    fall(v, dt, dolls) {
      const { bike, rider } = pair; if (!doll && !crashV && dolls && !fresh) { const s = Math.hypot(v.vx, v.vz); crashV = doll = true; fellT = 0; rider.startRagdoll({ matrix: _m.copy(vf), vel: _v.set(v.vx, Math.max(v.vy, 0) + 1.2, v.vz).clone(), spin: spin.set(2.6 + 3.6 * smooth(1.5, 5, s), 0, v.lean >= 0 ? -1.1 : 1.1).applyQuaternion(o3.quaternion), vault: 0, bike }); body.identity(); smash(v); } if (wreck) wreck.update(Math.min(dt, 0.05), vf);
      crashV = true; if (!doll) { if (fresh) { rider.snap(); rp.mode = 'ride'; rp.bike = bike; rp.speed = 0; rider.update(rp); fresh = false; } return; } if ((fellT += dt) > 1.1) rider.getUp(1.5, 0.8); /* o da yerden kalkar; kendi oyunu bisiklete dönünce pozu değişir */ const r = rider.updateRagdoll(Math.min(dt, 0.05), deck, vf); if (r) A.at.set(r.x, r.y, r.z);
    },
  }; return A;
}
