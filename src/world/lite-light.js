import * as THREE from 'three';
import { AT, PK, SUN_TEX, put4, putRows } from './lite-glsl.js';
/**
 * Telefon yolunun ışığı: gökyüzünü işlemcide bir avuç yönden örnekler ve ortam ışığını üç renge indirir (sabit + yukarı + güneş yanı).
 * Masaüstündeki yansıma dokusunun (PMREM) dağınık ışığıyla aynı kaynaktan gelir, bu yüzden iki yolun parlaklığı tutar.
 * Paketi doldurur; dünya sahnesi çizilirken kamera uzayı satırlarını ve gölge anahtarını yazar (vitrin sahnesi etkilenmez).
 */
const DIRS = Array.from({ length: 192 }, (_, i) => { const y = 1 - (i + 0.5) / 96, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
const mix = (a, b, k) => a + (b - a) * k, step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Gökyüzünün ortalaması ve birinci momenti. s: { zenith, mid, horizon, glow, ground, sunCol (Color), sun (yön), flat (Vector2), glowK, night, env, tint }.
 * out: 9 sayı → [sabit rgb, yukarı rgb, güneş yanı rgb]. Yüzey normali n için ortam = sabit + yukarı·n.y + yan·dot(n.xz, flat).
 */
export function skyAmbient(s, out) {
  out.fill(0); const { zenith: Z, mid: M, horizon: H, glow: Gw, ground: Gr, sunCol: SC, sun, flat } = s, up = step(-0.12, 0.06, sun.y), keep = mix(0.4, 0.75, s.night), c = [0, 0, 0], K = ['r', 'g', 'b'], K2 = ['x', 'y', 'z'], W = [1.06, 1, 0.92];
  for (const [x, y, z] of DIRS) {
    const h = Math.max(y, 0), a = Math.exp(-h * 3.1), b = Math.exp(-h * 12.5), side = (x * flat.x + z * flat.y) / Math.max(Math.hypot(x, z), 1e-4) * 0.5 + 0.5, g = side ** 6 * s.glowK * Math.exp(-h * 6.2), mu = Math.max(0, x * sun.x + y * sun.y + z * sun.z), low = step(0.02, -0.12, y), lobe = up * (2.2 * mu ** 60 + 0.5 * mu ** 8);
    for (let k = 0; k < 3; k++) { const q = K[k]; c[k] = mix(mix(mix(Z[q], M[q], a), H[q], b), Gw[q], g); } const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
    for (let k = 0; k < 3; k++) { const v = (mix(mix(W[k] * l, c[k], keep), Gr[K[k]], low) * s.env * s.tint[K2[k]] + SC[K[k]] * lobe) / DIRS.length; out[k] += v; out[3 + k] += 2 * v * y; out[6 + k] += 2 * v * (x * flat.x + z * flat.y); }
  }
  return out;
}

export function createPhoneLight() {
  const amb = new Float32Array(9), v = new THREE.Vector3(), inv = new THREE.Matrix3(), c = new THREE.Color(), srgb = q => c.copy(q).convertLinearToSRGB(), M = new THREE.Matrix4(), world = { near: new THREE.Matrix4(), far: new THREE.Matrix4(), rider: new THREE.Matrix4(), riderOn: false, lift: [0.11, 0.5] };
  const dir = new THREE.Vector3(0, 1, 0), flat = new THREE.Vector2(0, 1);
  return {
    world, // güneş haritalarının matrisleri (sun.js yazar)
    /** Saat değişince. sun, hemi: sahnedeki ışıklar. light: gölge yönü. sky: skyAmbient girdisi. */
    apply({ sun, hemi, light, sky, envK }) {
      skyAmbient(sky, amb); const I = hemi.intensity / Math.PI, S = hemi.color, E = hemi.groundColor, h = v.copy(hemi.position).normalize(), hy = h.y, hf = h.x * sky.flat.x + h.z * sky.flat.y, K = ['r', 'g', 'b'];
      for (let k = 0; k < 3; k++) { const q = K[k], m = (S[q] + E[q]) / 2 * I, d = (S[q] - E[q]) / 2 * I; amb[k] = amb[k] * envK + m; amb[3 + k] = amb[3 + k] * envK + d * hy; amb[6 + k] = amb[6 + k] * envK + d * hf; }
      dir.copy(light); flat.copy(sky.flat); put4(AT.sun, light.x, light.y, light.z, sky.night); const e = sun.intensity / Math.PI; put4(AT.light, sun.color.r * e, sun.color.g * e, sun.color.b * e);
      put4(AT.amb, amb[0], amb[1], amb[2], 0.018 * (amb[0] + amb[1] + amb[2]) / 3); put4(AT.amb + 1, amb[3], amb[4], amb[5], 0); put4(AT.amb + 2, amb[6], amb[7], amb[8], 0);
      srgb(sky.horizon); put4(AT.horizon, c.r, c.g, c.b, sky.glowK); srgb(sky.glow); put4(AT.glow, c.r, c.g, c.b); srgb(sky.zenith); put4(AT.zenith, c.r, c.g, c.b, 0);
    },
    /** Dünya sahnesi çizilmeden hemen önce (scene.onBeforeRender). rows: çizilen resmin boyu (piksel). */
    before(camera, fog, time, rows) {
      const e = camera.matrixWorldInverse.elements; put4(AT.flat, flat.x, flat.y, camera.isPerspectiveCamera ? 1 / camera.far : 0, time); PK[AT.glow * 4 + 3] = fog; inv.setFromMatrix4(camera.matrixWorldInverse);
      put4(AT.upV, e[4], e[5], e[6], 0); v.copy(dir).applyMatrix3(inv); put4(AT.sunV, v.x, v.y, v.z, 0); v.set(flat.x, 0, flat.y).applyMatrix3(inv); put4(AT.flatV, v.x, v.y, v.z, 0);
      putRows(AT.near, world.near.elements); putRows(AT.far, world.far.elements); putRows(AT.rider, world.rider.elements); putRows(AT.nearV, M.multiplyMatrices(world.near, camera.matrixWorld).elements); putRows(AT.farV, M.multiplyMatrices(world.far, camera.matrixWorld).elements);
      put4(AT.lift, world.lift[0], world.lift[1], 2 / (rows * camera.projectionMatrix.elements[5]), 0); PK[AT.riderOn * 4 + 3] = world.riderOn ? 1 : 0; PK[AT.light * 4 + 3] = SUN_TEX[1] ? 1 : 0;
    },
    after() { PK[AT.light * 4 + 3] = 0; },
    box(b) { put4(AT.box, b.x, b.y, b.z, b.w); },
  };
}
