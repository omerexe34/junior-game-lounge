// dev/bike-foto.mjs'nin sahnesi: her göze bir bisiklet, ürün fotoğrafı gibi beyaz zeminde.
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { finish } from '../src/core/slice.js';
import { DEFAULT_LOADOUT, byId } from '../src/data/catalog.js';
import { createBike } from '../src/models/bike.js';
import { forkMatrix } from '../src/models/bike-build.js';
import { F, Lights, noShade, V } from '../src/models/lite-light.js';
import { installToneMapping } from '../src/world/ton.js';
import { EnvMap } from '../src/world/lite-env.js';

/** Bakışlar: [göz, hedef, dikey görüş açısı]. foto: oyuncunun gönderdiği resmin kamerası (tekerlerin elipslerinden çözüldü). */
// dördüncü değer, istenirse, kameranın yukarı yönü (yatık çekilmiş fotoğrafla üst üste koymak için)
export const CAMS = {
  foto: [[-3.743, 0.900, 3.567], [-0.068, 0.540, 0.195], 15.96], sag: [[-6.2, 0.62, 0.0], [0, 0.55, 0.0], 14.2], sol: [[6.2, 0.62, 0.0], [0, 0.55, 0.0], 14.2], on: [[2.6, 1.0, 3.4], [0, 0.55, 0], 19], arka: [[-2.4, 1.15, -3.3], [0, 0.52, 0], 19],
  oyun: [[0.0, 2.1, -4.6], [0, 1.0, 0.4], 40], kadro: [[-2.7, 0.75, 0.35], [0, 0.66, -0.02], 18], arkaUcgen: [[-1.5, 0.62, -0.9], [0, 0.42, -0.42], 26], onTeker: [[-1.7, 0.62, 1.7], [0, 0.42, 0.62], 27], lastik: [[-0.55, 0.36, 1.35], [0, 0.30, 0.66], 30], lastikYan: [[-1.1, 0.4, 0.66], [0, 0.38, 0.66], 42], catal: [[-1.5, 0.95, 1.6], [0, 0.74, 0.55], 24], catalSol: [[1.5, 0.95, 1.6], [0, 0.74, 0.55], 24],
  kokpit: [[-0.75, 1.55, -0.55], [0, 1.02, 0.34], 32], kokpitOn: [[-0.8, 1.35, 1.35], [0, 1.0, 0.36], 28], sele: [[-0.9, 1.05, 0.5], [0, 0.86, -0.27], 26], aktarma: [[-1.05, 0.5, -0.1], [0, 0.36, -0.25], 34], amortisor: [[-1.1, 0.75, 0.55], [0, 0.55, -0.05], 26], altBoru: [[-1.6, 0.6, 1.0], [0, 0.62, 0.15], 22],
};
/** Stüdyonun ışıması: açık renk oda, üstte uzun yumuşak ışık, iki yanda dik paneller. [en, boy, derinlik, x, y, z, güç] */
const PANELS = [[5, 0.2, 13, 0, 9, 0, 5.2], [0.2, 7, 5, -10, 4, 5, 2.6], [0.2, 6, 5, 10, 3.5, 3, 1.7], [9, 4, 0.2, 0, 3, -13, 1.4], [3, 6, 0.2, 0, 2, 12, 1.5]], KEY = [-1.6, 6, 2.6];
const wall = y => (y > 0 ? 0.62 + 0.33 * y : 0.62 - 0.20 * Math.min(1, -y * 1.6));
function see(x, y, z, c) { // yönde görünen parlaklık
  let k = wall(y); const v = [x, y, z]; for (const [w, h, d, X, Y, Z, p] of PANELS) { const s = [w, h, d], a = s.indexOf(0.2), q = [X, Y, Z], t = q[a] / v[a]; if (t > 0 && [0, 1, 2].every(i => i === a || Math.abs(v[i] * t - q[i]) < s[i] / 2)) k = p; }
  c[0] = c[1] = c[2] = k;
}
/** Telefon malzemesinin ışık takımı (lite-light.js): aynı stüdyo, gölge haritası yok. */
export function studio(env, sun) {
  const map = new EnvMap(128), t = noShade(), light = { map: () => map, shadows: { length: 3, 0: t, 1: t, 2: t }, fill }, around = new Lights(light), c = [0, 0, 0], N = 600, l = Math.hypot(...KEY), k = sun / Math.PI, d = KEY.map(v => v / l); around.dim(); finish(map.bake((x, y, z, o) => { see(x, y, z, o); for (let i = 0; i < 3; i++) o[i] *= env; }));
  for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; see(Math.cos(a) * r, y, Math.sin(a) * r, c); around.beam(c, 4 / N * env, Math.cos(a) * r, y, Math.sin(a) * r); }
  const still = around.v.slice(V.amb * 4, V.near * 4);
  function fill(q) { q.v.set(still, V.amb * 4); q.put(V.sun, ...d, map.bias); q.put(V.fall, 0, 0, 0, 1); q.put(V.lift, 0.018, 0.018, 0); q.pixel(F.sun, ...d, 0); q.pixel(F.light, k, k, k * 0.97); q.pixel(F.gloss, ...d); q.pixel(F.shine, k, k, k); q.pixel(F.rim, 0.8, 0.9, 1); }
  return light;
}
export default async function ({ THREE, scene, camera, renderer, size, Q }) {
  const white = new THREE.Color(Q.bg || '#ffffff'); scene.background = white; installToneMapping(renderer); renderer.toneMappingExposure = Q.exp || 1.0; // oyunun ton eğrisi: başka eğri turuncuyu pembeye çeker
  const st = new THREE.Scene(); for (const [w, h, d, x, y, z, k] of PANELS) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k) })); m.position.set(x, y, z); st.add(m); }
  st.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main() { float y = normalize(p).y, k = y > 0. ? .62 + .33 * y : .62 - .20 * min(1., -y * 1.6); gl_FragColor = vec4(vec3(k), 1.); }' })));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = Q.room ? pm.fromScene(new RoomEnvironment(), 0.03).texture : pm.fromScene(st, 0.02).texture; scene.environmentIntensity = Q.env ?? 0.62;
  const s = new THREE.DirectionalLight('#fffaf2', Q.sun ?? 1.7); s.position.set(...KEY); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); const c = s.shadow.camera; c.left = c.bottom = -1.6; c.right = c.top = 1.6; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.004; s.shadow.radius = 6; scene.add(s);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.22 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // Tekerlerin değdiği yerde yumuşak leke
  const blob = document.createElement('canvas'); blob.width = blob.height = 128; { const g = blob.getContext('2d'), k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, 'rgba(0,0,0,.62)'); k.addColorStop(0.45, 'rgba(0,0,0,.26)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }
  const spot = (z, w, d, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, opacity: o, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.002, z); scene.add(m); return m; }; const spots = [spot(0.64, 0.22, 0.55, 0.9), spot(-0.64, 0.22, 0.55, 0.9), spot(0, 0.7, 2.3, 0.35)];
  const light = (Q.lv || 'high') === 'high' ? undefined : studio(Q.env ?? 0.62, Q.sun ?? 1.7), cells = []; for (const l of Q.bikes) for (const k of Q.cams) cells.push([typeof l === 'string' ? { bike: l } : l, typeof k === 'string' ? CAMS[k] : k]);
  /** Q.parca 'fork': yalnız o takım çizilir; çatal dik durur, dingil hizası (0, 0, 0)'da. */
  const rod = new THREE.Mesh(new THREE.LatheGeometry([[0.0200, -0.0080], [0.0262, -0.0078], [0.0262, -0.0056], [0.0236, -0.0036], [0.0205, -0.0030], [0.0198, 0.014], [0.0146, 0.100], [0.0143, 0.2]] /* yatak halkası ve konik boru: tacın üst yüzünden başlar */.map(q => new THREE.Vector2(...q)), 48), new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.4, metalness: 0.5 })); rod.visible = false; scene.add(rod);
  function alone(b) {
    const mesh = b.group.children[0], g = mesh.geometry, P = g.userData.parts, I = g.index.array; for (let t = 0, at = 0; t < I.length; t += 3) { while (P[at + 1]?.[1] <= t) at++; if (t >= g.userData.main || P[at][0] !== Q.parca) I[t] = I[t + 1] = I[t + 2] = 0; } g.index.needsUpdate = true;
    spots.forEach(m => { m.visible = false; }); floor.visible = false; if (Q.parca !== 'fork') return; b.group.applyMatrix4(forkMatrix(b.spec).invert()); rod.position.y = b.spec.a2c; rod.visible = true;
  }
  const cols = Q.cols || Q.cams.length, rows = Math.ceil(cells.length / cols), w = size[0] / cols, h = size[1] / rows; let bike = null, was = null; renderer.setScissorTest(true); renderer.setClearColor(white);
  return { render() {
    cells.forEach(([l, [p, a, fov, up = [0, 1, 0]]], i) => {
      if (was !== l) { bike?.dispose(); const it = byId[l.bike], kit = Object.fromEntries((it.kit || []).map(k => [byId[k].slot, k])), t = performance.now(); bike = createBike({ ...DEFAULT_LOADOUT, ...kit, ...l }, { quality: { level: Q.lv || 'high' }, planted: !Q.game && !Q.low, game: !!Q.game, lod: Q.lod || 0, shade: Q.shade, light }); scene.add(bike.group); was = l; bike.update({ crank: Q.crank ?? -0.05, wheelF: Q.wheel ?? 0.35, wheelR: Q.wheel ?? 0.35, ...Q.motion }); const o = bike.spec; spots[0].position.z = o.axleF[1]; spots[1].position.z = o.axleR[1]; if (Q.parca) alone(bike); console.log(l.bike, bike.tris, 'üçgen', (performance.now() - t).toFixed(0), 'ms'); }
      const x = (i % cols) * w, y = size[1] - (Math.floor(i / cols) + 1) * h; renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); camera.aspect = w / h; camera.position.set(...p); camera.up.set(...up); camera.lookAt(...a); camera.fov = fov; camera.near = 0.05; camera.far = 60; camera.updateProjectionMatrix(); renderer.render(scene, camera);
    });
  } };
}
