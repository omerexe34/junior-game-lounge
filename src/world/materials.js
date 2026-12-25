import * as THREE from 'three';
import { makeLeafCard, makeMacro, makeTexture, makeWater, releaseFields } from './textures.js';
import { drop } from '../core/release.js';
import { ask, openCrew } from './crew.js';
import { patchLite } from './lite-chunks.js';
import { GLSL_BEAM } from './lite-glsl.js';
import { uberLite } from './lite-uber.js';
import { buildTextures } from './tex-set.js';
import { LAYER_PACKS } from './layer-packs.js';
/**
 * Bütün dünya malzemeleri. UV'ler metre cinsindendir; dokunun gerçek boyu `repeat` içindedir. Köşe rengi dokuyu çarpar.
 * Her malzemede iki doku vardır: albedo ve normal (normal.a = pürüzlülük, fazladan doku okuması olmasın diye).
 */
export const MATERIAL_KEYS = ['plaster', 'stoneWall', 'cobble', 'step', 'asphalt', 'concrete', 'marble', 'roofTile', 'wood', 'plank', 'metal', 'paint', 'glass', 'emissive', 'fabric', 'grass', 'dirt', 'trail', 'sand', 'rock', 'gravel', 'bark', 'cinar', 'foliage', 'leafcard'];

/** environment.js her karede yazar, bütün dünya malzemeleri okur. */
export const SHARED = {
  emissive: null, // gece parlayan malzeme: ışıma gücünü environment.js ayarlar
  msaa: false, // ekran çok örnekliyse yaprak kenarları alphaToCoverage ile yumuşar
  uTime: { value: 0 }, uNight: { value: 0 }, uMacro: { value: null }, uWater: { value: null },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunFlat: { value: new THREE.Vector2(0, 1) }, uHorizon: { value: new THREE.Color('#dfe6df') }, uGlow: { value: new THREE.Color('#ffe2ad') }, uGlowK: { value: 0 },
  uLite: { value: 1 }, uHeight: { value: null }, uLamps: { value: null }, uHeightBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  uBeam: { value: new THREE.Vector4(0, 0, 0, 0) }, uBeamD: { value: new THREE.Vector3(0, 0, 1) }, // bisiklet farı (lite-glsl.js GLSL_BEAM)
  uGround: { value: null }, uGroundBox: { value: new THREE.Vector4(0, 0, 1, 1) }, // yalnız telefonda: 1 m'lik zemin haritası (lite-ground.js)
  uContact: { value: null }, // yalnız orta ayarda: temas gölgesi (contact-bake.js)
};

/** Ufuk rengi: gökyüzü, deniz, uzak dağlar ve sis aynı fonksiyonu kullanır; böylece birbirine karışırlar. */
export const GLSL_HORIZON = /* glsl */`
uniform vec3 uHorizon, uGlow; uniform vec2 uSunFlat; uniform float uGlowK;
float glowAt( vec3 d ) { float m = dot( d.xz / max( length( d.xz ), 1e-4 ), uSunFlat ) * .5 + .5; m *= m; return m * m * m * uGlowK; }
vec3 horizonColor( vec3 d ) { return mix( uHorizon, uGlow, glowAt( d ) ); }
`;

/** Bisiklet farı: SHARED.uBeam ve uBeamD ile birlikte kullanılır. */
export const GLSL_BEAM_IN = 'uniform highp vec4 uBeam; uniform highp vec3 uBeamD;' + GLSL_BEAM + '\n';

let chunksReady = false, phone = null; // phone: 'low' | 'mid' ise telefon yolu (bkz. lite-chunks.js), değilse masaüstü
const PHONE_PATH = !/[?&]gpu=0/.test(globalThis.location?.search || ''); // ?gpu=0: kıyas için masaüstü yolu
/**
 * three parça düzeltmeleri (yalnız eklemeli):
 *  - FogExp2 burada düz üstel hava perspektifidir (exp(-d·yoğunluk)) ve kameranın uzak düzlemine yaklaşınca tam sise döner; hiçbir şey kesilerek kaybolmaz.
 *  - Gölge: 0. güneş oyuncunun yakınını her karede çizer; yarıçapı negatif olan 1. yönlü ışık "uzak kademe"dir, rengi siyahtır, yalnız gölge haritası kullanılır.
 */
function patchChunks(level = null) {
  if (chunksReady) return; chunksReady = true; phone = PHONE_PATH && (level === 'low' || level === 'mid') ? level : null; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying float vFogCut;\n#endif';
  C.fog_vertex = `#ifdef USE_FOG
    vFogDepth = - mvPosition.z; vFogCut = 1e6;
    #ifdef FOG_EXP2
      vFogDepth = length( mvPosition.xyz ); if ( projectionMatrix[ 2 ][ 3 ] < -.5 ) vFogCut = projectionMatrix[ 3 ][ 2 ] / ( projectionMatrix[ 2 ][ 2 ] + 1. );
    #endif
  #endif`;
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying float vFogCut;');
  C.fog_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1. - exp( - fogDensity * vFogDepth ); fogFactor = max( fogFactor, smoothstep( .74, .97, vFogDepth / vFogCut ) );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    #ifdef JF_WORLD
      vec3 fogTint = linearToOutputTexel( vec4( horizonColor( vJfW - cameraPosition ), 1. ) ).rgb;
    #else
      vec3 fogTint = fogColor;
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
  #endif`;
  if (phone) return patchLite(phone === 'mid');
  const call = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]+;/;
  if (!call.test(C.lights_fragment_begin)) { console.warn('Gölge kademesi bu three sürümüne uymuyor; tek kademe kullanılacak.'); return; }
  C.lights_fragment_begin = C.lights_fragment_begin.replace(call, m => `
    #if UNROLLED_LOOP_INDEX == 0
      if ( directLight.visible && receiveShadow ) {
        vec2 jfE = abs( vDirectionalShadowCoord[ 0 ].xy - .5 ) * 2.; float jfK = smoothstep( .84, .98, max( jfE.x, jfE.y ) ), jfS = 1.;
        if ( jfK < 1. ) jfS = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
        #if NUM_DIR_LIGHT_SHADOWS > 1
          if ( jfK > 0. && directionalLightShadows[ 1 ].shadowRadius < 0. ) jfS = mix( jfS, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), jfK );
          else jfS = mix( jfS, 1., jfK );
        #else
          jfS = mix( jfS, 1., jfK );
        #endif
        directLight.color *= jfS;
      }
    #else
      if ( directionalLightShadow.shadowRadius >= 0. ) { ${m} }
    #endif`);
}

/** Telefon yolu açık mı? ('low' | 'mid' | null). createMaterials'tan sonra anlamlıdır. */
export const phonePath = () => phone;

const VERT_PARS = `#ifdef JF_UBER
  flat varying float vJfL; varying vec2 vJfUv;
#endif
varying vec3 vJfW; uniform float uTime, uSway; uniform vec4 uJf;\nvoid main() {`;
const VERT_SWAY = `
#ifdef JF_SWAY
  { vec3 q = transformed;
    #ifdef USE_INSTANCING
      q = ( instanceMatrix * vec4( q, 1. ) ).xyz;
    #endif
    q = ( modelMatrix * vec4( q, 1. ) ).xyz; float g = .6 + .4 * sin( uTime * .5 + q.x * .05 + q.z * .04 );
    transformed += g * uSway * vec3( sin( uTime * 1.7 + q.x * .6 + q.y * .9 ), .4 * sin( uTime * 2.3 + q.z * 1.3 ), cos( uTime * 1.4 + q.z * .7 + q.y * .5 ) ); }
#endif`;
const VERT_POS = `
{ vec4 jw = vec4( transformed, 1. );
  #ifdef USE_INSTANCING
    jw = instanceMatrix * jw;
  #endif
  vJfW = ( modelMatrix * jw ).xyz; }`;
const FRAG_PARS = `#ifdef JF_UBER
  precision highp sampler2DArray; flat varying float vJfL; varying vec2 vJfUv; uniform sampler2DArray uLA, uLN; uniform vec4 uLayP[ JF_UBER ], uLayQ[ JF_UBER ]; vec4 jfP0;
#endif
vec4 jfU; varying vec3 vJfW; uniform sampler2D uMacro, uLamps, uHeight; uniform float uNight, uLite; uniform vec4 uJf, uHeightBox; float jfRough = 1.;
${GLSL_BEAM_IN}${GLSL_HORIZON}
#ifdef JF_UBER
  vec4 jfLay( sampler2DArray t, vec2 q, vec2 a, vec2 b ) { return textureGrad( t, vec3( q, vJfL ), a, b ); }
#endif
#if defined( JF_TRI ) || defined( JF_UBER )
  vec3 jfTriW( vec3 n ) { n = abs( n ); n *= n; n *= n; n *= n; return n / ( n.x + n.y + n.z ); }
  vec4 jfTri( sampler2D t, vec3 p, vec3 w ) { return texture2D( t, p.zy ) * w.x + texture2D( t, p.xz ) * w.y + texture2D( t, p.xy ) * w.z; }
#endif
void main() {`;
/**
 * Dünya malzemesi kaplaması. o: { var: ton değişimi, streak: duvar akıntı lekesi, warm: sıcak/soğuk kayma, tri: dünya eksenli üç yönlü kaplama,
 * sway: rüzgâr (m), leaf, lite: ortam yansımasını atla (telefon) }
 */
export function worldMaterial(mat, o = {}) {
  patchChunks(); if (phone) return worldLite(mat, o); const D = mat.defines = { ...mat.defines, JF_WORLD: '' };
  if (o.tri) D.JF_TRI = ''; if (o.sway) D.JF_SWAY = ''; if (o.leaf) D.JF_LEAF = ''; if (o.streak) D.JF_STREAK = ''; if (o.glass) D.JF_GLASS = ''; if (o.glow) D.JF_GLOW = ''; if (o.lite) D.JF_LITE = ''; if (o.crack) D.JF_CRACK = ''; if (o.uber) D.JF_UBER = o.uber.P.length;
  const uJf = { value: new THREE.Vector4(o.var ?? 0.1, o.streak ?? 0, o.warm ?? 0.03, o.triScale ?? 0.25) }, uSway = { value: o.sway || 0 };
  mat.customProgramCacheKey = () => 'jf-dunya';
  mat.onBeforeCompile = s => {
    for (const k in SHARED) if (k[0] === 'u') s.uniforms[k] = SHARED[k]; Object.assign(s.uniforms, { uJf, uSway });
    if (o.uber) { s.uniforms.uLA = { value: o.uber.albedo }; s.uniforms.uLN = { value: o.uber.normal }; s.uniforms.uLayP = { value: o.uber.P }; s.uniforms.uLayQ = { value: o.uber.Q }; s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = vec4( color.rgb * color.rgb * 1.5, 1. ); vJfL = floor( color.a * 255. + .5 ); vJfUv = uv;'); }
    s.vertexShader = s.vertexShader.replace('void main() {', VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_SWAY).replace('#include <project_vertex>', '#include <project_vertex>' + VERT_POS);
    let f = s.fragmentShader.replace('void main() {', FRAG_PARS);
    f = f.replace('#include <map_fragment>', `
      jfU = uJf;
      #ifdef JF_UBER // bütün katmanlar tek malzemede: türevler dallanmadan önce alınır
        int jfL = int( vJfL + .5 ); jfP0 = uLayP[ jfL ]; jfU = uLayQ[ jfL ]; vec4 jfNT = vec4( .5, .5, 1., .42 ); vec3 jfTw = vec3( 0. ), jfDx = dFdx( vJfW ), jfDy = dFdy( vJfW ); vec2 jfUx = dFdx( vJfUv ) * jfP0.xw, jfUy = dFdy( vJfUv ) * jfP0.xw;
        if ( jfU.w > 0. ) {
          jfTw = jfTriW( normalize( cross( jfDx, jfDy ) ) ); vec3 jfP = vJfW * jfU.w, a = jfDx * jfU.w, b = jfDy * jfU.w; vec4 c = vec4( 0. ); jfNT = vec4( 0. );
          if ( jfTw.x > .01 ) { c += jfLay( uLA, jfP.zy, a.zy, b.zy ) * jfTw.x; jfNT += jfLay( uLN, jfP.zy, a.zy, b.zy ) * jfTw.x; }
          if ( jfTw.y > .01 ) { c += jfLay( uLA, jfP.xz, a.xz, b.xz ) * jfTw.y; jfNT += jfLay( uLN, jfP.xz, a.xz, b.xz ) * jfTw.y; }
          if ( jfTw.z > .01 ) { c += jfLay( uLA, jfP.xy, a.xy, b.xy ) * jfTw.z; jfNT += jfLay( uLN, jfP.xy, a.xy, b.xy ) * jfTw.z; }
          diffuseColor.rgb *= c.rgb;
        } else if ( jfP0.x > 0. ) { vec2 q = vJfUv * jfP0.xw; diffuseColor *= jfLay( uLA, q, jfUx, jfUy ); jfNT = jfLay( uLN, q, jfUx, jfUy ); }
        jfRough = jfNT.a;
      #elif defined( JF_TRI )
        vec3 jfN = normalize( cross( dFdx( vJfW ), dFdy( vJfW ) ) ), jfP = vJfW * uJf.w, jfTw = jfTriW( jfN );
        diffuseColor.rgb *= jfTri( map, jfP, jfTw ).rgb; vec4 jfNT = jfTri( normalMap, jfP, jfTw ); jfRough = jfNT.a;
      #else
        #include <map_fragment>
        #ifdef USE_NORMALMAP
          vec4 jfNT = texture2D( normalMap, vNormalMapUv ); jfRough = jfNT.a;
        #endif
      #endif
      #ifdef JF_LEAF
        #ifdef USE_MAP
          { vec2 px = vMapUv * vec2( textureSize( map, 0 ) ); vec2 dx = dFdx( px ), dy = dFdy( px ); diffuseColor.a = min( 1., diffuseColor.a * ( 1. + max( 0., .5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) ) * .28 ) ); }
        #endif
      #endif
      { // tekrar desenini kıran, dünya konumuna bağlı ton değişimi
        vec2 p = vJfW.xz + vJfW.y * vec2( .61, .37 ); vec4 a = texture2D( uMacro, p * .013 ), b = texture2D( uMacro, p * .071 );
        float t = ( a.r - .5 ) * 1.1 + ( b.g - .5 ) * .9; diffuseColor.rgb *= 1. + t * jfU.x * vec3( 1. + jfU.z * 4., 1., 1. - jfU.z * 6. );
        #ifdef JF_STREAK
        #ifdef JF_UBER
          if ( jfU.y > 0. ) {
        #else
          {
        #endif
          float up = 1. - abs( normalize( cross( dFdx( vJfW ), dFdy( vJfW ) ) ).y ); float s = texture2D( uMacro, vec2( ( vJfW.x + vJfW.z ) * .11, vJfW.y * .013 ) ).g;
          diffuseColor.rgb *= mix( vec3( 1. ), vec3( .84, .79, .7 ), smoothstep( .52, .9, s * .7 + a.b * .4 ) * jfU.y * up );
          #ifndef JF_LITE // duvar dibine sıçrayan toz: yapı yere otursun
            { float hb = vJfW.y - texture2D( uHeight, ( vJfW.xz - uHeightBox.xy ) * uHeightBox.zw ).r + ( b.g - .5 ) * .9; diffuseColor.rgb *= mix( vec3( .66, .59, .52 ), vec3( 1. ), min( 1., smoothstep( -.1, 1.15, hb ) + 1. - up ) ); }
          #endif
          #ifdef JF_CRACK // çatlaklar yalnız seyrek, yıpranmış köşelerde
            #ifdef JF_UBER
              if ( jfP0.z > .5 )
            #endif
            diffuseColor.rgb *= 1. - diffuseColor.a * .34 * smoothstep( .6, .7, b.r * .6 + a.g * .4 );
          #endif
          }
        #endif
        // jf-ton-son
      }`);
    f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * jfRough;');
    if (o.uber) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if ( jfP0.z < 0. ) metalnessFactor = - jfP0.z;');
    f = f.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      #ifdef JF_LEAF
        normal *= faceDirection; if ( normal.y < 0. ) normal.y *= .35; normal = normalize( normal + vec3( 0., .25, 0. ) ); // yaprak öbeği tek yüzlü kart gibi kararmasın
      #endif`);
    f = f.replace('#include <normal_fragment_maps>', `
      // jf-normal
      #if defined( JF_UBER )
        { vec3 n = jfNT.xyz * 2. - 1.;
          if ( jfU.w > 0. ) { vec3 wn = vec3( 0., n.y, n.x ) * jfTw.x + vec3( n.x, 0., n.y ) * jfTw.y + vec3( n.x, n.y, 0. ) * jfTw.z; normal = normalize( normal + ( viewMatrix * vec4( wn * jfP0.y, 0. ) ).xyz ); }
          else if ( jfP0.x > 0. ) { // uv türevinden teğet çatısı (three getTangentFrame ile aynı)
            vec3 q0 = mat3( viewMatrix ) * jfDx, q1 = mat3( viewMatrix ) * jfDy, qa = cross( q1, normal ), qb = cross( normal, q0 ), T = qa * jfUx.x + qb * jfUy.x, B = qa * jfUx.y + qb * jfUy.y; float d = max( dot( T, T ), dot( B, B ) ), k = d == 0. ? 0. : inversesqrt( d );
            n.xy *= jfP0.y; normal = normalize( mat3( T * k, B * k, normal ) * n );
          } }
      #elif defined( JF_TRI )
        { vec3 n = jfNT.xyz * 2. - 1.; vec3 wn = vec3( 0., n.y, n.x ) * jfTw.x + vec3( n.x, 0., n.y ) * jfTw.y + vec3( n.x, n.y, 0. ) * jfTw.z; normal = normalize( normal + ( viewMatrix * vec4( wn * normalScale.x, 0. ) ).xyz ); }
      #elif defined( USE_NORMALMAP_TANGENTSPACE )
        { vec3 n = jfNT.xyz * 2. - 1.; n.xy *= normalScale; normal = normalize( tbn * n ); }
      #endif
      #ifdef JF_GLASS
        normal = normalize( normal + ( viewMatrix * vec4( ( texture2D( uMacro, ( vJfW.xz + vJfW.y * .7 ) * .06 ).rga - .5 ) * .07, 0. ) ).xyz );
      #endif`);
    f = f.replace('#include <emissivemap_fragment>', `
      #ifdef JF_GLOW
        totalEmissiveRadiance *= vColor.rgb;
      #endif
      if ( uNight > .01 ) { // sokak lambalarının altındaki sıcak ışık havuzu (bkz. env.setLamps)
        vec4 l = texture2D( uLamps, ( vJfW.xz - uHeightBox.xy ) * uHeightBox.zw ); float h = l.g * 200. - vJfW.y;
        totalEmissiveRadiance += diffuseColor.rgb * lampPool( l.r, h, uNight ) * ( .4 + .6 * max( dot( normal, viewMatrix[ 1 ].xyz ), 0. ) );
        if ( uBeam.w > 0. ) totalEmissiveRadiance += diffuseColor.rgb * bikeBeam( vJfW, uBeam, uBeamD );
      }
      #ifdef JF_GLASS
        { float r = texture2D( uMacro, ( vJfW.xz * .6 + vJfW.y * vec2( .9, .5 ) ) * .035 ).a; totalEmissiveRadiance += vec3( 1., .62, .27 ) * smoothstep( .5, .62, r ) * uNight * 1.1; }
      #endif`);
    if (o.lite) f = '#undef USE_ENVMAP\n' + f.replace('#include <lights_fragment_maps>', 'irradiance *= uLite;\n#include <lights_fragment_maps>');
    s.fragmentShader = f;
  };
  return mat;
}

const LITE_PARS = `vec4 jfU; varying vec3 vJfW; uniform sampler2D uMacro, uLamps; uniform float uNight; uniform vec4 uJf, uHeightBox;\n${GLSL_BEAM_IN}void main() {`;
/** Aynı kaplamanın telefon sürümü: en çok iki ek okuma (ton değişimi, gece lambası); ışık lite-chunks.js'ten gelir. */
function worldLite(mat, o) {
  const D = mat.defines = { ...mat.defines, JF_WORLD: '' }; if (o.sway) D.JF_SWAY = ''; if (o.leaf) D.JF_LEAF = ''; if (o.glass) D.JF_GLASS = ''; if (o.glow) D.JF_GLOW = ''; if (o.var !== 0 && phone === 'mid') D.JF_VAR = '';
  if (o.leaf && o.sway === 0) D.JF_FAR = ''; // rüzgârsız yaprak: uzak ağaç afişi (nature.js)
  const uJf = { value: new THREE.Vector4(o.var ?? 0.1, o.streak ?? 0, o.warm ?? 0.03, 0) }, uSway = { value: o.sway || 0 }; mat.customProgramCacheKey = () => 'jf-telefon';
  mat.onBeforeCompile = s => {
    for (const k in SHARED) if (k[0] === 'u') s.uniforms[k] = SHARED[k]; Object.assign(s.uniforms, { uJf, uSway });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vJfW; uniform float uTime, uSway; uniform vec4 uJf;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_SWAY).replace('#include <project_vertex>', '#include <project_vertex>' + VERT_POS);
    s.fragmentShader = s.fragmentShader.replace('void main() {', LITE_PARS).replace('#include <map_fragment>', `#include <map_fragment>
      jfU = uJf;
      #if defined( JF_LEAF ) && defined( USE_MAP ) // uzakta yaprak kartı incelip kaybolmasın
        { vec2 px = vMapUv * vec2( textureSize( map, 0 ) ), dx = dFdx( px ), dy = dFdy( px ); diffuseColor.a = min( 1., diffuseColor.a * ( 1. + max( 0., .5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) ) * .28 ) ); }
      #endif
      #ifdef JF_VAR
        { vec4 a = texture2D( uMacro, ( vJfW.xz + vJfW.y * vec2( .61, .37 ) ) * .034 ); diffuseColor.rgb *= 1. + ( ( a.r - .5 ) * 1.1 + ( a.g - .5 ) * .9 ) * jfU.x * vec3( 1. + jfU.z * 4., 1., 1. - jfU.z * 6. ); }
      #endif`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      #ifdef JF_LEAF
        normal *= faceDirection; if ( normal.y < 0. ) normal.y *= .35; normal = normalize( normal + vec3( 0., .25, 0. ) );
      #endif`).replace('#include <normal_fragment_maps>', `
      #ifdef JF_GLASS
        normal = normalize( normal + ( viewMatrix * vec4( ( texture2D( uMacro, ( vJfW.xz + vJfW.y * .7 ) * .06 ).rga - .5 ) * .07, 0. ) ).xyz );
      #endif`).replace('#include <emissivemap_fragment>', `
      #ifdef JF_GLOW
        totalEmissiveRadiance *= vColor.rgb;
      #endif
      if ( uNight > .01 ) {
        vec4 l = texture2D( uLamps, ( vJfW.xz - uHeightBox.xy ) * uHeightBox.zw ); float h = l.g * 200. - vJfW.y;
        totalEmissiveRadiance += diffuseColor.rgb * lampPool( l.r, h, uNight ) * ( .4 + .6 * max( dot( normal, viewMatrix[ 1 ].xyz ), 0. ) );
        if ( uBeam.w > 0. ) totalEmissiveRadiance += diffuseColor.rgb * bikeBeam( vJfW, uBeam, uBeamD );
        #ifdef JF_GLASS
          { float r = texture2D( uMacro, ( vJfW.xz * .6 + vJfW.y * vec2( .9, .5 ) ) * .035 ).a; totalEmissiveRadiance += vec3( 1., .62, .27 ) * smoothstep( .5, .62, r ) * uNight * 1.1; }
        #endif
      }`);
  };
  return mat;
}

// ---------------------------------------------------------------- doku nesneleri
export function dataTexture(data, S, { srgb = false, repeat = null, aniso = 1, layers = 0, clamp = false, height = S } = {}) {
  const t = layers ? new THREE.DataArrayTexture(data, S, height, layers) : new THREE.DataTexture(data, S, height);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = clamp ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = !clamp; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.repeat.set(1 / repeat[0], 1 / repeat[1]); if (data) t.needsUpdate = true; return t; // veri sonradan gelecekse (createLite) o zaman yüklenir
}
/** Arazi karışımının katman sırası (terrain.js). */
export const GROUND_LAYERS = ['grass', 'dirt', 'trail', 'sand', 'rock', 'gravel', 'cobble', 'asphalt'];
const LOOK = { // var: ton değişimi, rough: pürüz çarpanı, n: normal şiddeti, rows: metredeki enine çizgi (lite-uber.js)
  plaster: { var: 0.07, streak: 1, n: 1, crack: true }, step: { var: 0.1, n: 1, rows: 6 }, stoneWall: { var: 0.13, streak: 0.8, n: 1.1 }, cobble: { var: 0.14, n: 1.1 }, asphalt: { var: 0.14, n: 1 }, concrete: { var: 0.1, streak: 0.8, n: 1 }, marble: { var: 0.06, n: 1 },
  roofTile: { var: 0.16, n: 1.15 }, wood: { var: 0.1, n: 1 }, plank: { var: 0.1, n: 1 }, metal: { var: 0.03, n: 0.8, metalness: 0.75 }, fabric: { var: 0.03, n: 0.7, side: THREE.DoubleSide },
  grass: { var: 0.24, warm: 0.08, n: 1 }, dirt: { var: 0.16, n: 1.1 }, trail: { var: 0.16, n: 1.1 }, sand: { var: 0.08, n: 1 }, rock: { var: 0.16, n: 0.9, tri: true }, gravel: { var: 0.12, n: 1.1 }, bark: { var: 0.12, n: 1.2 }, cinar: { var: 0.05, n: 1.1 },
};

export function createMaterials(quality = {}, renderer = null, ready = null) {
  patchChunks(quality.level); SHARED.msaa = !!renderer?.getContextAttributes?.()?.antialias; if (phone) return createLite(quality, renderer, ready); const lite = quality.level === 'low', S = lite ? 256 : 512, aniso = lite ? 2 : Math.min(quality.level === 'high' ? 8 : 4, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4), m = {};
  const macro = makeMacro(256), water = makeWater(256); SHARED.uMacro.value = dataTexture(macro.data, 256); SHARED.uWater.value = dataTexture(water.data, 256, { aniso }); SHARED.uLamps.value ||= dataTexture(new Uint8Array(4), 1, { clamp: true });
  // Arazi ve birleşik malzeme aynı doku dizisini okur; ilk sekiz katman arazininkidir. Tek tek malzemeler ancak istenirse kurulur (vitrin denemeleri, metal, kumaş).
  const LAY = [...GROUND_LAYERS, ...MATERIAL_KEYS.filter(k => LOOK[k] && !GROUND_LAYERS.includes(k) && k !== 'fabric')], n = LAY.length, layerA = new Uint8Array(S * S * 4 * n), layerN = new Uint8Array(S * S * 4 * n), scale = new Float32Array(GROUND_LAYERS.length), P = [], Q = [], layers = {}, px = S * S * 4;
  const single = (k, a, nr, metres) => { const o = LOOK[k]; return worldMaterial(new THREE.MeshStandardMaterial({
    name: k, map: dataTexture(a, S, { srgb: true, repeat: metres, aniso }), normalMap: dataTexture(nr, S, { repeat: metres, aniso }), normalScale: new THREE.Vector2(o.n, o.n), vertexColors: true, metalness: o.metalness || 0, side: o.side ?? THREE.FrontSide,
  }), { ...o, triScale: 1 / metres[0], lite: lite && k !== 'metal' }); };
  const lazy = (k, make) => Object.defineProperty(m, k, { enumerable: true, configurable: true, get() { const v = make(); Object.defineProperty(m, k, { value: v, enumerable: true }); return v; } });
  LAY.forEach((k, i) => {
    const o = LOOK[k], t = makeTexture(k, S), r = 1 / t.metres[0]; layerA.set(t.albedo, i * px); layerN.set(t.normal, i * px); if (i < GROUND_LAYERS.length) scale[i] = r; layers[k] = i;
    P.push(new THREE.Vector4(r, o.n, o.crack ? 1 : -(o.metalness || 0) * (lite ? 0.25 : 1), 1 / t.metres[1])); Q.push(new THREE.Vector4(o.var ?? 0.1, o.streak ?? 0, o.warm ?? 0.03, o.tri ? r : 0));
    lazy(k, () => single(k, layerA.subarray(i * px, (i + 1) * px), layerN.subarray(i * px, (i + 1) * px), t.metres));
  });
  lazy('fabric', () => { const t = makeTexture('fabric', S); return single('fabric', t.albedo, t.normal, t.metres); });
  layers.paint = n; P.push(new THREE.Vector4(0, 0, 0, 0)); Q.push(new THREE.Vector4(0, 0, 0.03, 0)); // boya: dokusuz katman
  const albedo = dataTexture(layerA, S, { srgb: true, layers: n, aniso }), normal = dataTexture(layerN, S, { layers: n, aniso });
  const uber = worldMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, name: 'dunya' }), { streak: 1, crack: true, lite, uber: { albedo, normal, P, Q } }); uber.customProgramCacheKey = () => 'jf-birlesik'; uber.userData.layers = layers; Object.defineProperty(m, 'uber', { value: uber });
  m.paint = worldMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.02 }), { var: 0 });
  m.glass = worldMaterial(new THREE.MeshStandardMaterial({ color: '#86a0ab', vertexColors: true, roughness: 0.06, metalness: 0.55, envMapIntensity: 1.5 }), { var: 0.12, glass: true });
  m.emissive = worldMaterial(new THREE.MeshStandardMaterial({ color: '#fff3d8', vertexColors: true, roughness: 0.5, emissive: '#ffd08a' }), { var: 0, glow: true }); SHARED.emissive = m.emissive;
  m.foliage = worldMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { var: 0.22, warm: 0.05, sway: 0.02, lite });
  const L = makeLeafCard(S); m.leafcard = worldMaterial(new THREE.MeshStandardMaterial({
    map: dataTexture(L.albedo, S, { srgb: true, aniso }), normalMap: dataTexture(L.normal, S, { aniso }), alphaTest: 0.42, alphaToCoverage: SHARED.msaa, vertexColors: true, roughness: 1, side: THREE.DoubleSide,
  }), { var: 0.18, warm: 0.05, leaf: true, sway: 0.045, lite });
  releaseFields();
  for (const k of ['paint', 'glass', 'emissive', 'foliage', 'leafcard']) m[k].name = k;
  Object.defineProperty(m, 'ground', { value: { albedo, normal, scale, lite } });
  return m;
}

/** Telefon malzemeleri: yapı ve arazi tek paket doku dizisini okur (lite-uber.js, lite-ground.js), gerisi ışıklı hazır malzemedir. */
export const LAYERS = () => [...GROUND_LAYERS, ...MATERIAL_KEYS.filter(k => LOOK[k] && !GROUND_LAYERS.includes(k) && k !== 'fabric')], side = level => (level === 'mid' ? 512 : 256);
/**
 * Telefon dokularını ayrı bir işçide üretmeye başlar; açılışın en başında çağrılır. Dönen söz createMaterials'ın üçüncü değeri olur: malzemeler
 * dokuları beklemeden kurulur (katman renkleri layer-packs.js'te hazırdır), dokular gelince yerine oturur (mats.ready). baked: pişmiş dünya sözü (pismis.js); dokular onun içinde değildir (üretmek, resim açmaktan uzun sürmüyor).
 */
export async function prepareTextures({ level }, baked = null) {
  if (!PHONE_PATH || (level !== 'low' && level !== 'mid')) return null; openCrew(); const S = side(level), names = LAYERS(), n = names.length + 1, half = (who, from, to) => ask(who, 'doku', { S, names, from, to }, buildTextures, { label: null });
  const first = half('boyaci', 0, GROUND_LAYERS.length), free = await Promise.race([baked?.found, new Promise(r => setTimeout(r, 400))]), [a, b] = await Promise.all([first, half(free ? 'dokumaci' : 'boyaci', GROUND_LAYERS.length, n)]); // pişmiş dünya varsa dokumacı boştadır: iki yarı yan yana üretilir
  const data = new Uint8Array(S * S * 4 * n); data.set(a.data); data.set(b.data, a.data.length); drop(a.data); drop(b.data); return { S, data, water: b.water, leaf: b.leaf };
}
function createLite(quality, renderer, soon) {
  const mid = phone === 'mid', S = side(phone), m = {}, V3 = a => new THREE.Vector3(...a), names = LAYERS(), n = names.length, packs = names.map(k => { const v = LAYER_PACKS[S][k]; return { c0: v.slice(0, 3), c1: v.slice(3, 6), mean: v[6], avg: v.slice(7, 10), metres: v.slice(10) }; });
  const macro = makeMacro(256), sharp = Math.min(mid ? 4 : 2, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1), water = dataTexture(null, 256, { aniso: sharp }), leaf = dataTexture(null, S, { srgb: true }), detail = dataTexture(null, S, { layers: n + 1, aniso: mid ? Math.min(2, sharp) : 1 });
  const fill = r => { for (const [t, d] of [[detail, r.data], [water, r.water.data], [leaf, r.leaf.albedo]]) { t.image.data = d; t.needsUpdate = true; } }, own = () => fill(buildTextures({ S, names }));
  if (soon) Object.defineProperty(m, 'ready', { value: Promise.resolve(soon).then(r => (r?.S === S ? fill(r) : own())) }); else own();
  SHARED.uMacro.value = dataTexture(macro.data, 256); SHARED.uWater.value = water; for (const k of ['uLamps', 'uContact']) SHARED[k].value ||= dataTexture(new Uint8Array(4), 1, { clamp: true });
  const P = [], T = [], C = [], layers = {}, ground = [];
  names.forEach((k, i) => {
    const o = LOOK[k], c = packs[i], r = 1 / c.metres[0]; layers[k] = i;
    P.push(new THREE.Vector4(r, o.n, o.var ?? 0.1, 1 / c.metres[1])); T.push(new THREE.Vector4(o.var ?? 0.1, o.streak ?? 0, o.rows ?? 0, k === 'step' || (i < GROUND_LAYERS.length && !o.tri) ? 1 : 0)); C.push(V3(c.c0), V3(c.c1)); if (i < GROUND_LAYERS.length) ground.push({ name: k, scale: r, n: o.n, ...c });
  });
  layers.paint = n; P.push(new THREE.Vector4(0, 0, 0, 0)); T.push(new THREE.Vector4(0, 0, 0, 0)); C.push(V3([1, 1, 1]), V3([1, 1, 1])); // son katman düz beyaz boyadır
  const uber = uberLite({ detail, P, T, C, mid, shared: SHARED }); uber.userData.layers = layers; uber.userData.phone = { wrap: names.filter(k => LOOK[k].tri) }; Object.defineProperty(m, 'uber', { value: uber });
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  // Tek tek döşenen malzemeler oyunda yalnız kumaş için kurulur; ötekiler vitrin denemeleri içindir
  for (const k of [...names, 'fabric']) Object.defineProperty(m, k, { enumerable: true, configurable: true, get() {
    const o = LOOK[k], t = makeTexture(k, S), v = worldLite(std({ name: k, map: dataTexture(t.albedo, S, { srgb: true, repeat: t.metres }), roughness: 0.9, metalness: o.metalness || 0, side: o.side ?? THREE.FrontSide }), o); releaseFields(); Object.defineProperty(m, k, { value: v, enumerable: true }); return v;
  } });
  m.paint = worldLite(std({ roughness: 0.42, metalness: 0.02 }), { var: 0 });
  m.glass = worldLite(std({ color: '#86a0ab', roughness: 0.06, metalness: 0.55 }), { var: 0, glass: true });
  m.emissive = worldLite(std({ color: '#fff3d8', roughness: 0.75, emissive: '#ffd08a' }), { var: 0, glow: true }); SHARED.emissive = m.emissive;
  m.foliage = worldLite(std({ roughness: 0.85 }), { var: 0.22, warm: 0.05, sway: 0.02 });
  m.leafcard = worldLite(std({ map: leaf, alphaTest: 0.42, alphaToCoverage: SHARED.msaa, roughness: 1, side: THREE.DoubleSide }), { var: 0.18, warm: 0.05, leaf: true, sway: 0.045 });
  for (const k of ['paint', 'glass', 'emissive', 'foliage', 'leafcard']) m[k].name = k;
  Object.defineProperty(m, 'ground', { value: { lite: true, phone, detail, layers: ground, macro } }); return m;
}
