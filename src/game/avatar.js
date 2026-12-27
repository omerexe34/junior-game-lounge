import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, sat, smooth, wrap } from '../core/math.js';
import { byId } from '../data/catalog.js';
import { createBike } from '../models/bike.js';
import { BONE } from '../models/bike-spec.js';
import { createHeadlamp } from '../models/headlamp.js';
import { MUD } from '../models/mud-map.js';
import { hold } from '../models/phone.js';
import { createRider } from '../models/rider.js';
import { B, SIDE_N } from '../models/rider-rig.js';
import { layBar } from '../models/trick-shape.js';
import { swingBar, swingCrank } from '../models/whip-shape.js';
import { accent } from './stair-beat.js';
import { createBreakage, glance } from './kirik.js';
import { createWheels } from './wheels.js';

/** Yük altındaki lastiğin yere yayılan payı (m). */
const SAG = 0.006, BASE = 0.58, TIRE = 0.028, HANDS = [B.hand, B.hand + SIDE_N];
const LAG = 1 / 60; // sn: göz başın hızla bu kadar gerisindedir. Kare süresinden bağımsızdır: eskiden bir önceki karenin yeriydi, 20 karede bacakların içine giriyor, düzensiz karede ileri geri oynuyordu

/**
 * Oyuncunun görünen hâli: bisiklet ve sürücü modeli, her karede fizik durumundan duruşa çevrilir; kazada ragdoll.
 * vf: araç çerçevesi (docs/MIMARI.md). crashView: kazada kameranın izleyeceği sahte oyuncu durumu.
 */
export function createAvatar({ scene, ground, quality, player: P, loadout, cam, fx, isDemo }) {
  const vf = new THREE.Group(), bike = createBike(loadout, { quality, game: true }), rider = createRider(loadout, { quality, game: true, own: true }), lamps = createHeadlamp(bike); bike.soil = rider.soil = MUD;
  vf.add(bike.group, rider.group); scene.add(vf);
  const rp = { dt: 0, mode: 'ride', bike, walk: P.walk }, bp = { dt: 0 }, low = new THREE.Vector3(), head = new THREE.Vector3(), grip = new THREE.Vector3(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const rag = new THREE.Vector3(), ragP = new THREE.Vector3(), ragV = new THREE.Vector3(), was = new THREE.Vector3();
  const crashView = { mode: 'crash', pos: rag, vel: P.vel, yaw: 0, pitch: 0, lean: 0, speed: 0, airTime: 0, grounded: true, airborne: false };
  const wheels = createWheels({ ground, player: P }), broken = createBreakage({ bike, ground, fx, few: quality.level === 'low', sound: (...a) => A.clatter?.(...a) });
  let crank = 0, crankP = 0, coast = 0, pitchP = 0, landT = 0, toLand = 9, touchT = 0, edge = 9, lipT = 0.01; // görünen krank, fiziğinki, kaç sn'dir çevrilmiyor; taklanın hızı için önceki yunuslama; inişe ve kenara kalan süre
  let steerVis = 0, doll = false, worn = loadout, rise = 0, step = 0, gaze = -0.12, gazeT = 0, gazeTo = -0.12, sway = 0; // gaze: sürücünün baktığı yerin eğimi (rad); sway: pedala asılırken bisikletin sağa sola yatması
  /** Ragdoll'un zemini: kaplamanın üstü. */
  const deck = { height: (x, z, y, out) => { const h = ground.height(x, z, y, out); return h + ground.cover(x, z, h); }, normal: (x, z, y, n, e) => ground.normal(x, z, y, n, e), collide: (x, z, r, lo, hi, out) => ground.collide(x, z, r, lo, hi, out) };
  /** Fizik zemini ile çizilen kaplama arasındaki pay: yolda teker ve ayak asfalta gömülmez. */
  const lift = (x, y, z) => ground.cover(x, z, ground.height(x, z, y + 0.4));
  function level(dt, walk) {
    const p = walk ? P.bikePos : P.pos, a = walk ? P.bikeYaw : P.yaw, s = Math.sin(a) * BASE, c = Math.cos(a) * BASE, k = dt > 0 ? 1 - Math.exp(-dt * (8 + 4 * Math.abs(P.speed || 0))) : 1;
    rise += ((lift(p.x + s, p.y, p.z + c) + lift(p.x - s, p.y, p.z - c)) / 2 - rise) * k; if (walk) step += (lift(P.pos.x, P.pos.y, P.pos.z) - step) * k; else step = rise;
  }

  /** Uçarken kenara takılan bisikletin burnu bir karede birkaç derece döner (physics.js, mount): görünen gövde o vuruşu 0,1 sn'ye yayar, baş yerinden sıçramaz. */
  let knock = 0.0001, turnP = 0.0001, pitchQ = 0.0001, flew = 0.0001;
  function soften(dt) {
    const q = P.quat, now = Math.atan2(2 * (q.y * q.z - q.w * q.x), 1 - 2 * (q.x * q.x + q.z * q.z)), d = wrap(now - pitchQ), j = d - turnP * dt; pitchQ = now; turnP = dt > 0 ? clamp(d / dt, -14, 14) : 0; if (P.pos.distanceToSquared(was) > 9 || !(P.airborne || knock || flew > 0)) return void (knock = 0); const fly = P.airborne || flew > 0; flew = P.airborne ? 0.02 : flew - dt;
    if (fly && Math.abs(j) > 0.035) { knock = clamp(knock - j, -0.4, 0.4); turnP = 0; } knock *= Math.exp(-22 * dt); if (Math.abs(knock) < 1e-3) knock = 0; else vf.rotateX(-knock);
  }

  /** Zıplayıştan önceki çöküş (0..1): basıldığı an başlar, tekerler kalkarken biter. Fizik 0,045 sn'de kalkmaya başlar; gövde bir an daha çöker, sonra ayaklarını iterek uzanır. Girdi beklemez. */
  let dipT = 9.5; const dip = dt => { if (P.squat > 0 && dipT > 0.2) dipT = 0; else if (dipT < 9) dipT += dt; return P.mode === 'ride' ? smooth(-0.012, 0.055, dipT) * smooth(0.128, 0.05, dipT) : 0; };

  const n = new THREE.Vector3(), ax = new THREE.Vector3(), pt = new THREE.Vector3(), tilt = new THREE.Quaternion(); let propF = 0, propR = 0, propY = 0;
  /** Bisiklet uzayındaki noktanın yerden yüksekliği (m4: araç çerçevesi). */
  const over = (x, y, z) => { pt.set(x, y, z).applyMatrix4(m4); return clear(); };
  /** pt'nin altındaki yüzeye göre yüksekliği. Yüzey bisikletin durduğu yerin eğiminden aranır: burnu basamağın yarım metre altında kalan da üstündeki basamağı bulsun. */
  const clear = () => pt.y - deck.height(pt.x, pt.z, Math.max(pt.y, P.pos.y + clamp(-(n.x * (pt.x - P.pos.x) + n.z * (pt.z - P.pos.z)) / n.y, -0.8, 0.8)) + 0.5);
  /** Tekerin yere en yakın noktasının yüksekliği. c: dingil, M: tekeri taşıyan kemik, r: yarıçap. */
  function rim(c, M, r, bulge = 0) { // bulge: cips gibi yamulan jantın yana taşması, yarısı toprağa girmesin
    ax.setFromMatrixColumn(M, 0).transformDirection(m4); pt.copy(c).applyMatrix4(m4); const k = n.dot(ax), l = (r - TIRE) / Math.sqrt(Math.max(1e-6, 1 - k * k)); // jantın en alt noktası, sonra lastiğin yuvarlağı
    pt.addScaledVector(n, -l - TIRE).addScaledVector(ax, l * k); return clear() - Math.abs(bulge * k) * 0.8;
  }
  /** Yere değebilen uçların en alçağı. front: teker, gidon uçları; rear: teker, pedallar, sele. Kopan parça bisikleti yerden kaldırmaz. */
  function front() {
    const o = bike.spec, q = bike.points, w = q.barDir, e = 0.07, g = 0.017; if (broken.head) return over(q.head.x, q.head.y - 0.06, q.head.z);
    return Math.min(broken.front ? over(q.axleF.x, q.axleF.y, q.axleF.z) : rim(q.axleF, bike.bones[BONE.steer], o.R, bike.hurt.wheelF), over(q.gripL.x - w.x * e, q.gripL.y - w.y * e, q.gripL.z - w.z * e) - g, over(q.gripR.x + w.x * e, q.gripR.y + w.y * e, q.gripR.z + w.z * e) - g);
  }
  function rear() {
    const o = bike.spec, q = bike.points; return Math.min(broken.rear ? over(q.axleR.x, q.axleR.y - 0.03, q.axleR.z) : rim(q.axleR, bike.bones[BONE.frame], o.Rr, bike.hurt.wheelR), over(q.pedalL.x + 0.05, q.pedalL.y - 0.02, q.pedalL.z), over(q.pedalR.x - 0.05, q.pedalR.y - 0.02, q.pedalR.z), over(q.seat.x + 0.07, q.seat.y, q.seat.z), over(q.seat.x - 0.07, q.seat.y, q.seat.z));
  }
  /** Devrilen bisiklet yere değen parçalarıyla durur: önü ve arkası ayrı ayrı yerin üstüne kalkar. Havada burnunun üstüne dönen önce burnunun ucuna basar, sonra yatar (propY): basamağın içine girmez. */
  function settle(dt) {
    const q = bike.points; if (!bike.spec || Math.abs(P.lean) < 0.3) return void (propF = propR = propY = 0); if (P.crashT < 0.05) propY = 0; m4.compose(vf.position, vf.quaternion, one); ground.normal(P.pos.x, P.pos.z, P.pos.y + 0.5, n);
    const sink = -0.45 * sat(1 - (P.pos.y - deck.height(P.pos.x, P.pos.z, P.pos.y + 0.5)) / 0.3); // tekeri giden uç yere kadar iner, havada asılı kalmaz
    propF = damp(propF, clamp(-front(), broken.front || broken.head ? sink : 0, 0.4), 25, dt); propR = damp(propR, clamp(-rear(), broken.rear ? sink : 0, 0.4), 25, dt); // basamak kenarına gelince birden zıplamaz
    const k = (propF - propR) / (q.axleF.z - q.axleR.z); vf.position.y += propR - k * q.axleR.z; vf.quaternion.premultiply(tilt.setFromAxisAngle(ax.set(-Math.cos(P.yaw), 0, Math.sin(P.yaw)), Math.atan(k)));
    m4.compose(vf.position, vf.quaternion, one); const low = Math.max(0, -Math.min(front(), rear()) - 0.05); propY = damp(propY, low, low > propY ? 60 : 14, dt); vf.position.y += propY;
  }

  function home() { vf.add(rider.group); rider.group.position.set(0, 0, 0); rider.group.rotation.set(0, 0, 0); }
  function endCrash() { doll = false; broken.end(); if (rider.group.parent !== vf) { rider.stopRagdoll?.(); home(); } A.settled = A.risen = 0; }
  /** Sürücü bisikletten ayrılır: hızla (P.fling) gidonun üstünden öne takla atar, yattığı yana hafifçe döner. Sert inişte (heavy) takla atmaz: olduğu yere çöker, öne kapaklanıp kayar. */
  function startCrash(matrix) {
    vf.updateMatrixWorld(true); rider.group.removeFromParent(); rider.group.position.set(0, 0, 0); rider.group.quaternion.identity(); scene.add(rider.group);
    doll = true; propF = propR = 0; matrix(m4).elements[13] += rise - SAG; const v = P.fling.clone(), heavy = P.crashSpin.heavy || 0; v.y *= 1 - 0.6 * heavy; rider.startRagdoll({ matrix: m4, vel: v, heavy, spin: low.set((2.6 + 3.6 * smooth(1.5, 5, Math.hypot(v.x, v.z))) * (1 - 0.5 * heavy), 0, P.lean >= 0 ? -1.1 : 1.1).applyQuaternion(vf.quaternion), vault: P.crashSpin.over ? 0.3 : 0, bike });
    if (A.fragile) broken.start(vf.matrixWorld, P.vel, P.hurt);
  }
  function ragdoll(dt) {
    m4.compose(vf.position, vf.quaternion, one); const r = rider.updateRagdoll(dt, deck, m4); if (!r) return;
    A.settled = r.settled ? A.settled + dt : 0; A.risen = r.up || 0; rag.set(r.x, r.y, r.z); const up = P.rules.rise; if (up && dt > 0 && !A.risen && P.crashT > up[0] && !isDemo()) rider.getUp(up[1], up[2]); // yerde yatıp kalmaz: ellerini dayar, dizine çöker, ayağa kalkar
    if (broken.lead) { const k = 0.6 * glance(broken.t) * sat(2 - broken.star.distanceTo(rag) / 5); rag.x += (broken.star.x - rag.x) * k; rag.y += (broken.star.y - rag.y) * k; rag.z += (broken.star.z - rag.z) * k; } // kameranın gözü bir an yuvarlanan tekere takılır
    if (!(dt > 0) || isDemo()) return;
    ragV.subVectors(rag, ragP).divideScalar(Math.max(dt, 1e-3)); ragP.copy(rag); const y = ground.height(rag.x, rag.z, rag.y + 0.4);
    if (rag.y - y < 0.5 && ragV.lengthSq() < 900) fx.scrape(low.set(rag.x - ragV.x * 0.05, y + 0.04, rag.z - ragV.z * 0.05), ragV, P.mat, byId[worn.helmet].style === 'full', dt * 0.45); // seyrek ve bedenin arkasında: toz düşeni örtmesin
  }

  /** Tekerler yerde, kadro yayda (wheels.js). Gövdenin izlemediği hızlı pay rp'ye yazılır; kamera basamak vuruşunu buradan duyar. */
  function ride(dt, o, hs, pedal) {
    rp.dip = dip(dt);
    if (P.pos.distanceToSquared(was) > 9) { wheels.reset(); sway = 0; } was.copy(P.pos); // ışınlandı
    const w = wheels.update(dt, byId[worn.bike].geo, hs, Math.max(P.crouch, 0), bike.points.axleF, bike.points.axleR, rise, rp.dip); o.compF = w.compF; o.compR = w.compR; o.steer += w.bar;
    // Pedala asılınca bisiklet basan bacağın karşısına yatar; hızlandıkça azalır
    const B = bike.points, push = pedal ? sat((8.5 - hs) / 6) * sat(0.35 + w.accel * 0.3) : 0; sway = damp(sway, push, 7, dt); const poise = P.poise || 0, roll = w.roll - poise * 0.13 + sway * 0.1 * clamp((B.pedalL.z - B.pedalR.z) / 0.34, -1, 1); o.steer += poise * 0.09; // whip'ten önce dudakta kısa bir yatış: arka oradan savrulur
    const f = flair(dt), out = f * 0.2, yaw = f * 0.15; if (f) { vf.translateX(0.9 * Math.sin(out) - 0.3 * Math.sin(yaw)); vf.rotateY(yaw); o.steer -= yaw; } // bisiklet sürücünün kalçasından sallanır: tekerler yana açılır, ön teker gidilen yöne bakar
    vf.translateY(w.heave); vf.rotateX(-w.shake); const tw = P.wheelie; if (tw?.k > 0.02) { vf.rotateZ(tw.roll * 0.07); o.steer += tw.roll * 0.16; } vf.rotateZ(roll + out); rp.heave = w.fastH; rp.shake = w.fastS; rp.roll = roll + out; rp.hinge = f ? 0.9 : 0; rp.twist = yaw; rp.accel = w.accel; if (w.hit) cam.jolt?.(w.hit);
  }
  /** Uzun uçuşta sürücünün üslubu (-1..1): bisiklet altında biraz yana açılır, inmeden toplanır; her uçuşta başka yana, başka ölçüde. Hareket, takla ve dönüş varken karışmaz. */
  /** Harekette bisikletin gövdeye karşı küçük yatışı (flair birimi): sağ bacak sola geçerken bisiklet sağa, sol el havadayken sola açılır. */
  const SWING = { cancan: -1.15, onehand: 0.8, nofoot: 0.3, nohander: 0.22, superman: 0.3 };
  /**
   * Havada dışarıdan kuvvet yoktur: bedenle bisikletin ortak ağırlık merkezi atlayışın çizgisinde kalır. Beden bisiklete göre geriye açılınca bisiklet öne gider, bisiklet yana savrulunca beden ters yana kayar.
   * Ölçü hareketin başladığı duruştur; pay kütlelerin oranıdır (sürücü 0,83).
   */
  const com = new THREE.Vector3(), com0 = new THREE.Vector3(), sum = new THREE.Vector3(), slip = new THREE.Vector3(); let acting = null;
  function balance(dt, T) {
    if (T) { const b = bike.points, g = rider.rig.pos, J = rider.rig.J; sum.addVectors(b.bb, b.axleF).add(b.axleR).multiplyScalar(0.17 / 3); com.copy(g[B.pelvis]).multiplyScalar(0.36).addScaledVector(g[B.chest], 0.29).addScaledVector(J.K[0], 0.09).addScaledVector(J.K[1], 0.09).add(sum); if (acting !== T) { acting = T; com0.copy(com).add(slip); } com.sub(com0).multiplyScalar(-smooth(0, 0.8, T.k / (T.size || 1)) * smooth(0.06, 0.24, toLand)).clampLength(0, 0.3); } else { acting = null; com.set(0, 0, 0); }
    if (!P.airborne) com.set(0, 0, 0); slip.lerp(com, 1 - Math.exp(-(P.airborne && toLand > 0.2 ? 24 : 34) * dt)); if (slip.lengthSq() > 1e-7) { vf.translateX(slip.x); vf.translateY(slip.y); vf.translateZ(slip.z); } else slip.set(0, 0, 0); // inişe doğru söner, kalanı yerde yumuşakça kapanır: teker değdiği karede hiçbir şey sıçramaz
  }
  let flairK = 0.0001, flairS = 0.5, flights = 0, up = false;
  function flair(dt) {
    if (P.airborne && !up) { const q = accent(++flights * 1.7, -1, 1); flairS = Math.sign(Math.abs(P.steer) > 0.25 ? P.steer : q) * (0.6 + 0.4 * Math.abs(q)); } up = P.airborne; const L = P.landing;
    const T = P.trick, want = up && T ? (SWING[T.id] || 0) * T.k : up && L && Math.abs(P.spin) < 0.2 && Math.abs(P.flip) < 0.3 ? flairS * smooth(0.5, 1.2, P.airTime + L.t) * smooth(0.06, 0.25, P.airTime) * smooth(0.2, 0.5, toLand) : 0;
    flairK = damp(flairK, want, want ? 6 : 10, dt); return Math.abs(flairK) > 0.002 ? flairK : 0;
  }

  /** Pedal çevrilmiyorken kollar yere paraleldir; yatarken dıştaki ayak aşağıda durur, içteki pedal yere değmez. İnişte ve havada çevrilmez. */
  function cranks(dt) {
    const d = wrap(P.crank - crankP), turning = P.pedaling && P.grounded && (P.manual > 0.1 ? P.wheelie.slope : P.pitch) > -0.16 && edge > 0.45 && !(P.stair?.k > 0.3); crankP = P.crank; coast = turning ? 0 : coast + dt;
    if (P.mode === 'crash') crank = dampAngle(crank, P.crank, 12, dt); else if (turning) crank += d; else if (coast > 0.1) crank = dampAngle(crank, P.grounded && Math.abs(P.lean) > 0.35 ? -Math.sign(P.lean) * Math.PI / 2 : Math.round(crank / Math.PI) * Math.PI, 9, dt);
    crank = wrap(crank); return turning;
  }
  /** İnişe kalan süre: fizik onu saniyede on kez kestirir, arada saat işler. */
  function countdown(dt) { const L = P.airborne && P.landing; if (!L) { toLand = 9; landT = 0; } else if (L.t !== landT || L.touch !== touchT) { landT = L.t; touchT = L.touch; toLand = L.touch < L.t - 0.06 ? L.touch + 0.02 : L.t; } else toLand = Math.max(0, toLand - dt); return toLand; }
  /**
   * Yarım saniye ileride kenar (duvarın üstü, rampanın ucu) var mı: zemin, gidilen çizginin altına birden düşüyor mu? Kalan süreyi verir (yoksa 9): sürücü oraya varmadan
   * çömelir, kenarda patlar. Basamak inişi ve kaldırım kenar sayılmaz. Zemin saniyede yirmi kez sorulur, arada saat işler.
   */
  function lip(dt, hs) {
    edge = edge < -0.1 || edge > 1 ? 9 : edge - dt; if (!P.grounded || P.airborne || hs < 3 || P.stair?.k > 0.1) return edge = 9; if ((lipT -= dt) > 0) return edge; lipT = 0.05; const s = 0.1, d = hs * s; let h = P.pos.y, up = d * Math.tan(clamp(P.pitch, -0.5, 0.6));
    for (let i = 1; i < 7; i++) { const y = ground.height(P.pos.x + P.vel.x * s * i, P.pos.z + P.vel.z * s * i, h + 0.6); if (h + up - y > 0.25 + 0.5 * d) return edge = Math.min(edge, s * i); up = y - h; h = y; } return edge;
  }

  /**
   * Nereye bakıyor: bir saniye sonra olacağı yere (havada: ineceği yere). Merdivene varmadan başı basamaklara iner, iniş biterken düze kalkar. Göz kafanın içinde de döner: baş açının dörtte üçünü alır.
   * Yer saniyede on kez sorulur.
   */
  function watch(dt, hs) {
    if ((gazeT -= dt) <= 0) {
      gazeT = 0.1; const eye = P.pos.y + 1.45, L = P.airborne && P.landing; let d = clamp(hs * 1.05, 4.5, 13), y;
      if (L) { d = Math.max(1.2, Math.hypot(L.x - P.pos.x, L.z - P.pos.z)); y = L.y; } else { const k = d / Math.max(hs, 0.5), x = P.pos.x + (hs > 0.5 ? P.vel.x * k : Math.sin(P.yaw) * d), z = P.pos.z + (hs > 0.5 ? P.vel.z * k : Math.cos(P.yaw) * d); y = ground.height(x, z, P.pos.y + 0.7 + Math.max(0, d * Math.tan(clamp(P.pitch, 0, 0.6)))); }
      gazeTo = clamp(Math.atan2(y - eye, d), -0.85, 0.3) * 0.76;
    } return gaze = damp(gaze, gazeTo, 7, dt);
  }

  const A = {
    vf, bike, rider, lamps, crashView, /** Elindeki telefon: { f, mesh } (game/telefon.js). */ tel: null, wheels: wheels.out, settled: 0, /** Düşen sürücünün ne kadar doğrulduğu (0..1; 1 ayakta). */ risen: 0, endCrash, startCrash, broken, /** Ayar: sert düşüşte bisiklet kırılsın mı. */ fragile: true, /** Kırılan parçaların sesi: (ad, güç, x, y, z). */ clatter: null,
    dress(l) { worn = l; bike.apply(l); rider.apply(l); },
    /** Aynısı, karelere yayılarak (core/slice.js). */
    *dressing(l) { yield* bike.dressing(l); yield* rider.dressing(l); worn = l; },
    pose(dt) {
      const walk = P.mode === 'walk', riding = P.mode === 'ride', hs = Math.abs(P.speed), T = P.trick;
      steerVis = P.mode === 'crash' ? damp(steerVis, clamp(P.lean / 1.2, -1, 1) * 0.45, 5, dt) : damp(steerVis, riding ? P.steer * clamp(0.62 - hs * 0.045, 0.1, 0.62) : 0, 14, dt); // devrilen bisikletin gidonu yere doğru döner
      level(dt, walk);
      if (walk) { vf.position.copy(P.bikePos); vf.rotation.set(-(P.bikePitch || 0), P.bikeYaw, 0.13, 'YXZ'); } else { vf.position.copy(P.pos); vf.quaternion.copy(P.quat); if (riding) soften(dt); } vf.position.y += rise - SAG;
      bp.dt = dt; bp.steer = steerVis - (riding ? P.slip * 0.9 - P.stoppie.bar : 0) + (T?.id === 'xup' ? T.k * 2.5 : 0) + layBar(P.table) + swingBar(P.swing || 0) + (walk ? 0.45 : 0); bp.barspin = P.barspin; bp.whip = P.whip; bp.table = P.table; bp.swing = P.swing || 0; bp.flat = P.flat; if (riding) lip(dt, hs); const pedaling = cranks(dt); bp.crank = swingCrank(crank, bp.swing);
      bp.wheelF = P.wheelF; bp.wheelR = P.wheelR; bp.compF = walk ? 0.12 : P.compF; bp.compR = walk ? 0.12 : P.compR; if (riding) ride(dt, bp, hs, pedaling); bp.brakeF = bp.brakeR = P.brake; bike.update(bp);
      if (P.mode === 'crash') { settle(dt); if (broken.grade) broken.update(dt, m4.compose(vf.position, vf.quaternion, one)); return ragdoll(dt); }
      if (doll) { endCrash(); if (riding) wheels.reset(); }
      if (walk) { if (rider.group.parent !== scene) scene.add(rider.group); rider.group.position.copy(P.pos); rider.group.position.y += step; rider.group.rotation.set(0, P.yaw, 0); } else if (rider.group.parent !== vf) home();
      rp.dt = dt; rp.mode = P.mode; rp.vel = P.vel; rp.yaw = P.yaw + (P.turn || 0); rp.pitch = riding ? wheels.out.pitch + knock : P.pitch; rp.lean = P.lean; rp.steer = steerVis; rp.speed = hs; rp.grounded = P.grounded; rp.airTime = P.airTime; rp.toLand = countdown(dt); rp.lip = edge;
      rp.crouch = P.crouch; rp.manual = P.manual; rp.nose = P.stoppie.k; rp.wheelie = P.wheelie; rp.trick = T; rp.impact = P.impact; rp.flipRate = P.airborne && dt > 0 ? wrap(P.pitch - pitchP) / dt * smooth(0.7, 1.2, Math.abs(P.flip)) : 0; pitchP = P.pitch; // inişten önce burnunu düzelten bisiklet takla atmıyor
      const S = P.slam, Y = P.ahead; rp.slams = S ? S.n : 0; rp.slamV = S && S.air ? S.v : 0; rp.lift = P.lift ? P.lift.t : 9; rp.turn = riding ? P.steer : 0; rp.stairs = riding && P.stair ? P.stair.k : 0; if (riding) rp.gaze = watch(dt, hs);
      rp.pedaling = pedaling; rp.sprint = pedaling && hs < 7; rp.brake = P.brake; rp.look = clamp(wrap(cam.yaw - P.yaw) * 0.5 + (Y && Y.w > 0 ? clamp(wrap(Y.yaw - P.yaw), -0.7, 0.7) * 0.4 * Y.w : 0), -0.8, 0.8); rp.idle = riding && hs < 0.3 && P.grounded;
      const H = A.tel, up = H && H.f.k > 0.002 && walk; rp.phone = up ? H.f : null; rider.update(rp); if (riding) balance(dt, T); if (up) hold(H.mesh, rider.rig, HANDS, H.f); else if (H) H.mesh.visible = false;
    },
    /** Kask kamerası için baş konumu (dünya) ya da null; bar: gidonun elcikleri arası, gaze: bakışın eğimi. */
    headWorld() { if (!rider.headPos || P.mode !== 'ride') return null; head.gaze = gaze; head.copy(rider.headPos); if (rider.group.parent !== vf) { head.bar = null; return head; } vf.updateWorldMatrix(false, false); head.bar = grip.addVectors(bike.points.gripL, bike.points.gripR).multiplyScalar(0.5).applyMatrix4(vf.matrixWorld); head.applyMatrix4(vf.matrixWorld); head.bar.addScaledVector(P.vel, -LAG); return head.addScaledVector(P.vel, -LAG); },
  };
  return A;
}
