import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, wrap } from '../core/math.js';
import { keepPrograms, prewarm } from '../core/prewarm.js';
import { advance, WAIT } from '../core/slice.js';
import { byId, DEFAULT_LOADOUT } from '../data/catalog.js';
import { createBike } from '../models/bike.js';
import { createRider } from '../models/rider.js';
import { B, SIDE_N } from '../models/rider-rig.js';
import { buildSet, shine, surface, tint } from './showroom-set.js';
import { reduced } from './dom.js';

const FOV = 30, BIKE_SLOTS = new Set(['bike', 'paint', 'brakes', 'tires', 'rims']);
/**
 * Odak: at = bakılan nokta, w/h = kadraja girecek alan (m), yaw = platform açısı, pitch = kamera eğimi (rad).
 * at 'axleF' ise bisikletin o noktası, 'el' ise sürücünün öndeki eli izlenir; sayı ise platformun ortasında o yükseklik.
 */
const VIEW = {
  bike: { at: 0.55, w: 2.1, h: 1.36, yaw: 1.02, pitch: 0.12 }, paint: { at: 0.55, w: 2.08, h: 1.34, yaw: 1.3, pitch: 0.12 }, brakes: { at: 'axleF', w: 0.4, h: 0.36, yaw: -1.95, pitch: 0.14 }, tires: { at: 'axleF', w: 0.95, h: 0.95, yaw: 0.75, pitch: 0.12 }, rims: { at: 'axleF', w: 0.95, h: 0.95, yaw: 1.3, pitch: 0.08 },
  helmet: { at: 1.63, w: 0.56, h: 0.54, yaw: 0.6, pitch: 0.05 }, goggles: { at: 1.65, w: 0.44, h: 0.4, yaw: 0.35, pitch: 0.02 }, armor: { at: 1.27, w: 0.8, h: 0.8, yaw: 0.4, pitch: 0.06 }, pads: { at: 0.48, w: 0.9, h: 1, yaw: 0.45, pitch: 0.1 },
  jersey: { at: 1.2, w: 0.92, h: 0.95, yaw: 0.35, pitch: 0.06 }, pants: { at: 0.62, w: 1, h: 1.3, yaw: 0.45, pitch: 0.08 }, gloves: { at: 'el', w: 0.5, h: 0.44, yaw: 1.2, pitch: 0.14 }, shoes: { at: 0.12, w: 0.6, h: 0.42, yaw: 0.6, pitch: 0.24 },
};
const MID = 0.24; // yakındaki yarı büyük görünür: çapraz duran bisiklet kadrajda bu kadar kaydırılıp ortalanır
const DECK = 0.14, ASIDE = { x: -1.72, z: -0.62, yaw: 0.75 }; // sürücünün bisiklet bölümünde beklediği yer
const HOLD = 0.45; // giysi bölümlerinde platform bu açıda durur, yalnız sürücü döner: sırtına bakarken bisiklet araya girmez

const SHARE = 7; // donanım değişirken kareden alınan süre (ms)

/**
 * Dükkân ve garajın arka planı: usta dükkânı, döner platform, bisiklet ve sürücü. Kendi sahnesini kendi çizer.
 * Oda kurulu gelmez: boot() üreteci (core/slice.js) bitince çizilebilir. Donanım değişince yeni model karelere yayılarak kurulur, o sırada eskisi döner.
 */
export function createShowroom({ renderer, quality = {} }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 40); scene.background = new THREE.Color('#2b211b');
  const low = quality.level === 'low';

  // --- Işık --- platforma düşen ışık nötre yakın: boya burada ne görünüyorsa sokakta da o. Sıcaklık arkadaki atölyenin.
  scene.add(new THREE.HemisphereLight('#f7f2ec', '#46403a', 0.62));
  const key = new THREE.SpotLight('#fffaf3', 60, 12, 0.62, 0.55, 1.8); key.position.set(1.5, 3.5, 3.4); key.target.position.set(0, 0.6, 0); key.castShadow = !!renderer.shadowMap.enabled; key.shadow.mapSize.setScalar(low ? 512 : 1024); key.shadow.camera.near = 1; key.shadow.camera.far = 8; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.015; scene.add(key, key.target);
  const sun = new THREE.SpotLight('#ffe2bf', 38, 11, 0.5, 0.7, 1.7); sun.position.set(-4, 2.6, 0.9); sun.target.position.set(0.2, 0.7, -0.3); scene.add(sun, sun.target);
  const cool = new THREE.DirectionalLight('#a9c9e6', 0.55); cool.position.set(3, 2.4, -2); scene.add(cool);
  // kahraman kontur ışığı: arkadan iki yanı çizer, koyu donanım sıcak duvardan ayrılır (yalnız platformu görür)
  for (const [x, i, c] of [[1.75, 42, '#dcecff'], [-1.6, 26, '#fff0da']]) { const l = new THREE.SpotLight(c, i, 6, 0.42, 0.8, 1.8); l.position.set(x, 2.75, -1.75); l.target.position.set(0, 1.05, 0.1); scene.add(l, l.target); }
  scene.environmentIntensity = 0.55;

  // --- Döner platform ---
  const table = new THREE.Group(); scene.add(table);
  const base = new THREE.Mesh(tint(new THREE.CylinderGeometry(1.26, 1.3, 0.1, 64)), surface({ color: '#33363a', roughness: 0.5 })), deck = new THREE.Mesh(tint(new THREE.CylinderGeometry(1.24, 1.24, 0.04, 64)), [surface({ color: '#ffc629', roughness: 0.4 }), surface({ map: deckTexture(), roughness: 0.55 }), surface({ color: '#333' })]);
  base.position.y = 0.05; deck.position.y = DECK - 0.02; base.receiveShadow = deck.receiveShadow = true; base.castShadow = true; scene.add(base); table.add(deck);
  const bikeSlot = new THREE.Group(); table.add(bikeSlot); bikeSlot.position.y = DECK;
  const blob = blobTexture(), shade = (w, d, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shine({ map: blob, depthWrite: false, opacity: o, color: '#000' })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; };
  const bikeShade = shade(0.55, 2, 0.5), manShade = shade(0.75, 0.75, 0.55); bikeShade.position.y = 0.004; bikeSlot.add(bikeShade); scene.add(manShade);
  // Arka dingil sehpası
  const stand = new THREE.Group(); bikeSlot.add(stand);
  { const parts = [], tube = (a, b, r = 0.011) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), p = a.clone().addScaledVector(d, 0.5); parts.push(new THREE.CylinderGeometry(r, r, L, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(p.x, p.y, p.z)); }, V = (x, y, z) => new THREE.Vector3(x, y, z); for (const s of [1, -1]) { tube(V(s * 0.115, 1, 0), V(s * 0.17, 0.02, -0.17)); tube(V(s * 0.115, 1, 0), V(s * 0.17, 0.02, 0.12)); tube(V(s * 0.17, 0.014, -0.18), V(s * 0.17, 0.014, 0.13)); tube(V(s * 0.075, 1, 0), V(s * 0.125, 1, 0), 0.016); } tube(V(-0.17, 0.014, -0.17), V(0.17, 0.014, -0.17)); const m = new THREE.Mesh(tint(mergeGeometries(parts)), surface({ color: '#3a3e43', roughness: 0.4, metalness: 0.6 })); m.castShadow = true; stand.add(m); }

  let loadout = { ...DEFAULT_LOADOUT }, slot = 'bike', V = VIEW.bike, W = 1, H = 1, work = null, ready = false;
  const inset = { left: 0, right: 0, top: 0, bottom: 0 };
  let hold = HOLD; const cur = { yaw: 0.4, pitch: 0.12, y: 0.6, x: 0, z: 0, w: 2.6, h: 1.6, zoom: 1, ox: 0, oy: 0 }; let yawGoal = V.yaw, spin = 0, pitchOff = 0, zoomGoal = 1, idle = 0, aside = 1, asideGoal = 1, t = 0, pop = 0, wheel = 0;
  const bs = { dt: 0, steer: 0.16, barspin: 0, whip: 0, table: 0, crank: 0.35, wheelF: 0, wheelR: 0, compF: 0.04, compR: 0.04, brakeF: 0, brakeR: 0 };
  const rs = { dt: 0, mode: 'walk', walk: { speed: 0, run: false, turn: 0, grounded: true, vy: 0 }, speed: 0, look: 0, grounded: true, trick: null, crouch: 0, fore: 0, lean: 0, steer: 0, impact: 0, idle: true };
  const tgt = new THREE.Vector3(), pt = new THREE.Vector3(), still = reduced();
  const dark = low ? 0 : quality.level === 'mid' ? 2 : 1; // gölgeyi sade kopya düşürür: ayrıntılı ağ iki kez çizilmez
  const bike = createBike(loadout, { quality, shade: dark, lazy: true }), rider = createRider(loadout, { quality, shade: dark, lazy: true }); bikeSlot.add(bike.group); scene.add(rider.group);

  function* dressing(l) {
    yield* bike.dressing(l); bs.dt = 0; bike.update(bs); const a = bike.points.axleR; stand.position.set(0, 0, a.z); stand.scale.set(1, a.y, 1); if (ready && !still) pop = 1;
    yield* rider.dressing(l);
  }
  /** Odayı kurar: dekor, yansıma, bisiklet, sürücü, gölgelendiriciler, dokular. now() doğruysa ekran kartı beklenmez, hazırlık çizimleri atlanır (araçlar). */
  function* boot(now = () => false) {
    const { lamps } = yield* buildSet(scene); for (const [x, y, z] of lamps) { const p = new THREE.PointLight('#ffcf8a', 5, 5, 1.9); p.position.set(x, y - 0.18, z - 0.4); scene.add(p); }
    yield; scene.environment = envMap(renderer); yield; while (work) { const w = work; yield* w; if (work === w) work = null; }
    if (!now()) { // gölgelendiriciler arka planda derlenir; sonra her nesne bir kez birkaç piksele çizilir ki dokusu, tamponu ve gölgesi ilk görünen kareye kalmasın
      const list = []; scene.traverse(o => { if (o.isMesh) list.push(o); }); let left = 0; for (const o of list) { left++; const done = () => { left--; }; renderer.compileAsync(o, camera, scene).then(done, done); yield; } while (left && !now()) yield WAIT; keepPrograms(renderer);
      const maps = new Set(); for (const o of list) for (const m of [o.material].flat()) for (const x of [m.map, m.normalMap, ...Object.values(m.uniforms2 || {}).map(u => u.value)]) if (x?.isTexture && x.image) maps.add(x); for (const t of maps) { renderer.initTexture(t); yield; }
      const shown = list.filter(o => o.visible); for (const o of shown) o.visible = false; for (const o of shown) { o.visible = true; prewarm(renderer, scene, camera, q => q.isMesh && q !== o); o.visible = false; yield; } for (const o of shown) o.visible = true; keepPrograms(renderer);
    }
    while (work) { const w = work; yield* w; if (work === w) work = null; } ready = true;
  }
  /** Bölüm değişince platform o parçayı gösteren açıya döner, kamera yaklaşır. */
  function focus(s) {
    if (!VIEW[s]) return; slot = s; V = VIEW[s]; asideGoal = BIKE_SLOTS.has(s) ? 1 : 0; if (!aside) cur.yaw = hold + wrap(cur.yaw - hold); yawGoal = cur.yaw + wrap(V.yaw - cur.yaw); spin = 0; pitchOff = 0; zoomGoal = 1; idle = 0;
  }
  /** Yarım kalan kurulum bırakılır: hızlı hızlı dokununca yalnız sonuncusu kurulur. */
  function setLoadout(l) { const n = { ...DEFAULT_LOADOUT, ...l }; for (const k in n) if (!byId[n[k]]) n[k] = DEFAULT_LOADOUT[k]; if (!Object.keys(n).some(k => n[k] !== loadout[k])) return; loadout = n; work = dressing(n); }
  work = dressing(loadout);

  /** share: süren donanım değişimine bu karede verilecek süre (ms). */
  function update(dt, share = SHARE) {
    if (work && advance(work, share)) work = null; dt = Math.min(dt, 0.05); t += dt; idle += dt;
    // platform: sürüklemenin ataleti, uzun süre dokunulmazsa yavaş dönüş
    yawGoal += spin * dt; spin = damp(spin, 0, 3.2, dt); if (idle > 6 && !still) yawGoal += dt * 0.16 * Math.min(1, (idle - 6) / 2); cur.yaw = damp(cur.yaw, yawGoal, 7, dt); if (aside === 1) hold = HOLD + Math.PI * 2 * Math.round((cur.yaw - HOLD) / Math.PI / 2);
    aside += clamp(asideGoal - aside, -dt / 0.95, dt / 0.95); const k = aside * aside * (3 - 2 * aside), moving = Math.abs(asideGoal - aside) > 0.01; table.rotation.y = lerp(hold, cur.yaw, k);
    // bisiklet: sürücü platformdayken arkasında yan durur
    bikeSlot.position.z = lerp(-0.62, 0, k); bikeSlot.rotation.y = lerp(1.62, 0, k); pop = Math.max(0, pop - dt * 3.5); bikeSlot.scale.setScalar(1 + Math.sin(pop * Math.PI) * 0.012);
    if (slot === 'tires' || slot === 'rims' || slot === 'brakes') wheel += dt * 1.1; bs.dt = dt; bs.wheelF = wheel; bs.wheelR = wheel * 0.3; bs.steer = 0.16 + Math.sin(t * 0.5) * 0.02; bs.brakeF = slot === 'brakes' ? Math.max(0, Math.sin(t * 1.4)) : 0; bike.update(bs);
    // sürücü: bisikletin önünden dolaşıp platforma yürür, orada kendi çevresinde döner
    const c = Math.cos(table.rotation.y), s = Math.sin(table.rotation.y), px = 0.3 * s, pz = 0.3 * c, step = k > 0.02 && k < 0.98 && moving; pt.set(lerp(px, ASIDE.x, k), 0, lerp(pz, ASIDE.z, k) + Math.sin(k * Math.PI) * 0.6); pt.y = DECK * (1 - clamp((Math.hypot(pt.x, pt.z) - 1.18) / 0.16, 0, 1));
    const path = Math.atan2(asideGoal ? ASIDE.x - px : px - ASIDE.x, asideGoal ? ASIDE.z - pz : pz - ASIDE.z), rest = asideGoal ? ASIDE.yaw : cur.yaw, want = step ? path : rest, g = rider.group;
    g.position.copy(pt); g.rotation.y = g.rotation.y + wrap(want - g.rotation.y) * (1 - Math.exp(-(step ? 8 : 6) * dt)); if (aside === 0 && Math.abs(wrap(rest - g.rotation.y)) < 0.3) g.rotation.y += wrap(rest - g.rotation.y) * Math.min(1, dt * 14);
    rs.dt = dt; rs.walk.speed = rs.speed = damp(rs.speed, step ? 1.7 : 0, 8, dt); rs.look = clamp(wrap(-g.rotation.y) * 0.5, -0.6, 0.6); rider.update(rs); manShade.position.set(pt.x, pt.y + 0.005, pt.z);
    // kamera: sürücü yürürken onu geniş kadrajla izler, yerine varınca yaklaşır
    if (V.at === 'axleF') { tgt.copy(bike.points.axleF); bikeSlot.updateMatrix(); tgt.applyMatrix4(bikeSlot.matrix).applyAxisAngle(THREE.Object3D.DEFAULT_UP, table.rotation.y); } else if (V.at === 'el') tgt.copy(rider.rig.pos[B.hand + SIDE_N]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, g.rotation.y).add(g.position); else tgt.set(asideGoal ? MID * s * c : pt.x, V.at + DECK, asideGoal ? 0 : pt.z);
    const q = 5.5, wide = asideGoal ? 1 : 1 + 0.8 * k; cur.x = damp(cur.x, tgt.x, q, dt); cur.y = damp(cur.y, tgt.y, q, dt); cur.z = damp(cur.z, tgt.z, q, dt); cur.w = damp(cur.w, V.w * wide, q, dt); cur.h = damp(cur.h, V.h * wide, q, dt); cur.zoom = damp(cur.zoom, zoomGoal, 9, dt); cur.pitch = damp(cur.pitch, clamp(V.pitch + pitchOff, -0.02, 1), 8, dt);
    const fw = Math.max(80, W - inset.left - inset.right), fh = Math.max(80, H - inset.top - inset.bottom), T = Math.tan(FOV * Math.PI / 360), d = clamp(Math.max(cur.h * H / fh, cur.w * H / fw) / (2 * T) * cur.zoom, 0.62, 8.5);
    const ox = damp(cur.ox, (inset.right - inset.left) / 2, 8, dt), oy = damp(cur.oy, (inset.bottom - inset.top) / 2, 8, dt); if (Math.abs(ox - cur.ox) + Math.abs(oy - cur.oy) > 0.01) { cur.ox = ox; cur.oy = oy; camera.setViewOffset(W, H, ox, oy, W, H); }
    camera.position.set(cur.x, Math.max(0.1, cur.y + Math.sin(cur.pitch) * d), cur.z + Math.cos(cur.pitch) * d); camera.lookAt(cur.x, cur.y, cur.z);
  }
  return {
    setLoadout, focus, update, boot, scene, camera, get busy() { return !!work; },
    drag(dx, dy) { yawGoal += dx * 0.0085; spin = clamp(dx * 0.32, -5, 5); pitchOff = clamp(pitchOff + dy * 0.004, -0.3, 0.85); idle = 0; },
    /** d > 0 yaklaşır. */
    zoom(d) { zoomGoal = clamp(zoomGoal * Math.exp(-d * 0.14), 0.45, 1.5); idle = 0; },
    render() { renderer.render(scene, camera); },
    /** Ekran kartı bağlamı kaybolup geldi: yansıma dokusu yalnız ekran kartındaydı, yeniden pişer. */
    rebake() { if (scene.environment) { scene.environment.dispose(); scene.environment = envMap(renderer); } },
    resize(w, h) { W = w; H = h; camera.aspect = w / h; cur.ox = (inset.right - inset.left) / 2; cur.oy = (inset.bottom - inset.top) / 2; camera.setViewOffset(w, h, cur.ox, cur.oy, w, h); camera.updateProjectionMatrix(); },
    setInset(o) { Object.assign(inset, { left: 0, right: 0, top: 0, bottom: 0 }, o); },
  };
}

/** Parlak yüzeylerin yansıtacağı sıcak atölye: karanlık kutu + ışıklı pencereler. */
function envMap(renderer) {
  const s = new THREE.Scene(), add = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  add(12, 7, 12, 0, 2, 0, '#716a62', 0.5); add(12, 0.1, 12, 0, -1.4, 0, '#3a3633', 0.6); add(2.6, 0.05, 1, -1.4, 5, 0.6, '#fff7ea', 12.5); add(2.6, 0.05, 1, 1.6, 5, 1.6, '#fff7ea', 12.5); add(0.05, 2.4, 2.8, -5.6, 2.4, 0.4, '#ffe6c6', 7.5); add(0.05, 3, 1.4, 5.6, 2, 2.4, '#b9d6ef', 3); add(5, 0.5, 0.05, 0, 3.4, 5.6, '#fff3df', 5);
  add(9, 3.7, 0.05, 0, 0.5, 5.7, '#fff6ea', 1.3); add(0.05, 3.7, 8.2, -5.7, 0.5, 1.5, '#fff6ea', 1.3); add(0.05, 3.7, 8.2, 5.7, 0.5, 1.5, '#f3f6fa', 1.3); // yumuşak panolar: yandan ve çaprazdan bakılan çelik karanlığı değil bunları yansıtır
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(s, 0.03); g.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return rt.texture;
}
const make = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function blobTexture() { return make(64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }); }
/** Platform üstü: boyalı ahşap, emaye mavisi halka ve açı çentikleri. */
function deckTexture() {
  return make(512, (g, n) => {
    const h = n / 2; g.fillStyle = '#6f4d2d'; g.fillRect(0, 0, n, n); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#785433' : '#6a4829'; g.fillRect(0, i * n / 12, n, n / 12); g.fillStyle = '#3b2715'; g.fillRect(0, i * n / 12, n, 2); }
    g.translate(h, h); g.lineWidth = 30; g.strokeStyle = '#1747a6'; g.beginPath(); g.arc(0, 0, h - 22, 0, 7); g.stroke(); g.strokeStyle = '#fbf7ee'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, h - 39, 0, 7); g.stroke();
    for (let i = 0; i < 48; i++) { g.save(); g.rotate(i * Math.PI / 24); g.fillStyle = '#fbf7ee'; g.fillRect(h - 30, -1.5, i % 4 ? 8 : 17, 3); g.restore(); }
  });
}
