import * as THREE from 'three';
import * as MAT from './materials.js';
import { leanProp } from './lite-prop.js';
import { SWARM_PARS, swarmRead } from './swarm.js';
export { Sculpt, compose, newBuf, appendBuf } from './kit-sculpt.js';
/** Yontulmuş biçimlerin (kit-sculpt.js) geometriye çevrilmesi ve kitin malzemeleri. */
/** Sculpt tamponunu batch.geo'nun beklediği geometriye çevirir (doğrusal köşe rengi, metre uv). */
export function toBatchGeometry(B) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setIndex(B.i); return g;
}
/** fx malzemesi için sıkıştırılmış geometri (köşe başına 24 bayt). Renk karekök olarak saklanır. */
export function toFxGeometry(B, uv = false) {
  const n = B.p.length / 3, N = new Int8Array(n * 4), C = new Uint8Array(n * 4), F = new Uint8Array(n * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { N[i * 4 + j] = Math.round(B.n[i * 3 + j] * 127); C[i * 4 + j] = b(Math.sqrt(B.c[i * 3 + j])); } C[i * 4 + 3] = 255; for (let j = 0; j < 4; j++) F[i * 4 + j] = b(B.f[i * 4 + j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aFx', new THREE.BufferAttribute(F, 4, true));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(B.i) : new Uint16Array(B.i), 1)); return g;
}
/** Rüzgâr: aFx.w metre cinsinden genliktir; gölge geçişi de aynı kodu kullanır. at: köşenin evresini belirleyen konum. */
const sway = (fx, at, out) => `if (${fx} > 0.0) {
    vec3 kitP = ${at}; float kitW = sin(uKitTime * 2.6 + kitP.x * 3.1 + kitP.y * 1.3 + kitP.z * 2.3) + 0.45 * sin(uKitTime * 4.3 + kitP.x * 5.2 - kitP.y * 2.1);
    ${out}.z += kitW * ${fx} * 0.7; ${out}.x += kitW * ${fx} * 0.18;
  }`;
const SWAY = `#include <begin_vertex>
  ${sway('aFx.w', 'position', 'transformed')}`;
/** Sürü ağında (swarm.js) köşe veri dokusundan okunur; öteki malzeme kodu aynıdır. */
const swarmVertex = (code, leaf, shade) => code.replace('#include <common>', '#include <common>\n' + SWARM_PARS)
  .replace('#include <uv_vertex>', swarmRead(leaf, !shade) + (leaf ? '\n  vMapUv = (mapTransform * vec3(swUv, 1.0)).xy;' : ''))
  .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = swNrm;')
  .replace('#include <begin_vertex>', `${sway('swFx.w', 'swPos + swAt', 'swPos')}\n  vec3 transformed = swTurn(swQ, swPos) + swAt;`);
/**
 * Kitin malzemesi: köşe rengi + aFx (parlaklık, boyanabilirlik, gece ışıması, rüzgâr). leafMap verilirse yaprak kartı sürümü olur.
 * swarm: durağan ağ yerine sürü ağı (swarm.js) çizer; { uSwarm, uReach } uniformlarıdır.
 * Sis, dünya malzemeleriyle aynı ufuk rengine karışır (materials.js GLSL_HORIZON + SHARED).
 */
export function createFxMaterial(uniforms, leafMap = null, swarm = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), sh = MAT.SHARED, world = !!(MAT.GLSL_HORIZON && sh); m.name = leafMap ? 'kitYaprak' : 'kitFx';
  if (leafMap) { m.map = leafMap; m.alphaTest = 0.42; m.alphaToCoverage = !!sh?.msaa; m.side = THREE.DoubleSide; } if (world) m.defines = { ...m.defines, JF_WORLD: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, swarm, world ? { uHorizon: sh.uHorizon, uGlow: sh.uGlow, uGlowK: sh.uGlowK, uSunFlat: sh.uSunFlat, uLamps: sh.uLamps, uHeightBox: sh.uHeightBox, uNight: sh.uNight, uBeam: sh.uBeam, uBeamD: sh.uBeamD } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${swarm ? '' : 'attribute vec4 aFx; '}varying vec4 vFx; varying vec3 vJfW; uniform float uKitTime;`)
      .replace('#include <color_vertex>', swarm ? 'vFx = swFx; vColor = vec4(mix(swRgb, swRgb * swTint, swFx.y), 1.0);' : 'vFx = aFx; vColor = vec4(color.rgb * color.rgb, 1.0);')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vJfW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.vertexShader = swarm ? swarmVertex(s.vertexShader, !!leafMap, false) : s.vertexShader.replace('#include <begin_vertex>', SWAY);
    if (world && MAT.phonePath()) return leanProp(s, leafMap ? { map: true, alpha: '.42', grain: 600, soft: sh.msaa, leaf: true, lift: true } : { gloss: 'vFx.x * .83 + .05', pars: 'uniform float uKitGlow;', glow: 'mix( vColor.rgb, vec3( 1.7, .74, .22 ) * dot( vColor.rgb, vec3( .3, .6, .1 ) ), .88 * step( .02, abs( vFx.z - .85 ) ) ) * vFx.z * uKitGlow' });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vJfW; uniform float uKitGlow;\n' + (world ? MAT.GLSL_HORIZON + MAT.GLSL_BEAM_IN + 'uniform sampler2D uLamps; uniform vec4 uHeightBox; uniform float uNight;\n' : ''))
      .replace('#include <roughnessmap_fragment>', leafMap ? 'float roughnessFactor = 0.8;' : 'float roughnessFactor = mix(0.95, 0.12, vFx.x);')
      .replace('#include <emissivemap_fragment>', `{ float kl = dot(vColor.rgb, vec3(0.3, 0.6, 0.1)); totalEmissiveRadiance += mix(vColor.rgb, vec3(1.7, 0.74, 0.22) * kl, 0.88 * step(0.02, abs(vFx.z - 0.85))) * vFx.z * uKitGlow; } // içeriden vuran ampul sarısı; payı .85 olan (kâğıt fener) kendi rengiyle yanar` + (world ? `
      if (uNight > 0.01) { // sokak lambasının sıcak havuzu eşyaya ve yaprağa da düşer (bkz. materials.js)
        vec4 kq = texture2D(uLamps, (vJfW.xz - uHeightBox.xy) * uHeightBox.zw); float kh = kq.g * 200.0 - vJfW.y;
        totalEmissiveRadiance += diffuseColor.rgb * lampPool(kq.r, kh, uNight) * 0.75;
        if (uBeam.w > 0.0) totalEmissiveRadiance += diffuseColor.rgb * bikeBeam(vJfW, uBeam, uBeamD) * (0.3 + 0.7 * max(dot(normal, normalize((viewMatrix * vec4(uBeam.xyz - vJfW, 0.0)).xyz)), 0.0));
      }` : ''));
    if (leafMap) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 kpx = vMapUv * vec2(textureSize(map, 0)), kdx = dFdx(kpx), kdy = dFdy(kpx); diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + max(0.0, 0.5 * log2(max(dot(kdx, kdx), dot(kdy, kdy)))) * 0.28)); }`);
  };
  m.customProgramCacheKey = () => 'kitFx4' + (leafMap ? 'L' : '') + (swarm ? 'S' : '') + (world ? 'W' : ''); return m;
}
/** Sürünün gölge geçişi: salınan bez ve yaprak kendi gölgesinden ayrılmasın. */
export function createFxDepth(uniforms, leafMap, swarm) {
  const m = new THREE.MeshDepthMaterial(leafMap ? { map: leafMap, alphaTest: 0.42 } : {});
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms, swarm); s.vertexShader = swarmVertex(s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uKitTime;'), !!leafMap, true); };
  m.customProgramCacheKey = () => 'kitDepth3' + (leafMap ? 'L' : ''); return m;
}
/** Gece katsayısı 0..1 (environment.js yazar). */
export const nightK = () => MAT.SHARED?.uNight?.value ?? 0;
/** Tekil ağlar (tabelalar) için dünya sisiyle uyumlu malzeme. */
export const worldWrap = (m, o) => (MAT.worldMaterial ? MAT.worldMaterial(m, o) : m);
