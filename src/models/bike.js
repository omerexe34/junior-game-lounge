/**
 * Bisiklet modeli: katalogdaki kuşanıma göre kadro, çatal, teker, fren ve aktarmayı kurar; her karede süspansiyon,
 * gidon, whip, krank ve teker hareketlerini kemik matrislerine yazar. Yakın modelde 5, uzak modelde 1 çizim çağrısı.
 */
import * as THREE from 'three';
import { byId, DEFAULT_LOADOUT } from '../data/catalog.js';
import { sat } from '../core/math.js';
import { Mesher } from './bike-mesh.js';
import { BONE, makeSpec, makeLinkState, solveLink } from './bike-spec.js';
import { SPRING, buildFrame, frameSweeps, shockEnds } from './bike-frame.js';
import { PEDAL, barCurve, buildCaliper, buildDrive, buildFork, buildLevers, buildWheel, forkMatrix, leverLayout } from './bike-parts.js';
import { Cables, Chain, staticHoses } from './bike-flex.js';
import { decalTexture } from './bike-decal.js';
import { buildFar } from './bike-far.js';
import { compactMesh } from '../core/cluster.js';

const HARDTAIL_SAG = 0.07; // game/physics.js: arka yolu olmayan bisiklette kullanılan en küçük süspansiyon yolu
const SIDES = [1, -1], REAR = [BONE.arm, BONE.stay, BONE.rock, BONE.shockA, BONE.shockB, BONE.spring];
const BONES = Object.keys(BONE).length;
/** Kemik matrisleri zaten araç çerçevesinde: dünya matrisi hesaplamadan dokuya yazılır (uzak koordinatta titreme olmaz). */
class RigSkeleton extends THREE.Skeleton {
  constructor() { const b = Array.from({ length: BONES }, () => { const k = new THREE.Bone(); k.matrixAutoUpdate = false; return k; }); super(b, b.map(() => new THREE.Matrix4())); }
  update() { for (let i = 0; i < BONES; i++) this.bones[i].matrix.toArray(this.boneMatrices, i * 16); if (this.boneTexture) this.boneTexture.needsUpdate = true; }
}

/** Köşe başına pürüz/metal okuyan standart malzeme. */
function pbrMaterial(props, physical = false) {
  const m = physical ? new THREE.MeshPhysicalMaterial({ vertexColors: true, ...props }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...props });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 pbr; varying vec2 vPbr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr = pbr;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPbr;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vPbr.x;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vPbr.y;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoatF90 = 0.3;\n#endif'); // vernik siluet kenarını karartmasın
  };
  m.customProgramCacheKey = () => 'bisiklet-pbr'; return m;
}

const _c1 = new THREE.Color(), _c2 = new THREE.Color(), lum = c => 0.3 * Math.sqrt(c.r) + 0.59 * Math.sqrt(c.g) + 0.11 * Math.sqrt(c.b);
function contrast(a, b) { _c1.set(a); _c2.set(b); const l = Math.abs(lum(_c1) - lum(_c2)); return l + 0.35 * (Math.abs(Math.sqrt(_c1.r) - Math.sqrt(_c2.r)) + Math.abs(Math.sqrt(_c1.b) - Math.sqrt(_c2.b))); }
/** Kuşanımdan renk düzeni; boya değişince vurgu ve yazı okunur kalır. */
function palette(o, item, paint, rim) {
  const frame = paint.color || item.colors.frame, light = lum(_c1.set(frame)) > 0.6; let accent = item.colors.accent; if (contrast(frame, accent) < 0.3) accent = light ? '#17181a' : '#f1ede2';
  const text = contrast(frame, accent) > 0.42 ? accent : light ? '#17181a' : '#f4f1e8', low = o.lowers === 'accent' ? item.colors.accent : o.lowers, dark = lum(_c1.set(accent)) < 0.25, pop = dark ? '#c8ccd0' : accent, simple = item.id === 'marti';
  return { frame, accent, partText: simple ? '#26282b' : dark ? '#d9dcdf' : accent, text, dark: '#17181a', rock: simple ? '#26282b' : dark ? '#2b2d31' : '#1b1c1f', spring: o.spring || accent, tube: o.tube || item.colors.fork, tubeChrome: simple, crown: '#1b1c1f', lowers: low, forkText: lum(_c2.set(low)) > 0.55 ? (light ? accent : '#17181a') : contrast(low, accent) > 0.4 ? accent : '#e9e6dc',
    bar: simple ? '#b9bdc1' : '#191a1c', barSurf: simple ? 'alu' : 'black', stem: simple ? '#26282b' : '#1c1d20', grip: '#131416', hub: pop, spoke: simple ? '#b5babf' : '#2c2e31', nipple: pop, rimText: lum(_c1.set(rim.color)) > 0.45 ? '#1a1b1d' : '#d9d9d4', ring: simple ? '#8f959b' : dark ? '#c8ccd0' : pop, crank: simple ? '#9da2a7' : '#1c1d20', pedal: simple ? '#2a2c2f' : pop, guide: '#2a2c30', chain: item.id === 'ida' ? '#c9a24a' : simple ? '#8a8e92' : '#b4b9be' };
}

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
/** Bisiklet düzleminde: p0 noktasını p1'e taşıyan, x çevresinde a kadar dönme. [y, z] çiftleri. */
function planar(out, a, p0, p1) {
  const c = Math.cos(a), s = Math.sin(a); return out.set(1, 0, 0, 0, 0, c, -s, p1[0] - c * p0[0] + s * p0[1], 0, s, c, p1[1] - s * p0[0] - c * p0[1], 0, 0, 0, 1);
}
/** p noktasından geçen birim eksen çevresinde dönme. */
function about(out, p, axis, a) { _q.setFromAxisAngle(axis, a); _v.copy(p).applyQuaternion(_q).negate().add(p); return out.compose(_v, _q, _s); }

let farShared = null; const farCache = new Map(), farMaterial = () => farShared || (farShared = pbrMaterial({}));

/**
 * @param loadout data/catalog.js kuşanımı. lod 0 oyuncu/vitrin, 1 NPC. quality.level 'mid'/'low' eğrileri daha seyrek böler; 'low' ise vernik katmanı da kapalı.
 * Araç çerçevesi şasiye bağlıdır (fizik gövdeyi sıkışma kadar alçaltır): sıkışınca tekerler çerçevede yükselir.
  * game: true ise oyun kamerasına göre hafifler: gölgeye kaba bir kopya düşer, zincir ve kablolar gölge atmaz, düşük ayarlarda bir pikselden küçük pah ve cıvatalar birleşir.
 * planted: true verilirse tersine tekerler y=0'da kalır, şasi çöker (vitrin gibi fiziksiz sahneler için).
 */
export function createBike(loadout, { lod = 0, quality = null, planted = false, game = false } = {}) {
  const group = new THREE.Group(); group.name = 'bisiklet';
  const points = { gripL: new THREE.Vector3(), gripR: new THREE.Vector3(), pedalL: new THREE.Vector3(), pedalR: new THREE.Vector3(), seat: new THREE.Vector3(), bb: new THREE.Vector3(), head: new THREE.Vector3(), axleF: new THREE.Vector3(), axleR: new THREE.Vector3(), barDir: new THREE.Vector3(-1, 0, 0), pedalAngle: 0, quat: new THREE.Quaternion() };
  const skeleton = new RigSkeleton(), B = skeleton.bones.map(b => b.matrix), link = makeLinkState(), chassis = new THREE.Matrix4(), tmpA = [0, 0], tmpB = [0, 0], jA = [0, 0], jB = [0, 0], cagePins = [jA, jB];
  let o = null, key = '', chain = null, cables = null, ends = null, texture = null, owned = [], lever = null, rest = null, spring = null; const last = {};

  function clear() { for (const m of [...group.children]) group.remove(m); for (const d of owned) d.dispose(); owned = []; chain = cables = texture = null; }
  function skinned(geo, mat) {
    const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.35); m.boundingBox = new THREE.Box3(new THREE.Vector3(-0.6, 0, -1.1), new THREE.Vector3(0.6, 1.4, 1.2)); m.castShadow = true; m.receiveShadow = lod === 0; group.add(m); return m;
  }
  function apply(l) {
    const get = s => byId[l && l[s]] || byId[DEFAULT_LOADOUT[s]], item = get('bike'), paint = get('paint'), brake = get('brakes'), tire = get('tires'), rim = get('rims'), k = [item, paint, brake, tire, rim].map(i => i.id).join('|'); if (k === key) return; key = k; clear();
    o = makeSpec(item); const C = palette(o, item, paint, rim), S = frameSweeps(o); ends = o.fs ? shockEnds(o) : null;
    if (o.fs) { const n = o.link.S, [a, z] = ends, dy = (z[0] - a[0]) / n, dz = (z[1] - a[1]) / n, h0 = SPRING[0], h1 = n - SPRING[1]; spring = { h0, h1, dy, dz, q: a[0] * dy + a[1] * dz + h0 }; }
    if (lod > 0) { let g = farCache.get(k); if (!g) { const b = new Mesher(1); buildFar(b, o, C, S, { tire, rim, brake }); farCache.set(k, g = b.part.geometry()); } skinned(g, farMaterial()); }
    else {
      const b = new Mesher({ low: 0.48, mid: 0.6 }[quality?.level] || 0.72), kit = { tire, rim, brake }, clear = quality?.level !== 'low'; buildFrame(b, o, C, S); buildFork(b, o, C); buildLevers(b, o, C, brake); buildWheel(b, o, C, kit, true); buildWheel(b, o, C, kit, false); buildDrive(b, o, C); buildCaliper(b, o, C, brake, true); buildCaliper(b, o, C, brake, false);
      const part = pbrMaterial({}), cable = pbrMaterial({}), coat = { roughness: paint.matte ? 0.62 : paint.metal ? 0.3 : 0.34, metalness: paint.metal ? 0.85 : paint.matte ? 0 : 0.12 }, gloss = clear && !paint.matte, paintM = pbrMaterial(gloss ? { ...coat, clearcoat: paint.metal ? 0.4 : 1, clearcoatRoughness: 0.08 } : coat, gloss);
      cables = new Cables(o, brake, S.dt, cable); staticHoses(b, o, C, S, brake, cables.legPoint); texture = decalTexture(o, tire.name);
      const decal = new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, transparent: true, alphaTest: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: paint.matte ? 0.6 : 0.35 }), links = new THREE.MeshStandardMaterial({ color: C.chain, roughness: 0.34, metalness: 0.8 });
      chain = new Chain(o, links); const G = [b.paint.geometry(), b.part.geometry(), b.decal.geometry()]; const cell = { low: 0.017, mid: 0.0055 }[quality?.level] || 0, main = [skinned(G[0], paintM), skinned(G[1], part)]; if (game) for (const m of main) compactMesh(m, { cell }); chain.mesh.castShadow = cables.mesh.castShadow = !game; const d = skinned(G[2], decal); d.castShadow = false; d.renderOrder = 1; group.add(chain.mesh, cables.mesh); chain.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, o.bb[0], (o.bb[1] + o.axleR[1]) / 2), 0.6); cables.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, o.a2c, 0), 0.9);
      owned = [...G, part, cable, paintM, decal, links, chain.mesh.geometry, chain.mesh, cables.mesh.geometry]; if (texture) owned.push(texture);
    }
    // Durağan ölçüler: araç çerçevesinde tutamaç ortası, sele, pedal mili
    const M = forkMatrix(o), bar = barCurve(o), L = leverLayout(o), g = new THREE.Vector3(...bar.g0).add(new THREE.Vector3(...bar.g1)).multiplyScalar(0.5), T = v => v.applyMatrix4(M);
    rest = { fork: M, gripL: T(g.clone()), gripR: T(g.clone().setX(-g.x)), seat: new THREE.Vector3(0, o.seat[0], o.seat[1]), bb: new THREE.Vector3(0, ...o.bb), head: new THREE.Vector3(0, ...o.head1), axis: new THREE.Vector3(0, ...o.up), H: new THREE.Vector3(0, ...o.S0), Z: new THREE.Vector3(0, 0, 1) };
    const mir = v => v.clone().setX(-v.x), ax = L.n.clone().transformDirection(M); lever = { pL: T(L.pivot.clone()), pR: T(mir(L.pivot)), aL: ax, aR: new THREE.Vector3(ax.x, -ax.y, -ax.z), sign: -Math.sign(new THREE.Vector3().crossVectors(L.n, L.q).dot(L.f)) };
    update(last);
  }

  function update(s) {
    if (s !== last) Object.assign(last, s); const steer = (last.steer || 0) + (last.barspin || 0), whip = last.whip || 0, table = last.table || 0, crank = last.crank || 0, cF = sat(last.compF || 0), sR = sat(last.compR || 0), cR = o.fs ? sR : 0, { axleF, axleR, bb } = o, slide = cF * o.geo.travelF / o.up[0];
    tmpA[0] = axleF[0] + o.up[0] * slide; tmpA[1] = axleF[1] + o.up[1] * slide; const rear = o.fs ? solveLink(o, cR, link).axle : axleR;
    // planted: iki dingil de teker yarıçapı yüksekliğinde kalacak şekilde şasi çöker. Sert arkada fizik yine de HARDTAIL_SAG kadar esner: kadro ön dingil çevresinde kalkar
    if (!o.fs && sR && !planted) planar(chassis, Math.asin(sR * HARDTAIL_SAG / o.geo.wheelbase), axleF, axleF);
    else if (planted && (cF || cR)) { const a = Math.atan2(tmpA[0] - rear[0], tmpA[1] - rear[1]), w = Math.hypot(tmpA[0] - rear[0], tmpA[1] - rear[1]); tmpB[0] = o.R; tmpB[1] = -w / 2; planar(chassis, a, rear, tmpB); } else chassis.identity();
    if (table) chassis.multiply(about(_m, rest.bb, rest.Z, table));
    const frame = B[BONE.frame].multiplyMatrices(chassis, about(_m, rest.H, rest.axis, whip)), front = B[BONE.steer].multiplyMatrices(chassis, about(_m, rest.H, rest.axis, steer));
    _m.makeTranslation(0, o.up[0] * slide, o.up[1] * slide); B[BONE.lowers].multiplyMatrices(front, _m);
    B[BONE.wheelF].multiplyMatrices(front, planar(_m, last.wheelF || 0, axleF, tmpA));
    const arm = B[BONE.arm], pull = lever.sign * 0.3;
    if (o.fs) {
      arm.multiplyMatrices(frame, planar(_m, link.arm, o.P1, o.P1)); B[BONE.stay].multiplyMatrices(frame, planar(_m, link.stay, o.P2, link.P2)); B[BONE.rock].multiplyMatrices(frame, planar(_m, link.rock, o.P4, o.P4));
      const flip = ends[0] === o.P5, e0 = flip ? link.P5 : o.P6, e1 = flip ? o.P6 : link.P5; B[BONE.shockA].multiplyMatrices(frame, planar(_m, link.shock, ends[0], e0)); B[BONE.shockB].multiplyMatrices(frame, planar(_m, link.shock, ends[1], e1));
      // Yay: tablalar arasında eksenel ölçeklenir (E0'dan h = span[0] uzaklığında sabit)
      const { h0, h1, dy, dz, q } = spring, f = (o.link.S - link.len) / (h0 - h1);
      _r.set(1, 0, 0, 0, 0, 1 + f * dy * dy, f * dy * dz, -f * dy * q, 0, f * dy * dz, 1 + f * dz * dz, -f * dz * q, 0, 0, 0, 1); B[BONE.spring].multiplyMatrices(B[BONE.shockA], _r);
    } else for (const k of REAR) B[k].copy(frame);
    B[BONE.wheelR].multiplyMatrices(frame, planar(_m, last.wheelR || 0, axleR, rear));
    B[BONE.crank].multiplyMatrices(frame, planar(_m, crank, bb, bb));
    // Pedallar krankla dönmez; ayak bileği hareketi kadar salınır (+: burun aşağı)
    const tilt = points.pedalAngle = 0.1 * Math.sin(crank), cl = o.crank;
    for (const e of SIDES) { jA[0] = bb[0]; jA[1] = bb[1] + e * cl; jB[0] = bb[0] - Math.sin(crank) * cl * e; jB[1] = bb[1] + Math.cos(crank) * cl * e; const M = B[e > 0 ? BONE.pedalL : BONE.pedalR].multiplyMatrices(frame, planar(_m, tilt, jA, jB)); points[e > 0 ? 'pedalL' : 'pedalR'].set(PEDAL.x * e, jA[0] + PEDAL.top, jA[1]).applyMatrix4(M); }
    B[BONE.leverL].multiplyMatrices(front, about(_m, lever.pL, lever.aL, pull * sat(last.brakeF || 0))); B[BONE.leverR].multiplyMatrices(front, about(_m, lever.pR, lever.aR, pull * sat(last.brakeR || 0)));
    if (o.jock0) {
      const a = cR * 0.42; B[BONE.cage].multiplyMatrices(arm, planar(_m, a, o.jock0, o.jock0));
      const ca = Math.cos(a), sa = Math.sin(a), ky = o.jock1[0] - o.jock0[0], kz = o.jock1[1] - o.jock0[1]; jA[0] = o.jock0[0]; jA[1] = o.jock0[1]; jB[0] = jA[0] + ca * ky - sa * kz; jB[1] = jA[1] + sa * ky + ca * kz;
      if (o.fs) { const c = Math.cos(link.arm), n = Math.sin(link.arm); for (const p of cagePins) { const y = p[0] - o.P1[0], z = p[1] - o.P1[1]; p[0] = o.P1[0] + c * y - n * z; p[1] = o.P1[1] + n * y + c * z; } }
    } else B[BONE.cage].copy(frame);
    if (chain) { chain.mesh.matrix.copy(frame); if (chain.k !== crank || chain.r !== cR) { chain.k = crank; chain.r = cR; chain.update(crank, rear, jA, jB); } chain.mesh.matrixWorldNeedsUpdate = true; }
    if (cables) { cables.mesh.matrix.multiplyMatrices(chassis, rest.fork); cables.mesh.matrixWorldNeedsUpdate = true; cables.update(steer, whip, cF); }
    points.gripL.copy(rest.gripL).applyMatrix4(front); points.gripR.copy(rest.gripR).applyMatrix4(front); points.barDir.subVectors(points.gripR, points.gripL).normalize();
    points.seat.copy(rest.seat).applyMatrix4(frame); points.bb.copy(rest.bb).applyMatrix4(frame); points.head.copy(rest.head).applyMatrix4(chassis); points.axleF.set(0, tmpA[0], tmpA[1]).applyMatrix4(front); points.axleR.set(0, rear[0], rear[1]).applyMatrix4(frame); points.quat.setFromRotationMatrix(frame);
  }
  apply(loadout);
  return { group, points, update, apply, get spec() { return o; }, dispose() { clear(); skeleton.dispose(); group.removeFromParent(); } };
}
