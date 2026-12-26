import * as THREE from 'three';
import { Sculpt, newBuf, appendBuf, toFxGeometry } from './kit-mesh.js';
import { clusterIndex } from '../core/cluster.js';
import { once } from '../core/release.js';
import { leanProp } from './lite-prop.js';
import { SHARED, GLSL_BEAM_IN, GLSL_HORIZON, phonePath } from './materials.js';
/**
 * Canlıların ortak iskeleti: yüzlerce kemik tek SkinnedMesh'te toplanır (kaç canlı olursa olsun 1 çizim çağrısı).
 * Kemikler THREE.Bone değildir; matrisler doğrudan dokuya yazılır. Dinlenme pozunda her kemiğin dönüşü birimdir.
 * Her canlının üç kademesi vardır: 1 ayrıntılı, 2 kaba, 3 uzaktan (birkaç yüz üçgen); 0 görünmez.
 * Hazır modellerin (life-pack.js) kademeleri kendi köşeleriyle gelir ve dokuludur; yontma ile çizilenlerinki aynı köşelerin kümelenmesidir.
 */
const I = new THREE.Matrix4();
/** Çizilecekler listesi en çok bu sıklıkta (sn) yeniden dizilir; görüş hacmi ve kademe sınırları payını buna göre bırakır. */
const REBUILD = 0.12;

export class Rig {
  constructor() { this.buf = newBuf(); this.si = []; this.sw = []; this.bones = 0; this.ranges = []; this.packs = []; this.open = 0; }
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
  /** Hazır model: üç kademe. Kişi ve hayvan life-pack.js'ten gelir, tint(kademe, yuva) -> doğrusal çarpan [r, g, b]; araç life-traffic.js'ten, rengi köşesinde. */
  ready(base, kad, tint) { this.packs.push({ base, kad, tint, id: this.ranges.length }); this.ranges.push(null); return this.ranges.length - 1; }

  /** cell, far: 2. ve 3. kademenin köşe kümeleme boyu (m). Dönen düz ağaç rigMesh'e verilir, pişmiş dünyaya da böyle girer (pismis.js). levels: canlı başına üç kademenin dizinleri. */
  cook({ cell = 0.055, far = 0.14 } = {}) {
    const g = this.geometry(), pos = g.attributes.position.array, col = this.buf.c, si = this.si, all = g.index.array;
    const q8 = v => (Math.min(1, Math.sqrt(Math.max(0, v))) * 7.9) | 0, tone = v => si[v * 4] * 512 + q8(col[v * 3]) * 64 + q8(col[v * 3 + 1]) * 8 + q8(col[v * 3 + 2]);
    const levels = this.ranges.map(R => { if (R.lods) return R.lods.map(([a, b]) => all.subarray(a, b)); const near = all.subarray(R[0], R[1]); return [near, clusterIndex(pos, near, cell, tone), clusterIndex(pos, near, far, tone)]; });
    this.buf = this.si = this.sw = this.packs = null; return { bones: this.bones, points: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, a.array])), levels };
  }
  mesh(name, material, look) { return rigMesh(this.cook(look), name, material, look); }
  /** Yontulan köşelerle hazır kişilerin köşelerini tek ağda toplar; hazırların dizin aralıkları ranges'a yazılır. */
  geometry() {
    const g = toFxGeometry(this.buf), A = g.attributes, n0 = A.position.count, i0 = g.index.count, nv = this.packs.reduce((n, q) => n + q.kad.reduce((m, l) => m + l.nv, 0), n0), ni = this.packs.reduce((n, q) => n + q.kad.reduce((m, l) => m + l.i.length, 0), i0);
    const grow = (a, k) => { const r = new a.constructor(nv * k); r.set(a); return r; }, P = grow(A.position.array, 3), N = grow(A.normal.array, 4), C = grow(A.color.array, 4), F = grow(A.aFx.array, 4), S = grow(new Uint16Array(this.si), 4), W = grow(new Uint8Array(this.sw), 4), U = new Uint16Array(nv * 2), I0 = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); I0.set(g.index.array);
    for (let v = 0; v < n0; v++) F[v * 4 + 1] = F[v * 4 + 3] = 0; let o = n0, at = i0;
    for (const { base, kad, tint, id } of this.packs) {
      this.ranges[id] = { lods: kad.map((l, q) => {
        if (l.c) { // araç: renk, parlaklık ve ışıma köşede yazılı, dokusuz
          P.set(l.p, o * 3); N.set(l.n, o * 4); C.set(l.c, o * 4); F.set(l.f, o * 4); for (let v = 0; v < l.nv; v++) { S[(o + v) * 4] = base + l.bone[v]; W[(o + v) * 4] = 255; }
          const a = at; for (let k = 0; k < l.i.length; k++) I0[at++] = l.i[k] + o; o += l.nv; return [a, at];
        }
        const T = [0, 1, 2, 3, 4].map(k => { const c = tint(q, k), x = Math.min(255, Math.ceil((Math.max(1, ...c) - 1) / 7 * 255)); return [...c.map(e => Math.sqrt(Math.min(1, e / (1 + x * 7 / 255)))), x]; }); P.set(l.p, o * 3);
        for (let v = 0; v < l.nv; v++) {
          const k = o + v, j = k * 4, s = l.s[v], c = T[s & 7], d = (s >> 3) / 31 * 255, w = Math.round(l.w[v] * 255 / 63); for (let e = 0; e < 3; e++) { N[j + e] = l.n[v * 3 + e]; C[j + e] = Math.min(255, c[e] * d); } C[j + 3] = 255;
          F[j] = l.gloss[v]; F[j + 1] = 255; F[j + 3] = c[3]; S[j] = base + (l.bone[v] & 15); S[j + 1] = base + (l.bone[v] >> 4); W[j] = 255 - w; W[j + 1] = w; U[k * 2] = l.u[v] * 8.0009; U[k * 2 + 1] = l.v[v] * 8.0009;
        }
        const a = at; for (let k = 0; k < l.i.length; k++) I0[at++] = l.i[k] + o; o += l.nv; return [a, at];
      }) };
    }
    const r = new THREE.BufferGeometry(), put = (k, a, size, norm = false) => r.setAttribute(k, new THREE.BufferAttribute(a, size, norm)); put('position', P, 3); put('normal', N, 4, true); put('color', C, 4, true); put('aFx', F, 4, true); put('uv', U, 2, true); put('skinIndex', S, 4); put('skinWeight', W, 4, true); r.setIndex(new THREE.BufferAttribute(I0, 1)); return r;
  }
}

/** Köşe verisinin biçimi: ad → [köşe başına sayı, birim mi]. */
const FORM = { position: [3, false], normal: [4, true], color: [4, true], aFx: [4, true], uv: [2, true], skinIndex: [4, false], skinWeight: [4, true] };
/** Rig.cook'un ağacından ağ. at: 2. ve 3. kademenin başladığı uzaklıklar (m). shade: gölge haritasına girer mi. */
export function rigMesh({ bones, points, levels }, name, material, { at = [16, 34], shade = true } = {}) {
  const g = new THREE.BufferGeometry(); for (const k in FORM) g.setAttribute(k, new THREE.BufferAttribute(points[k], ...FORM[k]));
  const size = Math.max(4, Math.ceil(Math.sqrt(bones * 4) / 4) * 4), m = new Float32Array(size * size * 4), tex = new THREE.DataTexture(m, size, size, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const sk = new THREE.Skeleton([]); sk.boneMatrices = m; sk.boneTexture = tex; sk.update = () => {};
  const mesh = new THREE.SkinnedMesh(g, material); mesh.name = name; mesh.bind(sk, I); mesh.bindMode = 'detached'; mesh.frustumCulled = false; mesh.castShadow = shade; mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); mesh.raycast = () => {}; mesh.boneData = m;

  // Dizin tamponu her değişimde yeniden dizilir: [görünenler, her biri kendi kademesinde | yakındakilerin kaba ağı (yalnız gölge)].
  // Görünmeyen canlının üçgeni hiç gönderilmez; uzak gölge haritası seyrek tazelendiğinden orada hareketli gölge yoktur.
  const L = levels.map(l => [null, ...l]), out = new (points.position.length / 3 > 65535 ? Uint32Array : Uint16Array)(L.reduce((n, l) => n + l[1].length + (shade ? l[2].length : 0), 0)), attr = new THREE.BufferAttribute(out, 1).setUsage(THREE.DynamicDrawUsage), shown = new Uint8Array(L.length).fill(1);
  let dirty = true, moved = true, wait = 0, main = 0, dark = 0; g.setIndex(attr);
  mesh.shown = shown; mesh.tris = L.reduce((n, l) => n + l[1].length, 0) / 3;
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
  mesh.onBeforeShadow = (r, o, cam, sc) => g.setDrawRange(main, sc.userData.uzak ? 0 : dark); mesh.onAfterShadow = () => g.setDrawRange(0, main); mesh.commit(); g.boundingSphere = mesh.boundingSphere; once(g); return mesh;
}

/** Gece ışığı köşede hesaplanır. Sokak lambası: haritanın eğimi lambanın yönünü, düşüş eğrisi uzaklığını verir (environment.js lampMap ve lampAt ile aynı). Lambanın gücü (lampPool) ve bisiklet farı: lite-glsl.js. */
const LAMP_VERTEX = `  if (uNight > .01) {
    if (uBeam.w > 0.) vLamp += bikeBeam(vJfW, uBeam, uBeamD) * (.25 + .75 * max(dot(normalize(objectNormal), normalize(uBeam.xyz - vJfW)), 0.));
    vec2 lq = (vJfW.xz - uHeightBox.xy) * uHeightBox.zw, le = 1.7 * uHeightBox.zw; vec4 l0 = textureLod(uLamps, lq, 0.);
    if (l0.r > .004) {
      float lh = l0.g * 200. - vJfW.y, lf = 12.5 * (.5 + sin(asin(clamp(1. - 2.17 * l0.r, -1., 1.)) / 3.));
      vec2 lg = vec2(textureLod(uLamps, lq + vec2(le.x, 0.), 0.).r - textureLod(uLamps, lq - vec2(le.x, 0.), 0.).r, textureLod(uLamps, lq + vec2(0., le.y), 0.).r - textureLod(uLamps, lq - vec2(0., le.y), 0.).r);
      vec3 ld = normalize(vec3(lg / max(length(lg), 1e-4) * lf, lh).xzy);
      vLamp += lampPool(l0.r, lh, uNight) * (.2 + .8 * max(dot(normalize(objectNormal), ld) * .72 + .28, 0.));
    }
  }`;

/** Köşe rengi (karekök kodlu) + aFx (parlaklık, doku payı, gece ışıması, renk çarpanı 1..8). map: kasabalıların dokusu; dokusuzlar da aynı gölgelendiriciyi kullanır. Sis, dünya malzemeleriyle aynı ufuk rengidir. İki yüz de çizilir: kol ağzından, etek ve önlük altından bakınca kumaşın koyu içi görünür. */
export function lifeMaterial(map = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map, side: THREE.DoubleSide, shadowSide: THREE.BackSide }); m.name = 'canli'; if (map && phonePath()) map.colorSpace = THREE.NoColorSpace; m.defines = { ...m.defines, JF_WORLD: '' };
  m.onBeforeCompile = s => {
    for (const k of ['uHorizon', 'uGlow', 'uGlowK', 'uSunFlat', 'uNight', 'uLamps', 'uHeightBox', 'uBeam', 'uBeamD']) s.uniforms[k] = SHARED[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aFx; varying vec4 vFx; varying vec3 vJfW, vLamp; uniform highp sampler2D uLamps; uniform highp vec4 uHeightBox; uniform float uNight; ${GLSL_BEAM_IN}`)
      .replace('#include <color_vertex>', 'vFx = aFx; vColor = vec4(color.rgb * color.rgb * (1.0 + 7.0 * aFx.w), 1.0);').replace('#include <project_vertex>', `#include <project_vertex>
  vJfW = (modelMatrix * vec4(transformed, 1.0)).xyz; vLamp = vec3(0.);
${LAMP_VERTEX}`)
      // Köşe başına en çok iki kemik vardır: üç.js'in dört kemiklik okuması (16 doku erişimi) yerine çoğu köşede 4, eklemde 8 erişim
      .replace('#include <skinbase_vertex>', 'mat4 jfBone = getBoneMatrix( skinIndex.x ); if ( skinWeight.y > 0. ) jfBone = jfBone * skinWeight.x + getBoneMatrix( skinIndex.y ) * skinWeight.y;')
      .replace('#include <skinnormal_vertex>', 'objectNormal = mat3( jfBone ) * objectNormal;').replace('#include <skinning_vertex>', 'transformed = ( jfBone * vec4( transformed, 1. ) ).xyz;');
    if (phonePath()) return leanProp(s, { map: !!map, tint: map ? 'vFx.y' : '', gloss: 'mix( .05, .86, vFx.x )', glow: 'vColor.rgb * vFx.z * ( .1 + 1.6 * uNight )', lamp: 'vLamp', back: true });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vJfW, vLamp; uniform float uNight;\n' + GLSL_HORIZON)
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n  diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb, vFx.y);\n#endif\n  bool jfIn = !gl_FrontFacing && dot(vNormal, vViewPosition) < 0.; if (jfIn) diffuseColor.rgb *= .5;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  if (!gl_FrontFacing && !jfIn) normal = - normal;') // bükülen eklemde ters dönen incecik üçgen dış yüz sayılır
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.14, vFx.x);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFx.z * (0.1 + 1.6 * uNight) + diffuseColor.rgb * vLamp;');
  };
  m.customProgramCacheKey = () => 'canli6'; return m;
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
