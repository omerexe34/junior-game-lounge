import * as THREE from 'three';
import { BOUNDS } from './layout.js';
/** Dünyanın kuşbakışı görüntüsünü bir kez çizer; küçük harita ve tam ekran harita bunu kullanır. */
export function renderMap({ renderer, scene, scale = 1.6 }) {
  const w = Math.round((BOUNDS.x1 - BOUNDS.x0) * scale), h = Math.round((BOUNDS.z1 - BOUNDS.z0) * scale), hw = (BOUNDS.x1 - BOUNDS.x0) / 2, hh = (BOUNDS.z1 - BOUNDS.z0) / 2;
  const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 900); cam.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 600, (BOUNDS.z0 + BOUNDS.z1) / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace }), fog = scene.fog, sh = renderer.shadowMap.enabled, tm = renderer.toneMapping; scene.fog = null; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(null); rt.dispose(); scene.fog = fog; renderer.shadowMap.enabled = sh; renderer.shadowMap.autoUpdate = true; renderer.toneMapping = tm;
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const c = canvas.getContext('2d'), im = c.createImageData(w, h); let sum = 0; for (let i = 0; i < px.length; i += 64) sum += px[i] + px[i + 1] + px[i + 2]; const gain = Math.min(3, Math.max(0.6, 135 / (sum / (px.length / 64) / 3 || 1)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4; for (let k = 0; k < 3; k++) im.data[b + k] = Math.min(255, px[a + k] * gain); im.data[b + 3] = 255; }
  c.putImageData(im, 0, 0); return { canvas, x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1 };
}
