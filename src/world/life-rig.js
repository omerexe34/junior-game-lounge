import * as THREE from 'three';
import { Sculpt, newBuf, appendBuf, toFxGeometry } from './kit-mesh.js';
import { clusterIndex } from '../core/cluster.js';
import { SHARED, GLSL_HORIZON } from './materials.js';
/**
 * Canlıların ortak iskeleti: yüzlerce kemik tek SkinnedMesh'te toplanır (kaç canlı olursa olsun 1 çizim çağrısı).
 * Kemikler THREE.Bone değildir; matrisler doğrudan dokuya yazılır. Dinlenme pozunda her kemiğin dönüşü birimdir.
 */
const I = new THREE.Matrix4();
export class Rig {
  constructor() { this.buf = newBuf(); this.si = []; this.sw = []; this.bones = 0; this.ranges = []; this.open = 0; }
  /** n kemiklik yer ayırır, ilk kemiğin sırasını döndürür. */
  alloc(n) { const b = this.bones; this.bones += n; return b; }
  /** build(S): Sculpt ile çizer. w(x,y,z) -> [kemikA, kemikB, B ağırlığı] ya da tek sayı; base'e göre. */
  part(base, w, build) {
    const S = new Sculpt(); build(S); const B = S.bufs.fx, one = typeof w === 'number';
    for (let i = 0; i < B.p.length; i += 3) { const r = one ? w : w(B.p[i], B.p[i + 1], B.p[i + 2]); if (typeof r === 'number') { this.si.push(base + r, 0, 0, 0); this.sw.push(255, 0, 0, 0); } else { const k = Math.round(r[2] * 255); this.si.push(base + r[0], base + r[1], 0, 0); this.sw.push(255 - k, k, 0, 0); } }
    appendBuf(this.buf, B, I); return this;
  }
  /** begin/end arasında çizilenler tek canlıdır; end() sıra numarasını verir (görünürlük için). */
  begin() { this.open = this.buf.i.length; }
  end() { this.ranges.push([this.open, this.buf.i.length]); return this.ranges.length - 1; }
  /** cell: kaba ağın köşe kümeleme boyu (m). */
  mesh(name, material, cell = 0.055) {
    const g = toFxGeometry(this.buf); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(this.sw), 4, true));
    const size = Math.max(4, Math.ceil(Math.sqrt(this.bones * 4) / 4) * 4), m = new Float32Array(size * size * 4), tex = new THREE.DataTexture(m, size, size, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    const sk = new THREE.Skeleton([]); sk.boneMatrices = m; sk.boneTexture = tex; sk.update = () => {};
    const mesh = new THREE.SkinnedMesh(g, material); mesh.name = name; mesh.bind(sk, I); mesh.bindMode = 'detached'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); mesh.raycast = () => {}; mesh.boneData = m; 
    // Dizin tamponu her değişimde yeniden dizilir: [yakındakilerin ayrıntılı ağı | uzaktakilerin kaba ağı | yakındakilerin kaba ağı (yalnız gölge)].
    // Görünmeyen canlının üçgeni hiç gönderilmez; uzak gölge haritası seyrek tazelendiğinden orada hareketli gölge yoktur.
    const all = g.index.array.slice(), pos = this.buf.p, tone = v => this.si[v * 4] * 512 + (C[v * 3] * 7.9 | 0) * 64 + (C[v * 3 + 1] * 7.9 | 0) * 8 + (C[v * 3 + 2] * 7.9 | 0), C = this.buf.c.map(q => Math.min(1, Math.sqrt(Math.max(0, q))));
    const ranges = this.ranges, far = ranges.map(([a, b]) => clusterIndex(pos, all.subarray(a, b), cell, tone)), shown = new Uint8Array(ranges.length).fill(1), out = new all.constructor(all.length + far.reduce((n, f) => n + f.length, 0)), attr = new THREE.BufferAttribute(out, 1).setUsage(THREE.DynamicDrawUsage); let dirty = true, main = 0, dark = 0; g.setIndex(attr);
    /** on: görünür mü; coarse: kaba ağ yeter mi. */
    mesh.show = (id, on, coarse = false) => { const v = on ? (coarse ? 2 : 1) : 0; if (shown[id] !== v) { shown[id] = v; dirty = true; } }; mesh.shown = shown; mesh.tris = all.length / 3;
    mesh.commit = () => {
      tex.needsUpdate = true; if (!dirty) return; dirty = false; let n = 0; const put = (src, a, b) => { for (let i = a; i < b; i++) out[n++] = src[i]; };
      for (let k = 0; k < ranges.length; k++) if (shown[k] === 1) put(all, ranges[k][0], ranges[k][1]); for (let k = 0; k < ranges.length; k++) if (shown[k] === 2) put(far[k], 0, far[k].length); main = n;
      for (let k = 0; k < ranges.length; k++) if (shown[k] === 1) put(far[k], 0, far[k].length); dark = n - main; attr.clearUpdateRanges(); attr.addUpdateRange(0, n); attr.needsUpdate = true; g.setDrawRange(0, main); mesh.visible = main > 0;
    };
    mesh.onBeforeShadow = (r, o, cam, sc) => g.setDrawRange(main, sc.userData.uzak ? 0 : dark); mesh.onAfterShadow = () => g.setDrawRange(0, main); mesh.commit();
    this.buf = this.si = this.sw = null; return mesh;
  }
}
/** Köşe rengi (karekök kodlu) + aFx (parlaklık, -, gece ışıması). Sis, dünya malzemeleriyle aynı ufuk rengini kullanır. */
export function lifeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }); m.name = 'canli'; m.defines = { ...m.defines, JF_WORLD: '' };
  m.onBeforeCompile = s => {
    for (const k of ['uHorizon', 'uGlow', 'uGlowK', 'uSunFlat', 'uNight']) s.uniforms[k] = SHARED[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx; varying vec4 vFx; varying vec3 vJfW;').replace('#include <color_vertex>', 'vFx = aFx; vColor = vec4(color.rgb * color.rgb, 1.0);').replace('#include <project_vertex>', '#include <project_vertex>\n  vJfW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vJfW; uniform float uNight;\n' + GLSL_HORIZON).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.14, vFx.x);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFx.z * (0.1 + 1.6 * uNight);');
  };
  m.customProgramCacheKey = () => 'canli1'; return m;
}

// ---- kemik matematiği: Float32Array içinde sütun öncelikli 4x4
/** out[o..] = kök dönüşümü (konum, yaw, öne yatış, yana yatış, ölçek). */
const _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function setRoot(out, o, x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll)), _s.set(sx, sy, sz)).toArray(out, o); }
/** Kemik: ebeveyn p, eksen noktası (px,py,pz), sırayla Z·X·Y Euler dönüşü (rx öne/arkaya, ry burulma, rz yana). */
export function joint(out, o, p, px, py, pz, rx, ry = 0, rz = 0) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  // R = Ry * Rx * Rz
  const m00 = c * e + d * b * f, m01 = -c * f + d * b * e, m02 = d * a, m10 = a * f, m11 = a * e, m12 = -b, m20 = -d * e + c * b * f, m21 = d * f + c * b * e, m22 = c * a;
  const tx = px - (m00 * px + m01 * py + m02 * pz), ty = py - (m10 * px + m11 * py + m12 * pz), tz = pz - (m20 * px + m21 * py + m22 * pz);
  for (let r = 0; r < 3; r++) { const A = out[p + r], B = out[p + 4 + r], C = out[p + 8 + r]; out[o + r] = A * m00 + B * m10 + C * m20; out[o + 4 + r] = A * m01 + B * m11 + C * m21; out[o + 8 + r] = A * m02 + B * m12 + C * m22; out[o + 12 + r] = A * tx + B * ty + C * tz + out[p + 12 + r]; }
  out[o + 3] = out[o + 7] = out[o + 11] = 0; out[o + 15] = 1;
}
/** o (kemik x 16) konumundan başlayan n kemiği görünmez yapar. */
export const hide = (out, o, n) => out.fill(0, o, o + n * 16);
