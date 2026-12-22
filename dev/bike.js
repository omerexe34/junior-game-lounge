import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createBike } from '../src/models/bike.js';
import { DEFAULT_LOADOUT, ITEMS } from '../src/data/catalog.js';
// Görünüm listesi: window yok; ortam değişkeni yerine DEV_SET sabiti derleme sırasında değiştirilir (dev/bike-*.js)
export const scene3 = ({ THREE, scene, camera, renderer }, { items, cam, look, fov = 28, spread = [0, 0], env = 0.55, sun = 2.6, exposure = 1 }) => {
  window.__kap = 1; const pm = new THREE.PMREMGenerator(renderer); scene.environment = env ? pm.fromScene(new RoomEnvironment(), 0.03).texture : null; scene.environmentIntensity = env; scene.background = new THREE.Color('#aeb9bd'); renderer.toneMappingExposure = exposure;
  const s = new THREE.DirectionalLight('#fff1d8', sun); s.position.set(Math.sign(cam[0] || 1) * 2.6, 5, 3); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.camera.left = -3; s.shadow.camera.right = 3; s.shadow.camera.top = 3; s.shadow.camera.bottom = -3; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.004; scene.add(s, new THREE.HemisphereLight('#dfeaf2', '#8d8474', 0.7));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#a9a294', roughness: 0.95 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f);
  const bikes = items.map((it, i) => { const t0 = performance.now(), b = createBike({ ...DEFAULT_LOADOUT, ...it.l }, { lod: it.lod || 0, ...it.opt }); console.log('kurulum ms', (performance.now() - t0).toFixed(0)); b.update({ dt: 0.016, ...it.s }); const g = new THREE.Group(); g.add(b.group); g.position.set(i * spread[0], it.y || 0, i * spread[1]); g.rotation.y = it.yaw || 0; scene.add(g);
    let t = 0, d = 0; b.group.traverse(m => { if (m.isMesh) { d++; const n = m.geometry.index.count / 3 * (m.isInstancedMesh ? m.count : 1); t += n; } }); console.log(it.l.bike, 'lod', it.lod || 0, 'üçgen', t, 'çağrı', d); return b; });
  camera.fov = fov; camera.position.set(...cam); camera.lookAt(...look); camera.updateProjectionMatrix(); return bikes;
};
export const BIKES = ITEMS.filter(i => i.slot === 'bike').map(i => i.id);
export const KIT = { marti: { brakes: 'br_tel', tires: 'ti_std' }, keci: { brakes: 'br_h2', tires: 'ti_std', rims: 'ri_gumus' }, poyraz: { brakes: 'br_h2', tires: 'ti_dirt' }, kartal: { brakes: 'br_h4', tires: 'ti_tan' }, firtina: { brakes: 'br_pro', tires: 'ti_dh', rims: 'ri_siyah' }, ida: { brakes: 'br_pro', tires: 'ti_dh', rims: 'ri_mavi' } };
/** Altı bisikletin sağ (aktarma) yandan görünümü. */
export default function (ctx) { const id = BIKES[ctx.view % 6]; scene3(ctx, { items: [{ l: { bike: id, ...KIT[id] }, s: { crank: 0.2 } }], cam: [-4.6, 0.7, 0.0], look: [0, 0.5, 0], fov: 18 }); }
