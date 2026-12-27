import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createLook } from '../core/look.js';
import { clamp, damp, lerp, smooth, wrap } from '../core/math.js';
import { demoSpeed } from '../audio/hub.js';
import { keepPrograms, prewarm } from '../core/prewarm.js';
import { advance, WAIT } from '../core/slice.js';
import { byId, DEFAULT_LOADOUT, missing } from '../data/catalog.js';
import { createBike } from '../models/bike.js';
import { isLite } from '../models/lite-model.js';
import { CLEAN, MUD } from '../models/mud-map.js';
import { createRider } from '../models/rider.js';
import { layBar } from '../models/trick-shape.js';
import { B, SIDE_N } from '../models/rider-rig.js';
import { bakeRoom, COOL, createShade, KEY, MIRROR, PANELS, RIMS, roomLight, SKY, SUN } from './showroom-light.js';
import { buildSet, shine, surface, tint } from './showroom-set.js';
import { SHOWN, skillShow } from './beceri-poz.js';
import { reduced } from './dom.js';

const FOV = 30, TURN = 0.0085, TIP = 0.0052, PITCH = [-0.02, 1.2], ZOOM = [0.45, 1.5]; // rad/px: parmağın yolundan platformun dönüşü ve kameranın eğimi; eğimin ve yakınlığın sınırları
const RIDER_VIEWS = new Set(['surucu', 'helmet', 'goggles', 'camera', 'armor', 'pads', 'jersey', 'pants', 'gloves', 'shoes', 'neck', 'bag', 'socks']);
/**
 * Odak: at = bakılan nokta, w/h = kadraja girecek alan (m), yaw = platform açısı, pitch = kamera eğimi (rad).
 * at işlevse bisikletin üstünde bir nokta (q: bike.points, o: bike.spec), 'el' ise sürücünün öndeki eli izlenir; sayı ise platformun ortasında o yükseklik.
 * parca ve surucu bütün parçaların asılı durduğu duvarın bakışıdır; adı burada yazmayan yeni bir parça da oradan görünür.
 */
const FRAME = { at: 0.55, w: 2.08, h: 1.34, yaw: 1.3, pitch: 0.12 };
const _low = new THREE.Vector3(0, -0.07, 0.01); // aktarıcı dingilin altında asılıdır
const VIEW = {
  bike: { at: 0.55, w: 2.1, h: 1.36, yaw: 1.02, pitch: 0.12 }, parca: { ...FRAME, pitch: 0.08 }, paint: FRAME, paint2: FRAME,
  fork: { at: (p, q) => p.lerpVectors(q.axleF, q.head, 0.5), w: 0.72, h: 0.94, yaw: -0.62, pitch: 0.06 }, shock: { at: (p, q, o) => (o.fs ? p.set(0, (o.P5[0] + o.P6[0]) / 2, (o.P5[1] + o.P6[1]) / 2) : p.copy(q.bb)), w: 0.56, h: 0.42, yaw: -1.3, pitch: 0.12 },
  brakes: { at: (p, q) => p.copy(q.axleF), w: 0.4, h: 0.36, yaw: -1.95, pitch: 0.14 }, rotor: { at: (p, q) => p.copy(q.axleF), w: 0.36, h: 0.3, yaw: -1.38, pitch: 0.08 }, tires: { at: (p, q) => p.copy(q.axleF), w: 0.95, h: 0.95, yaw: 0.75, pitch: 0.12 }, rims: { at: (p, q) => p.copy(q.axleF), w: 0.95, h: 0.95, yaw: 1.3, pitch: 0.08 },
  mech: { at: (p, q) => p.copy(q.axleR).add(_low), w: 0.44, h: 0.42, yaw: -1.62, pitch: 0.06 }, chain: { at: (p, q) => p.lerpVectors(q.axleR, q.bb, 0.5), w: 0.8, h: 0.42, yaw: -1.62, pitch: 0.1 },
  hub: { at: (p, q) => p.copy(q.axleR).setY(q.axleR.y + 0.05), w: 0.38, h: 0.34, yaw: -2.45, pitch: 0.42 }, bar: { at: (p, q) => p.lerpVectors(q.gripL, q.gripR, 0.5), w: 0.98, h: 0.5, yaw: 0.45, pitch: 0.3 }, grips: { at: (p, q) => p.copy(q.gripL), w: 0.42, h: 0.3, yaw: -0.8, pitch: 0.32 }, saddle: { at: (p, q) => p.copy(q.seat), w: 0.52, h: 0.38, yaw: -1.05, pitch: 0.3 }, pedals: { at: (p, q) => p.copy(q.pedalL), w: 0.44, h: 0.34, yaw: -0.95, pitch: 0.55 },
  ek: { ...FRAME, pitch: 0.08 }, plate: { at: (p, q) => p.lerpVectors(q.gripL, q.gripR, 0.5).setZ(q.gripL.z + 0.12), w: 0.46, h: 0.38, yaw: -0.35, pitch: 0.1 }, fender: { at: (p, q, o) => p.copy(q.axleF).setY(q.axleF.y + o.R), w: 0.78, h: 0.62, yaw: -0.95, pitch: 0.24 }, carry: { at: (p, q) => p.lerpVectors(q.seat, q.head, 0.6), w: 1.0, h: 0.72, yaw: -1.2, pitch: 0.2 }, light: { at: (p, q) => p.lerpVectors(q.gripL, q.gripR, 0.44), w: 0.42, h: 0.3, yaw: -0.7, pitch: 0.18 }, bell: { at: (p, q) => p.lerpVectors(q.gripL, q.gripR, 0.38), w: 0.34, h: 0.26, yaw: -0.5, pitch: 0.42 }, sticker: { at: (p, q) => p.lerpVectors(q.bb, q.head, 0.6), w: 0.95, h: 0.72, yaw: -1.35, pitch: 0.08 },
  surucu: { at: 0.9, w: 1.05, h: 1.86, yaw: 0.4, pitch: 0.04 },
  helmet: { at: 1.63, w: 0.56, h: 0.54, yaw: 0.6, pitch: 0.05 }, goggles: { at: 1.65, w: 0.44, h: 0.4, yaw: 0.35, pitch: 0.02 }, camera: { at: 1.58, w: 0.42, h: 0.38, yaw: 0.5, pitch: 0.02 }, armor: { at: 1.27, w: 0.8, h: 0.8, yaw: 0.4, pitch: 0.06 }, pads: { at: 0.48, w: 0.9, h: 1, yaw: 0.45, pitch: 0.1 },
  neck: { at: 1.44, w: 0.6, h: 0.56, yaw: 2.6, pitch: 0.16 }, bag: { at: 1.2, w: 0.8, h: 0.8, yaw: 2.5, pitch: 0.1 }, socks: { at: 0.24, w: 0.6, h: 0.52, yaw: 0.9, pitch: 0.12 },
  jersey: { at: 1.2, w: 0.92, h: 0.95, yaw: 0.35, pitch: 0.06 }, pants: { at: 0.62, w: 1, h: 1.3, yaw: 0.45, pitch: 0.08 }, gloves: { at: 'el', w: 0.5, h: 0.44, yaw: 1.2, pitch: 0.14 }, shoes: { at: 0.12, w: 0.6, h: 0.42, yaw: 0.6, pitch: 0.24 },
};
const REAR = new Set(['rims', 'tires', 'rotor', 'brakes']);
const MID = 0.24; // yakındaki yarı büyük görünür: çapraz duran bisiklet kadrajda bu kadar kaydırılıp ortalanır
const BENCH = 0.3, LIFT = 0.17; // tezgâhın direği bisikletin düzleminden bu kadar solda durur; takılan bisikletin yerden yüksekliği
const DECK = 0.14, ASIDE = { x: -2.05, z: -0.3, yaw: 0.75 }; // sürücünün bisiklet bölümünde beklediği yer: kadrajın dışı, yarısı kesik durmasın
const HOLD = 0.45; // giysi bölümlerinde platform bu açıda durur, yalnız sürücü döner: sırtına bakarken bisiklet araya girmez

const SHARE = 7; // donanım değişirken kareden alınan süre (ms)
const SAG = 0.04, REACH = 44, SMALL = { hub: 12, mech: 10, chain: 4, shock: 12, grips: 10, pedals: 10, brakes: 10, rotor: 8, saddle: 8, bar: 4, goggles: 8, camera: 8 }; // sıkışmanın duruş payı; dokunulan yerin parçaya en çok uzaklığı (px), küçük parçaya tanınan pay

/** Parçalar bisikletin neresinde: [yuva, nokta]. Dokunuş bunların en yakınına gider; ağda ışın aramak pahalıdır, parmak da kabadır. */
function places({ points: q, spec: o }) {
  const P = (y, z) => new THREE.Vector3(0, y, z), ring = (slot, c, r, n) => Array.from({ length: n }, (_, i) => [slot, P(c.y + Math.sin(i / n * 2 * Math.PI) * r, c.z + Math.cos(i / n * 2 * Math.PI) * r)]), along = (slot, a, b, ...k) => k.map(k => [slot, a.clone().lerp(b, k)]);
  return [...ring('tires', q.axleF, o.R - 0.03, 14), ...ring('tires', q.axleR, o.Rr - 0.03, 14), ...ring('rims', q.axleF, o.R * 0.68, 8), ...ring('rims', q.axleR, o.Rr * 0.68, 8), ['rotor', q.axleF.clone()], ['hub', q.axleR.clone()], ...(o.jock0 ? [['mech', P(...o.jock0)], ['mech', P(...o.jock1)]] : [['mech', q.axleR.clone().add(P(-0.05, 0.02))]]), ['chain', q.axleR.clone().lerp(q.bb, 0.5).add(P(0.05, 0))], ['chain', q.axleR.clone().lerp(q.bb, 0.6).add(P(-0.06, 0))], ['brakes', q.axleF.clone().add(P(0.075, -0.075))], ['brakes', q.gripL.clone().add(new THREE.Vector3(-0.12, 0, 0.05))],
    ...along('fork', q.axleF, q.head, 0.3, 0.48, 0.66, 0.84), ...(o.fs ? along('shock', P(...o.P5), P(...o.P6), 0.1, 0.5, 0.9) : []), ...along('bar', q.gripL, q.gripR, 0.3, 0.5, 0.7), ['grips', q.gripL.clone()], ['grips', q.gripR.clone()],
    ['saddle', q.seat.clone()], ['saddle', q.seat.clone().add(P(-0.01, 0.09))], ['saddle', q.seat.clone().add(P(0, -0.1))], ['pedals', q.pedalL.clone()], ['pedals', q.pedalR.clone()], ...along('paint', q.bb, q.head, 0.3, 0.5, 0.7), ...along('paint', q.seat, q.head, 0.4, 0.7), ...along('paint', q.bb, q.axleR, 0.4, 0.65)];
}
/** Aynısı, sürücünün üstünde. */
function wearPlaces({ pos: p }) {
  const at = (slot, i, x = 0, y = 0, z = 0) => [slot, new THREE.Vector3(x, y, z).add(p[i])], both = (slot, n) => [at(slot, B[n]), at(slot, B[n] + SIDE_N)];
  return [at('helmet', B.head, 0, 0.16), at('helmet', B.head, 0, 0.02, -0.06), at('goggles', B.head, 0, 0.07, 0.1), at('camera', B.head, 0, 0.01, 0.27), at('armor', B.chest, 0, 0.02, 0.1), at('jersey', B.spine), at('neck', B.neck, 0, 0.0, -0.05), at('bag', B.chest, 0, -0.06, -0.2), ...both('socks', 'shin').map(([s, p]) => [s, p.clone().setY(p.y * 0.62)]), ...both('jersey', 'arm'), ...both('gloves', 'hand'), at('pants', B.pelvis), ...both('pants', 'thigh'), ...both('pads', 'knee'), ...both('shoes', 'foot'), ...both('shoes', 'toe')];
}

for (const id of SHOWN) VIEW['beceri-' + id] = { at: id === 'stoppie' ? 0.82 : id === 'wheelie' ? 0.92 : 1.05, w: 2.35, h: id === 'wheelie' || id === 'stoppie' ? 2.1 : 2.5, yaw: id === 'tricks' ? 0.62 : 1.24, pitch: 0.1 };

/**
 * Dükkân ve garajın arka planı: usta dükkânı, döner platform, bisiklet ve sürücü. Kendi sahnesini kendi çizer.
 * Oda kurulu gelmez: boot() üreteci (core/slice.js) bitince çizilebilir. Donanım değişince yeni model karelere yayılarak kurulur, o sırada eskisi döner.
 */
export function createShowroom({ renderer, quality = {} }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 40); scene.background = new THREE.Color('#12181b');
  const low = quality.level === 'low';

  // --- Işık --- lambalar showroom-light.js'te. Telefonda hepsi işlemcide hesaplanır: sahnede three ışığı ve PMREM haritası yoktur
  const lite = isLite(quality.level), dusk = lite && !low ? createShade(renderer) : null, light = lite ? roomLight(dusk) : undefined, turn = new THREE.Vector2(1, 0); if (!lite) deskLights(scene, renderer.shadowMap.enabled, low ? 512 : 1024);

  // --- Döner platform ---
  const table = new THREE.Group(); scene.add(table);
  const base = new THREE.Mesh(tint(new THREE.CylinderGeometry(1.26, 1.3, 0.1, 64)), surface({ color: '#1f2326', roughness: 0.42 })), ring = new THREE.Mesh(tint(new THREE.CylinderGeometry(1.24, 1.24, 0.04, 64, 1, true)), surface({ color: '#b4c0ca', roughness: 0.35 }));
  const deck = new THREE.Mesh(tint(new THREE.RingGeometry(0, 1.24, 64, 6).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2)), surface({ map: deckTexture(), roughness: 0.55 })); (lite ? scene : table).add(deck); // telefonda ışığı köşelerindedir: kendisi durur, dokusu döner
  base.position.y = 0.05; ring.position.y = DECK - 0.02; deck.position.y = DECK; base.receiveShadow = ring.receiveShadow = deck.receiveShadow = base.castShadow = true; scene.add(base, ring);
  const bikeSlot = new THREE.Group(); table.add(bikeSlot); bikeSlot.position.y = DECK;
  // yer gölgesi iki kattır: altta geniş ve yumuşak olan, onun üstünde değen yerde dar ve koyu olan. İkincisi olmayınca teker de ayak da havada asılı durur.
  const soft = blobTexture([[0, 1], [0.45, 0.5], [1, 0]]), firm = blobTexture([[0, 1], [0.52, 0.86], [0.76, 0.36], [1, 0]]), blob = (map, w, d, o, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shine({ map, depthWrite: false, opacity: o, color: '#000' })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = map === firm ? 2 : 1; return m; };
  const bikeShade = blob(soft, 0.7, 2.1, 0.6, 0.004), manShade = blob(soft, 0.9, 0.9, 0.5, 0), tread = [0, 1].map(() => blob(firm, 0.15, 0.46, 0.9, 0.006)), sole = [0, 1].map(() => blob(firm, 0.22, 0.46, 0.85, 0.007)); bikeSlot.add(bikeShade, ...tread); scene.add(manShade);
  // Arka dingil sehpası: soldan tutar, sağdaki aktarma açıkta kalır
  const stand = new THREE.Group(), moving = new Map([bikeShade, manShade, ...tread, ...sole].map(m => [m, {}])).set(deck, { turn }); bikeSlot.add(stand);
  { const parts = [], tube = (a, b, r = 0.011) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), p = a.clone().addScaledVector(d, 0.5); parts.push(new THREE.CylinderGeometry(r, r, L, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(p.x, p.y, p.z)); }, V = (x, y, z) => new THREE.Vector3(x, y, z); for (const z of [-0.17, 0.17]) { tube(V(0.115, 1, 0), V(0.17, 0.02, z)); tube(V(-0.14, 0.014, z), V(0.17, 0.014, z)); } tube(V(0.17, 0.014, -0.18), V(0.17, 0.014, 0.18)); tube(V(0.075, 1, 0), V(0.125, 1, 0), 0.016); const m = new THREE.Mesh(tint(mergeGeometries(parts)), surface({ color: '#3a3e43', roughness: 0.4, metalness: 0.6 })); m.castShadow = true; stand.add(m); moving.set(m, { turns: 6 }); }
  // Tezgâh: çıplak kadro sele borusundan tutulup yerden kaldırılır. Direk solda durur, aktarma yanı açıktır; boyu kelepçenin yerine göre uzar
  const bench = new THREE.Group(), pole = new THREE.Group(), jaw = new THREE.Group(); bench.add(pole, jaw); bikeSlot.add(bench); bench.visible = false;
  { const rod = (list, a, b, r, n = 14) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(); A.addScaledVector(d, 0.5); list.push(new THREE.CylinderGeometry(r, r, L, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(A.x, A.y, A.z)); }, steel = { color: '#3a3e43', roughness: 0.4, metalness: 0.6 }, mesh = (to, list, look) => { const m = new THREE.Mesh(tint(mergeGeometries(list)), surface(look)); m.castShadow = true; to.add(m); moving.set(m, { turns: 6 }); };
    const P = [], J = [], G = []; rod(P, [BENCH, 0.01, 0], [BENCH, 1.06, 0], 0.021); rod(P, [BENCH, 0.02, 0], [0.02, 0.012, 0.5], 0.015); rod(P, [BENCH, 0.02, 0], [0.02, 0.012, -0.5], 0.015); rod(J, [BENCH + 0.05, 0, 0], [0.05, 0, 0], 0.017); rod(J, [BENCH, -0.05, 0], [BENCH, 0.05, 0], 0.029); rod(J, [BENCH + 0.05, 0, 0], [BENCH + 0.075, 0, 0], 0.03); rod(J, [0.14, -0.055, 0], [0.14, 0.055, 0], 0.008); for (const e of [1, -1]) G.push(new THREE.BoxGeometry(0.075, 0.07, 0.018).translate(0.012, 0, e * 0.026)); G.push(new THREE.BoxGeometry(0.03, 0.074, 0.072).translate(0.05, 0, 0)); mesh(pole, P, steel); mesh(jaw, J, steel); mesh(jaw, G, { color: '#20242a', roughness: 0.75 }); }

  let loadout = { ...DEFAULT_LOADOUT }, slot = 'bike', V = VIEW.bike, W = 1, H = 1, work = null, ready = false;
  const inset = { left: 0, right: 0, top: 0, bottom: 0 };
  let hubT = -1, hubTurn = 0, axleY = 1; const noseAt = new THREE.Vector3();
  let hold = HOLD; const cur = { yaw: 0.4, pitch: 0.12, y: 0.6, x: 0, z: 0, w: 2.6, h: 1.6, zoom: 1, ox: 0, oy: 0 }; const look = createLook(); let yawGoal = V.yaw, since = 0, pitchOff = 0, zoomGoal = 1, idle = 0, aside = 1, asideGoal = 1, t = 0, pop = 0, wheel = 0;
  const bs = { dt: 0, steer: 0.16, barspin: 0, whip: 0, table: 0, crank: 0.35, wheelF: 0, wheelR: 0, compF: SAG, compR: SAG, brakeF: 0, brakeR: 0 }; let spots = []; const home = {}; // duruştaki yerler: parça çalışırken kamera sallanmasın
  const rs = { dt: 0, mode: 'walk', walk: { speed: 0, run: false, turn: 0, grounded: true, vy: 0 }, speed: 0, look: 0, grounded: true, trick: null, crouch: 0, fore: 0, lean: 0, steer: 0, impact: 0, idle: true };
  const act = {}, ride = { dt: 0, mode: 'ride', bike: null, vel: new THREE.Vector3(), yaw: 0, pitch: 0, lean: 0, steer: 0, speed: 6, grounded: true, airTime: 0, toLand: 9, lip: 9, crouch: 0, fore: 0, manual: 0, nose: 0, trick: null, impact: 0, flipRate: 0, slams: 0, slamV: 0, lift: 9, turn: 0, stairs: 0, gaze: -0.12, pedaling: false, sprint: false, brake: 0, look: 0, idle: false }, table1 = { id: 'tabletop', k: 0, size: 1 }; let show = '', showT = 0; // beceri gözü: sürücü bisikletin üstünde, seçilen işi yapar (beceri-poz.js)
  const tgt = new THREE.Vector3(), pt = new THREE.Vector3(), still = reduced();
  const dark = low ? 0 : quality.level === 'mid' ? 2 : 1; // gölgeyi sade kopya düşürür: ayrıntılı ağ iki kez çizilmez
  const bike = createBike(loadout, { quality, shade: dark, lazy: true, light, planted: true }), rider = createRider(loadout, { quality, shade: dark, lazy: true, light }); bikeSlot.add(bike.group); scene.add(rider.group); rider.group.add(...sole);

  // Toplama: kadro tezgâhtadır (held), seçilen parça yerinin yanında bekler (part), takılınca kayıp oturur (bs.slip). Sonuncusu da oturunca bisiklet tekerlerinin üstüne düşer
  let held = false, part = null, was = null, near = 1, high = 0, lift = 0, fall = 0, bump = 0;
  function settle(l) {
    const same = was?.bike === l.bike && was.frame === l.frame, s = bike.points.seat; was = l; if (!same) { lift = held ? LIFT : 0; fall = 0; bs.slip = null; }
    const gaps = missing(l), small = gaps.includes('rims'), bar = !gaps.includes('fork'); near = small ? (bar ? 0.9 : 0.74) : 1; high = small ? (bar ? 0.16 : 0.08) : 0; bench.position.z = s.z + 0.025; // tekersiz kadro küçüktür: kamera yaklaşır ve boş kalan tekerlerin yerine değil kadroya bakar
    jaw.position.y = s.y - 0.1 + LIFT; pole.scale.y = jaw.position.y + 0.04; ground();
  }
  /** Tezgâhtayken yerde lastik izi, arkada dingil sehpası yoktur. */
  const ground = () => { if (show) return; const up = lift > 0.01; bench.visible = up && held; stand.visible = !up; for (const m of tread) m.visible = !up; };
  function* dressing(l) {
    yield* bike.dressing(l); bs.dt = 0; settle(l); bs.compF = bs.compR = SAG; bike.update(bs); spots = places(bike); const rear = missing(l).includes('fork') && { ...bike.points, axleF: bike.points.axleR }; for (const k in VIEW) if (typeof VIEW[k].at === 'function') home[k] = VIEW[k].at(home[k] || new THREE.Vector3(), rear && REAR.has(k) ? rear : bike.points, bike.spec); /* çatalsız kadroda ön teker yoktur: tekere bakan kamera arkadakine gider */ const a = bike.points.axleR, f = bike.points.axleF; stand.position.set(0, 0, a.z); stand.scale.set(1, axleY = a.y, 1); noseAt.copy(f); tread[0].position.z = a.z; tread[1].position.z = f.z; bikeShade.position.z = (a.z + f.z) / 2; if (ready && !still) pop = 1;
    yield* rider.dressing(l);
  }
  /** Odayı kurar: dekor, yansıma, (boş) gölge haritası — o olmadan hazırlık çizimleri geçersiz sayılır —, bisiklet, sürücü, gölgelendiriciler, dokular. now() doğruysa ekran kartı beklenmez, hazırlık çizimleri atlanır (araçlar). */
  function* boot(now = () => false) {
    yield* buildSet(scene); yield; if (lite) { yield* light.bake(); yield* bakeRoom(scene, light, moving, dusk); dusk?.draw(); } else scene.environment = envMap(renderer); yield; while (work) { const w = work; yield* w; if (work === w) work = null; }
    if (!now()) { // gölgelendiriciler arka planda derlenir; sonra her nesne bir kez birkaç piksele çizilir ki dokusu, tamponu ve gölgesi ilk görünen kareye kalmasın
      const list = []; scene.traverse(o => { if (o.isMesh) list.push(o); }); let left = 0; for (const o of list) { left++; const done = () => { left--; }; renderer.compileAsync(o, camera, scene).then(done, done); yield; } while (left && !now()) yield WAIT; keepPrograms(renderer);
      const maps = new Set(); for (const o of list) for (const m of [o.material].flat()) for (const x of [m.map, m.normalMap, ...Object.values(m.uniforms || m.uniforms2 || {}).map(u => u.value)]) if (x?.isTexture && x.image && !x.isDepthTexture) maps.add(x); for (const t of maps) { renderer.initTexture(t); yield; }
      const shown = list.filter(o => o.visible); for (const o of shown) o.visible = false; for (const o of shown) { o.visible = true; prewarm(renderer, scene, camera, q => q.isMesh && q !== o); o.visible = false; yield; } for (const o of shown) o.visible = true; keepPrograms(renderer);
    }
    while (work) { const w = work; yield* w; if (work === w) work = null; } ready = true;
  }
  /** Bölüm değişince platform o parçayı gösteren açıya döner, kamera yaklaşır. */
  function focus(s) {
    slot = s; V = VIEW[s] || VIEW.parca; asideGoal = RIDER_VIEWS.has(s) ? 0 : 1; since = t; mount(s.startsWith('beceri-') ? s.slice(7) : ''); if (!aside) cur.yaw = hold + wrap(cur.yaw - hold); yawGoal = cur.yaw + wrap(V.yaw - cur.yaw); pitchOff = 0; zoomGoal = 1; idle = 0;
  }
  /** Sürücü bisiklete biner ya da iner: yürüyüşü beklenmez, kamera kayarken yerindedir. */
  function mount(id) {
    if (id) showT = 0; if (!!id === !!show) return void (show = id); show = id; stand.visible = !id; manShade.visible = !id; for (const m of sole) m.visible = !id; const g = rider.group, b = bike.group;
    if (id) { aside = 1; hubT = -1; bikeSlot.add(g); } else { scene.add(g); aside = 1; g.position.set(ASIDE.x, 0, ASIDE.z); g.rotation.set(0, ASIDE.yaw, 0); b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); for (const m of tread) m.visible = true; }
    lift = 0; bench.visible = false; ground(); // tezgâhtaki bisiklet sonraki karede yeniden kaldırılır
  }
  function perform(dt) {
    const o = skillShow(show, showT += dt, still, act), g = bike.group, q = o.nose ? bike.points.axleF : bike.points.axleR, up = -o.a, turned = !o.air && (o.nose || o.manual), y = turned ? q.y : 0.6, z = turned ? q.z : 0, T = o.k > 0 ? table1 : null; table1.k = o.k;
    bs.table = o.k * 1.25; bs.steer = layBar(bs.table) + (o.manual ? o.roll * 2 : 0); bs.compF = o.nose ? 0.7 : o.manual ? 0 : o.comp; bs.compR = o.nose ? 0 : o.manual ? 0.5 : o.comp; bs.wheelF = wheel; bs.wheelR = wheel; if (!still) wheel += dt * 9; bs.brakeF = 0; bs.dt = dt; bike.update(bs);
    g.rotation.set(up, 0, o.roll); g.position.set(0, o.y + y * (1 - Math.cos(up)) + z * Math.sin(up), z * (1 - Math.cos(up)) - y * Math.sin(up)); rider.group.position.copy(g.position); rider.group.quaternion.copy(g.quaternion);
    ride.dt = dt; ride.bike = bike; ride.vel.set(0, o.vy, 0); ride.pitch = o.a; ride.grounded = !o.air; ride.airTime = o.airT; ride.toLand = o.left; ride.lift = o.lift; ride.crouch = o.crouch; ride.manual = o.manual; ride.nose = o.nose; ride.trick = T; ride.slams = o.hits; ride.slamV = show === 'landing' ? 5.5 : 3.2; ride.steer = bs.steer; rider.update(ride);
    tread[0].visible = !o.air && !o.nose; tread[1].visible = !o.air && !o.manual;
  }
  /** Yarım kalan kurulum bırakılır: hızlı hızlı dokununca yalnız sonuncusu kurulur. */
  function setLoadout(l) { const n = { ...DEFAULT_LOADOUT, ...l }; for (const k in n) if (!byId[n[k]]) n[k] = DEFAULT_LOADOUT[k]; if (n.frame === loadout.frame && !Object.keys(n).some(k => n[k] !== loadout[k])) return; loadout = n; work = dressing(n); }
  work = dressing(loadout);
  /** Elle bastırma: çatal ve amortisör bölümünde gövde iki buçuk saniyede bir çöker, yavaşça kalkar. */
  const push = () => { const p = still ? 9 : (t - since) % 2.5 - 0.7; return p < 0 ? 0 : p < 0.22 ? Math.sin(p / 0.22 * Math.PI / 2) : Math.max(0, 1 - (p - 0.22) / 0.55) ** 2; };

  /** share: süren donanım değişimine bu karede verilecek süre (ms). */
  function update(dt, share = SHARE) {
    if (work && advance(work, share)) work = null; dt = Math.min(dt, 0.05); t += dt; idle += dt;
    // platform: parmağın altında aynı karede döner (core/look.js), bırakınca biraz süzülür; uzun süre dokunulmazsa yavaş dönüş (göbekte dönmez: yandan disk ve dişliler onu örter)
    const E = look.step(dt), by = E.x * TURN; if (E.busy || E.zoom !== 1) idle = 0; yawGoal += by; cur.yaw += by; if (E.y) { const p = clamp(cur.pitch + E.y * TIP, ...PITCH); pitchOff = p - V.pitch; cur.pitch = p; } if (E.zoom !== 1) cur.zoom = zoomGoal = clamp(cur.zoom * E.zoom, ...ZOOM);
    if (E.back) { yawGoal = cur.yaw + wrap(V.yaw - cur.yaw); pitchOff = 0; zoomGoal = 1; } if (idle > 6 && !still && slot !== 'hub') yawGoal += dt * 0.16 * Math.min(1, (idle - 6) / 2); cur.yaw = damp(cur.yaw, yawGoal, 7, dt); if (aside === 1) hold = HOLD + Math.PI * 2 * Math.round((cur.yaw - HOLD) / Math.PI / 2);
    aside += clamp(asideGoal - aside, -dt / 1.1, dt / 1.1); const k = aside * aside * (3 - 2 * aside), moving = Math.abs(asideGoal - aside) > 0.01; table.rotation.y = lerp(hold, cur.yaw, k); turn.set(Math.cos(table.rotation.y), -Math.sin(table.rotation.y));
    // bisiklet: sürücü platformdayken arkasında yan durur
    bikeSlot.position.z = lerp(-0.62, 0, k); bikeSlot.rotation.y = lerp(1.62, 0, k); pop = Math.max(0, pop - dt * 3.5); bikeSlot.scale.setScalar(1 + Math.sin(pop * Math.PI) * 0.012);
    if (slot === 'tires' || slot === 'rims' || slot === 'brakes' || slot === 'rotor') wheel += dt * 1.1; bs.dt = dt; bs.table = 0; if (show) perform(dt); else { bs.wheelF = wheel; bs.wheelR = wheel * 0.3 + hubTurn; if (hubT >= 0) { // göbek dinlenirken arka teker sehpada kalkar, boşta dönüp yavaşlar
      hubT += dt; hubTurn = (hubTurn + demoSpeed(hubT) / bike.spec.Rr * dt) % (Math.PI * 2); const up = still || lift ? 0 : 0.085 * smooth(0, 0.22, hubT) * (1 - smooth(2.7, 3.2, hubT)); bike.group.rotation.x = up; bike.group.position.set(0, noseAt.y * (1 - Math.cos(up)) + noseAt.z * Math.sin(up), noseAt.z * (1 - Math.cos(up)) - noseAt.y * Math.sin(up)); stand.scale.y = axleY + (noseAt.z - stand.position.z) * Math.sin(up); if (hubT > 3.3) hubT = -1;
    }
    if (part && bs.slip !== part) { bs.slip = part; bs.slipK = still ? 0 : 1; } else if (part && !still) bs.slipK = damp(bs.slipK, 0.5, 6, dt); else if (bs.slip && !work && !(bs.slipK = still ? 0 : Math.max(0, bs.slipK - dt * (0.5 + (1 - bs.slipK) * 7)))) { bs.slip = null; if (held) pop = 1; }
    if (held && !lift && !work) { lift = LIFT; fall = 0; ground(); } else if (lift && !held && !bs.slip && !work) { bench.visible = false; fall += 9.8 * dt; lift = Math.max(0, lift - fall * dt); if (!lift) { bump = Math.min(0.5, fall * 0.28); ground(); } } if (still && !held) lift = 0; bump = Math.max(0, bump - dt * 1.6 * (0.3 + bump)); if (hubT < 0) { bike.group.position.set(0, 0, 0); bike.group.rotation.x = 0; } bike.group.position.y += lift; bs.steer = 0.16 + Math.sin(t * 0.5) * 0.02; bs.brakeF = slot === 'brakes' ? Math.max(0, Math.sin(t * 1.4)) : 0; bs.compF = SAG + bump + (slot === 'fork' && !lift ? 0.5 * push() : 0); bs.compR = SAG + bump + (slot === 'shock' && !lift ? 0.62 * push() : 0); bike.update(bs); }
    // sürücü: bisikletin önünden dolaşıp platforma yürür, orada kendi çevresinde döner
    const c = Math.cos(table.rotation.y), s = Math.sin(table.rotation.y), px = 0.3 * s, pz = 0.3 * c, g = rider.group, step = k > 0.02 && k < 0.98 && moving; pt.set(lerp(px, ASIDE.x, k), 0, lerp(pz, ASIDE.z, k) + Math.sin(k * Math.PI) * 0.6); pt.y = DECK * (1 - clamp((Math.hypot(pt.x, pt.z) - 1.18) / 0.16, 0, 1));
    if (!show) { const path = Math.atan2(asideGoal ? ASIDE.x - px : px - ASIDE.x, asideGoal ? ASIDE.z - pz : pz - ASIDE.z), rest = asideGoal ? ASIDE.yaw : cur.yaw, want = step ? path : rest; if (!asideGoal && !step) g.rotation.y += by;
    g.position.copy(pt); g.rotation.y = g.rotation.y + wrap(want - g.rotation.y) * (1 - Math.exp(-(step ? 8 : 6) * dt)); if (aside === 0 && Math.abs(wrap(rest - g.rotation.y)) < 0.3) g.rotation.y += wrap(rest - g.rotation.y) * Math.min(1, dt * 14);
    rs.dt = dt; rs.walk.speed = rs.speed = damp(rs.speed, step ? 1.7 : 0, 8, dt); rs.look = clamp(wrap(-g.rotation.y) * 0.5, -0.6, 0.6); rider.update(rs); manShade.position.set(pt.x, pt.y + 0.005, pt.z); for (const [i, m] of sole.entries()) { const a = rider.rig.pos[B.foot + i * SIDE_N], b = rider.rig.pos[B.toe + i * SIDE_N], h = Math.max(0, a.y - 0.095); m.position.x = (a.x + b.x) / 2; m.position.z = (a.z + b.z) / 2 + 0.02; m.rotation.z = Math.atan2(b.x - a.x, b.z - a.z); const o = 0.85 * Math.max(0, 1 - h * 9); if (lite) m.material.uniforms.uInk.value.w = o; else m.material.opacity = o; } }
    // kamera: sürücü yürürken onu geniş kadrajla izler, yerine varınca yaklaşır
    if (home[slot]) { bikeSlot.updateMatrix(); tgt.copy(home[slot]), tgt.y += lift, tgt.applyMatrix4(bikeSlot.matrix).applyAxisAngle(THREE.Object3D.DEFAULT_UP, table.rotation.y); } else if (V.at === 'el') tgt.copy(rider.rig.pos[B.hand + SIDE_N]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, g.rotation.y).add(g.position); else tgt.set(asideGoal ? MID * s * c : pt.x, V.at + DECK + (asideGoal && lift ? lift + high : 0), asideGoal ? 0 : pt.z);
    const q = E.busy ? 14 : 5.5, wide = asideGoal ? (lift && !home[slot] ? near : 1) : 1 + 0.8 * k; cur.x = damp(cur.x, tgt.x, q, dt); cur.y = damp(cur.y, tgt.y, q, dt); cur.z = damp(cur.z, tgt.z, q, dt); cur.w = damp(cur.w, V.w * wide, q, dt); cur.h = damp(cur.h, V.h * wide, q, dt); cur.zoom = damp(cur.zoom, zoomGoal, 9, dt); cur.pitch = damp(cur.pitch, clamp(V.pitch + pitchOff, ...PITCH), 8, dt);
    const fw = Math.max(80, W - inset.left - inset.right), fh = Math.max(80, H - inset.top - inset.bottom), T = Math.tan(FOV * Math.PI / 360), d = clamp(Math.max(cur.h * H / fh, cur.w * H / fw) / (2 * T) * cur.zoom, 0.62, 8.5);
    const ox = damp(cur.ox, (inset.right - inset.left) / 2, 8, dt), oy = damp(cur.oy, (inset.bottom - inset.top) / 2, 8, dt); if (Math.abs(ox - cur.ox) + Math.abs(oy - cur.oy) > 0.01) { cur.ox = ox; cur.oy = oy; camera.setViewOffset(W, H, ox, oy, W, H); }
    camera.position.set(cur.x, Math.max(0.1, cur.y + Math.sin(cur.pitch) * d), cur.z + Math.cos(cur.pitch) * d); camera.lookAt(cur.x, cur.y, cur.z);
  }
  return {
    /** Eve nasıl geldiyse öyle durur: çamur yalnız sürülen bisiklette ve üstteki giysidedir, denenen bisiklet ile giysi temizdir. */
    soil(worn) { bike.soil = loadout.bike === worn.bike ? MUD : CLEAN; rider.soil = loadout.jersey === worn.jersey && loadout.pants === worn.pants && loadout.shoes === worn.shoes && loadout.helmet === worn.helmet ? MUD : CLEAN; },
    /** on: bisiklet tezgâhta tutulur. p: seçilip daha takılmamış parçanın yuvası. */ bench(on, p) { held = !!on; part = p || null; if (on) fall = 0; },
    setLoadout, focus, update, /** Arka tekeri kaldırıp döndürür (sesi audio.spinHub). */ spinHub() { hubT = 0; }, boot, scene, camera, get busy() { return !!work; },
    /** Parmaklar: down, move, up (core/look.js). Çift dokunuş açılış duruşuna döner. */ look,
    /** d > 0 yaklaşır. */
    zoom(d) { zoomGoal = clamp(zoomGoal * Math.exp(-d * 0.14), ...ZOOM); idle = 0; },
    /** Ekranın bu noktasında (px) hangi parça var: yuvanın adı, boş yerde null. */
    pick(x, y) {
      if (show) return null; const man = !asideGoal, M = (man ? rider.group : bike.group).matrixWorld; let near = REACH, hit = null;
      for (const [s, p] of man ? wearPlaces(rider.rig) : spots) { pt.copy(p).applyMatrix4(M).project(camera); const d = Math.hypot((pt.x + 1) / 2 * W - x, (1 - pt.y) / 2 * H - y) - (SMALL[s] || 0); if (d < near) { near = d; hit = s; } } return hit;
    },
    render() { dusk?.draw(bike.group, rider.group); renderer.render(scene, camera); },
    /** Ekran kartı bağlamı kaybolup geldi: masaüstünün yansıma dokusu yalnız ekran kartındaydı, yeniden pişer (telefonunkinin verisi bellektedir, three kendisi yükler). */
    resize(w, h) { W = w; H = h; camera.aspect = w / h; cur.ox = (inset.right - inset.left) / 2; cur.oy = (inset.bottom - inset.top) / 2; camera.setViewOffset(w, h, cur.ox, cur.oy, w, h); camera.updateProjectionMatrix(); },
    setInset(o) { Object.assign(inset, { left: 0, right: 0, top: 0, bottom: 0 }, o); },
  };
}

/** Masaüstünün ışıkları: showroom-light.js'teki lambaların three karşılığı. */
function deskLights(scene, cast, size) {
  const cool = new THREE.DirectionalLight(COOL.color, COOL.power); cool.position.set(...COOL.from); scene.add(new THREE.HemisphereLight(SKY.color, SKY.ground, SKY.power), cool); scene.environmentIntensity = MIRROR;
  for (const q of [KEY, SUN, ...RIMS]) { const l = new THREE.SpotLight(q.color, q.power, q.reach, q.angle, q.soft, q.decay); l.position.set(...q.from); l.target.position.set(...q.to); scene.add(l, l.target); if (q === KEY) { l.castShadow = !!cast; l.shadow.mapSize.setScalar(size); l.shadow.camera.near = 1; l.shadow.camera.far = 8; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.015; } }
}
/** Masaüstünün yansıma haritası: aynı panolar PMREM'e çizilir. */
function envMap(renderer) {
  const s = new THREE.Scene(); for (const [w, h, d, x, y, z, c, k] of PANELS) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); }
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(s, 0.03); g.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return rt.texture;
}
const make = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Yer gölgesi: [yarıçap payı, koyuluk] durakları. */
const blobTexture = stops => make(64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const [k, a] of stops) r.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, n, n); });
/** Platform üstü: açık kontrplak (lastik, ayakkabı ve gölgeleri üstünde seçilir), kenarda mürekkep halka ve beyaz açı çentikleri. */
function deckTexture() {
  return make(512, (g, n) => {
    const h = n / 2; for (let i = 0; i < 12; i++) { g.fillStyle = ['#7b7468', '#837b6e', '#776f63', '#7f776b'][i * 7 % 4]; g.fillRect(0, i * n / 12, n, n / 12); g.fillStyle = '#5d554a'; g.fillRect(0, i * n / 12, n, 1.5); }
    g.globalAlpha = 0.12; g.strokeStyle = '#4c4438'; for (let i = 0; i < 90; i++) { const y = (i + 0.5) * n / 90, s = Math.sin(i * 12.9) * 5; g.lineWidth = 0.6 + (i % 3) * 0.4; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(n * 0.3, y + s, n * 0.6, y - s, n, y); g.stroke(); } g.globalAlpha = 1;
    g.translate(h, h); g.lineWidth = 18; g.strokeStyle = '#14202b'; g.beginPath(); g.arc(0, 0, h - 14, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, h - 25, 0, 7); g.stroke();
    for (let i = 0; i < 48; i++) { g.save(); g.rotate(i * Math.PI / 24); g.fillStyle = '#fff'; g.fillRect(h - 19, -1, i % 4 ? 5 : 11, 2); g.restore(); }
  });
}
