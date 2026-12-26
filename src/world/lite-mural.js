import * as THREE from 'three';
import { AT, GLSL_NIGHT_F, GLSL_NIGHT_V, GLSL_PACK, GLSL_SUN2, GLSL_SURFACE, GLSL_VERTEX_LIGHT } from './lite-glsl.js';
import { GLSL_TANGENT } from './lite-uber.js';
/**
 * Duvar resimlerinin malzemesi (town-murals.js). Resim, çoktan çizilmiş duvarın üstüne saydam bir boya katı olarak biner; öteki duvarların pikseli bu yüzden tek okuma bile fazla yapmaz.
 * Boya, altındaki duvarın kendi dokusunu okur: taşın kabartması ve derzi boyanın altından belli olur, derzde ve kenarda boya aşınır, oradan duvarın kendisi görünür.
 * Köşe verisi: art atlastaki yer, uv duvar yüzünde metre, info: kenara yakınlık (0 kenar), aşınma payı, tonu (TON'da 1), duvarın doku katmanı.
 */
export const TON = 0.8; // köşede yazılan tonun birimi: gölgede kalan yüzler 1,25'e dek açılabilir
const SET = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }; // uzaktan duvarla aynı derinliğe düşer: öne kaydırılır

const VERT = /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 normal, info; in vec2 art, uv;
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
${GLSL_PACK}
uniform vec4 uLayP[ LAYERS ];
out highp vec4 vUv, vWall, vSunN, vSunF; out mediump vec4 vAmb, vMist, vRel, vLamp; out highp vec3 vBeam; out mediump vec3 vBoya;
${GLSL_VERTEX_LIGHT}
${GLSL_SURFACE}
${GLSL_NIGHT_V}
${GLSL_TANGENT}
void main() {
  float ton = info.b * ${(1 / TON).toFixed(3)}; int l = int( info.a * 255. + .5 ); vec4 lp = uLayP[ l ]; vec3 N = normalize( normal.xyz ), T, B, d = position - cameraPosition; pkFrame( N, normal.y, normal.w, T, B );
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) );
  highp vec2 at = ( position.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw; vec4 mist = pkFog( d ); vec3 A = max( pkAmbient( N ), 0. ), L = uPk[ ${AT.sun} ].xyz; vec2 sf = uPk[ ${AT.flat} ].xy; float k = lp.y * 2.;
  vUv = vec4( art, uv * .11 ); vWall = vec4( uv * lp.xw, float( l ), 1. / max( lp.z, .05 ) );
  vAmb = vec4( A * ton * ton, mist.a ); vMist = vec4( mist.rgb, info.r ); vBoya = vec3( dot( N, L ), info.g, ton );
  vRel = vec4( ( vec2( T.y, B.y ) * uPk[ ${AT.amb + 1} ].g + vec2( dot( T.xz, sf ), dot( B.xz, sf ) ) * uPk[ ${AT.amb + 2} ].g ) / max( A.g, .02 ) * k, vec2( dot( T, L ), dot( B, L ) ) * k );
  highp vec3 a, b; pkNight( position, at, N.y, vec3( .5 ), A, mist.a, vLamp, vBeam ); pkSunAt( position, N, a, b, false ); vSunN = vec4( a, at.x ); vSunF = vec4( b, at.y );
}`;

/** Boyanın tuttuğu yer: derz (tas < 1) ve lekeli yerler aşınır, dış kenar fırça gibi tırtıklı biter. tas: duvarın kendi parlaklığı (1 ortalama), leke: 0..1 geniş gürültü. */
const GLSL_TUTAR = 'float boyaTutar( float kenar, float yas, float tas, float leke ) { return clamp( ( tas - .3 - yas * leke ) * 5., 0., 1. ) * clamp( ( kenar * 1.5 - leke * .7 - max( 1. - tas, 0. ) * .6 ) * 9., 0., 1. ); }';

const FRAG = /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet; uniform sampler2D uArt;
#ifdef MID
  uniform sampler2D uMacro;
#endif
in highp vec4 vUv, vWall, vSunN, vSunF; in vec4 vAmb, vMist, vRel, vLamp; in highp vec3 vBeam; in vec3 vBoya;
out vec4 outColor;
${GLSL_SURFACE}
${GLSL_SUN2}
${GLSL_NIGHT_F}
${GLSL_TUTAR}
void main() {
  vec4 p = texture( uArt, vUv.xy ), t = texture( uDet, vWall.xyz ); vec2 n = t.ba - .5; float tas = t.r * vWall.w;
  #ifdef MID
    vec4 m = texture( uMacro, vUv.zw ); float leke = m.g * .6 + m.a * .4;
  #else
    float leke = t.g;
  #endif
  vec3 g = p.rgb / max( p.a, .004 ); g *= ( .866 + .134 * g ) * mix( 1., tas, .45 ); // atlas sRGB'dir, ışık karekök uzayında çarpılır
  vec3 L = vAmb.rgb * ( 1. + dot( n, vRel.xy ) ) + uPk[ ${AT.light} ].rgb * ( max( vBoya.x + dot( n, vRel.zw ), 0. ) * pkSun2( vSunN.xyz, vSunF.xyz ) * vBoya.z );
  vec3 c = pkTone( g * sqrt( max( L, 0. ) ) ) * vAmb.a + vMist.rgb;
  if ( uPk[ ${AT.sun} ].w > .01 ) c += g * pkNight( vec2( vSunN.w, vSunF.w ), vLamp, vBeam );
  outColor = vec4( c, p.a * boyaTutar( vMist.w, vBoya.y, tas, leke ) );
}`;

/** Telefon yolu. uber: mats.uber (uberLite); bütün dokuları ve ışık paketini ondan alır. */
export function muralLite(uber, art) {
  const u = uber.uniforms, { LAYERS, MID } = uber.defines; return new THREE.RawShaderMaterial({ ...SET, glslVersion: THREE.GLSL3, name: 'resim', vertexShader: VERT, fragmentShader: FRAG, defines: { LAYERS, ...(MID !== undefined && { MID }) },
    uniforms: { uPk: u.uPk, uSunT: u.uSunT, uDet: u.uDet, uLayP: u.uLayP, uLamps: u.uLamps, uCookie: u.uCookie, uMacro: u.uMacro, uArt: { value: art } } });
}

/** Masaüstü yolu: duvarın kendi malzemesi (materials.js 'uber'), rengi hesaplandıktan sonra üstüne boya gelir. */
export function muralDesk(uber, art) {
  const m = new THREE.MeshStandardMaterial({ ...SET, vertexColors: true, roughness: 0.92, metalness: 0, name: 'resim' }); m.defines = { ...uber.defines }; m.customProgramCacheKey = () => 'jf-resim';
  m.onBeforeCompile = s => {
    uber.onBeforeCompile(s); s.uniforms.uArt = { value: art }; s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 art; attribute vec4 info; varying vec4 vArt; varying float vTon;\nvoid main() { vArt = vec4( art, info.rg ); vTon = info.b * ' + (1 / TON).toFixed(3) + ';');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D uArt; varying vec4 vArt; varying float vTon;\n${GLSL_TUTAR}\nvoid main() {`).replace('// jf-ton-son', `{
      vec4 p = texture2D( uArt, vArt.xy ); vec3 w = vec3( .3, .59, .11 ), g = pow( p.rgb / max( p.a, .004 ), vec3( 2.2 ) ); float tas = sqrt( dot( texture( uLA, vec3( vJfUv * jfP0.xw, vJfL ) ).rgb, w ) / max( dot( textureLod( uLA, vec3( vJfUv * jfP0.xw, vJfL ), 9. ).rgb, w ), .01 ) ), leke = b.g * .6 + b.a * .4;
      diffuseColor = vec4( g * mix( 1., tas * tas, .45 ) * vTon * vTon, p.a * boyaTutar( vArt.z, vArt.w, tas, leke ) ); }`);
  }; return m;
}
