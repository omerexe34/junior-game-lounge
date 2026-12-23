import * as THREE from 'three';
import { clamp, damp, wrap } from '../core/math.js';
import { byId } from '../data/catalog.js';
import { createBike } from '../models/bike.js';
import { BONE } from '../models/bike-spec.js';
import { createHeadlamp } from '../models/headlamp.js';
import { createRider } from '../models/rider.js';

/** Yük altındaki lastiğin yere yayılan payı (m). */
const SAG = 0.006, BASE = 0.58, TIRE = 0.028;

/**
 * Oyuncunun görünen hâli: bisiklet ve sürücü modeli, her karede fizik durumundan duruşa çevrilir; kazada ragdoll.
 * vf: araç çerçevesi (docs/MIMARI.md). crashView: kazada kameranın izleyeceği sahte oyuncu durumu.
 */
export function createAvatar({ scene, ground, quality, player: P, loadout, cam, fx, isDemo }) {
  const vf = new THREE.Group(), bike = createBike(loadout, { quality, game: true }), rider = createRider(loadout, { quality, game: true }), lamps = createHeadlamp(bike);
  vf.add(bike.group, rider.group); scene.add(vf);
  const rp = { dt: 0, mode: 'ride', bike, walk: P.walk }, bp = { dt: 0 }, low = new THREE.Vector3(), head = new THREE.Vector3(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const rag = new THREE.Vector3(), ragP = new THREE.Vector3(), ragV = new THREE.Vector3();
  const crashView = { mode: 'crash', pos: rag, vel: P.vel, yaw: 0, pitch: 0, lean: 0, speed: 0, airTime: 0, grounded: true, airborne: false };
  let chat = 0, buzzK = 0; // basamak tıkırtısı: evre ve şiddet
  let steerVis = 0, doll = false, worn = loadout, rise = 0, step = 0;
  /** Ragdoll'un zemini: kaplamanın üstü. */
  const deck = { height: (x, z, y, out) => { const h = ground.height(x, z, y, out); return h + ground.cover(x, z, h); }, normal: (x, z, y, n, e) => ground.normal(x, z, y, n, e), collide: (x, z, r, lo, hi, out) => ground.collide(x, z, r, lo, hi, out) };
  /** Fizik zemini ile çizilen kaplama arasındaki pay: yolda teker ve ayak asfalta gömülmez. */
  const lift = (x, y, z) => ground.cover(x, z, ground.height(x, z, y + 0.4));
  function level(dt, walk) {
    const p = walk ? P.bikePos : P.pos, a = walk ? P.bikeYaw : P.yaw, s = Math.sin(a) * BASE, c = Math.cos(a) * BASE, k = dt > 0 ? 1 - Math.exp(-dt * (8 + 4 * Math.abs(P.speed || 0))) : 1;
    rise += ((lift(p.x + s, p.y, p.z + c) + lift(p.x - s, p.y, p.z - c)) / 2 - rise) * k; if (walk) step += (lift(P.pos.x, P.pos.y, P.pos.z) - step) * k; else step = rise;
  }

  const n = new THREE.Vector3(), ax = new THREE.Vector3(), pt = new THREE.Vector3(), tilt = new THREE.Quaternion(); let propF = 0, propR = 0;
  /** Bisiklet uzayındaki noktanın yerden yüksekliği (m4: araç çerçevesi). */
  const over = (x, y, z) => { pt.set(x, y, z).applyMatrix4(m4); return pt.y - deck.height(pt.x, pt.z, pt.y + 0.5); };
  /** Tekerin yere en yakın noktasının yüksekliği. c: dingil, M: tekeri taşıyan kemik, r: yarıçap. */
  function rim(c, M, r) {
    ax.setFromMatrixColumn(M, 0).transformDirection(m4); pt.copy(c).applyMatrix4(m4); const k = n.dot(ax), l = (r - TIRE) / Math.sqrt(Math.max(1e-6, 1 - k * k)); // jantın en alt noktası, sonra lastiğin yuvarlağı
    pt.addScaledVector(n, -l - TIRE).addScaledVector(ax, l * k); return pt.y - deck.height(pt.x, pt.z, pt.y + 0.5);
  }
  /** Devrilen bisiklet yere değen parçalarıyla durur: önü (dönük tekerin kenarı, gidon ucu) ve arkası (teker, pedal, sele) ayrı ayrı yerin üstüne kalkar. */
  function settle(dt) {
    const o = bike.spec, q = bike.points, B = bike.bones, w = q.barDir, e = 0.07, g = 0.017; if (!o || Math.abs(P.lean) < 0.3) return void (propF = propR = 0); m4.compose(vf.position, vf.quaternion, one); ground.normal(P.pos.x, P.pos.z, P.pos.y + 0.5, n);
    const f = Math.max(0, -Math.min(rim(q.axleF, B[BONE.steer], o.R), over(q.gripL.x - w.x * e, q.gripL.y - w.y * e, q.gripL.z - w.z * e) - g, over(q.gripR.x + w.x * e, q.gripR.y + w.y * e, q.gripR.z + w.z * e) - g));
    const r = Math.max(0, -Math.min(rim(q.axleR, B[BONE.frame], o.Rr), over(q.pedalL.x + 0.05, q.pedalL.y - 0.02, q.pedalL.z), over(q.pedalR.x - 0.05, q.pedalR.y - 0.02, q.pedalR.z), over(q.seat.x + 0.07, q.seat.y, q.seat.z), over(q.seat.x - 0.07, q.seat.y, q.seat.z)));
    propF = damp(propF, Math.min(f, 0.4), 25, dt); propR = damp(propR, Math.min(r, 0.4), 25, dt); // basamak kenarına gelince birden zıplamaz
    const k = (propF - propR) / (q.axleF.z - q.axleR.z); vf.position.y += propR - k * q.axleR.z; vf.quaternion.premultiply(tilt.setFromAxisAngle(ax.set(-Math.cos(P.yaw), 0, Math.sin(P.yaw)), Math.atan(k)));
  }

  function home() { vf.add(rider.group); rider.group.position.set(0, 0, 0); rider.group.rotation.set(0, 0, 0); }
  function endCrash() { doll = false; if (rider.group.parent !== vf) { rider.stopRagdoll?.(); home(); } A.settled = 0; }
  function startCrash(matrix) {
    vf.updateMatrixWorld(true); rider.group.removeFromParent(); rider.group.position.set(0, 0, 0); rider.group.quaternion.identity(); scene.add(rider.group);
    doll = true; propF = propR = 0; matrix(m4).elements[13] += rise - SAG; rider.startRagdoll({ matrix: m4, vel: P.vel.clone(), spin: 3, bike });
  }
  function ragdoll(dt) {
    m4.compose(vf.position, vf.quaternion, one); const r = rider.updateRagdoll(dt, deck, m4); if (!r) return;
    A.settled = r.settled ? A.settled + dt : 0; rag.set(r.x, r.y, r.z);
    if (!(dt > 0) || isDemo()) return;
    ragV.subVectors(rag, ragP).divideScalar(Math.max(dt, 1e-3)); ragP.copy(rag); const y = ground.height(rag.x, rag.z, rag.y + 0.4);
    if (rag.y - y < 0.5 && ragV.lengthSq() < 900) fx.scrape(low.set(rag.x, y + 0.04, rag.z), ragV, P.mat, byId[worn.helmet].style === 'full', dt);
  }

  /**
   * Basamak tıkırtısı: tekerler gerçekte saniyede 25 kez vurur, ekran bunu göstermeye yetmez. Vuruş sıklığının seçilebilen katında (en çok 11 Hz)
   * çatal ve amortisör açılıp kapanır, kısa süspansiyonlu bisiklet gövdesiyle de sarsılır; sürücünün diz ve dirsekleri bunu kendi yayıyla yutar.
   */
  function rattle(dt, o) {
    const S = P.stair; if (!S) return; const beat = S.rate || 0; buzzK = damp(buzzK, P.mode === 'ride' && !P.airborne ? S.k * clamp(beat / 14, 0, 1) : 0, 12, dt); if (buzzK < 0.01) return; const m = Math.max(1, Math.ceil(beat / 11.5)); chat = (chat + beat / m * 6.2832 * dt) % 6283.2;
    const g = byId[worn.bike].geo, lag = g.wheelbase / 0.3 / m * 6.2832, a = Math.sin(chat), b = Math.sin(chat - lag), soft = q => clamp((q || 0) / 0.16, 0, 1); // lag: arka teker aynı basamağa sonra varır
    o.compF = clamp(o.compF + 0.05 + a * 0.24 * buzzK, 0, 1); o.compR = clamp(o.compR + 0.05 + b * 0.24 * buzzK, 0, 1); const hardF = 1 - soft(g.travelF), hardR = 1 - soft(g.travelR);
    vf.position.y += (0.004 + 0.009 * hardR) * b * buzzK; vf.rotateX(-(0.004 * a + 0.014 * (hardF * a - hardR * b)) * buzzK);
  }

  const A = {
    vf, bike, rider, lamps, crashView, settled: 0, endCrash, startCrash,
    dress(l) { worn = l; bike.apply(l); rider.apply(l); },
    /** Aynısı, karelere yayılarak (core/slice.js). */
    *dressing(l) { yield* bike.dressing(l); yield* rider.dressing(l); worn = l; },
    pose(dt) {
      const walk = P.mode === 'walk', riding = P.mode === 'ride', hs = Math.abs(P.speed), T = P.trick;
      steerVis = P.mode === 'crash' ? damp(steerVis, clamp(P.lean / 1.2, -1, 1) * 0.45, 5, dt) : damp(steerVis, riding ? P.steer * clamp(0.62 - hs * 0.045, 0.1, 0.62) : 0, 14, dt); // devrilen bisikletin gidonu yere doğru döner
      level(dt, walk);
      if (walk) { vf.position.copy(P.bikePos); vf.rotation.set(-(P.bikePitch || 0), P.bikeYaw, 0.13, 'YXZ'); } else { vf.position.copy(P.pos); vf.quaternion.copy(P.quat); } vf.position.y += rise - SAG;
      bp.dt = dt; bp.steer = steerVis + (T?.id === 'xup' ? T.k * 2.5 : 0) + (walk ? 0.45 : 0); bp.barspin = P.barspin; bp.whip = P.whip; bp.table = P.table; bp.crank = P.crank;
      bp.wheelF = P.wheelF; bp.wheelR = P.wheelR; bp.compF = walk ? 0.12 : P.compF; bp.compR = walk ? 0.12 : P.compR; rattle(dt, bp); bp.brakeF = bp.brakeR = P.brake; bike.update(bp);
      if (P.mode === 'crash') { settle(dt); return ragdoll(dt); }
      if (doll) endCrash();
      if (walk) { if (rider.group.parent !== scene) scene.add(rider.group); rider.group.position.copy(P.pos); rider.group.position.y += step; rider.group.rotation.set(0, P.yaw, 0); } else if (rider.group.parent !== vf) home();
      const down = P.stair && !P.airborne ? P.stair.k : 0; rp.dt = dt; rp.mode = P.mode; rp.crouch = Math.max(P.crouch, down * 0.5); rp.lean = P.lean; rp.steer = steerVis; rp.grounded = P.grounded; rp.airTime = P.airTime; rp.speed = hs; rp.trick = T; rp.impact = P.impact;
      rp.fore = clamp(P.manual > 0.1 ? -P.manual : P.airborne ? clamp(-P.pitch, -0.5, 0.5) : clamp(P.pitch * 1.4 - P.brake * 0.5 - down * 0.3, -1, 1), -1, 1);
      rp.pedaling = P.pedaling; rp.sprint = P.pedaling && hs < 7; rp.brake = P.brake; rp.look = clamp(wrap(cam.yaw - P.yaw) * 0.5, -0.8, 0.8); rp.idle = riding && hs < 0.3 && P.grounded;
      rider.update(rp);
    },
    /** Kask kamerası için baş konumu (dünya) ya da null. */
    headWorld() { if (!rider.headPos || P.mode !== 'ride') return null; head.copy(rider.headPos); return rider.group.parent === vf ? head.applyMatrix4(vf.matrixWorld) : head; },
  };
  return A;
}
