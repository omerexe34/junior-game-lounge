import { createRider } from '../src/models/rider.js';
import { PRO_LOADOUT, DEFAULT_LOADOUT } from '../src/data/catalog.js';
export { PRO_LOADOUT, DEFAULT_LOADOUT, createRider };
export const FULL = { ...PRO_LOADOUT, helmet: 'he_karbon', armor: 'ar_zirh', jersey: 'je_junior', pants: 'pt_beyaz', gloves: 'gl_beyaz', goggles: 'go_turuncu', shoes: 'sh_dh' };
/** Ege akşamüstü ışığı ve zemin. */
export function stage({ THREE, scene, renderer }, bg = '#b9c7cc') {
  scene.background = new THREE.Color(bg); renderer.toneMappingExposure = 1.05;
  scene.add(new THREE.HemisphereLight('#cfe0ee', '#a08a6a', 1.5)); const s = new THREE.DirectionalLight('#ffe9c8', 3.2); s.position.set(2.5, 4.5, 3); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.012; const c = s.shadow.camera; c.left = c.bottom = -4; c.right = c.top = 4; scene.add(s);
  const f = new THREE.DirectionalLight('#9fc4e8', 0.7); f.position.set(-3, 2, -3); scene.add(f);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#b9ac93', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g); return s;
}
/** Tek karede birçok görünüm: her hücre [kamera, bakış, fov?] */
export function sheet({ THREE, scene, renderer, size }, cols, rows, cells) {
  const w = size[0] / cols, h = size[1] / rows, cam = new THREE.PerspectiveCamera(30, w / h, 0.02, 100); renderer.autoClear = false; renderer.setScissorTest(true);
  return { render() { let calls = 0, tris = 0; cells.forEach((q, i) => { const x = (i % cols) * w, y = size[1] - h * (Math.floor(i / cols) + 1); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); q.before?.(); cam.fov = q.fov || 30; cam.position.set(...q.from); cam.lookAt(...q.at); cam.updateProjectionMatrix(); renderer.clear(); renderer.render(scene, cam); calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles); }); console.log('hücre başına en çok çağrı/üçgen (gölge dahil değil)', calls, tris); } };
}
