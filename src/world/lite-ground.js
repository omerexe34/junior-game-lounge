import * as THREE from 'three';
import { AT, GLSL_LAMP, GLSL_OUT, GLSL_PACK, GLSL_VERTEX_LIGHT, PK, SUN_TEX, glslSun } from './lite-glsl.js';
/** Telefon arazisinin malzemesi. Piksel: zemin haritası + çoğu yerde bir, geçişlerde iki ayrıntı okuması + güneş haritası. Harita ve köşe boyası ground-bake.js'ten gelir. */
const VERT = /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 normal; in vec4 aLay; in vec4 aSoft; in vec4 aHard; // aSoft.a: sert zemin payı, aHard.a: 1 ise oynanan alanın dışı (renk köşeden)
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition; uniform sampler2D uMacro;
${GLSL_PACK}
out highp vec3 vP, vSunN, vSunF; flat out highp vec3 vL; out mediump vec4 vFog, vS, vLit, vEdge, vAmb; out mediump vec3 vSoft, vHard, vW;
${GLSL_VERTEX_LIGHT}
void main() {
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); vec3 N = normalize( normal.xyz ), L = uPk[ ${AT.sun} ].xyz, d = position - cameraPosition; float dist = length( d );
  int f = int( aLay.w + .5 ); vL = aLay.xyz; vW = vec3( float( f & 1 ), float( ( f >> 1 ) & 1 ), float( ( f >> 2 ) & 1 ) );
  vS = vec4( dot( N, L ), L.xz * N.y, mix( 8., 2.4, smoothstep( 8., 55., dist ) ) ); // güneş açısı, üstten kaplanan katmanın teğet ışığı, yol kenarının keskinliği
  vLit = vec4( L.zy, L.xy ); // yandan kaplanan kayanın teğet ışığı (x ve z yönü)
  vec4 m = textureLod( uMacro, position.xz * .021, 0. ); float swash = .32 + .16 * sin( uPk[ ${AT.flat} ].w * .55 + m.r * 16. );
  vEdge = vec4( position.y - swash, aHard.a, aSoft.a, 1. - smoothstep( 40., 90., dist ) ); // ıslaklık yüksekliği, alan dışı, sert pay, köşe rengi yalnız yakında
  vAmb = vec4( pkAmbient( N ), pkSheen( N, d ) ); vSoft = aSoft.rgb; vHard = aHard.rgb; vFog = pkFog( d ); vP = position; pkSunAt( position, N, vSunN, vSunF, false );
}`;
const FRAG = mid => /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet; uniform sampler2D uGround, uMacro; uniform highp vec4 uLay[ 8 ]; uniform highp vec4 uGroundBox;
in highp vec3 vP, vSunN, vSunF; flat in highp vec3 vL; in vec4 vFog, vS, vLit, vEdge, vAmb; in vec3 vSoft, vHard, vW; out vec4 outColor;
${glslSun(mid)}
${GLSL_LAMP}
${GLSL_OUT}
void main() {
  vec4 b = texture( uGround, ( vP.xz - uGroundBox.xy ) * uGroundBox.zw ); float a = mix( b.a, vEdge.z, vEdge.y ), k = clamp( ( a - .5 ) * vS.w + .5, 0., 1. ), t = k * smoothstep( .15, .85, vW.x );
  // Ağırlığı olan katman okunur: çoğu pikselde bir, geçişlerde iki. Doku yeri dallanmadan önce hesaplanır; dalın sınırında katkı zaten sıfıra yakındır
  int la = int( vL.x + .5 ), lb = int( vL.y + .5 ), lc = int( vL.z + .5 ), xa = la >> 3, xb = lb >> 3, xc = lc >> 3; la &= 7; lb &= 7; lc &= 7; mediump vec4 A = uLay[ la ], B = uLay[ lb ], C = uLay[ lc ]; vec3 w = vec3( 1. - k, k - t, t ), o = vec3( 0. );
  highp vec2 ua = ( xa == 0 ? vP.xz : xa == 1 ? vP.zy : vP.xy ) * uLay[ la ].x, ub = ( xb == 0 ? vP.xz : xb == 1 ? vP.zy : vP.xy ) * uLay[ lb ].x, uc = ( xc == 0 ? vP.xz : xc == 1 ? vP.zy : vP.xy ) * uLay[ lc ].x;
  if ( w.x > .02 ) { vec4 p = texture( uDet, vec3( ua, float( la ) ) ); float h = p.r * A.y, f = w.x * w.x * ( .1 + h ); o += vec3( mix( 1., h, vW.y ), dot( p.ba - .5, xa == 0 ? vS.yz : xa == 1 ? vLit.xy : vLit.zw ) * A.z * vW.y, 1. ) * f; }
  if ( w.y > .02 ) { vec4 p = texture( uDet, vec3( ub, float( lb ) ) ); float h = p.r * B.y, f = w.y * w.y * ( .1 + h ); o += vec3( mix( 1., h, vW.z ), dot( p.ba - .5, xb == 0 ? vS.yz : xb == 1 ? vLit.xy : vLit.zw ) * B.z * vW.z, 1. ) * f; }
  if ( w.z > .02 ) { vec4 p = texture( uDet, vec3( uc, float( lc ) ) ); float h = p.r * C.y, f = w.z * w.z * ( .1 + h ); o += vec3( mix( 1., h, vW.z ), dot( p.ba - .5, xc == 0 ? vS.yz : xc == 1 ? vLit.xy : vLit.zw ) * C.z * vW.z, 1. ) * f; }
  vec3 g = b.rgb; float seam = min( min( 1., a * ( 1. - a ) * 8. ) * vEdge.w + vEdge.y, 1. );
  if ( seam > .01 ) { // kenarda renk köşeden gelir (keskin çizgi), parlaklığı yine haritadan: temas gölgesi ve ton değişimi yol kenarında da sürer
    vec3 e = mix( vSoft, vHard, k ), l = vec3( .3, .55, .15 ); g = mix( g, e * mix( clamp( dot( b.rgb, l ) / max( dot( mix( vSoft, vHard, b.a ), l ), .05 ), .4, 1.2 ), 1., vEdge.y ), seam ); }
  o.xy /= max( o.z, 1e-3 ); g *= o.x; g *= g;
  if ( vEdge.y > .5 ) { vec4 m = texture( uMacro, vP.xz * .0121 ); g *= 1. + ( m.r - .5 ) * vec3( 1., .62, .5 ) + ( m.g - .5 ) * .4; } // oynanan alanın dışında köşeler seyrek: öbek öbek ton burada verilir
  float wet = smoothstep( .28, - .12, vEdge.x ); g *= mix( vec3( 1. ), vec3( .6, .58, .56 ), wet );
  float s = pkSun( vSunN, vSunF ); vec3 li = vAmb.rgb + uPk[ ${AT.light} ].rgb * ( max( vS.x + o.y, 0. ) * s ); if ( uPk[ ${AT.sun} ].w > .01 ) li += pkLamp( vP, 1. );
  outColor = vec4( pkOut( g * li + uPk[ ${AT.light} ].rgb * ( vAmb.a * s * o.x * o.x ) + uPk[ ${AT.amb} ].w + wet * .07 * uPk[ ${AT.horizon} ].rgb ) * vFog.a + vFog.rgb, 1. );
}`;

/** ground: mats.ground (materials.js createLite). Dönen: { material, map: zemin haritası (RGBA8), hesaplanınca fill({ W, H, base }) ile yerine oturur }. */
export function groundMaterial({ ground, shared, box }) {
  const t = new THREE.DataTexture(null, 1, 1); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; if (ground.phone === 'mid') t.anisotropy = 2;
  const mid = ground.phone === 'mid'; shared.uGround.value = t; shared.uGroundBox.value.set(...box);
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, name: 'arazi', vertexShader: VERT, fragmentShader: FRAG(mid),
    uniforms: {
      uPk: { value: PK }, uSunT: { value: SUN_TEX }, uDet: { value: ground.detail }, uGround: shared.uGround, uGroundBox: shared.uGroundBox, uMacro: shared.uMacro, uLamps: shared.uLamps,
      uLay: { value: ground.layers.map(l => new THREE.Vector4(l.scale, 1 / l.mean, l.n * 2.3, 0)) },
    },
  });
  return { material, map: t, fill({ W, H, base }) { t.image = { data: base, width: W, height: H }; t.needsUpdate = true; } };
}
