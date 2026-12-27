import * as THREE from 'three';
import { AT, GLSL_LIT, GLSL_NIGHT_F, GLSL_NIGHT_V, GLSL_PACK, GLSL_SUN2, GLSL_SURFACE, GLSL_VERTEX_LIGHT, GLSL_WET_F, GLSL_WET_V, GRADE, PK, SUN_TEX } from './lite-glsl.js';
/**
 * Telefon yolunun yapı malzemesi (duvar, yol, basamak, çatı...). Yalnız dağınık ışık: güneş + gökyüzü.
 * Piksel başına okuma: low 2 (paket doku + güneş haritası), mid 3 (artı ton değişimi), zeminde 4 (artı temas gölgesi).
 *
 * Paket doku: albedo ile normal tek RGBA8 katmanda. R parlaklık (karekök), G renk ekseni, BA normal xy. Bir taş ya da çim dokusunun renkleri
 * uzayda neredeyse bir doğru üstündedir; doğrunun iki ucu katman başına uniformdur, piksel yalnız doğrudaki yerini okur.
 */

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
out highp vec4 vUv, vSunN, vSunF; out mediump vec3 vC0, vC1; out mediump vec4 vMist, vLo, vHi, vRel, vLamp; out highp vec3 vBeam; // vSunN.w, vSunF.w: lamba haritasındaki yer. En çok 14 sıra: Mali 15'ten fazlasını bağlamaz
#ifdef MID
  out highp vec4 vM; out mediump vec4 vWall; // ton değişimi ve temas haritasının yeri; kirin payları
#endif
#ifdef OWN
  out highp vec3 vSunR; // oyuncunun kendi gölgesi
#endif
${GLSL_VERTEX_LIGHT}
${GLSL_SURFACE}
${GLSL_NIGHT_V}
${GLSL_WET_V}
${GLSL_TANGENT}
vec3 rich( vec3 c ) { return c + ( c - dot( c, vec3( .3, .59, .11 ) ) ) * ${((GRADE.sat - 1) * 1.15).toFixed(3)}; } // boyalı ev ve karo toprağa göre daha doygun: renk kentten gelir
void main() {
  int l = int( color.a * 255. + .5 ); vec4 lp = uLayP[ l ], lt = uLayT[ l ]; vec3 N = normalize( normal.xyz ), T, B, C = color.rgb * 1.2247449, d = position - cameraPosition; pkFrame( N, normal.y, normal.w, T, B );
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) );
  float dist = length( d ); vUv = vec4( uv * lp.xw, 2.2 * smoothstep( .13, .3, dist * uPk[ ${AT.lift} ].z * lt.z ) - ( lt.w > 1.5 ? 1. - smoothstep( 3., 9., dist ) : 0. ), float( l ) ); // z: eksi ise yakın ayrıntının payı (toprak parkur: dokusu iridir, tekerin dibinde bulanırdı); artı ise basamak çizgileri ekranda birkaç piksele inince doku bulanıklaşır, yoksa merdiven kaynaşır; w: katman
  highp vec2 at = ( position.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw; float up = 1. - abs( N.y ), hb = position.y - textureLod( uHeight, at, 0. ).r;
  #ifdef OWN
    highp vec4 q = vec4( position + N * uPk[ ${AT.lift} ].x, 1. ), n = vec4( dot( uPk[ ${AT.near} ], q ), dot( uPk[ ${AT.near + 1} ], q ), dot( uPk[ ${AT.near + 2} ], q ), 1. );
    vSunR = uPk[ ${AT.riderOn} ].w > 0. ? vec3( dot( uPk[ ${AT.rider} ], n ), dot( uPk[ ${AT.rider + 1} ], n ), dot( uPk[ ${AT.rider + 2} ], n ) ) : vec3( 9. );
  #endif
  #ifdef MID
    vM = vec4( up > .6 ? vec2( ( position.x + position.z ) * .075, position.y * .021 ) : position.xz * .034, lt.w > .5 ? at : vec2( 0. ) ); // sürülmeyen yüz temas haritasının boş köşesini okur
    vWall = vec4( lt.x * .55, lt.y * mix( .5, 1., up ), up > .3 ? .72 - hb * .85 : -1., up > .3 ? .9 : 0. ); // ton payı, akıntı ve leke payı, dip tozu: duvarın dibinde başlar, bir metrede biter
  #else // düşük ayarda ton değişimi köşeden köşeye geçer: piksel başına okuma yok
    vec4 m = textureLod( uMacro, position.xz * .021 + position.y * .013, 1. ); C *= 1. + ( ( m.r - .5 ) * .7 + ( m.g - .5 ) * .5 ) * lt.x; C *= mix( vec3( 1. ), mix( vec3( .8, .74, .68 ), vec3( 1. ), smoothstep( -.2, 2.2, hb ) ), up * ( 1. - lt.w ) );
  #endif
  float soak = pkSoak( N ); C *= 1. - .4 * soak; // ıslak taş koyudur
  vC0 = rich( uLayC[ l * 2 ] * C ); vC1 = rich( uLayC[ l * 2 + 1 ] * C ) - vC0;
  vec4 mist = pkFog( d ); vec3 A = max( pkAmbient( N ), 0. ), L = uPk[ ${AT.sun} ].xyz, mean = lp.z * max( vC0 + vC1 * .5, 0. ); vMist = vec4( mist.rgb, pkMirror( N, d, soak, mist.a ) ); pkSurface( mean, A, mist.a, vLo, vHi ); float k = lp.y * 2.;
  vec2 sf = uPk[ ${AT.flat} ].xy; // gölgede de kabartma okunur: gökyüzü yukarıdan, sıçrayan ışık güneş yanından
  vRel = vec4( ( vec2( T.y, B.y ) * uPk[ ${AT.amb + 1} ].g + vec2( dot( T.xz, sf ), dot( B.xz, sf ) ) * uPk[ ${AT.amb + 2} ].g ) / max( A.g, .02 ) * k, vec2( dot( T, L ), dot( B, L ) ) * k * vLo.w ); // ışık yönü dokunun ekseninde: kabartma tek iç çarpım
  vLo.w *= dot( N, L ) + ( 1.4 + 3. * soak ) * lp.z * pkSheen( N, d ) / max( dot( mean * mean, vec3( .3, .59, .11 ) ), .02 ); // alçak güneşe karşı ılık parıltı da aynı sayıya girer
  highp vec3 a, b; pkNight( position, at, N.y, mean, A, mist.a, vLamp, vBeam ); pkSunAt( position, N, a, b, false ); vSunN = vec4( a, at.x ); vSunF = vec4( b, at.y );
}`;

const FRAG = /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet;
in highp vec4 vUv, vSunN, vSunF; in vec3 vC0, vC1; in vec4 vMist, vLo, vHi, vRel, vLamp; in highp vec3 vBeam;
#ifdef MID
  in highp vec4 vM; in vec4 vWall; uniform sampler2D uMacro, uContact;
#endif
#ifdef OWN
  in highp vec3 vSunR;
#endif
out vec4 outColor;
${GLSL_SUN2}
${GLSL_LIT}
${GLSL_NIGHT_F}
${GLSL_WET_F}
void main() {
  vec4 t = texture( uDet, vUv.xyw, max( vUv.z, 0. ) ); vec2 n = t.ba - .5;
  #ifdef MID
    if ( vUv.z < - .02 ) { vec4 f = texture( uDet, vec3( vUv.xy * vec2( 3.4, 6.8 ), 1. ) ); t.r *= 1. - ( f.r - .68 ) * vUv.z * .55; n -= ( f.ba - .5 ) * vUv.z * .5; } // 1: toprak katmanı
  #endif
  vec3 g = t.r * ( vC0 + vC1 * t.g ); float s = pkSun2( vSunN.xyz, vSunF.xyz ), pool = .25;
  #ifdef OWN
    highp vec2 r = abs( vSunR.xy - .5 ); if ( max( r.x, r.y ) < .49 ) s = min( s, textureLod( uSunT[ 2 ], vSunR, 0. ) );
  #endif
  #ifdef MID
    // Tekrar desenini kıran ton değişimi; aynı okumadan duvarda akıntı izi ve dip tozu, meydanda ayak izi lekesi. Sürülen zeminde duvar, direk ve ağaç dipleri loştur (contact-bake.js)
    vec4 m = texture( uMacro, vM.xy ); float tone = 1. + ( m.r + m.g * .8 - .9 ) * vWall.x - textureLod( uContact, vM.zw, 0. ).r * .5;
    pool = clamp( ( m.b * .9 + m.r * .35 - .68 ) * 9., 0., 1. ); // yağmurda su çukurda birikir
    g = mix( g * tone, vec3( .53, .47, .39 ), clamp( ( m.g * .7 + m.b * .4 - .5 ) * vWall.y + max( vWall.z + ( m.a - .5 ) * vWall.w, 0. ), 0., .5 ) );
  #endif
  vec3 L = pkLit( vLo, vHi, 1. + dot( n, vRel.xy ) + max( vLo.w + dot( n, vRel.zw ), 0. ) * s );
  vec3 N = vec3( 0. ); if ( uPk[ ${AT.sun} ].w > .01 ) L += N = pkNight( vec2( vSunN.w, vSunF.w ), vLamp, vBeam );
  outColor = vec4( g * L + vMist.rgb, 1. ); if ( vMist.w > .004 ) outColor.rgb = pkWet( outColor.rgb, vMist.w * ( 1. + dot( n, vec2( 1.6 ) ) * ( 1. - pool ) ), pool, N );
}`;

/**
 * detail: paket doku dizisi. P: katman başına (1/en, kabartma, dokunun ortalama parlaklığı, 1/boy). C: renk ekseninin iki ucu (katman başına iki Vector3).
 * T: katman başına (ton değişimi payı, akıntı izi payı, metredeki enine çizgi sayısı: yalnız basamakta, üstünde sürülen zemin mi: temas gölgesini o okur). mid: ton değişimi okuması ve oyuncunun kendi gölgesi açık.
 */
export function uberLite({ detail, P, C, T, mid, shared }) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, name: 'dunya', vertexShader: VERT, fragmentShader: FRAG, defines: { LAYERS: P.length, ...(mid ? { MID: '' } : {}), ...(shared.own ? { OWN: '' } : {}) },
    uniforms: {
      uPk: { value: PK }, uSunT: { value: SUN_TEX }, uDet: { value: detail }, uLayP: { value: P }, uLayT: { value: T }, uLayC: { value: C },
      uMacro: shared.uMacro, uHeight: shared.uHeight, uLamps: shared.uLamps, uCookie: shared.uCookie, uContact: shared.uContact,
    },
  });
}
