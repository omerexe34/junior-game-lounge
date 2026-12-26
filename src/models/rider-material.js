/**
 * Sürücünün iki malzemesi. Kumaş: canvas atlası + kırışık haritası (xy normal, z kırışık gölgesi) + rüzgârda dalga. Takım: köşedeki malzeme numarası paletten okunur.
 * tür: 0 düz, 1 atlastaki resim (alfa: taban renk üstünde kaplama), 2 karbon örgü + resim, 3 ten dokusu x ten rengi, 4 fitilli örgü, 5 delikli kumaş, 6 ten dokusu (göz; renksiz).
 * 7 gözlük camı: resmi görüş açısıyla yukarı kayar (ince film gibi renk değiştirir), üstündeki küçük yazı ayrı kareden ve kaymadan okunur (LENS).
 * 4 ve 5'te uv metredir; ikinci satırın alfası desen sıklığıdır (1/m). Paletteki parıltı burada saydamlıktır (gözlük camı): yayılan renk azalır, yansıma kalır; atlasta boyanan yer örter.
 */
import { DoubleSide, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, RGBADepthPacking, Vector4 } from 'three';
import { DUR, SCALE } from './rider-build.js';
import { CLEAN, GLSL_MUD_F, GLSL_MUD_V, mudMap } from './mud-map.js';
import { COAT_LIGHT, HERO, LAMP, LAMP_PARS, LAMP_LIGHT } from './lamp-light.js';

const PARS = `attribute vec4 aMix;
vec3 octN(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }`;
/** Camın okunuşu: p = resimdeki yer, k = 1 - bakışın dikliği. Yazının camdaki penceresi ve resimdeki karesi gear/gozluk.js YAZI ile aynıdır (takım atlası ölçüsünde). */
export const LENS = `vec4 lensArt(sampler2D art, highp vec2 p, float k) { vec4 a = texture(art, p + vec2(0., .05 * k)), b = texture(art, clamp((p - vec2(.68, .9368)) * vec2(1.389, 7.69) + vec2(.56, .785), vec2(.505, .755), vec2(.615, .815))); return a * (1. - b.a) + b; }`;
const REST = `vec3 transformed = position * ${SCALE.toFixed(1)};`;
/** Çamur (mud-map.js): köşede maske ve yer, pikselde leke. */
const MUD_V = `varying vec2 vSpot; varying float vMud; uniform vec3 uSoil; ${GLSL_MUD_V}`, SPOT = 'vSpot = mudSpot(transformed, 4.6); vMud = mudRider(transformed, octN(normal.xy), uSoil);', MUD_F = `varying vec2 vSpot; varying float vMud; uniform vec3 uSoil; uniform sampler2D uMud; ${GLSL_MUD_F}`;
const AO = `${LAMP_LIGHT}
float mAo = vAo * vAo * .35 + vAo * .65; reflectedLight.indirectDiffuse *= mAo; reflectedLight.directDiffuse *= .72 + .28 * mAo; reflectedLight.directSpecular *= .5 + .5 * mAo;
#ifdef USE_ENVMAP
float so = computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), mAo, material.roughness); reflectedLight.indirectSpecular *= so;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= so;
#endif
#endif`;

/**
 * Rüzgâr: göğüsten eteğe inen iki dalga. Kumaş yalnız dışa kabarır (0 .. genlik): içe girse kıpırdamayan astar üstüne çıkardı. Normal de dalgayla yatar,
 * kıvrım ışıkta görünür. aMix.z kumaşın payıdır: bel, dikiş ve ağızlarda 0, sırtın altında 1.
 */
export const FLAP = `float puff = 0.;
if (uWind.y > 0. && aMix.z > 0.) {
  const vec3 k1 = vec3(9., 21., -6.), k2 = vec3(-17., 34., 13.); vec3 q = position.xyz * ${SCALE.toFixed(1)}; float e = aMix.z / 255., f = e * (1.6 - .6 * e) * uWind.y, a = dot(q, k1) + uWind.x, b = dot(q, k2) + uWind.x * 1.7 + 1.3;
  puff = f * (.5 + .3 * sin(a) + .2 * sin(b)); vec3 g = f * (.3 * cos(a) * k1 + .2 * cos(b) * k2); objectNormal = normalize(objectNormal - g + objectNormal * dot(g, objectNormal));
}`;
/** uWind: zaman, genlik (m), -, ayakta duruş payı (0 sürüş biçimi .. 1 ayaktaki biçim). */
export function clothMaterial(map, normalMap, uWind = { value: new Vector4() }, soil = { value: CLEAN }) {
  const m = new MeshStandardMaterial({ roughness: 0.86, metalness: 0, ...(map && { map, normalMap }) });
  m.onBeforeCompile = s => {
    s.uniforms.uWind = uWind; s.uniforms.uSoil = soil; s.uniforms.uMud = { value: mudMap() }; s.uniforms.uLampHere = LAMP; s.uniforms.uHero = HERO;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}\nattribute vec4 aDur; attribute vec4 aDurN; uniform vec4 uWind; varying float vAo; ${MUD_V}`).replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(mix(octN(normal.xy), octN(aDurN.xy), uWind.w)); ${FLAP}`)
      .replace('#include <begin_vertex>', `${REST} transformed += aDur.xyz * (${DUR.toFixed(5)} * uWind.w); vAo = aMix.y / 255.; vAo += (1. - vAo) * .7 * uWind.w; transformed += octN(normal.xy) * puff; ${SPOT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vAo; uniform vec4 uWind; ${LAMP_PARS} float cav = 1.; ${MUD_F}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (uSoil.z > 0.) muddy(diffuseColor.rgb, texture2D(uMud, vSpot), vMud);')
      .replace('#include <normal_fragment_maps>', `
#ifdef USE_NORMALMAP_TANGENTSPACE
vec3 nm = texture2D(normalMap, vNormalMapUv).xyz; vec3 mapN; mapN.xy = (nm.xy * 2. - 1.) * normalScale * (1. - .45 * uWind.w); mapN.z = sqrt(max(.04, 1. - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); cav = .45 + .55 * nm.z; cav += (1. - cav) * .5 * uWind.w; // kırışıklar sürüş duruşunundur: ayakta hafifler
#endif
{ vec3 bak = normalize(vViewPosition); normal = normalize(normal - 1.8 * min(0., dot(normal, bak)) * bak); } // keskin kıvrımda yönü öteye bakan yüz kararmasın`).replace('#include <aomap_fragment>', AO.replaceAll('vAo', '(vAo * cav)'));
  };
  m.customProgramCacheKey = () => 'surucu-kumas'; m.userData.uWind = uWind; return m;
}

export function gearMaterial({ palette, art, skin, coat = true, soil = { value: CLEAN } }) {
  const U = { uPal: { value: palette.texture }, uArt: { value: art }, uSkin: { value: skin }, uSoil: soil, uMud: { value: mudMap() }, uLampHere: LAMP, uHero: HERO }, m = coat ? new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06 }) : new MeshStandardMaterial(); m.roughness = m.metalness = 1; m.blendSrc = OneFactor; m.side = DoubleSide; // tek kat plakanın içi de dolu görünür; saydam cam: blending rider.js'te açılır
  m.defines = { ...m.defines, ...(art ? { ART: '' } : {}), ...(skin ? { SKIN: '' } : {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}\nflat varying float vMat; varying float vAo; varying vec2 vArt; ${MUD_V}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = octN(normal.xy);').replace('#include <begin_vertex>', `${REST} vMat = aMix.x; vAo = aMix.y / 255.; vArt = uv; ${SPOT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying float vMat; varying float vAo; varying vec2 vArt; uniform sampler2D uPal; uniform sampler2D uArt; uniform sampler2D uSkin; ${LAMP_PARS} float mCoat; ${LENS} ${MUD_F}`)
      .replace('#include <map_fragment>', `
int mi = int(vMat + .5); vec4 p0 = texelFetch(uPal, ivec2(mi, 0), 0), p1 = texelFetch(uPal, ivec2(mi, 1), 0), p2 = texelFetch(uPal, ivec2(mi, 2), 0); mCoat = p1.y; float mRough = p0.a, mMetal = p1.x, kind = p1.z, see = p1.w; vec3 base = p0.rgb * (1. - see); vec2 dx = dFdx(vArt), dy = dFdy(vArt);
if (kind > 6.5) {
#ifdef ART
  vec4 a = lensArt(uArt, vArt, 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)))); base = base * (1. - a.a) + a.rgb; see *= 1. - a.a;
#endif
} else if (kind > 5.5 || (kind > 2.5 && kind < 3.5)) {
#ifdef SKIN
  vec3 t = textureGrad(uSkin, vArt, dx, dy).rgb; base = kind > 5.5 ? t : base * t;
#endif
} else if (kind > .5 && kind < 2.5) {
  if (kind > 1.5) { vec2 w = vArt * p2.a, g = floor(w); float t = mod(g.x + g.y, 4.) < 2. ? 1. : 0., f = clamp(1.2 - fwidth(w.x) * 1.4, 0., 1.); base *= mix(1., .62 + .76 * t, f); mRough += (t - .5) * .12 * f; }
#ifdef ART
  vec4 a = textureGrad(uArt, vArt, dx, dy); base = mix(base, a.rgb / max(a.a, .001), a.a); see *= 1. - a.a;
#endif
} else if (kind > 3.5) {
  vec2 w = vArt * p2.a; float f = clamp(1.3 - max(fwidth(w.x), fwidth(w.y)) * 1.6, 0., 1.);
  if (kind < 4.5) { float r = .5 + .5 * sin(w.x * 6.2832), k = abs(fract(w.y + (mod(floor(w.x), 2.) * .5)) - .5) * 2.; base = mix(base, p2.rgb, 0.) * mix(1., .55 + .5 * r + .12 * k, f); }
  else { const vec2 s = vec2(1., 2.); vec2 a = mod(w, s) - s * .5, b = mod(w + s * .5, s) - s * .5, g = dot(a, a) < dot(b, b) ? a : b, q = abs(g); base *= mix(1., mix(.74 - .34 * g.y, 1.45, smoothstep(.37, .44, max(q.x, q.x * .4 + q.y * .8))), f); }
}
float mMud = 0.; if (uSoil.z > 0.) mMud = muddy(base, texture2D(uMud, vSpot), vMud * (1. - see)); mMetal *= 1. - mMud; mCoat *= 1. - mMud; mRough = mix(mRough, .92, mMud);
diffuseColor = vec4(base, 1. - see);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mMetal;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= mCoat;\n#endif').replace('#include <aomap_fragment>', COAT_LIGHT + AO).replace('#include <opaque_fragment>', 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);').replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb *= mix(vec3(1.), gl_FragColor.rgb, see); // karışım ekran renginde olur: camın yansıması doğrusal büyüklüğüyle eklenir');
  };
  m.customProgramCacheKey = () => `surucu-takim-${coat ? 1 : 0}${art ? 1 : 0}${skin ? 1 : 0}`; m.uniforms2 = U; return m;
}

/** Derili ağın gölgesi (aynı nicemlenmiş köşeler). palette yoksa kumaştır: ayakta duruş biçimi köşelerdedir. Takımda (oyundaki sade gölge kopyası da orada) ayakta kumaş içeri çekilir ki kendi üstüne leke düşürmesin; saydam cam gölge düşürmez. */
export function riderDepth(uWind, palette = null) {
  const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), k = palette ? 'transformed -= octN(normal.xy) * (aMix.z / 255. * uWind.w * .035); if (texelFetch(uPal, ivec2(int(aMix.x + .5), 1), 0).w > 0.) transformed = vec3(0.);' : `transformed += aDur.xyz * (${DUR.toFixed(5)} * uWind.w);`;
  d.onBeforeCompile = s => { s.uniforms.uWind = uWind; if (palette) s.uniforms.uPal = { value: palette.texture }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}\nuniform vec4 uWind; ${palette ? 'uniform sampler2D uPal;' : 'attribute vec4 aDur;'}`).replace('#include <begin_vertex>', `${REST} ${k}`); }; d.customProgramCacheKey = () => 'surucu-golge' + (palette ? 0 : 1); return d;
}
