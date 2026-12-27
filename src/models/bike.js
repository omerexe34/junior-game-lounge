/**
 * Bisiklet modeli: paketlerdeki kadro ve parçaları (assets/models) kuşanıma göre tek ağda birleştirir; süspansiyon, gidon, whip, krank ve
 * teker hareketlerini kemik matrislerine yazar. Kablolar ve zincir de aynı ağdadır, hareketleri köşe gölgelendiricisinde: bütün bisiklet tek çizim çağrısı.
 */
import * as THREE from 'three';
import { missing, worn } from '../data/catalog.js';
import { sat } from '../core/math.js';
import { finish } from '../core/slice.js';
import { BONE, makeSpec, makeLinkState, solveLink } from './bike-spec.js';
import { assembleSteps, ownParts } from './bike-build.js';
import { kitOf, lookOf, stockName } from './bike-kit.js';
import { shockInk } from './shock-kit.js';
import { CHAIN, jockeys, swingAt, swingOf } from './flex.js';
import { driveKey } from './drive-kit.js';
import { discPart, discSize } from './disc-kit.js';
import { forkPrint } from './fork-kit.js';
import { Lights, WORLD, carry } from './lite-light.js';
import { bikePatterns, isLite, liteBike, liteBikeDepth } from './lite-model.js';
import { CLEAN } from './mud-map.js';
import { Palette, modelDepth, modelMaterial, putBone } from './model-material.js';
import { liverySteps } from './livery.js';
import { DESIGN } from './bike-art.js';
import { STYLE, materials } from './paint.js';
import { EK, extraArt, extraLook, extraShape } from './ek-kit.js';
import { TIRE_H, treadMap } from './wheel.js';
import { lay, layCrank } from './trick-shape.js';
import { swing, swingToe } from './whip-shape.js';

export { PEDAL } from './bike-build.js';
const BUMPER = 0.98; // dip tamponu: tam sıkışmada taç ile lastik arasında pay kalır
const HARDTAIL_SAG = 0.07; // game/physics.js: arka yolu olmayan bisiklette kullanılan en küçük süspansiyon yolu
const SIDES = [1, -1], REAR = [BONE.arm, BONE.stay, BONE.rock, BONE.shockA, BONE.shockB, BONE.spring], BONES = Object.keys(BONE).length;
const LEVEL = { high: [0, 1], mid: [0, 2], low: [1, 2], lean: [1, 3] }; // [vitrin, oyun]: garajda telefon da en ayrıntılı modeli gösterir, oda boştur. lean: quality.lean
const OWN = ['hub', 'rotor', 'fork', 'shock', 'bar', 'grips', 'saddle', 'pedals', 'mech', 'chain'];

const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
/** Bisiklet düzleminde: p0 noktasını p1'e taşıyan, x çevresinde a kadar dönme. [y, z] çiftleri. */
function planar(out, a, p0, p1) { const c = Math.cos(a), s = Math.sin(a); return out.set(1, 0, 0, 0, 0, c, -s, p1[0] - c * p0[0] + s * p0[1], 0, s, c, p1[1] - s * p0[0] - c * p0[1], 0, 0, 0, 1); }
/** p noktasından geçen birim eksen çevresinde dönme. */
function about(out, p, axis, a) { _q.setFromAxisAngle(axis, a); _v.copy(p).applyQuaternion(_q).negate().add(p); return out.compose(_v, _q, _s); }

const geoCache = new Map(); // NPC bisikletleri aynı ağı paylaşır

/**
 * @param loadout data/catalog.js kuşanımı. lod 0 oyuncu/vitrin, 1 NPC (en sade düzey, ortak ağ). quality.level ayrıntı düzeyini seçer.
 * Araç çerçevesi şasiye bağlıdır (fizik gövdeyi sıkışma kadar alçaltır): sıkışınca tekerler çerçevede yükselir.
 * game: true ise oyun kamerasına göre bir düzey sade kurulur; telefonda takip mesafesinden daha da sade parçalar çizilir (ready). shade: gölgeyi düşüren sade kopyanın düzeyi (oyunda 3, vitrinde 1-2; 0: kopya yok, ağın kendisi düşürür).
 * lazy: kurulurken giydirilmez; dressing(l) adım adım bitirilince görünür (dükkân).
 * planted: true verilirse tersine tekerler y=0'da kalır, şasi çöker (vitrin gibi fiziksiz sahneler için); sele borusu da ürün fotoğrafındaki gibi açıktır (spec: up).
 * light: telefonda (low, mid) ışığın geldiği yer (lite-light.js): sokak ya da dükkân odası. Orada malzeme ömür boyu birdir; donanım değişince yalnız dokuları ve paleti değişir.
 */
export function createBike(loadout, { lod = 0, quality = null, planted = false, game = false, shade = game ? 3 : 0, lazy = false, light = WORLD } = {}) {
  const group = new THREE.Group(); group.name = 'bisiklet'; const V = () => new THREE.Vector3();
  const points = { gripL: V(), gripR: V(), pedalL: V(), pedalR: V(), seat: V(), bb: V(), head: V(), axleF: V(), axleR: V(), lamp: V(), tail: V(), beam: 1, light: '', barDir: new THREE.Vector3(-1, 0, 0), pedalAngle: 0, quat: new THREE.Quaternion() };
  const bones = Array.from({ length: BONES }, () => new THREE.Matrix4()), B = group.userData.bones = bones, link = makeLinkState(), chassis = new THREE.Matrix4(), tmpA = [0, 0], tmpB = [0, 0], jA = [0, 0], jB = [0, 0];
  const level = lod ? 3 : (LEVEL[quality?.lean ? 'lean' : quality?.rich ? 'high' : quality?.level] || LEVEL.high)[game ? 1 : 0], flex = lod ? null : { uChain: { value: new Float32Array(CHAIN) }, uChainI: { value: new THREE.Vector4() }, uAxisP: { value: new THREE.Vector4() }, uAxisD: { value: new THREE.Vector4() }, uBend: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) } };
  const soil = { value: CLEAN }, lights = !lod && isLite(quality?.level) ? new Lights(light, 0.55) : null, own = lights && liteBike(lights, flex), dark = own && liteBikeDepth(own), palette = own ? null : new Palette(64); if (own && game && level > 2) shade = 0; // en sade ağın uzak kopyası olmaz; orada gölge haritası da yoktur (world/sun.js)
  const hurt = { wheelF: 0, wheelR: 0, tyreF: 0, tyreR: 0, bar: 0, loose: 0, chain: 0, yaw: 0, pitch: 0, leverL: 0, leverR: 0, slap: 0, turnF: 0, turnR: 0 }; let o = null, A = null, key = '', mesh = null, livery = null, artKey = '', rolled = 0, away = false; const last = {};

  function clear() { if (mesh) { group.remove(mesh); if (!mesh.userData.shared) mesh.geometry.dispose(); if (!own) { mesh.material.dispose(); mesh.customDepthMaterial.dispose(); } mesh = null; } }
  /** Telefonda her çizimden hemen önce: kemikler dünyaya taşınır, ışık takımı dolar, görüntüdeki boya göre ayrıntı seçilir. away: ekranın yarı yüksekliği bisikletin orada kaç metre (60° açıda uzaklığın 0,58 katı); iki eşik arasında eski seçim kalır; takip kamerası (4 - 6 m) ayrıntılı kopyayı görür. */
  const calm = quality?.level === 'low' ? 0.68 : 1; // en alt kademede takip kamerası da çoğunlukla sade kopyayı görür: 10 bin üçgen, sahnenin yirmide biri
  const ready = (r, s, camera, g, m) => {
    const M = mesh.matrixWorld.elements, U = own.uniforms.uBone.value; for (let i = 0; i < BONES; i++) carry(U, i, M, B[i].elements); if (m !== own) return; lights.aim(r, camera, M);
    const { far, main } = g.userData, c = camera.matrixWorld.elements; if (far) { away = Math.hypot(c[12] - M[12], c[13] - M[13] - 0.5, c[14] - M[14]) / camera.projectionMatrix.elements[5] > (away ? 3.3 : 3.7) * calm; g.setDrawRange(away ? far[0] : 0, away ? far[1] : main); }
  };
  /**
   * Donanımı değiştirir. Üreteç (core/slice.js): yeni ağ hazır olana dek eskisi yerinde durur, değişim tek adımda olur.
   * Biçimi değiştiren parça ağı, yazısı değişen atlası yeniler; yalnız rengi değişen parça palete yazılır.
   */
  function* dressing(l) {
    const get = s => lookOf(worn(l, s)), gone = missing(l), item = get('bike'), paint = get('paint'), set = { brake: get('brakes'), tire: get('tires'), rim: get('rims'), second: get('paint2') }; for (const s of OWN) set[s] = get(s); for (const s of EK) set[s] = get(s);
    const k = [item, paint, ...Object.values(set)].map(i => i.id).concat(gone).join('|'); if (k === key) return;
    set.show = planted; set.missing = gone; points.beam = set.light.beam || 1; points.light = set.light.model || ''; const { brake, tire, rim, fork } = set, q = makeSpec(item, set), kit = kitOf(item, set), tread = (tire.tread || tire.knob) + (tire.whole ? '+' : ''), shape = [item.id, q.forkId, q.shockId, shockInk(item, set.shock), q.rise, !!set.bar.brace, kit.grip, kit.saddle, ownParts(item, set), kit.pedal, driveKey(set.mech, set.chain), brake.model + (brake.calC ? '+' : '') + (brake.levC ? '+' : ''), discPart(set.rotor, discSize(item, brake, set.rotor)), tread, rim.deep || 0, rim.decal ? 1 : 0, extraShape(set), ...gone].join('|');
    const words = { tire: tire.name + (q.Rr === q.R ? ` · ${q.R < 0.32 ? 24 : q.R < 0.345 ? 26 : q.R < 0.36 ? '27.5' : 29}` : ''), rimText: rim.text || STYLE[item.id]?.rimText || 'FAITH F22', ...(rim.decal ? { rimDecal: rim.decal } : STYLE[item.id]?.rimTag && { rimTag: STYLE[item.id].rimTag }), forkText: forkPrint(q.fork, fork, q.geo.travelF, item.id) || `${fork.body ? fork.name : stockName(item, 'fork').replace(' Sport', '')} ${Math.round(q.geo.travelF * 1000)}`, ...(tire.whole && { whole: tire.whole === true ? '1' : tire.whole }) }, ek = extraArt(set), art = lod ? '' : [item.id, q.forkId, ...Object.values(words), ...Object.values(ek).map(e => e?.id || e || '')].join('|');
    const same = mesh?.userData.shape === shape; let a = same ? A : lod ? geoCache.get(shape) : null, fresh = null, done = false; if (!a) { yield; a = yield* assembleSteps(item, set, level, { shadow: lod ? 0 : shade, flex: !!flex, far: !!own && game && level < 3 }); if (lod) geoCache.set(shape, a); }
    try { if (art !== artKey) { yield; fresh = yield* liverySteps(a.o, DESIGN[item.id] || DESIGN.firtina, { ...words, ek, forkLen: a.forkLen }, level < 1 || quality?.level === 'high' ? 2 : level < 3 ? 1.5 : 1); yield; } done = true; }
    finally { if (!done) { fresh?.dispose(); if (!lod && !same) a.geometry.dispose(); } } // yarıda bırakıldı: başka parça seçildi
    if (art !== artKey) { livery?.dispose(); livery = fresh; artKey = art; } if (!same) install(a, shape, tread); (own ? own.uniforms : mesh.material.uniforms2).uLiv.value = livery;
    key = k; const M = Object.assign(materials(o, item, paint, { ...set, far: level > 2 }), extraLook(set)); if (level > 1) M.tread.kind = 4; if (own && level < 3) M.spoke.kind = 0.5; A.mats.forEach((name, i) => M[name] && (own ? own.userData.paint(i, M[name]) : palette.set(i, M[name]))); update(last);
  }
  /** Kurulan ağ eskisinin yerine geçer. */
  function install(a, shape, tread) {
    clear(); A = a; o = a.o; const mat = own || modelMaterial({ bones: BONES, palette, livery, tread: level > 1 && !lod ? treadMap(tread) : null, coat: level < 3 && quality?.level !== 'low', flex, soil }); mesh = new THREE.Mesh(A.geometry, mat); mesh.customDepthMaterial = dark || modelDepth(mat, BONES); if (own) { own.uniforms.uPat.value = bikePatterns(tread); mesh.onBeforeRender = ready; } mesh.userData = { shape, shared: !!lod }; mesh.name = 'bisiklet'; mesh.castShadow = true; mesh.receiveShadow = !lod;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.35); mesh.matrixAutoUpdate = false; const g = A.geometry, { main: n, dark: from } = g.userData, m = g.index.count - from; if (m > 0) { mesh.onBeforeShadow = (r, q, cam, sc) => g.setDrawRange(from, sc.userData.uzak ? 0 : m); mesh.onAfterShadow = () => g.setDrawRange(0, n); } group.add(mesh);
    if (flex) { flex.uAxisP.value.set(0, o.S0[0], o.S0[1], o.barY); const W = flex.uBend.value; W[0].set(...o.axleF, 0, 0); W[1].set(...o.axleR, 0, 0); W[2].set(o.R - TIRE_H, o.Rr - TIRE_H, 0, 0); flex.uAxisD.value.set(0, o.up[0], o.up[1], 0); flex.uChain.value = A.chain.data; }
  }
  const apply = l => finish(dressing(l));

  /** Kemikleri masaüstü malzemesine yazar (telefonunki çizimden hemen önce okur). */
  function flush() { if (own || !mesh) return; const U = mesh.material.userData.bone; for (let i = 0; i < BONES; i++) putBone(U, i, B[i]); }
  /** Kırılma (game/kirik.js): hurt'ün yamulmaları köşede ve kemikte uygulanır, chain zinciri attırır. far: parçaları uzağa saçılan bisiklet görüşten çıktı sanılıp atılmaz. */
  function chainOff(kind) { if (A?.chain) { hurt.chain = kind; A.chain.fall(kind, o.axleR, o.jock0, o.jock1); } }
  function scattered(far) { if (mesh) mesh.frustumCulled = !far; }
  function heal() { for (const k in hurt) hurt[k] = 0; if (A?.chain) A.chain.fall(0); scattered(false); }

  function update(s) {
    if (!A) return; // henüz giydirilmedi (lazy)
    if (s !== last) Object.assign(last, s); const steer = (last.steer || 0) + (last.barspin || 0), whip = last.whip || 0, table = last.table || 0, crank = (last.crank || 0) + (table ? layCrank(table, last.crank || 0) : 0), cF = sat(last.compF || 0), sR = sat(last.compR || 0), cR = o.fs ? sR : 0, { axleF, axleR, bb } = o, slide = cF * o.geo.travelF * BUMPER, rest = A.rest;
    tmpA[0] = axleF[0] + o.up[0] * slide; tmpA[1] = axleF[1] + o.up[1] * slide; const rear = o.fs ? solveLink(o, cR, link).axle : axleR;
    // planted: iki dingil de teker yarıçapı yüksekliğinde kalacak şekilde şasi çöker. Sert arkada fizik yine de HARDTAIL_SAG kadar esner: kadro ön dingil çevresinde kalkar
    if (!o.fs && sR && !planted) planar(chassis, Math.asin(sR * HARDTAIL_SAG / o.geo.wheelbase), axleF, axleF);
    else if (planted && (cF || cR)) { const h = o.Rr - o.R, w = Math.hypot(tmpA[0] - rear[0], tmpA[1] - rear[1]), a = Math.atan2(tmpA[0] - rear[0], tmpA[1] - rear[1]) + Math.asin(h / w); tmpB[0] = o.Rr; tmpB[1] = -w / 2; planar(chassis, a, rear, tmpB); } else chassis.identity();
    if (table) chassis.multiply(lay(table)); if (last.swing) chassis.multiply(swing(last.swing, last.flat));
    const frame = B[BONE.frame].multiplyMatrices(chassis, about(_m, rest.H, rest.axis, whip)), front = B[BONE.steer].multiplyMatrices(chassis, about(_m, rest.H, rest.axis, steer));
    _m.makeTranslation(0, o.up[0] * slide, o.up[1] * slide); B[BONE.lowers].multiplyMatrices(front, _m); B[BONE.wheelF].multiplyMatrices(front, planar(_m, hurt.turnF || last.wheelF || 0, axleF, tmpA));
    const arm = B[BONE.arm];
    if (o.fs) {
      arm.multiplyMatrices(frame, planar(_m, link.arm, o.P1, o.P1)); B[BONE.stay].multiplyMatrices(frame, planar(_m, link.stay, o.P2, link.P2)); B[BONE.rock].multiplyMatrices(frame, planar(_m, link.rock, o.P4, o.P4));
      const { e0, q, moving0, spring } = A.shock; B[BONE.shockA].multiplyMatrices(frame, planar(_m, link.shock, e0, moving0 ? link.P5 : o.P6)); B[BONE.shockB].multiplyMatrices(frame, planar(_m, link.shock, q, moving0 ? o.P6 : link.P5));
      // Yay: iki tabla arasında eksenel ölçeklenir (gövde ucundan h uzaklığındaki tabla sabit)
      const { dy, dz, q: d, span } = spring, f = (link.len - o.link.S) / span; _r.set(1, 0, 0, 0, 0, 1 + f * dy * dy, f * dy * dz, -f * dy * d, 0, f * dy * dz, 1 + f * dz * dz, -f * dz * d, 0, 0, 0, 1); B[BONE.spring].multiplyMatrices(B[BONE.shockA], _r);
    } else for (const k of REAR) B[k].copy(frame);
    const carrier = o.fs ? B[o.axleOn === 'arm' ? BONE.arm : BONE.stay] : frame; B[BONE.wheelR].multiplyMatrices(frame, planar(_m, hurt.turnR || last.wheelR || 0, axleR, rear)); B[BONE.crank].multiplyMatrices(frame, planar(_m, crank, bb, bb));
    // Pedallar krankla dönmez; ayak bileği hareketi kadar salınır (+: burun aşağı)
    const tilt = points.pedalAngle = 0.1 * Math.sin(crank) + (last.swing ? swingToe(last.swing) : 0), cl = o.crank;
    for (const e of SIDES) { jA[0] = bb[0]; jA[1] = bb[1] + e * cl; jB[0] = bb[0] - Math.sin(crank) * cl * e; jB[1] = bb[1] + Math.cos(crank) * cl * e; const M = B[e > 0 ? BONE.pedalL : BONE.pedalR].multiplyMatrices(frame, planar(_m, tilt, jA, jB)); points[e > 0 ? 'pedalL' : 'pedalR'].set(A.pedal.x * e, jA[0] + A.pedal.top, jA[1]).applyMatrix4(M); }
    const { lever } = A; B[BONE.leverL].multiplyMatrices(front, about(_m, lever.pL, lever.aL, lever.pull * sat(last.brakeF || 0) - hurt.leverL)); B[BONE.leverR].multiplyMatrices(front, about(_m, lever.pR, lever.aR, lever.pull * sat(last.brakeR || 0) + hurt.leverR));
    if (hurt.yaw || hurt.pitch) B[BONE.seat].multiplyMatrices(frame, about(_m, rest.seat, UP, hurt.yaw)).multiply(about(_m, rest.seat, SIDE, hurt.pitch)); else B[BONE.seat].copy(frame);
    if (o.jock0) {
      const a = swingAt(swingOf(o), cR) + hurt.slap, p = o.pivot || o.jock0; B[BONE.cage].multiplyMatrices(carrier, planar(_m, a, p, p)); jockeys(o, link, a, jA, jB);
    } else B[BONE.cage].copy(frame);
    if (flex) { const C = A.chain; C.update(crank, rear, jA, jB); flex.uChainI.value.set(C.info[0], C.info[1], C.info[2], -o.chainX - (C.off === 1 ? 0.009 : 0)); flex.uAxisD.value.w = steer - whip; const W = flex.uBend.value; W[0].z = hurt.wheelF; W[0].w = hurt.tyreF; W[1].z = hurt.wheelR; W[1].w = hurt.tyreR; W[2].z = hurt.bar; W[2].w = hurt.loose; }
    if (last.slip) seatIn(last.slip, last.slipK);
    flush();
    if (s !== last && s.dt) { const w = last.wheelR || 0, d = Math.abs(w - rolled), q = sat((d * 12 - 0.2) * 2.5); rolled = w; if (own) own.uniforms.uSpin.value.set(q, 1 - q, 1); else mesh.material.uniforms2.uSpin.value = q; } // karede çeyrek dilimden hızlı dönen lastiğin dişleri birbirine karışır
    points.gripL.copy(rest.gripL).applyMatrix4(front); points.gripR.copy(rest.gripR).applyMatrix4(front); points.barDir.subVectors(points.gripR, points.gripL).normalize();
    points.seat.copy(rest.seat).applyMatrix4(frame); points.bb.copy(rest.bb).applyMatrix4(frame); points.head.copy(rest.head).applyMatrix4(chassis); points.axleF.set(0, tmpA[0], tmpA[1]).applyMatrix4(front); points.axleR.set(0, rear[0], rear[1]).applyMatrix4(frame); points.lamp.copy(rest.lamp).applyMatrix4(front); points.tail.copy(rest.tail).applyMatrix4(frame); points.quat.setFromRotationMatrix(frame);
  }
  /** Tezgâhta yerine oturan parça: k 1'den 0'a inerken çatal aşağıdan sürülür, tekerler ve amortisör yandan gelir. */
  function seatIn(slot, k) {
    const shift = (d, y, z, ...n) => { _m.makeTranslation(d * k, y * k, z * k); for (const i of n) B[i].premultiply(_m); };
    if (slot === 'fork') shift(0, -o.up[0] * 0.3, -o.up[1] * 0.3, BONE.steer, BONE.lowers, BONE.wheelF, BONE.leverL, BONE.leverR); else if (slot === 'shock') shift(-0.28, 0, 0, BONE.shockA, BONE.shockB, BONE.spring); else if (slot === 'rims') { shift(-0.34, 0, 0, BONE.wheelF, BONE.crank, BONE.pedalR, BONE.pedalL); shift(-0.34, 0, 0, BONE.wheelR); }
  }
  if (!lazy) apply(loadout);
  return { group, points, bones, hurt, chainOff, scattered, heal, flush, get rest() { return A?.rest; }, update, apply, dressing, lite: !!own, /** Üstündeki çamur: MUD ya da CLEAN (mud-map.js). */ set soil(v) { soil.value = v; if (lights) lights.soil = v; }, get spec() { return o; }, get mats() { return A.mats; }, get tris() { return A.geometry.userData.main / 3; }, dispose() { clear(); livery?.dispose(); palette?.texture.dispose(); own?.dispose(); dark?.dispose(); group.removeFromParent(); } };
}
