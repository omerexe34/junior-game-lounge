// tools/models/kart.mjs'nin sahnesi: katalogdaki her ürünün gerçek modelini saydam zeminde, kadraja sığdırarak çizer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createBike } from '../../src/models/bike.js';
import { stockLook } from '../../src/models/bike-kit.js';
import { BONE } from '../../src/models/bike-spec.js';
import { SCALE } from '../../src/models/builder.js';
import { pack } from '../../src/models/packs.js';
import { image, imageNames } from '../../src/models/images.js';
import { FLEX } from '../../src/models/model-material.js';
import { createRider } from '../../src/models/rider.js';
import { B, SIDE_N } from '../../src/models/rider-rig.js';
import { byId, DEFAULT_LOADOUT, FACTORY, ITEMS, PRO_LOADOUT, fits } from '../../src/data/catalog.js';

const V = (...a) => new THREE.Vector3(...a), M4 = () => new THREE.Matrix4();
/** Yalnız sayılan kemiklerin parçaları kalır; ötekiler bir noktaya büzülür. */
const keepBones = (bike, names) => { const U = bike.group.children[0].material.userData.bone, on = new Set(names.map(n => BONE[n])); for (let i = 0; i < U.length / 12; i++) if (!on.has(i)) U.fill(0, i * 12, i * 12 + 12); };
/** Zincir ve hortumları siler (yalnız kadro görünsün). */
const bare = bike => { const g = bike.group.children[0].geometry, I = g.index.array, M = g.attributes.aMix.array, out = []; for (let i = 0; i < g.userData.main; i += 3) if (M[I[i] * 4 + 2] < FLEX.wrap) out.push(I[i], I[i + 1], I[i + 2]); I.set(out); g.index.needsUpdate = true; g.userData.main = out.length; g.setDrawRange(0, out.length); };
const HERO = 'kartal', KIN = ['firtina', 'poyraz', 'yoruk', 'keci', 'taklaci']; // parça, uyduğu ilk bisikletten çekilir
/** Bisikletten tek parça: ağda yalnız test(malzeme, kemik, x, y, z) diyen üçgenler kalır (yer araç çerçevesinde, m). move: kemiği olduğu yerden kaydırır (m). */
function partShot(i, dir, test, { move = {}, ...o } = {}) {
  const id = i.bike || KIN.find(b => fits(i, byId[b])), b = createBike({ ...DEFAULT_LOADOUT, bike: id, [i.slot]: byId[i.id] ? i.id : FACTORY[i.slot] }, { quality: { level: 'high' } }); b.update({ crank: 0, steer: 0, wheelF: 0.2, wheelR: 0.2 });
  const m = b.group.children[0], g = m.geometry, I = g.index.array, M = g.attributes.aMix.array, P = g.attributes.position.array, U = m.material.userData.bone, mats = pack(id).mats, bones = Object.keys(BONE), k = SCALE / 32767, out = [];
  for (let t = 0; t < g.userData.main; t += 3) { const v = I[t] * 4; if (test(mats[M[v]], bones[M[v + 2]] || 'esnek', P[v] * k, P[v + 1] * k, P[v + 2] * k, b)) out.push(I[t], I[t + 1], I[t + 2]); }
  I.set(out); g.index.needsUpdate = true; g.userData.main = out.length; g.setDrawRange(0, out.length); for (const n in move) for (let e = 0; e < 3; e++) U[BONE[n] * 12 + e * 4 + 3] += move[n][e]; return { group: b.group, dir, ...o, roll: typeof o.roll === 'function' ? o.roll(b.spec) : o.roll, dispose: () => b.dispose() };
}

function bikeShot(l, dir, { bones = null, circle = null, flex = true } = {}) {
  const b = createBike({ ...PRO_LOADOUT, ...l }, { quality: { level: 'high' } }); b.update({ crank: 0.55, steer: 0, wheelF: 0.2, wheelR: 0.2 }); if (bones) { bare(b); keepBones(b, bones); }
  return { group: b.group, dir, circle: circle && circle(b), dispose: () => b.dispose() };
}
/** Arka yüz (gözlük kayışının içi gibi) resimsiz kalır: yazı tersten okunmasın. */
function plainBack(m) { const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f(s, r); s.fragmentShader = s.fragmentShader.replace('vec4 a = textureGrad(uArt, vArt, dx, dy);', 'vec4 a = textureGrad(uArt, vArt, dx, dy); if (!gl_FrontFacing) a.a = 0.;'); }; }

/** Sürücüden yalnız istenen yuvalar. place: kemiği yeni yerine koyan matris (null: gizle); apart: iki yanı ayıran pay. */
function gearShot(l, dir, only, { bind = false, place = null, apart = 0 } = {}) {
  const r = createRider({ ...DEFAULT_LOADOUT, helmet: 'he_sapka', goggles: 'go_yok', armor: 'ar_yok', pads: 'pa_yok', gloves: 'gl_yok', ...l }, { quality: { level: 'high' }, only });
  for (let i = 0; i < 90; i++) r.update({ dt: 1 / 60, mode: 'walk', walk: { speed: 0, run: false, turn: 0, grounded: true, vy: 0 }, speed: 0, look: 0, grounded: true, trick: null, crouch: 0, fore: 0, lean: 0, steer: 0, impact: 0, idle: true });
  const R = r.rig, S = R.skeleton.boneMatrices; if (bind) for (let k = 0; k < R.pos.length; k++) R.set(k, R.bindPos[k], R.bindQ[k]);
  if (place) for (let i = 0; i < R.pos.length; i++) { const m = place(i); if (m) m.toArray(S, i * 16); else S.fill(0, i * 16, i * 16 + 16); }
  if (apart) for (let i = B.clav; i < R.pos.length; i++) S[i * 16 + 12] += i < B.clav + SIDE_N ? apart : -apart;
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
const has = (...s) => (slot, name) => s.includes(slot) && !/^corap/.test(name);
const SHOT = {
  bike: i => bikeShot({ ...DEFAULT_LOADOUT, bike: i.id, paint: 'p_orj', brakes: i.kit[0], tires: i.kit[1], rims: 'ri_siyah' }, [-1, 0.10, 0.30]),
  fork: i => partShot(i, [-0.72, 0.1, 0.7], (m, b, x, y) => (b === 'lowers' && !/^(brake|brakeC|rotor)$/.test(m)) || (b === 'steer' && /^(stanchion|crown)$/.test(m)), { roll: -0.62 }),
  shock: i => partShot(i, [1, 0.1, 0.2], (m, b) => /^(shockA|shockB|spring)$/.test(b), { roll: ({ P5, P6, link }) => { const up = i.bike === 'kartal' ? 1 : 1; return Math.atan2(P6[0] - P5[0], P6[1] - P5[1]) - 0.6; } }),
  brakes: i => partShot(i, [0.95, 0.12, 0.25], (m, b, x) => (b === 'wheelF' && m === 'rotor') || (b === 'lowers' && /^(brake|brakeC)$/.test(m)) || b === 'leverL' || (b === 'steer' && x > 0 && /^(brake|brakeC)$/.test(m))),
  tires: i => partShot(i, [0.62, 0.16, 0.78], (m, b) => b === 'wheelF' && /^(tread|wall)$/.test(m)),
  rims: i => partShot(i, [1, 0.06, 0.4], (m, b) => b === 'wheelF' && /^(rim|spoke|nipple|alloy|ano|anoC|plastic|steel)$/.test(m)),
  bar: i => partShot(i, [0.45, 0.4, 0.8], (m, b) => b === 'steer' && /^(bar|pad|stem|ano)$/.test(m), { roll: -0.2 }),
  grips: i => partShot(i, [0.5, 0.35, 0.8], (m, b, x) => b === 'steer' && x > 0.2 && /^(grip|ano|anoC)$/.test(m), { roll: 0.5 }),
  saddle: i => partShot(i, [0.9, 0.42, 0.35], (m, b, x, y, z, q) => b === 'frame' && y > q.points.seat.y - 0.09 && Math.abs(z - q.points.seat.z) < 0.2 && m !== 'post'),
  pedals: i => partShot(i, [0.75, 0.75, 0.5], (m, b) => b === 'pedalL'),
  helmet: i => gearShot({ helmet: i.id }, [0.62, 0.16, 0.80], has('kask', 'kaskb', 'kaskc', 'kaskyarim')),
  goggles: i => gearShot({ helmet: 'he_bere', goggles: i.id }, [0.42, 0.10, 0.90], (slot, name) => slot === 'gozluk' || name.endsWith('.kayis')),
  armor: i => gearShot({ armor: i.id }, [0.40, 0.10, 0.92], has('koruma')),
  pads: i => gearShot({ pads: i.id, pants: 'pt_sort' }, [0.45, 0.08, 0.90], has('diz'), { apart: 0.03 }),
  jersey: i => gearShot({ jersey: i.id }, [0.10, 0.06, 1], has('forma')),
  pants: i => gearShot({ pants: i.id }, [0.35, 0.05, 0.94], has('pantolon')),
  gloves: i => gearShot({ gloves: i.id }, [0, 0.06, 1], has('eldiven'), { bind: true, place: gloves(i) }),
  shoes: i => gearShot({ shoes: i.id, pants: 'pt_sort' }, [0.12, 0.34, 1], (slot, name) => slot === 'ayak' && !name.startsWith('corap'), { bind: true, place: shoes() }),
};

/** Fabrika parçasının resmi 'ma_orj.dh40' gibi bir kimlikle anılır: yuvanın fabrika parçası, ardından modeli (bike-kit.js stockLook). O modeli taşıyan ilk bisikletten çekilir. */
function look(id) { const [part, model] = id.split('.'), slot = byId[part].slot; return { id, slot, bike: ITEMS.find(b => b.slot === 'bike' && stockLook(b, slot) === model).id }; }

/** list: [[kimlik, { w, h }]...] */
export async function shoot(list, ss = 3) {
  await Promise.all(imageNames.map(n => image(n).ready));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), cam = new THREE.PerspectiveCamera(13, 1, 0.1, 60), out = {}; scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight('#fff4e2', 2.7), rim = new THREE.DirectionalLight('#dcebff', 1.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.008; for (const e of ['left', 'right', 'top', 'bottom']) key.shadow.camera[e] = (e === 'left' || e === 'bottom' ? -1 : 1) * 1.25; scene.add(key, key.target, rim, rim.target);
  const gl = renderer.getContext(), cv = document.createElement('canvas'), g = cv.getContext('2d');
  for (const [id, { w, h }] of list) {
    const P = [Math.round(240 * w / h), 240], px = new Uint8Array(P[0] * P[1] * 4); cv.width = w; cv.height = h;
    const item = byId[id] || look(id), s = SHOT[item.slot](item); scene.add(s.group); await new Promise(r => setTimeout(r, 40)); const dir = V(...s.dir).normalize(), right = V().crossVectors(V(0, 1, 0), dir).normalize(), c = s.circle ? s.circle.at.clone() : V(0, /helmet|goggles/.test(item.slot) ? 1.6 : 0.9, 0); s.group.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    const D = s.circle ? 3 : 9; cam.fov = s.circle ? 2 * Math.atan(s.circle.r * 1.04 / D) * 180 / Math.PI : 18; cam.aspect = w / h; cam.position.copy(c).addScaledVector(dir, D); cam.up.set(0, 1, 0).applyAxisAngle(dir, s.roll || 0); cam.lookAt(c); cam.clearViewOffset(); cam.updateProjectionMatrix();
    key.position.copy(c).addScaledVector(dir, 3).addScaledVector(right, -2.2).add(V(0, 3.4, 0)); key.target.position.copy(c); rim.position.copy(c).addScaledVector(dir, -2.4).addScaledVector(right, 2.6).add(V(0, 1.8, 0)); rim.target.position.copy(c);
    if (!s.circle) for (let k = 0; k < 2; k++) { // iki turda kadraj: önce geniş, sonra bulunan kutuya
      renderer.setPixelRatio(1); renderer.setSize(P[0], P[1], false); renderer.setClearColor(0, 0); renderer.render(scene, cam); gl.readPixels(0, 0, P[0], P[1], gl.RGBA, gl.UNSIGNED_BYTE, px); let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < P[1]; y++) for (let x = 0; x < P[0]; x++) if (px[(y * P[0] + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < 0) { console.warn('boş kart', id); break; }
      const o = cam.view?.enabled ? cam.view : { fullWidth: P[0], fullHeight: P[1], offsetX: 0, offsetY: 0, width: P[0], height: P[1] }, kx = o.width / P[0], m = 1.10; let bw = (x1 - x0 + 1) * m, bh = (y1 - y0 + 1) * m; const mx = (x0 + x1 + 1) / 2, my = P[1] - (y0 + y1 + 1) / 2; if (bw / bh > w / h) bh = bw * h / w; else bw = bh * w / h; cam.setViewOffset(o.fullWidth, o.fullHeight, o.offsetX + (mx - bw / 2) * kx, o.offsetY + (my - bh / 2) * kx, bw * kx, bh * kx);
    }
    renderer.setSize(w * ss, h * ss, false); renderer.render(scene, cam); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    if (s.circle) { // yakın çekim: yuvarlak pencere
      const R = h / 2 - 5, q = g.createRadialGradient(w / 2, h * 0.32, 4, w / 2, h / 2, R); q.addColorStop(0, '#f6f8fa'); q.addColorStop(1, '#c3ccd6'); g.save(); g.beginPath(); g.arc(w / 2, h / 2, R, 0, 7); g.fillStyle = q; g.fill(); g.clip(); g.drawImage(renderer.domElement, 0, 0, w, h); g.restore(); g.lineWidth = 3; g.strokeStyle = '#1747a6'; g.beginPath(); g.arc(w / 2, h / 2, R, 0, 7); g.stroke();
    } else { g.save(); g.filter = 'brightness(0) opacity(.34) blur(3px)'; g.drawImage(renderer.domElement, 0, 3.5, w, h); g.restore(); g.drawImage(renderer.domElement, 0, 0, w, h); }
    out[id] = cv.toDataURL('image/png'); scene.remove(s.group); s.dispose();
  }
  return out;
}
/** PNG'leri tek dizgi resminde toplar -> webp (base64). */
export async function sheet(list, { w, h, cols, q }) {
  const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(list.length / cols); const g = c.getContext('2d'); for (const [i, u] of list.entries()) { const m = new Image(); m.src = u; await m.decode(); g.drawImage(m, (i % cols) * w, Math.floor(i / cols) * h); } return c.toDataURL('image/webp', q).split(',')[1];
}
