import * as THREE from 'three';
import { AT, GLSL_LIT, GLSL_NIGHT_F, GLSL_NIGHT_V, GLSL_PACK, GLSL_SUN2, GLSL_SURFACE, GLSL_VERTEX_LIGHT, GLSL_WET_F, GLSL_WET_V, PK, SUN_TEX } from './lite-glsl.js';
/**
 * Telefon arazisinin malzemesi. Piksel: zemin haritası + çoğu yerde bir, geçişlerde iki ayrıntı okuması + güneş haritası; ışık köşede biter (lite-glsl.js pkSurface).
 * Harita ve köşe boyası ground-bake.js'ten gelir. En çok 14 değişken sırası: Mali 15'ten fazlasını bağlamaz.
 */
const VERT = /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 normal; in vec4 aLay; in vec4 aSoft; in vec4 aHard; // aSoft.a: sert zemin payı, aHard.a: 1 ise oynanan alanın dışı (renk köşeden)
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition; uniform sampler2D uMacro; uniform vec4 uGroundBox;
${GLSL_PACK}
out highp vec4 vP, vBeam; out highp vec3 vSunN, vSunF; /* vP.w: ıslak yerin yansıması */ flat out highp vec4 vQ; flat out mediump vec3 vL; out mediump vec4 vLo, vHi, vMist, vIn, vDiff, vA, vLamp;
#ifdef OWN
  out highp vec3 vSunR; // oyuncunun kendi gölgesi
#endif
${GLSL_VERTEX_LIGHT}
${GLSL_SURFACE}
${GLSL_NIGHT_V}
${GLSL_WET_V}
void main() {
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); vec3 N = normalize( normal.xyz ), L = uPk[ ${AT.sun} ].xyz, d = position - cameraPosition, S = aSoft.rgb, H = aHard.rgb; float dist = length( d ), share = aSoft.a, outer = aHard.a;
  int f = int( aLay.w + .5 ), side = int( aLay.y + .5 ) >> 3; vL = mod( aLay.xyz, 8. ); // üçgenin bütün katmanları tek yönden kaplanır: üstten, dik yüzde yandan
  vP = vec4( ( position.xz - uGroundBox.xy ) * uGroundBox.zw, position.y, 0. ); vec2 size = 1. / uGroundBox.zw; vQ = side == 0 ? vec4( size.x, 0., size.y, 0. ) : side == 1 ? vec4( 0., size.y, 0., 1. ) : vec4( size.x, 0., 0., 1. );
  // vIn: oynanan alanın dışında renk haritadan değil köşeden. vDiff: sert ile yumuşağın renk farkı, haritada bulanık duran kenarı yakında keskinleştirir; w ayrıntının payı
  vec3 mean = mix( S, H, share ); vIn = vec4( mean * outer, 1. - outer ); vDiff = vec4( ( H - S ) * max( 1. - smoothstep( 40., 90., dist ), outer ), mix( float( ( f >> 1 ) & 1 ), float( ( f >> 2 ) & 1 ), share ) );
  vec4 m = textureLod( uMacro, position.xz * .021, 0. ); float swash = .32 + .16 * sin( uPk[ ${AT.flat} ].w * .55 + m.r * 16. ), wet = ( .28 - position.y + swash ) * 2.5;
  vA = vec4( share * outer, mix( 8., 2.4, smoothstep( 8., 55., dist ) ), wet, float( f & 1 ) ); // alan dışındaki sert pay, kenarın keskinliği, ıslaklık, tek kalan köşe
  vec4 mist = pkFog( d ); vP.w = pkMirror( N, d, uPk[ ${AT.wet} ].w, mist.a ) * ( .4 + .6 * share ); vec3 A = max( pkAmbient( N ), 0. ); pkSurface( mean, A, mist.a, vLo, vHi );
  vec2 T = ( side == 0 ? L.xz * N.y : side == 1 ? L.zy : L.xy ) * vLo.w; vMist = vec4( mist.rgb + clamp( wet, 0., 1. ) * .07 * mist.a * uPk[ ${AT.horizon} ].rgb, T.x ); // kabartmanın ışığı; ıslak kum göğü hafifçe yansıtır
  vLo.w *= dot( N, L ) + ( 1.4 + 2.5 * uPk[ ${AT.wet} ].w * share ) * pkSheen( N, d ) / max( dot( mean, vec3( .3, .59, .11 ) ), .1 ); highp vec3 beam; pkNight( position, vP.xy, N.y, mean, A, mist.a, vLamp, beam ); vBeam = vec4( beam, T.y ); pkSunAt( position, N, vSunN, vSunF, false );
  #ifdef OWN
    highp vec4 n = vec4( vSunN, 1. ); vSunR = uPk[ ${AT.riderOn} ].w > 0. ? vec3( dot( uPk[ ${AT.rider} ], n ), dot( uPk[ ${AT.rider + 1} ], n ), dot( uPk[ ${AT.rider + 2} ], n ) ) : vec3( 9. );
  #endif
}`;
const FRAG = own => /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet; uniform sampler2D uGround, uMacro; uniform highp vec4 uLay[ 8 ]; uniform vec2 uFar[ 8 ];
in highp vec4 vP, vBeam; in highp vec3 vSunN, vSunF; flat in highp vec4 vQ; flat in vec3 vL; in vec4 vLo, vHi, vMist, vIn, vDiff, vA, vLamp; ${own ? 'in highp vec3 vSunR; ' : ''}out vec4 outColor;
${GLSL_SUN2}
${GLSL_LIT}
${GLSL_NIGHT_F}
${GLSL_WET_F}
/**
 * Uzak (16-26 m arasında yakından devralır): aynı doku döndürülmüş ve birkaç kat iri okunur. Kendi boyunda dokunun hepsi bir piksele sığar ve yamaç boyanmış
 * bir çarşafa dönerdi. f: ( benek payı, büyütme ), katmanınkidir. Bir katmanın ayrıntısı: parlaklık, kabartma, sıcaklık (gri taşla kahverengi toprak ayrışsın). l: (1/en, 1/ortalama parlaklık, kabartma, renk). */
vec3 det( highp vec2 u, float k, highp vec4 l ) { vec4 p = texture( uDet, vec3( u, k ) ); return vec3( p.r * l.y, dot( p.ba - .5, vec2( vMist.w, vBeam.w ) ) * l.z, ( p.g - .5 ) * l.w ); }
void main() {
  highp vec2 q = vec2( dot( vP.xy, vQ.xy ), dot( vP.yz, vQ.zw ) ); vec4 b = texture( uGround, vP.xy ), m = texture( uMacro, q * .17 ); float a = b.a * vIn.w + vA.x; // m: yarım ile iki metrelik tonlar
  if ( uFar[ int( vL.y ) ].y > 0. ) a += ( m.a * .55 + m.g * .45 - .5 ) * ( 1. - abs( a * 2. - 1. ) ) * clamp( ( vA.y - 2.4 ) * .3, 0., 1. ); // otla toprak yolun sınırı fırçayla çekilmiş gibi durmasın: dil dil sokulur; taş döşemenin kenarı düz kalır
  float k = clamp( ( a - .5 ) * vA.y + .5, 0., 1. ), t = k * clamp( vA.w * 1.43 - .21, 0., 1. );
  // Ağırlığı olan katman okunur: çoğu pikselde bir, geçişlerde iki. Doku yeri dallanmadan önce hesaplanır; dalın sınırında katkı zaten sıfıra yakındır
  highp vec4 A = uLay[ int( vL.x ) ], B = uLay[ int( vL.y ) ], C = uLay[ int( vL.z ) ]; highp vec2 ua = q * A.x, ub = q * B.x, uc = q * C.x; vec3 o = vec3( 1., 0., 0. ), h = o;
  vec2 F = uFar[ int( vL.x ) ]; float w = F.y > 0. ? clamp( ( 7.55 - vA.y ) * .72, 0., 1. ) : 0.; highp vec2 uf = mat2( .8, .6, - .6, .8 ) * ua * F.y;
  if ( k < .98 ) { if ( w < .98 ) o = det( ua, vL.x, A ); if ( w > .02 ) o = mix( o, det( uf, vL.x, A ), w ); }
  if ( k > .02 ) {
    h = det( ub, vL.y, B );
    if ( t > .02 ) h = mix( h, det( uc, vL.z, C ), t / k );
    o = mix( o, h, clamp( k + ( h.x - o.x ) * ( k - k * k ) * 2.5, 0., 1. ) ); // yüksek olan üstte kalır: taş çimden çıkar, ot taşın arasından
  }
  o = mix( vec3( 1., 0., 0. ), o, vDiff.w ); vec3 g = ( b.rgb * vIn.w + vIn.rgb + vDiff.rgb * ( k - a ) ) * ( ( vec3( .15, - .04, - .3 ) * o.z + 1. ) * ( o.x - clamp( vA.z, 0., 1. ) * .42 * o.x ) );
  g *= 1. + ( ( m.g - .5 ) * .3 + ( m.r - .5 ) * vec3( .24, .06, - .14 ) ) * ( F.x - F.x * .6 * k );
  float pool = clamp( ( m.r * .6 + m.b * .6 - .64 ) * 9., 0., 1. ); g *= 1. - uPk[ ${AT.wet} ].w * .38;
  if ( vIn.w < .5 ) { m = texture( uMacro, vP.xy * vec2( 7.74, 10.4 ) ); g *= 1. + ( m.r - .5 ) * vec3( .4, .25, .2 ) + ( m.g - .5 ) * .18 + ( m.a - .5 ) * .22; } // oynanan alanın dışında köşeler seyrek: öbek öbek ton burada verilir
  float s = pkSun2( vSunN, vSunF ); ${own ? 'highp vec2 r = abs( vSunR.xy - .5 ); if ( max( r.x, r.y ) < .49 ) s = min( s, textureLod( uSunT[ 2 ], vSunR, 0. ) );' : ''}
  vec3 L = pkLit( vLo, vHi, 1. + o.y * .12 + max( vLo.w + o.y, 0. ) * s );
  vec3 N = vec3( 0. ); if ( uPk[ ${AT.sun} ].w > .01 ) L += N = pkNight( vP.xy, vLamp, vBeam.xyz );
  outColor = vec4( pkVivid( g ) * L + vMist.rgb, 1. ); if ( vP.w > .004 ) outColor.rgb = pkWet( outColor.rgb, vP.w * ( .8 + .4 * o.x ), pool, N );
}`;
/** Ayrıntı dokusunun renk ekseni gri taştan kahverengi toprağa uzanır; katmanınki bu ortak yöne ne kadar uyuyorsa o kadar pay alır. */
/** Yumuşak katmanın benek payı ve uzakta büyütmesi (0: kendi boyunda kalır). Kum neredeyse tek renktir: aynı benek kumsalda kamuflaj gibi dururdu. */
const FAR = { grass: [1, 0.29], dirt: [0.7, 0.35], trail: [0.6, 0.35], rock: [0.7, 0.33], sand: [0.16, 0] };
const WARM = [0.15, -0.04, -0.3], warmth = l => { const d = WARM.map((_, k) => (l.c1[k] - l.c0[k]) * l.mean / l.avg[k]); return d.reduce((s, v, k) => s + v * WARM[k], 0) / WARM.reduce((s, v) => s + v * v, 0); };

/** ground: mats.ground (materials.js createLite). Dönen: { material, map: zemin haritası (RGBA8), hesaplanınca fill({ W, H, base }) ile yerine oturur }. */
export function groundMaterial({ ground, shared, box }) {
  const t = new THREE.DataTexture(null, 1, 1); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; if (ground.phone === 'mid') t.anisotropy = 2;
  shared.uGround.value = t; shared.uGroundBox.value.set(...box);
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, name: 'arazi', vertexShader: VERT, fragmentShader: FRAG(shared.own), defines: shared.own ? { OWN: '' } : {},
    uniforms: {
      uPk: { value: PK }, uSunT: { value: SUN_TEX }, uDet: { value: ground.detail }, uGround: shared.uGround, uGroundBox: shared.uGroundBox, uMacro: shared.uMacro, uLamps: shared.uLamps, uCookie: shared.uCookie,
      uFar: { value: ground.layers.map(l => new THREE.Vector2(...(FAR[l.name] || [0.5, 0]))) },
      uLay: { value: ground.layers.map(l => new THREE.Vector4(l.scale, 1 / l.mean, l.n * 2, warmth(l))) },
    },
  });
  return { material, map: t, fill({ W, H, base }) { t.image = { data: base, width: W, height: H }; t.needsUpdate = true; } };
}
