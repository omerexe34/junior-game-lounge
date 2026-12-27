/**
 * Bisiklet ve ekipman malzemesi. Bütün parçalar tek çizimde: köşedeki malzeme numarası küçük bir paletten renk, pürüz, metal, vernik ve deseni okur;
 * kemik matrisleri düz uniform dizisidir. Palet satırları: 0 renk+pürüz, 1 metal, vernik, tür, parıltı, 2 ikinci renk, 3 yazı rengi.
 * tür: 0 düz, 1 yandan izdüşümlü boya deseni (sağ yarı atlasın sağından okunur), 2 karbon örgü, 3 doğrudan uv'li yazı (yanak, jant), 4 lastik sırtı (uv'si olan yüzde diş kabartması: wheel.js treadMap),
 *   5 çembere teğet fırçalanmış çelik (fren diski), 3.25 ısıyla renklenmiş metal (GLSL_YAG; yazısı 3 gibi).
 */
import { Color, DataTexture, FloatType, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NearestFilter, RGBADepthPacking, RGBAFormat, Vector4 } from 'three';
import { SCALE } from './builder.js';
import { STRIP } from './livery.js';
import { SLICES, WEAR } from './wheel.js';
import { CLEAN, GLSL_MUD_F, GLSL_MUD_V, mudMap } from './mud-map.js';
import { COAT_LIGHT, HERO, LAMP, LAMP_PARS, LAMP_LIGHT } from './lamp-light.js';

/** Kemik numaraları: 0..n-1 katı parçalar; sonrakiler köşede hesaplanan esnek parçalardır. */
export const FLEX = { wrap: 200, slide: 201, chain: 202, rear: 203 };
const OCT = 'vec3 octN(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }';
/** Ayna gibi krom (metal 1, pürüz .14 altı): boruyu krom gösteren, ufkun hemen altındaki koyu çizgidir; gökyüzü haritaları o çizgiyi taşıyamayacak kadar yumuşaktır. Çizgi ince, üstü ve altı aydınlıktır: geniş olursa yana bakan düz yüzey boyasız alüminyum gibi grileşir. y: yansıyan ışının yukarı payı, w: bir pikseldeki değişimine göre yayılma, 0-.5 (uzaktaki ince boruda çizgi pikselden dardır, yayılmazsa kıpırdar). */
export const GLSL_KROM = 'float krom(float y, float w) { float a = smoothstep(-.05 - w, -.015 + w, y); return (1. - .88 / (1. + 2.5 * w) * (1. - a) * (1. - smoothstep(.07, .30 + w, -y))) * (1. + .55 * smoothstep(.2, .7, -y) + .4 * a * (1. - smoothstep(.05, .5, y))); }';
/** Cilalı boru (sert kaplamalı iç boru, sim üstünde saydam boya: metal .5-.95, pürüz .15-.23): stüdyodaki uzun ışığın silindire boydan boya vuran çizgisi. x: normalin bakışa göre sağa yatması. -> solda geniş, sağ kenarda ince çizgi, siyah boruda ikisi de geniş, yumuşak ve sönük (c: taban rengi); y: aradaki ve iki kenardaki koyuluk (kaplama kenarda kendi rengine doyar, boru yuvarlak okunur). */
export const GLSL_CILA = 'vec2 cila(float x, vec3 c) { float a = (x + .40) / .10, b = (x - .74) / .07, d = (x + .34) / .17, e = (x + .26) / .46, k = smoothstep(.04, .15, max(c.r, max(c.g, c.b))); return vec2(mix(.60 * exp2(-d * d * 1.3) + .20 * exp2(-e * e * 1.3), 1.4 * exp2(-a * a * a * a * 1.4), k) + mix(.26, .45, k) * exp2(-b * b * mix(.8, 2., k)), max(smoothstep(-.24, .12, x) * (1. - smoothstep(.45, .72, x)), 1.45 * smoothstep(.62, .96, abs(x)))); } vec3 cilaRengi(vec3 c) { return mix(vec3(1.), c / max(max(c.r, max(c.g, c.b)), .02), .55); }';
/** Yağ lekesi gibi renklenmiş metal: ince oksit katının rengi yüzey boyunca ve bakış açısıyla altından mora, laciverte, camgöbeğine kayar. p: dinlenmedeki yer (m), nv: yüzeyin göze dönüklüğü. */
export const GLSL_YAG = 'vec3 yag(vec3 p, float nv) { float u = abs(fract(dot(p, vec3(3.1, 1.15, 1.45)) + .45 * nv) * 2. - 1.) * 4.; vec3 c = mix(vec3(.80, .43, .07), vec3(.66, .09, .42), clamp(u, 0., 1.)); c = mix(c, vec3(.17, .10, .72), clamp(u - 1., 0., 1.)); c = mix(c, vec3(.02, .42, .70), clamp(u - 2., 0., 1.)); return mix(c, vec3(.12, .62, .36), clamp(u - 3., 0., 1.)); }';
const BONE_OF = 'mat3x4 boneOf(int i) { int b = i * 3; return mat3x4(uBone[b], uBone[b + 1], uBone[b + 2]); }';
/** Kabloları, çatalı ve zinciri köşede büken parça; telefonun malzemesi de (lite-model.js) bunu kullanır. */
export const GLSL_FLEX = `${BONE_OF}
uniform highp vec4 uChain[10], uChainI; uniform vec4 uAxisP, uAxisD, uBend[3]; // zincir yolu; direksiyon ekseni (nokta, yön), w: gidonun yüksekliği, kablo burulması; kırılma: ön ve arka teker [dingil y, z, yamulma, lastik], [iki jantın yarıçapı, gidonun eğilmesi, furş koptu]
vec2 onChain(float s) { // yol üstünde (y, z)
  for (int k = 0; k < 5; k++) { vec4 c = uChain[k * 2], d = uChain[k * 2 + 1]; if (s <= d.z) { float a = d.x - c.w * s / c.z; return c.xy + c.w * c.z * vec2(cos(a), -sin(a)); } s -= d.z; if (s <= d.w) return c.xy + c.w * c.z * vec2(cos(d.y), -sin(d.y)) + s * vec2(sin(d.y), cos(d.y)); s -= d.w; }
  return uChain[0].xy + vec2(uChain[0].w * uChain[0].z, 0.);
}
vec3 spin(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
void bentWheel(inout vec4 p, inout vec3 n, vec4 k, float R) { // jant cips gibi (iki yanı sola, altı üstü sağa; kıvrılan yer eksene yaklaşır), lastiğin bir yanı janttan sıyrılıp dışarı sarkmış; k.zw: jantta kaç metre
  vec2 q = p.yz - k.xy; float r = length(q), c = (q.x * q.x - q.y * q.y) / (R * R), d = r - R, t = (d > .0065 || d > -.0055 && d < .0012 && abs(p.x) < .0107 ? 1. : 0.) * smoothstep(-.35, .75, q.y / max(r, .01)); /* lastiğin kendisi ve topuğu; jantın dudağı (0,011) yerinde kalır */ p.x += k.z * c; n.yz -= n.x * 2. * k.z / (R * R) * vec2(q.x, -q.y);
  p.yz -= q * min(.45, .67 * k.z * k.z * c * c / (r * r + .001)); p.x += k.w * t; p.z += abs(k.w) * 1.4 * t;
}
void bentBar(inout vec4 p, inout vec3 n, float s) { // gidonun bir kolu aşağı ve geri katlanmış: elcik, kol ve hortumun ucu onunla gider
  float h = dot(p.xyz - uAxisP.xyz, uAxisD.xyz) - uAxisP.w, u = max(sign(uBend[2].z) * p.x - .06, 0.), a = abs(uBend[2].z) * s * smoothstep(-.07, -.01, h); vec2 d = vec2(-.72, -.69); p.yz += d * a * u * u; n.x -= sign(uBend[2].z) * 2. * a * u * dot(n.yz, d);
}
void flexible(inout vec4 p, inout vec3 n, inout mat3x4 bm) {
  if (aMix.z < 199.5) { if (aMix.z > 2.5 && aMix.z < 3.5) bentWheel(p, n, uBend[0], uBend[2].x); else if (aMix.z > 3.5 && aMix.z < 4.5) bentWheel(p, n, uBend[1], uBend[2].y); else if (uBend[2].z != 0. && (aMix.z > .5 && aMix.z < 1.5 || aMix.z > 13.5 && aMix.z < 15.5)) bentBar(p, n, 1.); return; } float w = aMix.w / 255.;
  if (uBend[2].z != 0. && aMix.z < 201.5) bentBar(p, n, aMix.z < 200.5 ? w : 1.);
  if (aMix.z < 200.5 && uBend[2].w > .5) { mat3x4 A = boneOf(0), B = boneOf(1); bm = mat3x4(mix(A[0], B[0], w), mix(A[1], B[1], w), mix(A[2], B[2], w)); } // furş koptu: gidon kablolara asılı
  else if (aMix.z < 200.5) { bm = boneOf(0); float a = uAxisD.w * w; vec3 q = p.xyz - uAxisP.xyz; float h = dot(q, uAxisD.xyz); vec3 r = q - uAxisD.xyz * h; r *= 1. - 1.5 * w * (1. - w) * smoothstep(.7, 3.1, abs(a)); p.xyz = uAxisP.xyz + uAxisD.xyz * h + spin(r, uAxisD.xyz, a); n = spin(n, uAxisD.xyz, a); }
  else if (aMix.z < 201.5 || aMix.z > 202.5) { int k = aMix.z > 202.5 ? 5 : 1; mat3x4 A = boneOf(k), B = boneOf(k + 1); // çatalda boğaz → bacak, arkada salınım kolu → üst destek
    bm = mat3x4(mix(A[0], B[0], w), mix(A[1], B[1], w), mix(A[2], B[2], w)); }
  else { bm = boneOf(0); float i = floor(aUv.x * 256.), s = i * uChainI.y + uChainI.z; vec2 a = onChain(mod(s, uChainI.x)), b = onChain(mod(s + uChainI.y, uChainI.x)), t = b - a; float l = max(length(t), 1e-5); t /= l; vec2 u = vec2(t.y, -t.x); p.yz = (a + b) * .5 + u * p.y + t * p.z; p.x += uChainI.w; n.yz = u * n.y + t * n.z; }
}`;
/**
 * Fırçalanmış disk: çizikler çembere teğettir, minik yüzler yalnız yarıçap boyunca yatar. Işığı göze yollayan yatış (yarı yönün X, R düzlemindeki izi) bulunur: parıltı yarıçap boyunca uzayan
 * bir papyon olur, teker dönerken yerinde durur. n: paketteki normal, yarıçap yönü onun yz payındadır (tools/models/parts/disk.py); düz bırakılan kol ve kenar olduğu gibi kalır.
 */
export const GLSL_BRUSH = `vec3 brushed(vec3 n, mat3 m, vec3 h) {
  float r = length(n.yz); vec3 X = vec3(sign(n.x), 0., 0.) * m; if (r < .1 || abs(n.x) < .5) return normalize(n * m); vec3 R = vec3(0., n.yz / r) * m; return normalize(X + R * clamp(dot(h, R) / max(dot(h, X), .25), -.42, .42));
}`;
/** Aynı çeliğin çember çember taşlama izi, nokta gölgelendiricisinde. q: dingilden uzaklık (m), w: bir pikselin eni (mm); iz bir pikselden inceldikçe silinir, uzakta kaynamaz. */
export const GLSL_TURNED = `float turned(highp vec2 q, float w) { highp float r = length(q) * 1000.; return 1. + .13 * (sin(r * 2.7) + .6 * sin(r * 1.13 + 2.)) * clamp(1.5 - w, 0., 1.) + .16 * sin(r * 8.3 + sin(r * .9) * 2.) * clamp(1.4 - 3. * w, 0., 1.); }`;
const VERT_PARS = (bones, flex) => `
attribute vec4 aMix; attribute vec2 aUv; uniform vec4 uBone[${bones * 3}];
${OCT}
${GLSL_BRUSH}
${flex ? GLSL_FLEX : BONE_OF}`;
const FETCH = flex => `vec4 rest = vec4(position.xyz * ${SCALE.toFixed(4)}, 1.); vec3 restN = octN(normal.xy); mat3x4 bm = boneOf(${flex ? 'aMix.z > 199.5 ? 0 : int(aMix.z + .5)' : 'int(aMix.z + .5)'});${flex ? ' flexible(rest, restN, bm);' : ''}`;
const NORMAL = flex => `${FETCH(flex)} vec3 objectNormal = vec3(dot(bm[0].xyz, restN), dot(bm[1].xyz, restN), dot(bm[2].xyz, restN));
if (texelFetch(uPal, ivec2(int(aMix.x + .5), 1), 0).z > 4.5) { mat3 w = mat3(modelMatrix); vec3 v = normalize(cameraPosition - (modelMatrix * vec4(rest * bm, 1.)).xyz); objectNormal = brushed(restN, mat3(bm[0].xyz, bm[1].xyz, bm[2].xyz), normalize(v + vec3(.35, .85, .4)) * w); }`;
const BEGIN = 'vec3 transformed = rest * bm;';

export class Palette {
  constructor(n) { this.n = n; this.data = new Float32Array(n * 16); this.texture = new DataTexture(this.data, n, 4, RGBAFormat, FloatType); this.texture.minFilter = this.texture.magFilter = NearestFilter; this.texture.needsUpdate = true; this._c = new Color(); }
  /** i: malzeme no. color/second/text: css renk; rough, metal, coat 0..1; kind: tür, freq: desen sıklığı (sürücü malzemesi). */
  set(i, { color = '#888', rough = 0.5, metal = 0, coat = 0, kind = 0, glow = 0, second = color, text = second, freq = 0 }) {
    const d = this.data, at = (r, c, w) => { const k = (r * this.n + i) * 4; this._c.set(c); d[k] = this._c.r; d[k + 1] = this._c.g; d[k + 2] = this._c.b; d[k + 3] = w; };
    at(0, color, rough); at(2, second, freq); at(3, text, 0); const k = (this.n + i) * 4; d[k] = metal; d[k + 1] = coat; d[k + 2] = kind; d[k + 3] = glow; this.texture.needsUpdate = true;
  }
}

/**
 * bones: kemik sayısı. livery: çıkartma atlası (yoksa düz boya). coat: vernik katmanı (yalnız orta/yüksek).
 * uniforms.uBone.value doğrudan bones*12 uzunlukta Float32Array'dir (satır düzeninde 3x4).
 */
export function modelMaterial({ bones, palette, livery = null, tread = null, coat = true, flex = null, soil = { value: CLEAN } }) {
  const U = { uBone: { value: new Float32Array(bones * 12) }, uPal: { value: palette.texture }, uLiv: { value: livery }, uTread: { value: tread }, uSpin: { value: 0 }, uSoil: soil, uMud: { value: mudMap() }, uLampHere: LAMP, uHero: HERO, ...flex }, m = coat ? new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.07 }) : new MeshStandardMaterial();
  m.roughness = 1; m.metalness = 1; if (livery) m.defines = { ...m.defines, LIVERY: '' }; if (tread) m.defines = { ...m.defines, TREAD: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS(bones, !!flex)}\nflat varying float vMat; varying float vAo; varying vec3 vLiv; varying vec3 vRest; varying vec2 vSpot; varying float vMud; uniform vec3 uSoil; uniform sampler2D uPal;${GLSL_MUD_V}`)
      .replace('#include <beginnormal_vertex>', NORMAL(!!flex)).replace('#include <begin_vertex>', `${BEGIN} vMat = aMix.x; vAo = aMix.y / 255.; vLiv = vec3(aUv, restN.x); vRest = rest.xyz; vSpot = mudSpot(rest.xyz, 2.4); { float k = texelFetch(uPal, ivec2(int(aMix.x + .5), 1), 0).z; vMud = mudBike(rest.xyz, restN, k > 3.5 && k < 4.5, aMix.z > 2.5 && aMix.z < 4.5, uSoil); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
flat varying float vMat; varying float vAo; varying vec3 vLiv; varying vec3 vRest; varying vec2 vSpot; varying float vMud; uniform vec3 uSoil; uniform sampler2D uMud; ${GLSL_MUD_F} uniform sampler2D uPal; uniform sampler2D uLiv; uniform sampler2D uTread; uniform float uSpin; ${LAMP_PARS} float mCoat; vec2 mTilt = vec2(0.);
${GLSL_KROM} ${GLSL_CILA} ${GLSL_TURNED} ${GLSL_YAG} float mCila = 0.;`)
      .replace('#include <map_fragment>', `
int mi = int(vMat + .5); vec4 p0 = texelFetch(uPal, ivec2(mi, 0), 0), p1 = texelFetch(uPal, ivec2(mi, 1), 0); vec3 base = p0.rgb; mCoat = p1.y; float mRough = p0.a, mMetal = p1.x;
if (p1.z > .5) {
  vec3 c2 = texelFetch(uPal, ivec2(mi, 2), 0).rgb, c3 = texelFetch(uPal, ivec2(mi, 3), 0).rgb;
  vec2 dx = dFdx(vLiv.xy), dy = dFdy(vLiv.xy); if (p1.z == 3.25) base = yag(vRest, abs(dot(normalize(vNormal), normalize(vViewPosition))));
  if (p1.z > 4.5) { if (abs(vLiv.z) > .5 && abs(vLiv.z) < .96) base *= mix(1., turned(vRest.zy, fwidth(length(vRest.zy)) * 1000.), mMetal * mMetal); } else
#ifdef TREAD
  if (p1.z > 3.5) { if (vLiv.y > .001) { const vec2 S = vec2(%SLICES%., 1.); vec4 t = textureGrad(uTread, vLiv.xy * S, dx * S, dy * S); float h = mix(t.b, t.a, uSpin); base *= ${WEAR.join(' + ')} * h; mTilt = (t.rg * 2. - 1.) * vec2(1. - uSpin, 1.); } } else
#endif
#ifdef LIVERY
  if (p1.z < 1.5) { // yandan izdüşümlü boya: B yumuşak geçiş, R keskin renk, G yazı (yüzey yana bakmıyorsa solar), A fırça gölgesi (1: gölgesiz)
    bool leg = vLiv.y < ${STRIP}; vec4 L = textureGrad(uLiv, vLiv.xy + vec2(vLiv.z < 0. && !leg ? .5 : 0., 0.), dx, dy); vec2 w = clamp(fwidth(L.rg) * .75, .02, .5), k = smoothstep(.5 - w, .5 + w, L.rg);
    base = mix(base, c2, L.b); base = mix(base, c2, k.x); base = mix(base, c3, k.y * (leg ? 1. : smoothstep(.10, .28, abs(vLiv.z)))); base *= L.a; mCoat *= .25 + .75 * L.a;
  } else if (p1.z > 2.5 && vLiv.y > .001) { vec2 g = textureGrad(uLiv, vLiv.xy, dx, dy).rg, w = clamp(fwidth(g) * .75, .02, .5), k = smoothstep(.5 - w, .5 + w, g); base = mix(mix(base, c2, k.x), c3, k.y); }
#endif
  if (p1.z > 1.5 && p1.z < 2.5) { vec2 w = (abs(vLiv.z) > .5 ? vRest.zy : vRest.zx) * 520.; vec2 g = floor(w); float t = mod(g.x + g.y, 4.) < 2. ? 1. : 0.; float f = clamp(1.2 - fwidth(w.x) * 1.4, 0., 1.); base *= mix(1., .62 + .76 * t, f); mRough += (t - .5) * .12 * f; }
}
float mMud = 0.; if (uSoil.x + uSoil.y + uSoil.z > 0.) mMud = muddy(base, texture2D(uMud, vSpot), vMud); mMetal *= 1. - mMud; mCoat *= 1. - mMud; mRough = mix(mRough, .92, mMud);
diffuseColor.rgb = base;`.replace('%SLICES%', SLICES))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mMetal;')
      .replace('#include <normal_fragment_maps>', `if (mMetal > .95 && mRough < .14) { vec3 v = normalize(vViewPosition); float y = dot(reflect(-v, normal), viewMatrix[1].xyz); float w = fwidth(y); diffuseColor.rgb *= krom(y, min(w * w * 1.6, .5)); }
if (mMetal > .5 && mMetal < .95 && mRough > .15 && mRough < .23) { vec3 v = normalize(vViewPosition); vec2 k = cila(dot(normal, normalize(cross(viewMatrix[1].xyz, v))), base); mCila = k.x; diffuseColor.rgb *= 1. - .45 * k.y; }
#ifdef TREAD
if (mTilt.x != 0. || mTilt.y != 0.) { // lastik dişi: eğim, yüzeyin ekran türevlerinden bulunan çevre ve en yönlerine uygulanır
  vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), a = cross(e1, normal), b = cross(normal, e0); vec2 u0 = dFdx(vLiv.xy), u1 = dFdy(vLiv.xy); vec3 T = a * u0.x + b * u1.x, B = a * u0.y + b * u1.y; float s = sign(dot(e0, a));
  normal = normalize(normal + s * (T * mTilt.x * inversesqrt(max(dot(T, T), 1e-20)) + B * mTilt.y * inversesqrt(max(dot(B, B), 1e-20))) * .85);
}
#endif`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= mCoat;\n#endif')
      .replace('#include <aomap_fragment>', `${COAT_LIGHT}${LAMP_LIGHT}
float mAo = vAo * vAo * .35 + vAo * .65; reflectedLight.indirectDiffuse *= mAo; reflectedLight.directDiffuse *= .72 + .28 * mAo; reflectedLight.directSpecular *= .5 + .5 * mAo;
#ifdef USE_ENVMAP
float nv = saturate(dot(geometryNormal, geometryViewDir)); float so = computeSpecularOcclusion(nv, mAo, material.roughness); reflectedLight.indirectSpecular *= so;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= so;
#endif
if (mCila > 0.) reflectedLight.indirectSpecular += radiance * 1.2 * cilaRengi(base) * (mCila * mAo);
#endif`);
  };
  m.customProgramCacheKey = () => `model-${bones}-${livery ? 1 : 0}-${tread ? 1 : 0}-${coat ? 1 : 0}-${flex ? 1 : 0}`; m.uniforms2 = U; m.userData.bone = U.uBone.value; return m;
}

/** Aynı kemiklerle gölge haritasına çizen malzeme. */
export function modelDepth(material, bones) {
  const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); d.onBeforeCompile = s => { s.uniforms.uBone = material.uniforms2.uBone; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS(bones, false)}`).replace('#include <begin_vertex>', `${FETCH(false)} ${BEGIN}`); }; d.customProgramCacheKey = () => 'model-depth-' + bones; return d;
}
/** Matrix4 -> uBone dizisindeki yeri (satır düzeni 3x4). */
export function putBone(arr, i, m) { const e = m.elements, k = i * 12; arr[k] = e[0]; arr[k + 1] = e[4]; arr[k + 2] = e[8]; arr[k + 3] = e[12]; arr[k + 4] = e[1]; arr[k + 5] = e[5]; arr[k + 6] = e[9]; arr[k + 7] = e[13]; arr[k + 8] = e[2]; arr[k + 9] = e[6]; arr[k + 10] = e[10]; arr[k + 11] = e[14]; }
export { Vector4 };
