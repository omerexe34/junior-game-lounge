import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, sat, smooth, wrap } from '../core/math.js';
import { byId } from '../data/catalog.js';
import { createBike } from '../models/bike.js';
import { BONE } from '../models/bike-spec.js';
import { createHeadlamp } from '../models/headlamp.js';
import { createRider } from '../models/rider.js';
import { beatEvery, beatFirst, stepRate } from './stair-beat.js';

/** Yük altındaki lastiğin yere yayılan payı (m). */
const SAG = 0.006, BASE = 0.58, TIRE = 0.028;
/** Basamakta tekerin inip kalktığı yol (m; yavaşken gerçek basamağınki, hızlanınca abartılı). */
const KNOCK = [0.043, 0.065];
/** Kaplamaya göre tekerin titreşimi (m). */
const ROUGH = { cobble: 0.0055, stone: 0.0035, tile: 0.003, wood: 0.003, dirt: 0.006, trail: 0.006, grass: 0.005, gravel: 0.007, rock: 0.008 };
/** Takırtının dalgaları, birim büyüklükte. q yarım: vuruş (teker en altta), aralarda basamak ucu. Taşlı yolda iki uyumsuz dalga: düzenli sallanmaz. */
const wave = q => Math.abs(Math.cos(Math.PI * q)) - 0.64, stony = q => (Math.sin(q) + Math.sin(q * 0.62 + 1.7)) * 0.6;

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
  let phase = 0, knock = 0, stepP = 0, steps = 0, every = 1, next = 0, span = 1, rough = 0, jig = 0, frameT = 1 / 60; // sarsıntı: vuruşun evresi ve şiddeti; sayaç ve izleyeni, kaç basamakta bir, sıradaki vuruşun basamağı ve arası; taşın şiddeti ve evresi, karenin süresi
  let crank = 0, crankP = 0, coast = 0, pitchP = 0, landT = 0, toLand = 9, edge = 9; // görünen krank, fiziğinki, kaç sn'dir çevrilmiyor; taklanın hızı için önceki yunuslama; inişe ve kenara kalan süre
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
  /** Sürücü bisikletten ayrılır: hızla (P.fling) gidonun üstünden öne takla atar, yattığı yana hafifçe döner. */
  function startCrash(matrix) {
    vf.updateMatrixWorld(true); rider.group.removeFromParent(); rider.group.position.set(0, 0, 0); rider.group.quaternion.identity(); scene.add(rider.group);
    doll = true; propF = propR = 0; matrix(m4).elements[13] += rise - SAG; const v = P.fling.clone(); rider.startRagdoll({ matrix: m4, vel: v, spin: low.set(2.6 + 3.6 * smooth(1.5, 5, Math.hypot(v.x, v.z)), 0, P.lean >= 0 ? -1.1 : 1.1).applyQuaternion(vf.quaternion), vault: P.crashSpin.over ? 0.3 : 0, bike });
  }
  function ragdoll(dt) {
    m4.compose(vf.position, vf.quaternion, one); const r = rider.updateRagdoll(dt, deck, m4); if (!r) return;
    A.settled = r.settled ? A.settled + dt : 0; rag.set(r.x, r.y, r.z);
    if (!(dt > 0) || isDemo()) return;
    ragV.subVectors(rag, ragP).divideScalar(Math.max(dt, 1e-3)); ragP.copy(rag); const y = ground.height(rag.x, rag.z, rag.y + 0.4);
    if (rag.y - y < 0.5 && ragV.lengthSq() < 900) fx.scrape(low.set(rag.x - ragV.x * 0.05, y + 0.04, rag.z - ragV.z * 0.05), ragV, P.mat, byId[worn.helmet].style === 'full', dt * 0.45); // seyrek ve bedenin arkasında: toz düşeni örtmesin
  }

  /**
   * Basamak ve taş sarsıntısı. Tekerler gerçekte saniyede 30 basamağa vurur; ekran bunu gösteremez. Görünen vuruşlar sesle ortaktır (stair-beat.js); kare hızı yetmezse vuruş başına
   * en az dört kare kalacak kadar seyrelir, ama hep duyulan bir vuruşa denk gelir. Vuruş anında teker en altta, arada basamak ucunun üstündedir; arka teker sonra gelir. Yolunu süspansiyon
   * kadar yutar, kalanı kadroyu oynatır (sert arkada hepsi); gövde sakindir (rider-pose.js), diz ve dirsek çalışır. Kamera aynı vuruşu duyar.
   */
  function rattle(dt, o, hs) {
    const S = P.stair, down = S && P.mode === 'ride' && !P.airborne ? S.k : 0, on = P.mode === 'ride' && P.grounded, g = byId[worn.bike].geo; frameT += (dt - frameT) * Math.min(1, dt * 2);
    if (S) {
      const rate = stepRate(S, Math.abs(P.speed)), d = S.step - stepP; if (down) every = beatEvery(S, rate, every); const show = every * Math.max(1, Math.ceil(rate / every * 4 * frameT - 0.05)); stepP = S.step;
      if (d < 0 || knock < 0.01) { steps = S.step; next = beatFirst(S, every); span = show; } else steps = damp(steps + (d > 0 && d < 4 ? d : rate * dt), S.step, 4, dt); // teker bir an havalanınca sayaç durur, takırtı durmaz
      while (steps >= next) { span = show; next += show; } phase = 0.5 - (next - steps) / span; // yarım: vuruş
      knock = damp(knock, down * sat(hs / 3), down ? 34 : 12, dt);
    }
    rough = damp(rough, on ? (ROUGH[P.mat] || 0) * sat(hs / 6) * (1 - down) : 0, 6, dt); jig = (jig + Math.min(7.5, 1 + hs * 0.7, 0.2 / frameT) * 6.2832 * dt) % 6283.2;
    const big = lerp(KNOCK[0], KNOCK[1], sat((hs - 4) / 4)) * knock, hit = big * wave(phase), front = hit + rough * stony(jig), rear = big * wave(phase - 0.4) + rough * stony(jig - 2.1);
    const softF = 0.75 * sat(g.travelF / 0.2), softR = 0.75 * sat(g.travelR / 0.2); o.compF = sat(o.compF + front * softF / g.travelF); if (softR) o.compR = sat(o.compR + rear * softR / g.travelR);
    const f = front * (1 - softF), r = rear * (1 - softR); rp.heave = (f + r) / 2; rp.shake = (f - r) / g.wheelbase; vf.translateY(rp.heave); vf.rotateX(-rp.shake); cam.jolt?.(hit / KNOCK[1]);
  }

  /** Pedal çevrilmiyorken kollar yere paraleldir; yatarken dıştaki ayak aşağıda durur, içteki pedal yere değmez. İnişte ve havada çevrilmez. */
  function cranks(dt) {
    const d = wrap(P.crank - crankP), turning = P.pedaling && P.grounded && P.pitch > -0.16 && P.manual < 0.1 && edge > 0.45 && !(P.stair?.k > 0.3); crankP = P.crank; coast = turning ? 0 : coast + dt;
    if (P.mode === 'crash') crank = dampAngle(crank, P.crank, 12, dt); else if (turning) crank += d; else if (coast > 0.1) crank = dampAngle(crank, P.grounded && Math.abs(P.lean) > 0.35 ? -Math.sign(P.lean) * Math.PI / 2 : Math.round(crank / Math.PI) * Math.PI, 9, dt);
    crank = wrap(crank); return turning;
  }
  /** İnişe kalan süre: fizik onu saniyede on kez kestirir, arada saat işler. */
  function countdown(dt) { const L = P.airborne && P.landing; if (!L) { toLand = 9; landT = 0; } else if (L.t !== landT) toLand = landT = L.t; else toLand = Math.max(0, toLand - dt); return toLand; }
  /**
   * Yarım saniye ileride kenar (duvarın üstü, rampanın ucu) var mı: zemin, gidilen çizginin altına birden düşüyor mu? Kalan süreyi verir (yoksa 9): sürücü oraya varmadan
   * çömelir, kenarda patlar. Basamak inişi ve kaldırım kenar sayılmaz.
   */
  function lip(dt, hs) {
    edge = edge < -0.1 || edge > 1 ? 9 : edge - dt; if (!P.grounded || P.airborne || hs < 3 || P.stair?.k > 0.1) return edge = 9; const s = 0.1, d = hs * s; let h = P.pos.y, up = d * Math.tan(clamp(P.pitch, -0.5, 0.6));
    for (let i = 1; i < 7; i++) { const y = ground.height(P.pos.x + P.vel.x * s * i, P.pos.z + P.vel.z * s * i, h + 0.6); if (h + up - y > 0.25 + 0.5 * d) return edge = Math.min(edge, s * i); up = y - h; h = y; } return edge;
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
      bp.dt = dt; bp.steer = steerVis + (T?.id === 'xup' ? T.k * 2.5 : 0) + (walk ? 0.45 : 0); bp.barspin = P.barspin; bp.whip = P.whip; bp.table = P.table; if (riding) lip(dt, hs); const pedaling = cranks(dt); bp.crank = crank;
      bp.wheelF = P.wheelF; bp.wheelR = P.wheelR; bp.compF = walk ? 0.12 : P.compF; bp.compR = walk ? 0.12 : P.compR; rattle(dt, bp, hs); bp.brakeF = bp.brakeR = P.brake; bike.update(bp);
      if (P.mode === 'crash') { settle(dt); return ragdoll(dt); }
      if (doll) endCrash();
      if (walk) { if (rider.group.parent !== scene) scene.add(rider.group); rider.group.position.copy(P.pos); rider.group.position.y += step; rider.group.rotation.set(0, P.yaw, 0); } else if (rider.group.parent !== vf) home();
      rp.dt = dt; rp.mode = P.mode; rp.vel = P.vel; rp.yaw = P.yaw + (P.turn || 0); rp.pitch = P.pitch; rp.lean = P.lean; rp.steer = steerVis; rp.speed = hs; rp.grounded = P.grounded; rp.airTime = P.airTime; rp.toLand = countdown(dt); rp.lip = edge;
      rp.crouch = P.crouch; rp.manual = P.manual; rp.trick = T; rp.impact = P.impact; rp.flipRate = P.airborne && dt > 0 ? wrap(P.pitch - pitchP) / dt * smooth(0.7, 1.2, Math.abs(P.flip)) : 0; pitchP = P.pitch; // inişten önce burnunu düzelten bisiklet takla atmıyor
      rp.pedaling = pedaling; rp.sprint = pedaling && hs < 7; rp.brake = P.brake; rp.look = clamp(wrap(cam.yaw - P.yaw) * 0.5, -0.8, 0.8); rp.idle = riding && hs < 0.3 && P.grounded;
      rider.update(rp);
    },
    /** Kask kamerası için baş konumu (dünya) ya da null. */
    headWorld() { if (!rider.headPos || P.mode !== 'ride') return null; head.copy(rider.headPos); return rider.group.parent === vf ? head.applyMatrix4(vf.matrixWorld) : head; },
  };
  return A;
}
