import * as THREE from 'three';
import { CONTACT_TINT } from './contact-bake.js';
import { AT, GLSL_LAMP, GLSL_OUT, GLSL_PACK, GLSL_VERTEX_LIGHT, SUN_TEX, PK, glslSun } from './lite-glsl.js';
/**
 * Telefon yolunun yapı malzemesi (duvar, yol, basamak, çatı...). Yalnız dağınık ışık: güneş + gökyüzü.
 * Piksel başına okuma: low 2 (paket doku + güneş haritası), mid 3 (artı ton değişimi), zeminde 4 (artı temas gölgesi).
 *
 * Paket doku: albedo ile normal tek RGBA8 katmanda. R parlaklık (karekök), G renk ekseni, BA normal xy. Bir taş ya da çim dokusunun renkleri
 * uzayda neredeyse bir doğru üstündedir; doğrunun iki ucu katman başına uniformdur, piksel yalnız doğrudaki yerini okur.
 */

/** sRGB bayt → doğrusal rengin karekökü. */

/** Köşede teğet çatısı; aynı kural weave.js tangentBase'dedir. */
export const GLSL_TANGENT = /* glsl */`
void pkFrame( vec3 n, float raw, float w, out vec3 T, out vec3 B ) {
  vec3 t = normalize( abs( raw ) > .9 ? vec3( 1., 0., 0. ) - n * n.x : vec3( n.z, 0., - n.x ) ), b = cross( n, t ); float a = ( abs( w ) * 127. - 1. ) * .0498666; T = t * cos( a ) + b * sin( a ); B = cross( n, T ) * ( w < 0. ? - 1. : 1. );
}`;

const VERT = /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 normal; in vec2 uv; in vec4 color;
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
${GLSL_PACK}
uniform vec4 uLayP[ LAYERS ], uLayT[ LAYERS ]; uniform vec3 uLayC[ LAYERS * 2 ]; uniform sampler2D uHeight, uMacro;
out highp vec4 vUv; flat out highp float vL; out mediump vec3 vC0, vC1, vSn, vUt; out mediump vec4 vFog, vAmb; out highp vec3 vP, vSunN, vSunF;
#ifdef MID
  out highp vec2 vM; out mediump vec4 vWall; // ton değişimi payı, akıntı izi payı, yataylık, zeminden yükseklik
#endif
${GLSL_VERTEX_LIGHT}
${GLSL_TANGENT}
void main() {
  int l = int( color.a * 255. + .5 ); vec4 lp = uLayP[ l ]; vec3 N = normalize( normal.xyz ), T, B, C = color.rgb * 1.2247449; pkFrame( N, normal.y, normal.w, T, B );
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); vL = float( l );
  vUv = vec4( uv * lp.xw, 2.2 * smoothstep( .13, .3, length( position - cameraPosition ) * uPk[ ${AT.lift} ].z * uLayT[ l ].z ), uLayT[ l ].w ); // z: basamak çizgileri ekranda birkaç piksele inince doku bulanıklaşır, yoksa merdiven kaynaşır; w: üstünde sürülen zemin
  float up = 1. - abs( N.y ), hb = position.y - textureLod( uHeight, ( position.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw, 0. ).r;
  vec3 A = pkAmbient( N ), L = uPk[ ${AT.sun} ].xyz; vAmb = vec4( A, pkSheen( N, position - cameraPosition ) ); float k = lp.y * 2.;
  vSn = vec3( dot( N, L ), vec2( dot( T, L ), dot( B, L ) ) * k ); // ışık yönü dokunun ekseninde: kabartma tek iç çarpım
  vec2 sf = uPk[ ${AT.flat} ].xy; // gölgede de kabartma okunur: gökyüzü yukarıdan, sıçrayan ışık güneş yanından
  vUt = vec3( ( vec2( T.y, B.y ) * uPk[ ${AT.amb + 1} ].g + vec2( dot( T.xz, sf ), dot( B.xz, sf ) ) * uPk[ ${AT.amb + 2} ].g ) / max( A.g, .02 ) * k, N.y );
  #ifdef MID
    vWall = vec4( uLayT[ l ].x, uLayT[ l ].y * up, max( 1. - up, uLayT[ l ].w ), hb ); vM = up > .6 ? vec2( ( position.x + position.z ) * .075, position.y * .021 ) : position.xz * .034;
  #else // düşük ayarda ton değişimi köşeden köşeye geçer: piksel başına okuma yok
    vec4 m = textureLod( uMacro, position.xz * .021 + position.y * .013, 1. ); C *= 1. + ( ( m.r - .5 ) * .7 + ( m.g - .5 ) * .5 ) * lp.z; C *= mix( vec3( 1. ), mix( vec3( .8, .74, .68 ), vec3( 1. ), smoothstep( -.2, 2.2, hb ) ), up * ( 1. - uLayT[ l ].w ) );
  #endif
  vC0 = uLayC[ l * 2 ] * C; vC1 = ( uLayC[ l * 2 + 1 ] - uLayC[ l * 2 ] ) * C;
  vFog = pkFog( position - cameraPosition ); vP = position; pkSunAt( position, N, vSunN, vSunF, false );
}`;

const FRAG = rider => /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet; uniform sampler2D uMacro;
in highp vec4 vUv; flat in highp float vL; in vec3 vC0, vC1, vSn, vUt; in vec4 vFog, vAmb; in highp vec3 vP, vSunN, vSunF;
#ifdef MID
  in highp vec2 vM; in vec4 vWall; uniform sampler2D uContact;
#endif
out vec4 outColor;
${glslSun(rider)}
${GLSL_LAMP}
${GLSL_OUT}
void main() {
  vec4 t = texture( uDet, vec3( vUv.xy, vL ), vUv.z ); vec2 n = t.ba - .5; vec3 g = t.r * ( vC0 + vC1 * t.g ); g *= g;
  #ifdef MID // tekrar desenini kıran ton değişimi, duvarda akıntı izi ve dibinde toz: tek okuma
    vec4 m = texture( uMacro, vM ); float v = ( ( m.r - .5 ) * 1.1 + ( m.g - .5 ) * .9 ) * vWall.x; g *= 1. + v * vec3( 1.12, 1., .82 );
    g *= mix( vec3( 1. ), vec3( .84, .79, .7 ), smoothstep( .5, .86, m.g * .7 + m.b * .4 ) * vWall.y );
    g *= mix( vec3( .66, .59, .52 ), vec3( 1. ), min( 1., smoothstep( - .1, 1.15, vWall.w + ( m.a - .5 ) * .9 ) + vWall.z ) );
    if ( vUv.w > .5 ) g *= 1. - textureLod( uContact, ( vP.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw, 0. ).r * vec3( ${CONTACT_TINT.map(v => v.toFixed(2)).join(', ')} ); // duvar, direk ve ağaç dipleri (contact-bake.js)
  #endif
  float s = pkSun( vSunN, vSunF ); vec3 li = vAmb.rgb * ( 1. + dot( n, vUt.xy ) ) + uPk[ ${AT.light} ].rgb * ( max( vSn.x + dot( n, vSn.yz ), 0. ) * s );
  if ( uPk[ ${AT.sun} ].w > .01 ) li += pkLamp( vP, vUt.z );
  outColor = vec4( pkOut( g * li + uPk[ ${AT.light} ].rgb * ( vAmb.a * s * t.r * 1.4 ) + uPk[ ${AT.amb} ].w ) * vFog.a + vFog.rgb, 1. );
}`;

/**
 * detail: paket doku dizisi. P: katman başına (1/en, kabartma, ton payı, 1/boy). C: renk ekseninin iki ucu (katman başına iki Vector3).
 * T: katman başına (ton değişimi payı, akıntı izi payı, metredeki enine çizgi sayısı: yalnız basamakta, üstünde sürülen zemin mi: temas gölgesini o okur). mid: ton değişimi okuması ve oyuncunun kendi gölgesi açık.
 */
export function uberLite({ detail, P, C, T, mid, shared }) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, name: 'dunya', vertexShader: VERT, fragmentShader: FRAG(mid), defines: { LAYERS: P.length, ...(mid ? { MID: '' } : {}) },
    uniforms: {
      uPk: { value: PK }, uSunT: { value: SUN_TEX }, uDet: { value: detail }, uLayP: { value: P }, uLayT: { value: T }, uLayC: { value: C },
      uMacro: shared.uMacro, uHeight: shared.uHeight, uLamps: shared.uLamps, uContact: shared.uContact,
    },
  });
}
