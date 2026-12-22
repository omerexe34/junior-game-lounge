import * as THREE from 'three';
import { Sculpt, newBuf, appendBuf, toFxGeometry } from './kit-mesh.js';
import { clusterIndex } from '../core/cluster.js';
import { SHARED, GLSL_HORIZON } from './materials.js';
/**
 * Canlıların ortak iskeleti: yüzlerce kemik tek SkinnedMesh'te toplanır (kaç canlı olursa olsun 1 çizim çağrısı).
 * Kemikler THREE.Bone değildir; matrisler doğrudan dokuya yazılır. Dinlenme pozunda her kemiğin dönüşü birimdir.
 * Her canlının üç kademesi vardır: 1 ayrıntılı, 2 kaba, 3 uzaktan (birkaç yüz üçgen); 0 görünmez.
 */
const I = new THREE.Matrix4();
/** Çizilecekler listesi en çok bu sıklıkta (sn) yeniden dizilir; görüş hacmi ve kademe sınırları payını buna göre bırakır. */
const REBUILD = 0.12;

export class Rig {
  constructor() { this.buf = newBuf(); this.si = []; this.sw = []; this.bones = 0; this.ranges = []; this.open = 0; }
  /** n kemiklik yer ayırır, ilk kemiğin sırasını döndürür. */
  alloc(n) { const b = this.bones; this.bones += n; return b; }
  /** build(S): Sculpt ile çizer. w(x,y,z) -> [kemikA, kemikB, B ağırlığı] ya da tek sayı; base'e göre. */
  part(base, w, build) {
    const S = new Sculpt(); build(S); const B = S.bufs.fx, one = typeof w === 'number';
    for (let i = 0; i < B.p.length; i += 3) {
      const r = one ? w : w(B.p[i], B.p[i + 1], B.p[i + 2]);
      if (typeof r === 'number') { this.si.push(base + r, 0, 0, 0); this.sw.push(255, 0, 0, 0); } else { const k = Math.round(r[2] * 255); this.si.push(base + r[0], base + r[1], 0, 0); this.sw.push(255 - k, k, 0, 0); }
    }
    appendBuf(this.buf, B, I); return this;
  }
  /** begin/end arasında çizilenler tek canlıdır; end() sıra numarasını verir (görünürlük için). */
  begin() { this.open = this.buf.i.length; }
  end() { this.ranges.push([this.open, this.buf.i.length]); return this.ranges.length - 1; }

  /** cell, far: 2. ve 3. kademenin köşe kümeleme boyu (m). at: bu kademelerin başladığı uzaklıklar (m). shade: gölge haritasına girer mi. */
  mesh(name, material, { cell = 0.055, far = 0.14, at = [16, 34], shade = true } = {}) {
    const g = toFxGeometry(this.buf), pos = this.buf.p, col = this.buf.c, si = this.si;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(this.sw), 4, true));
    const size = Math.max(4, Math.ceil(Math.sqrt(this.bones * 4) / 4) * 4), m = new Float32Array(size * size * 4), tex = new THREE.DataTexture(m, size, size, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    const sk = new THREE.Skeleton([]); sk.boneMatrices = m; sk.boneTexture = tex; sk.update = () => {};
    const mesh = new THREE.SkinnedMesh(g, material); mesh.name = name; mesh.bind(sk, I); mesh.bindMode = 'detached'; mesh.frustumCulled = false; mesh.castShadow = shade; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); mesh.raycast = () => {}; mesh.boneData = m;

    // Dizin tamponu her değişimde yeniden dizilir: [görünenler, her biri kendi kademesinde | yakındakilerin kaba ağı (yalnız gölge)].
    // Görünmeyen canlının üçgeni hiç gönderilmez; uzak gölge haritası seyrek tazelendiğinden orada hareketli gölge yoktur.
    const q8 = v => (Math.min(1, Math.sqrt(Math.max(0, v))) * 7.9) | 0, tone = v => si[v * 4] * 512 + q8(col[v * 3]) * 64 + q8(col[v * 3 + 1]) * 8 + q8(col[v * 3 + 2]);
    const all = g.index.array.slice(), L = this.ranges.map(([a, b]) => { const near = all.subarray(a, b); return [null, near, clusterIndex(pos, near, cell, tone), clusterIndex(pos, near, far, tone)]; });
    const out = new all.constructor(all.length + (shade ? L.reduce((n, l) => n + l[2].length, 0) : 0)), attr = new THREE.BufferAttribute(out, 1).setUsage(THREE.DynamicDrawUsage), shown = new Uint8Array(L.length).fill(1);
    let dirty = true, moved = true, wait = 0, main = 0, dark = 0; g.setIndex(attr);
    mesh.shown = shown; mesh.tris = all.length / 3;
    /** Uzaklığın kademesi. was: şimdiki kademe (sınırda gidip gelmesin). */
    mesh.level = (d, was) => (d < at[0] * (was > 1 ? 0.92 : 1) ? 1 : d < at[1] * (was > 2 ? 0.92 : 1) ? 2 : 3);
    mesh.show = (id, level) => { if (shown[id] !== level) { shown[id] = level; dirty = true; } };
    /** Kemik verisi değişti: doku bu karede yeniden gönderilsin. */
    mesh.touch = () => { moved = true; };
    mesh.commit = (dt = 1) => {
      if (moved) { tex.needsUpdate = true; moved = false; } wait -= dt; if (!dirty || wait > 0) return; dirty = false; wait = REBUILD; let n = 0;
      for (let k = 0; k < L.length; k++) if (shown[k]) { const src = L[k][shown[k]]; out.set(src, n); n += src.length; } main = n;
      if (shade) for (let k = 0; k < L.length; k++) if (shown[k] === 1) { const src = L[k][2]; out.set(src, n); n += src.length; } dark = n - main;
      attr.clearUpdateRanges(); attr.addUpdateRange(0, n); attr.needsUpdate = true; g.setDrawRange(0, main); mesh.visible = main > 0;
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
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx; varying vec4 vFx; varying vec3 vJfW;')
      .replace('#include <color_vertex>', 'vFx = aFx; vColor = vec4(color.rgb * color.rgb, 1.0);').replace('#include <project_vertex>', '#include <project_vertex>\n  vJfW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      // Köşe başına en çok iki kemik vardır: üç.js'in dört kemiklik okuması (16 doku erişimi) yerine çoğu köşede 4, eklemde 8 erişim
      .replace('#include <skinbase_vertex>', 'mat4 jfBone = getBoneMatrix( skinIndex.x ); if ( skinWeight.y > 0. ) jfBone = jfBone * skinWeight.x + getBoneMatrix( skinIndex.y ) * skinWeight.y;')
      .replace('#include <skinnormal_vertex>', 'objectNormal = mat3( jfBone ) * objectNormal;').replace('#include <skinning_vertex>', 'transformed = ( jfBone * vec4( transformed, 1. ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vJfW; uniform float uNight;\n' + GLSL_HORIZON)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.14, vFx.x);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFx.z * (0.1 + 1.6 * uNight);');
  };
  m.customProgramCacheKey = () => 'canli2'; return m;
}

// ---- kemik matematiği: Float32Array içinde sütun öncelikli 4x4. Girdiler dizilerden okunur: işleve verilen her ondalık sayı çöp üretirdi.
/** Kök dönüşümünün girdisi: x, y, z, yaw, öne yatış, yana yatış, ölçek x, y, z. */
export const ROOT = new Float64Array([0, 0, 0, 0, 0, 0, 1, 1, 1]);
/** out[o..] = ROOT'taki dönüşüm (önce yaw, sonra öne, sonra yana). */
export function root(out, o) {
  const a = Math.cos(ROOT[4]), b = Math.sin(ROOT[4]), c = Math.cos(ROOT[3]), d = Math.sin(ROOT[3]), e = Math.cos(ROOT[5]), f = Math.sin(ROOT[5]), sx = ROOT[6], sy = ROOT[7], sz = ROOT[8];
  out[o] = (c * e + d * b * f) * sx; out[o + 1] = a * f * sx; out[o + 2] = (c * b * f - d * e) * sx; out[o + 3] = 0;
  out[o + 4] = (d * b * e - c * f) * sy; out[o + 5] = a * e * sy; out[o + 6] = (d * f + c * b * e) * sy; out[o + 7] = 0;
  out[o + 8] = d * a * sz; out[o + 9] = -b * sz; out[o + 10] = c * a * sz; out[o + 11] = 0;
  out[o + 12] = ROOT[0]; out[o + 13] = ROOT[1]; out[o + 14] = ROOT[2]; out[o + 15] = 1;
}
export function setRoot(out, o, x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) { ROOT[0] = x; ROOT[1] = y; ROOT[2] = z; ROOT[3] = yaw; ROOT[4] = pitch; ROOT[5] = roll; ROOT[6] = sx; ROOT[7] = sy; ROOT[8] = sz; root(out, o); }

/** Kemik ağacı. list[k] = [ebeveyn, eksen x, y, z]; 0. kemik köktür, ebeveyn her zaman önce gelir. */
export function skeleton(list) { return { n: list.length, up: Uint8Array.from(list, b => b[0]), pivot: Float32Array.from(list.flatMap(b => b.slice(1))) }; }
/** Kökten uca bütün kemikler. ang: kemik başına rx (öne/arkaya), ry (burulma), rz (yana); her kemik kendi ekseni çevresinde döner. */
export function solve(out, base, S, ang) {
  const { n, up, pivot } = S, first = base * 16;
  for (let k = 1; k < n; k++) {
    const j = k * 3, p = first + up[k] * 16, o = first + k * 16, px = pivot[j], py = pivot[j + 1], pz = pivot[j + 2];
    const a = Math.cos(ang[j]), b = Math.sin(ang[j]), c = Math.cos(ang[j + 1]), d = Math.sin(ang[j + 1]), e = Math.cos(ang[j + 2]), f = Math.sin(ang[j + 2]);
    const m00 = c * e + d * b * f, m01 = d * b * e - c * f, m02 = d * a, m10 = a * f, m11 = a * e, m12 = -b, m20 = c * b * f - d * e, m21 = d * f + c * b * e, m22 = c * a; // R = Ry * Rx * Rz
    const tx = px - (m00 * px + m01 * py + m02 * pz), ty = py - (m10 * px + m11 * py + m12 * pz), tz = pz - (m20 * px + m21 * py + m22 * pz);
    for (let r = 0; r < 3; r++) {
      const A = out[p + r], B = out[p + 4 + r], C = out[p + 8 + r];
      out[o + r] = A * m00 + B * m10 + C * m20; out[o + 4 + r] = A * m01 + B * m11 + C * m21; out[o + 8 + r] = A * m02 + B * m12 + C * m22; out[o + 12 + r] = A * tx + B * ty + C * tz + out[p + 12 + r];
    }
    out[o + 3] = out[o + 7] = out[o + 11] = 0; out[o + 15] = 1;
  }
}
/** o (kemik x 16) konumundan başlayan n kemiği görünmez yapar. */
export const hide = (out, o, n) => out.fill(0, o, o + n * 16);
