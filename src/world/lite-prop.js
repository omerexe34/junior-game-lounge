import { AT, GLSL_BEAM, GLSL_OCT, GLSL_OUT, GLSL_PACK, PK, SUN_TEX } from './lite-glsl.js';
import { skyMap } from './lite-env.js';
/**
 * Telefonda dünya eşyasının (sürü, bitki, afiş, canlı, tabela, boya, cam, işaret) ince piksel gölgelendiricisi. Aydınlatma, ton eğrisi ve sis köşede biter;
 * köşeden iki hazır ekran rengi gelir: vLo gölgede görünen, vHi güneşin buna eklediği. Pikselde yalnız doku ile gölge haritası okunur ve ikisi çarpılıp
 * toplanır. Köşe kodu (sürü okuması, salınım, kemik) three'nin malzemesine takılı kalır; three'nin uzun piksel gövdesi hiç derlenmez.
 *
 * Doku ekran renginde okunur (colorSpace verilmez): köşedeki oran orta parlaklıkta (MEAN) hesaplanır, dokunun koyusunda ve açığında sapma en çok %3'tür.
 */
const MEAN = 0.2, shown = v => 1.055 * v ** (1 / 2.4) - 0.055;
/** Pikselin önünde duran gölge: yakın haritanın içindeyse o, değilse bütün dünyanınki. İkisi 45 m ötede değişir, orada karışım bandı gözle seçilmez. */
const SUN = `uniform highp sampler2DShadow uSunT[ 3 ];
float sun1( highp vec3 n, highp vec3 f ) {
  highp vec2 c = abs( n.xy - .5 ); if ( max( c.x, c.y ) < .49 ) return textureLod( uSunT[ 0 ], n, 0. );
  return textureLod( uSunT[ 1 ], f, 0. );
}`;
/** Canlının gölgesi köşede, 40 cm'lik dört okumanın ortalaması: dik yüzde (kapı, sırt) dünya gölgesinin kenarı doku noktası doku noktası tırtık olurdu, böyle yumuşak geçer. Haritada yalnız duran dünya vardır, kimse kendini gölgelemez. */
const DIP = `uniform highp sampler2DShadow uSunT[ 3 ];
float sunDip( highp vec3 n, highp vec3 f ) {
  highp vec2 c = abs( n.xy - .5 ); if ( max( c.x, c.y ) > .49 ) return textureLod( uSunT[ 1 ], f, 0. );
  return .25 * ( textureLod( uSunT[ 0 ], n + vec3( .0022, .0009, 0. ), 0. ) + textureLod( uSunT[ 0 ], n + vec3( -.0009, .0022, 0. ), 0. ) + textureLod( uSunT[ 0 ], n - vec3( .0022, .0009, 0. ), 0. ) + textureLod( uSunT[ 0 ], n - vec3( -.0009, .0022, 0. ), 0. ) );
}`;
/** Gece ışığı köşede: sokak lambasının havuzu ve bisikletin farı (lite-glsl.js). Far, ona bakan yüzü daha çok aydınlatır. */
const NIGHT = `uniform sampler2D uLamps;
${GLSL_BEAM}
vec3 nightAt( highp vec3 p, vec3 n ) {
  vec4 l = textureLod( uLamps, ( p.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw, 0. ); vec3 c = lampPool( l.r, l.g * 200. - p.y, uPk[ ${AT.sun} ].w ) * ( .4 + .6 * max( n.y, 0. ) );
  if ( uPk[ ${AT.beam} ].w > 0. ) c += bikeBeam( p, uPk[ ${AT.beam} ], uPk[ ${AT.beamD} ].xyz ) * ( .3 + .7 * max( dot( n, normalize( uPk[ ${AT.beam} ].xyz - p ) ), 0. ) ); return c;
}`;
/**
 * s: onBeforeCompile'ın verdiği gölgelendirici; köşe kodu vJfW'ye dünya konumunu yazmış, uniformlarına uLamps konmuş olmalı. o:
 *  - map: doku var (vMapUv), tint: dokunun payını veren ifade (0 dokusuz .. 1), alpha: kesme eşiği, grain: dokunun metre başına nokta sayısı (sayı ya da ifade), fade: vFade ile saydamlaşır
 *  - mean: dokunun orta parlaklığı (doğrusal; verilmezse MEAN). Beyaza yakın dokuda .7: ton eğrisinin omzu hesaba girer, yoksa güneşteki beyaz pembeye taşar
 *  - soft: ekran çok örnekli (alphaToCoverage), değilse kenar keskindir
 *  - leaf: ışık içinden geçer, lift: normal yukarı kalkar, normal: dünya normalini veren ifade, far: gölge köşede okunur (uzak afiş)
 *  - dip: gölge köşede ve yumuşak okunur (canlı)
 *  - clear: saydam çizilir (yer boyası), değeri dokunun alfasını çarpan köşe ifadesi. through: [boyanın gücü, altındakini örtme payı]; ikisinin toplamı birden büyüktür: taşın derzi ve tahtanın aralığı boyanın altından okunur (malzeme premultipliedAlpha olmalı)
 *  - base: köşe rengi (verilmezse vColor), gloss: 0..1 parlaklık ifadesi, metal: metal payı, glow: eklenen ışıma (doğrusal), lamp: gece ışığını veren ifade, vary: yer yer ton değişimi, back: içi görünen yüz koyudur
 */
export function leanProp(s, o) {
  Object.assign(s.uniforms, { uPk: { value: PK }, uSunT: { value: SUN_TEX } }); if (o.gloss) s.uniforms.uEnv = { value: skyMap().texture };
  const mid = o.mean || MEAN, scale = (1 / shown(mid)).toFixed(4), cut = !!o.alpha, vert = o.far || o.dip, lamp = o.lamp || 'nightAt( vJfW, N )', part = o.map && (o.tint || '1.'), pass = [`${vert ? '' : 'varying vec3 vHi; '}varying vec3 vLo;`, o.map ? `varying vec3 vMist;` : '', cut ? 'varying vec3 vCut;' : '', o.clear ? 'varying float vClear;' : '', o.tint ? 'varying float vPart;' : '', o.gloss ? 'varying vec4 vRe; flat varying vec3 vGl;' : ''].join(' ');
  s.vertexShader = s.vertexShader.replace('void main() {', `${pass} uniform vec3 diffuse; ${o.pars || ''} ${o.lamp ? '' : NIGHT}\n${GLSL_OUT}\n${o.dip ? DIP : o.far ? 'uniform highp sampler2DShadow uSunT[ 3 ];' : ''}\nvoid main() {`).replace('#include <fog_vertex>', `
{ vec4 mist = pkFog( mvPosition.xyz * mat3( viewMatrix ) ); vec3 N = ${o.normal || 'normalize( transformedNormal ) * mat3( viewMatrix )'}; ${o.lift ? 'if ( N.y < 0. ) N.y *= .35; N = normalize( N + vec3( 0., .25, 0. ) );' : ''}
  vec3 A = max( pkAmbient( N ), 0. ), S = uPk[ ${AT.light} ].rgb * max( dot( N, uPk[ ${AT.sun} ].xyz )${o.leaf ? ' * .78 + .22' : ''}, 0. ), base = ${o.base || 'vColor.rgb'} * diffuse, G = vec3( uPk[ ${AT.amb} ].w );
  ${o.vary ? `base *= 1. + ${o.vary} * ( sin( vJfW.x * 1.7 + vJfW.y * 2.3 ) * sin( vJfW.z * 1.9 - vJfW.y * 1.1 ) + .6 * sin( vJfW.x * .31 - vJfW.z * .27 ) ) * vec3( 1.25, 1., .6 );` : ''}
  ${o.leaf ? `A = A * 1.18 + uPk[ ${AT.light} ].rgb * .05;` : ''} // tacın içinde yaprak yapraktan ışık alır: gölgesi kömür gibi kararmaz
  if ( uPk[ ${AT.sun} ].w > .01 ) A += ${lamp};
  ${o.metal ? `A *= 1. - .75 * ( ${o.metal} ); S *= 1. - .75 * ( ${o.metal} );` : ''} ${o.glow ? `G += ${o.glow};` : ''}
  ${o.map ? `float mean = ${o.tint ? `mix( 1., ${mid}, ${part} )` : mid}, k = mist.a * ${o.tint ? `mix( 1., ${scale}, ${part} )` : scale}; base *= mean; G *= mean; vMist = mist.rgb; ${o.tint ? `vPart = ${part};` : ''}` : 'float k = mist.a;'}
  vec3 lo = pkOut( base * A + G ) * k, hi = pkOut( base * ( A + S ) + G ) * k;
  ${o.through ? 'lo = mix( lo, vec3( dot( lo, vec3( .3, .59, .11 ) ) ), .65 ); hi = mix( hi, vec3( dot( hi, vec3( .3, .59, .11 ) ) ), .65 );' : ''} // beyaz boya güneşin rengine boyanmaz, somon rengi okunmaz
  ${vert ? `float lit = uPk[ ${AT.light} ].w > 0. ? ${o.dip ? 'sunDip( vPkN, vPkF )' : 'textureLod( uSunT[ 1 ], vPkF, 0. )'} : 1.; lo = mix( lo, hi, lit );` : `vHi = hi - lo; if ( uPk[ ${AT.light} ].w <= 0. ) { lo = hi; vHi = vec3( 0. ); }`} vLo = lo${o.map ? '' : ' + mist.rgb'};
  ${o.clear ? `vClear = ${o.clear};` : ''}
  ${cut ? `{ float px = - mvPosition.z * uPk[ ${AT.lift} ].z * ${typeof o.grain === 'string' ? o.grain : (o.grain || 100).toFixed(1)}, gain = 1. + .28 * max( 0., log2( max( px, .01 ) ) ), slope = ${o.soft ? 'clamp( 2.5 / max( px, .01 ), 2.5, 7. )' : '8.'}; // px: bir piksele düşen doku noktası. Uzakta yaprak incelip kaybolmasın, yakında kenarı bulanmasın
    vCut = vec3( gain * slope, .5 - ${o.alpha} * slope${o.fade && !o.soft ? ' - ( .62 - vFade * 1.3 > 0. ? ( .62 - vFade * 1.3 ) * slope : 0. )' : ''}, ${o.fade && o.soft ? 'vFade' : '1.'} ); }` : ''}
  ${o.gloss ? `float g = ${o.gloss}; vRe = vec4( 0. ); vGl = vec3( 0. ); if ( g > .3 ) { vec3 V = normalize( cameraPosition - vJfW ), R = reflect( - V, N ); float f = 1. - max( dot( N, V ), 0. ); f *= f; f *= f;
    vRe = vec4( R, ( ${o.metal ? `mix( .045, dot( base, vec3( .33 ) ), ${o.metal} )` : '.045 + .07 * smoothstep( .74, .86, g )'} + f * .75 * smoothstep( .3, .85, g ) ) * g * mist.a ); vGl = vec3( ( 1. - g ) * 5., 12. + 320. * g * g, g * g * 5.${o.dip ? ' * lit' : ''} ); }` : ''} }`);
  s.fragmentShader = `precision mediump float;\n${o.gloss ? GLSL_PACK : ''}\n${pass} ${o.map ? 'uniform sampler2D map; varying highp vec2 vMapUv;' : ''} ${vert ? '' : `varying highp vec3 vPkN, vPkF;\n${SUN}`}\n${o.gloss ? `uniform sampler2D uEnv;\n${GLSL_OCT}` : ''}
void main() {
  float al = 1.; ${o.map ? 'vec4 t = texture2D( map, vMapUv );' : ''}
  ${cut ? `al = clamp( t.a * vCut.x + vCut.y, 0., 1. )${o.soft ? ' * vCut.z' : ''}; if ( al < ${o.soft ? '.12' : '.5'} ) discard;` : ''} ${o.clear ? 'al = t.a * vClear;' : ''}
  ${vert ? 'vec3 c = vLo;' : 'float s = sun1( vPkN, vPkF ); vec3 c = vLo + vHi * s;'} ${o.map ? `c = c * ${o.tint ? 'mix( vec3( 1. ), t.rgb, vPart )' : 't.rgb'} + vMist;` : ''} ${o.back ? 'if ( ! gl_FrontFacing ) c *= .75;' : ''}
  ${o.gloss ? `if ( vRe.w > .002 ) { // boya, metal, cam: çevrenin ve güneşin yansıması
    vec3 r = textureLod( uEnv, octAt( vRe.xyz ), vGl.x ).rgb + uPk[ ${AT.light} ].rgb * ( ${vert ? '1.' : 's'} * vGl.z * exp2( vGl.y * ( dot( normalize( vRe.xyz ), uPk[ ${AT.sun} ].xyz ) - 1. ) ) ); c = sqrt( c * c + r * vRe.w );
  }` : ''}
  gl_FragColor = ${o.through ? `vec4( c * ( al * ${o.through[0]} ), al * ${o.through[1]} )` : 'vec4( c, al )'};
}`;
}
