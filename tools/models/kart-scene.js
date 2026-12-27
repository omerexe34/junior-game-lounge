// tools/models/kart.mjs'nin sahnesi: katalogdaki her ürünün gerçek modelini saydam zeminde, kadraja sığdırarak çizer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createBike } from '../../src/models/bike.js';
import { pictureOf } from '../../src/models/bike-kit.js';
import { BONE, PITCH } from '../../src/models/bike-spec.js';
import { DRIVES, STOCK_DRIVE } from '../../src/models/drive-kit.js';
import { SCALE } from '../../src/models/builder.js';
import { ChainPath } from '../../src/models/flex.js';
import { pack } from '../../src/models/packs.js';
import { image, imageNames } from '../../src/models/images.js';
import { createRider } from '../../src/models/rider.js';
import { B, SIDE_N } from '../../src/models/rider-rig.js';
import { byId, DEFAULT_LOADOUT, FACTORY, ITEMS, fits } from '../../src/data/catalog.js';
import { installToneMapping } from '../../src/world/ton.js';

const V = (...a) => new THREE.Vector3(...a), M4 = () => new THREE.Matrix4();
const KIN = ['firtina', 'poyraz', 'yoruk', 'keci', 'taklaci']; // dükkândaki parça, uyduğu ilk bisikletten çekilir
/**
 * Bisikletten tek parça: ağda yalnız keep(yuva, malzeme, [x, y, z], noktalar) diyen üçgenler kalır (yuvalar: bike-build.js b.of; noktalar: bike.points). bring(aynıları): o üçgenleri kaydıran pay (m), birbirinden uzak parçaları yan yana getirir.
 * dir: bakış yönü, roll: kameranın o yön çevresindeki eğimi (rad ya da ölçü setinden hesap).
 */
function partShot(i, dir, keep, { bring = null, roll = 0, ...rest } = {}) {
  const bike = i.bike || KIN.find(id => fits(i, byId[id])), b = createBike({ ...DEFAULT_LOADOUT, bike, [i.slot]: byId[i.id] ? i.id : FACTORY[i.slot] }, { quality: { level: 'high' } }); b.update({ crank: 0, steer: 0, wheelF: 0.2, wheelR: 0.2 });
  const mats = b.mats, g = b.group.children[0].geometry, I = g.index.array, M = g.attributes.aMix.array, P = g.attributes.position.array, at0 = P.slice(), parts = g.userData.parts, k = SCALE / 32767, out = [];
  for (let t = 0, at = 0; t < g.userData.main; t += 3) {
    while (parts[at + 1]?.[1] <= t) at++; const slot = parts[at][0], v = I[t] * 4, mat = mats[M[v]], p = [at0[v] * k, at0[v + 1] * k, at0[v + 2] * k]; if (!keep(slot, mat, p, b.points, g.attributes.aUv.array[I[t] * 2] >> 8)) continue; const d = bring?.(slot, mat, p, b.points, M[v + 2]);
    if (bring && [1, 2].some(e => { const c = I[t + e] * 4; return !bring(slot, mat, [at0[c] * k, at0[c + 1] * k, at0[c + 2] * k], b.points, M[c + 2]) !== !d; })) continue; // iki parçayı bağlayan üçgen (hortum) kayınca kare boyu uzuyordu
    for (let e = 0; e < 3; e++) { const c = I[t + e]; out.push(c); if (d) for (let n = 0; n < 3; n++) P[c * 4 + n] = at0[c * 4 + n] + d[n] / k; }
  }
  I.set(out); g.index.needsUpdate = true; g.userData.main = out.length; g.setDrawRange(0, out.length); return { ...rest, group: b.group, dir, roll: typeof roll === 'function' ? roll(b.spec, pack(bike).meta) : roll, dispose: () => b.dispose() };
}
function bikeShot(l, dir) { const b = createBike({ ...DEFAULT_LOADOUT, ...l }, { quality: { level: 'high' }, planted: true }); b.update({ crank: 0.55, steer: 0, wheelF: 0.2, wheelR: 0.2 }); return { group: b.group, dir, dispose: () => b.dispose() }; }
/** Arka yüz (gözlük kayışının içi gibi) resimsiz kalır: yazı tersten okunmasın. */
function plainBack(m) { const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = s.fragmentShader.replace('vec4 a = textureGrad(uArt, vArt, dx, dy);', 'vec4 a = textureGrad(uArt, vArt, dx, dy); if (!gl_FrontFacing) a.a = 0.;'); }; }

/** Sürücüden yalnız istenen yuvalar. place: kemiği yeni yerine koyan matris (null: gizle); apart: iki yanı ayıran pay. */
function gearShot(l, dir, only, { bind = false, place = null, apart = 0, arms = null } = {}) {
  const r = createRider({ ...DEFAULT_LOADOUT, helmet: 'he_sapka', goggles: 'go_yok', armor: 'ar_yok', pads: 'pa_yok', gloves: 'gl_yok', ...l }, { quality: { level: 'high' }, only });
  for (let i = 0; i < 90; i++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: 0, run: false, turn: 0, grounded: true, vy: 0 }, speed: 0, look: 0, grounded: true, trick: null, crouch: 0, fore: 0, lean: 0, steer: 0, impact: 0, idle: true });
  const R = r.rig, S = R.skeleton.boneMatrices; if (bind) for (let k = 0; k < R.pos.length; k++) R.set(k, R.bindPos[k], R.bindQ[k]);
  if (place) for (let i = 0; i < R.pos.length; i++) { const m = place(i); if (m) m.toArray(S, i * 16); else S.fill(0, i * 16, i * 16 + 16); }
  if (apart) for (let i = B.clav; i < R.pos.length; i++) S[i * 16 + 12] += i < B.clav + SIDE_N ? apart : -apart;
  if (arms) for (let i = B.arm; i <= B.twist; i++) for (const e of [0, SIDE_N]) { const m = (i + e) * 16; S[m + 12] += e ? -arms[0] : arms[0]; S[m + 13] += arms[1]; S[m + 14] += arms[2]; }
  if (R.skeleton.boneTexture) R.skeleton.boneTexture.needsUpdate = true; r.group.traverse(o => { if (o.isMesh) { o.material.side = THREE.DoubleSide; o.frustumCulled = false; plainBack(o.material); } });
  return { group: r.group, dir, dispose: () => r.dispose() };
}
/** Bağlama uzayındaki teki alıp a noktasını çekime göre c'ye getirir, q ile çevirir. */
const seat = (a, q, c) => M4().makeTranslation(...c).multiply(M4().makeRotationFromQuaternion(q)).multiply(M4().makeTranslation(-a[0], -a[1], -a[2]));
const frame = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(M4().makeBasis(x, y, z)).invert();
function gloves(i) { // iki el dik durur: sol elin üstü, sağ elin avucu
  const d = V(0.767, -0.642, 0.02).normalize(), n = V(0.64, 0.76, 0.05).addScaledVector(d, -V(0.64, 0.76, 0.05).dot(d)).normalize(), at = s => { const D = d.clone(), N = n.clone(); if (s) { D.x *= -1; N.x *= -1; } const X = V().crossVectors(D, N); const q = frame(X, D, N); const yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s ? Math.PI - 0.25 : 0.22), tilt = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), s ? -0.13 : 0.13); return seat([(s ? -1 : 1) * 0.640, 1.035, 0.034], tilt.multiply(yaw).multiply(q), [s ? 0.063 : -0.063, 0, s ? -0.02 : 0]); };
  return k => (k >= B.hand && k <= B.tc ? at(0) : k >= B.hand + SIDE_N && k <= B.tc + SIDE_N ? at(1) : k === B.twist || k === B.fore ? at(0) : k === B.twist + SIDE_N || k === B.fore + SIDE_N ? at(1) : null);
}
function shoes() { // önde sol tekin dış yanı, arkada sağ tek hafif dönük
  const at = s => { const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s ? -Math.PI / 2 + 0.42 : -Math.PI / 2 - 0.10); return seat([(s ? -1 : 1) * 0.17, 0, 0.05], q, s ? [0.055, 0, -0.115] : [-0.02, 0, 0.0]); };
  return k => (k === B.foot || k === B.toe || k === B.shin || k === B.knee ? at(0) : k === B.foot + SIDE_N || k === B.toe + SIDE_N || k === B.shin + SIDE_N || k === B.knee + SIDE_N ? at(1) : null);
}
/** Zincir kartta bisikletteki yolunda değil, kutudan çıkmış gibi sarılı durur: yarıçapı büyüyen beş yarım çember ve dışarı uzanan ucu. -> bakla sayısı */
const COIL = { r: 0.0215, step: 0.0052, tail: 0.052 }, coilLen = [0, 1, 2, 3, 4].reduce((q, k) => q + Math.PI * (COIL.r + k * COIL.step), COIL.tail), LINKS = Math.floor(coilLen / PITCH);
let coiled = false; const real = ChainPath.prototype.update;
ChainPath.prototype.update = function (...a) {
  real.apply(this, a); if (!coiled) return; let y = 0.9, z = 0, w = 2.2; for (let k = 0; k < 5; k++) { const r = COIL.r + k * COIL.step; if (k) { y -= COIL.step * Math.cos(w); z += COIL.step * Math.sin(w); } this.data.set([y, z, r, 1, w, w - Math.PI, Math.PI * r, k === 4 ? 1 : 0], k * 8); w -= Math.PI; }
  this.info.set([9, PITCH, 0]);
};
function chainShot(i) { coiled = true; try { return partShot(i, [-1, 0.42, 0.5], (s, m, p, q, link) => s === 'chain' && link < LINKS, { metal: true }); } finally { coiled = false; } }
/** Metal için ışıklı oda: düz çelik ve eloksal yalnız karşısındakini yansıtır, sade odada karşısı karanlıktı ve altın ruble siyah görünüyordu. Bakanın arkası parlak, yukarısı aydınlık, altı koyudur. */
function lightRoom() {
  const g = new THREE.SphereGeometry(5, 48, 32), P = g.attributes.position, C = new Float32Array(P.count * 3), n = V(), front = V(-1, 0.12, 0.15).normalize(), sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let k = 0; k < P.count; k++) { n.fromBufferAttribute(P, k).normalize(); const f = sm(-0.1, 0.75, n.dot(front)) * (0.82 + 0.4 * n.y) * 1.5, top = sm(0.35, 0.9, n.y) * 1.5, L = 0.12 + Math.max(f, top); C.set([L, L * 0.985, L * 0.96], k * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const s = new THREE.Scene(); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false }))); return s;
}
const has = (...s) => (slot, name) => s.includes(slot) && !/^corap/.test(name);
/** Kadronun ön üçgeni: çıkartmanın kartı. */
const EK_DIR = { plate: [0.28, 0.12, 1], fender: [0.75, 0.42, 0.62], carry: [0.92, 0.30, 0.42], light: [0.55, 0.22, 0.85], bell: [0.55, 0.45, 0.75] }, extra = i => ({ ...partShot({ ...i, bike: i.model === 'kafes' ? 'marti' : 'kaya' }, EK_DIR[i.slot], (s, m, [, , z]) => s === i.slot && (i.slot !== 'light' || z > 0.2), { bring: i.model?.endsWith('+') ? (s, m, [, , z]) => (z < 0 ? [0, -0.06, 0.52] : null) : null }), env: i.krom ? 1.6 : 0 });
const SHOT = {
  plate: extra, fender: extra, carry: extra, light: extra, bell: extra, sticker: i => ({ ...partShot({ ...i, bike: 'marti' }, [1, 0.16, 0.10], (s, m) => s === 'frame' && !/hose|kablo/.test(m)), crop: [0.50, -0.20, 0.17] }), // üst boruya yakın kare: kenarları söner
  neck: i => gearShot({ neck: i.id }, [0.35, 0.40, 0.90], slot => slot === 'boyun'), bag: i => gearShot({ bag: i.id }, i.style === 'bel' ? [-0.35, 0.22, -0.92] : [-0.45, 0.10, -0.88], slot => slot === 'canta'),
  socks: i => gearShot({ socks: i.id, pants: 'pt_sort' }, [0.12, 0.10, 1], slot => slot === 'corap', { bind: true, place: shoes() }),
  bike: i => bikeShot({ bike: i.id }, [-1, 0.10, 0.30]),
  fork: i => partShot(i, [-0.72, 0.1, 0.7], s => s === 'fork', { roll: -0.62 }),
  shock: i => partShot(i.kind === 'air' && i.fits.includes('dh') ? { bike: 'kackar', ...i } : i, [1, 0.1, 0.2], s => s === 'shock', { roll: (o, { shock: m = {} }) => { const e = m.body === 'P5' ? 1 : -1, y = e * (o.P6[0] - o.P5[0]), z = e * (o.P6[1] - o.P5[1]); return Math.atan2(y, -z) - 0.5 + (y * (m.pig || 1) < 0 ? Math.PI : 0); } }), // gövdedeki yazı düz okunur (bike-build.js)
  // Kol, gidondan ön kaliperin üstüne iner
  brakes: i => partShot(i, [0.8, 0.42, 0.42], (s, m, [x, , z]) => s === 'brakes' && x > 0 && z > 0, { bring: (s, m, [x], q) => (x > 0.15 ? [q.axleF.x - q.gripL.x + 0.1, q.axleF.y - q.gripL.y + 0.03, q.axleF.z - q.gripL.z - 0.01] : null) }),
  rotor: i => ({ ...partShot(i, [0.94, 0.16, 0.42], (s, m, [, , z]) => s === 'rotor' && z > 0), env: 1.9 }), // düz çelik odanın tek duvarını yansıtır, o duvar da karanlıktır
  // Lastikten bir dilim: dişi de yanağı da görünür (dükkân duvarındaki kesit gibi)
  tires: i => partShot(i, [0.62, 0.42, 0.66], (s, m, [, y, z], q) => s === 'wheels' && z > 0 && /^(tread|wall)$/.test(m) && Math.abs(Math.atan2(z - q.axleF.z, y - q.axleF.y) - 0.5) < 0.62),
  rims: i => partShot(i, [1, 0.06, 0.4], (s, m, [, , z]) => /^(wheels|rims)$/.test(s) && z > 0 && !/^(tread|wall)$/.test(m)),
  bar: i => partShot(i, [0.80, 0.42, 0.55], s => s === 'bar', { roll: 0.3 }),
  hub: i => partShot(i, [0.85, 0.3, 0.45], (s, m, [, , z]) => s === 'rims' && z < 0),
  mech: i => partShot(i, [-1, 0.10, 0.34], (s, m, [x, , z]) => s === 'mech' && x < 0 && z < -0.3, { bring: (s, m, p, q, bone) => { const d = DRIVES[i.model || STOCK_DRIVE[i.bike]]; return bone === BONE.wheelR && d?.mech ? (/12|9/.test(d.cass) ? [0, -0.10, 0.185] : [0, -0.085, 0.137]) : null; }, metal: true }), // aktarıcı ile rublesi yan yana: üst üste dururken küçük kalıyordu; kumanda gidonda kalır
  chain: chainShot,
  grips: i => partShot(i, [0.5, 0.35, 0.8], (s, m, [x]) => s === 'grips' && x > 0, { roll: 0.5 }),
  saddle: i => partShot(i, [0.9, 0.42, 0.35], s => s === 'saddle'),
  pedals: i => partShot(i, [0.75, 0.75, 0.5], (s, m, [x]) => s === 'pedals' && x > 0),
  helmet: i => gearShot({ helmet: i.id }, [0.62, 0.16, 0.80], has('kask', 'kaskb', 'kaskc')),
  camera: i => gearShot({ helmet: 'he_transit', camera: i.id }, [0.42, 0.10, 0.90], slot => slot === 'aksiyon'),
  goggles: i => gearShot({ helmet: 'he_bere', goggles: i.id }, [0.42, 0.10, 0.90], (slot, name) => slot === 'gozluk' || name.endsWith('.kayis')),
  armor: i => gearShot({ armor: i.id }, [0.40, 0.10, 0.92], has('koruma')),
  pads: i => gearShot({ pads: i.id, pants: 'pt_sort' }, [0.45, 0.08, 0.90], has('diz'), { apart: 0.03, arms: i.elbow ? [0.03, -0.66, 0] : null }), // dirseklik dizliğin yanına iner
  jersey: i => gearShot({ jersey: i.id }, [0.10, 0.06, 1], has('forma')),
  pants: i => gearShot({ pants: i.id }, [0.35, 0.05, 0.94], has('pantolon')),
  gloves: i => gearShot({ gloves: i.id }, [0, 0.06, 1], has('eldiven'), { bind: true, place: gloves(i) }),
  shoes: i => gearShot({ shoes: i.id, pants: 'pt_sort' }, [0.12, 0.34, 1], (slot) => slot === 'ayak', { bind: true, place: shoes() }),
};

/** Fabrika parçasının resmi ('ma_orj.rox40', bike-kit.js pictureOf) o modeli taşıyan ilk bisikletten çekilir. */
function stockItem(id) { const { slot } = byId[id.split('.')[0]]; return { id, slot, bike: ITEMS.find(b => b.slot === 'bike' && pictureOf(byId[FACTORY[slot]], b) === id).id }; }

/** list: [[kimlik, { w, h }]...] */
export async function shoot(list, ss = 3) {
  await Promise.all(imageNames.map(n => image(n).ready));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); installToneMapping(renderer); renderer.toneMappingExposure = 0.84; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), cam = new THREE.PerspectiveCamera(13, 1, 0.1, 60), out = {}; scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.62; const room = scene.environment; let shine = null;
  const key = new THREE.DirectionalLight('#fff4e2', 2.7), rim = new THREE.DirectionalLight('#dcebff', 1.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.008; for (const e of ['left', 'right', 'top', 'bottom']) key.shadow.camera[e] = (e === 'left' || e === 'bottom' ? -1 : 1) * 1.25; scene.add(key, key.target, rim, rim.target);
  const gl = renderer.getContext(), cv = document.createElement('canvas'), g = cv.getContext('2d');
  for (const [id, { w, h }] of list) {
    const P = [Math.round(240 * w / h), 240], px = new Uint8Array(P[0] * P[1] * 4); cv.width = w; cv.height = h;
    const item = byId[id] && id !== FACTORY[byId[id].slot] ? byId[id] : stockItem(id), s = SHOT[item.slot](item); scene.add(s.group); scene.environment = s.metal ? (shine ||= pm.fromScene(lightRoom(), 0.01).texture) : room; scene.environmentIntensity = s.env || (s.metal ? 1 : 0.62); await new Promise(r => setTimeout(r, 40)); const dir = V(...s.dir).normalize(), right = V().crossVectors(V(0, 1, 0), dir).normalize(), c = V(0, /helmet|goggles|camera/.test(item.slot) ? 1.6 : 0.9, 0); s.group.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    cam.fov = 18; cam.aspect = w / h; cam.position.copy(c).addScaledVector(dir, 9); cam.up.set(0, 1, 0).applyAxisAngle(dir, s.roll || 0); cam.lookAt(c); cam.clearViewOffset(); cam.updateProjectionMatrix();
    key.position.copy(c).addScaledVector(dir, 3).addScaledVector(right, -2.2).add(V(0, 3.4, 0)); key.target.position.copy(c); rim.position.copy(c).addScaledVector(dir, -2.4).addScaledVector(right, 2.6).add(V(0, 1.8, 0)); rim.target.position.copy(c);
    for (let k = 0; k < 2; k++) { // iki turda kadraj: önce geniş, sonra bulunan kutuya
      renderer.setPixelRatio(1); renderer.setSize(P[0], P[1], false); renderer.setClearColor(0, 0); renderer.render(scene, cam); gl.readPixels(0, 0, P[0], P[1], gl.RGBA, gl.UNSIGNED_BYTE, px); let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < P[1]; y++) for (let x = 0; x < P[0]; x++) if (px[(y * P[0] + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < 0) { console.warn('boş kart', id); break; }
      const o = cam.view?.enabled ? cam.view : { fullWidth: P[0], fullHeight: P[1], offsetX: 0, offsetY: 0, width: P[0], height: P[1] }, kx = o.width / P[0], m = 1.10; let bw = (x1 - x0 + 1) * m, bh = (y1 - y0 + 1) * m; const mx = (x0 + x1 + 1) / 2, my = P[1] - (y0 + y1 + 1) / 2; if (bw / bh > w / h) bh = bw * h / w; else bw = bh * w / h; cam.setViewOffset(o.fullWidth, o.fullHeight, o.offsetX + (mx - bw / 2) * kx, o.offsetY + (my - bh / 2) * kx, bw * kx, bh * kx);
    }
    if (s.crop) { const [k, x, y] = s.crop, v = cam.view; cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX + v.width * (0.5 + x - k / 2), v.offsetY + v.height * (0.5 - y - k / 2), v.width * k, v.height * k); }
    renderer.setSize(w * ss, h * ss, false); renderer.render(scene, cam); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    g.save(); g.filter = 'brightness(0) opacity(.34) blur(6px)'; g.drawImage(renderer.domElement, 0, 7, w, h); g.restore(); g.drawImage(renderer.domElement, 0, 0, w, h);
    if (s.crop) { g.globalCompositeOperation = 'destination-in'; for (const [x1, y1] of [[1, 0], [0, 1]]) { const f = g.createLinearGradient(0, 0, w * x1, h * y1); for (const [p, a] of [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]) f.addColorStop(p, `rgba(0,0,0,${a})`); g.fillStyle = f; g.fillRect(0, 0, w, h); } g.globalCompositeOperation = 'source-over'; }
    out[id] = cv.toDataURL('image/png'); scene.remove(s.group); s.dispose();
  }
  return out;
}
/** Her PNG'yi ayrı WebP'ye çevirir (base64). Saydamlık 64 basamağa iner: WebP onu kayıpsız saklar, yumuşak gölge dosyanın üçte ikisini tutuyordu; gözle ayrılmaz. */
export async function each(list, q) { const out = []; for (const u of list) { const m = new Image(); m.src = u; await m.decode(); const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), A = d.data; for (let i = 3; i < A.length; i += 4) A[i] = A[i] > 250 ? 255 : Math.round(A[i] / 4) * 4; g.putImageData(d, 0, 0); out.push(c.toDataURL('image/webp', q).split(',')[1]); } return out; }
/** Önizleme: PNG'leri tek dizgi resminde toplar -> webp (base64). */
export async function sheet(list, { w, h, cols, q }) {
  const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(list.length / cols); const g = c.getContext('2d'); for (const [i, u] of list.entries()) { const m = new Image(); m.src = u; await m.decode(); g.drawImage(m, (i % cols) * w, Math.floor(i / cols) * h); } return c.toDataURL('image/webp', q).split(',')[1];
}
