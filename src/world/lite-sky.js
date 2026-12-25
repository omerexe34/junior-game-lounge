import * as THREE from 'three';
import { GLSL_HORIZON } from './materials.js';
/**
 * Telefon yolunun gökyüzü, denizi, uzak karası ve yansıma dokusu. Görüntü masaüstüyle aynı formüllerden çıkar (environment.js), hesap yer değiştirir:
 *  - Bulutların biçimi bir kez dokuya pişer: kalınlık, güneşe göre eğimin iki bileşeni ve ince tüy bulut. Işığı ikinci bir dokuya, sürerken dilim dilim pişer (LIT_F).
 *    Rüzgâr, kubbenin ağır ağır dönmesidir.
 *  - Gök geçişi köşede hesaplanır, pikselde tek doku okunur; güneş ile ay küçük birer karedir, yıldızlar noktadır ve yalnız gece çizilir.
 *  - Deniz gökten önce, karadan sonra çizilir; her piksel bir derinlik ve iki dalga okur. İnce dalga, pırıltı ve köpük yalnız göründükleri yerde.
 */
/** Doğrusal renk → ekran rengi (sRGB). Karekök uzayında ikinci derece, en çok 2/255 sapar. */
const GLSL_SCREEN = 'vec3 toScreen( vec3 c ) { c = sqrt( max( c, 0. ) ); return max( c * ( 1.2045 - .1858 * c ) - .0187, 0. ); }';
const GLSL_BASE = /* glsl */`
uniform vec3 uZenith, uMid;
${GLSL_HORIZON}
vec3 skyBase( vec3 d ) { float e = exp( - 3.1 * max( d.y, 0. ) ), q = e * e; return mix( mix( mix( uZenith, uMid, e ), uHorizon, q * q ), uGlow, glowAt( d ) * q ); }`;
const FAR_Z = 'gl_Position.z = min( gl_Position.z, gl_Position.w * ( 1. - 2e-5 * ( 1. - min( gl_Position.w / 2e4, 1. ) ) ) );'; // uzak düzlemin ötesi: environment.js GLSL_FAR_DEPTH ile aynı

// ---------------------------------------------------------------- bulut dokusu
const CLOUD_V = 'in vec3 position; in vec2 uv; out highp vec2 v; void main() { v = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
const CLOUD_F = /* glsl */`precision highp float; in highp vec2 v; uniform sampler2D uMacro; out vec4 o;
float dens( vec2 p ) { return texture( uMacro, p * .115 ).r * .62 + texture( uMacro, p * .27 ).g * .27 + texture( uMacro, p * .8 ).a * .11; }
void main() {
  float a = v.x * 6.2831853, y = max( v.y * v.y, 1e-4 ), r = sqrt( max( 1. - y * y, 0. ) ); vec2 p = vec2( cos( a ), sin( a ) ) * r / ( y + .2 );
  float n = dens( p ), th = mix( .635, .445, smoothstep( .3, .7, texture( uMacro, p * .1 + .37 ).b ) );
  float ci = smoothstep( .5, .86, texture( uMacro, vec2( p.x * .09 + p.y * .05, p.y * .42 - p.x * .16 ) + .4 ).g ) * smoothstep( .35, .65, texture( uMacro, p * .07 + .8 ).b ) * smoothstep( .05, .4, y );
  o = vec4( clamp( ( n - th ) / .3, 0., 1. ), ( n - dens( p + vec2( .24, 0. ) ) ) * 1.6 + .5, ( n - dens( p + vec2( 0., .24 ) ) ) * 1.6 + .5, ci );
}`;

// ---------------------------------------------------------------- kubbe
/**
 * Işıklı gök örtüsü: bulut, tüy bulut, güneş ve ay halesi ekran rengiyle dokuya pişer. rgb: köşede hesaplanan gök geçişine eklenecek renk, a: geçişin örtülen payı; ikisi, karışımı doğrusal uzayda
 * yapmakla aynı sonucu verir. Böylece göğün pikseli tek doku okumasıdır (eskiden beş kat hesap). Güneş ve rüzgâr ağır döndüğü için örtü dilim dilim tazelenir.
 */
const LIT_F = /* glsl */`precision highp float; in highp vec2 v; out vec4 o; uniform float uTurn;
uniform sampler2D uClouds; uniform vec3 uCloudLit, uCloudDark, uSunCol, uSunDir, uMoonDir; uniform vec2 uSunC; uniform float uNight;
${GLSL_BASE}
${GLSL_SCREEN}
void main() {
  float z = ( v.x - uTurn ) * 6.2831853, y = v.y * v.y, r = sqrt( max( 1. - y * y, 0. ) ); vec3 d = vec3( cos( z ) * r, y, sin( z ) * r ), base = skyBase( d ), c = base; float mu = max( dot( d, uSunDir ), 0. ), up = smoothstep( - .12, .06, uSunDir.y ); vec4 t = texture( uClouds, v );
  if ( uNight > .02 ) { float h = exp2( ( max( dot( d, uMoonDir ), 0. ) - 1. ) * 130. ), h2 = h * h, h4 = h2 * h2; c += uNight * ( vec3( .16, .2, .28 ) * h + vec3( .1, .13, .18 ) * h4 * h4 * h2 ); }
  float ci = t.a * .22, a = smoothstep( 0., .567, t.r ), thick = smoothstep( .1667, 1., t.r ), lit = clamp( .62 + dot( t.gb - .5, uSunC ) * 2., 0., 1. ); c = mix( c, uCloudLit, ci ); vec3 cc = mix( uCloudLit, uCloudDark, ( 1. - lit ) * .7 + thick * .35 );
  cc = mix( cc, uGlow, .3 * glowAt( d ) ) + uSunCol * ( .22 * exp2( ( mu - 1. ) * 20. ) * ( 1. - thick ) * up ); a *= .92 * smoothstep( .02, .2, y ); c = mix( c, cc, a ) + uSunCol * ( up * .09 * exp2( ( mu - 1. ) * 58. ) );
  float A = 1. - ( 1. - ci ) * ( 1. - a ); o = vec4( toScreen( c ) - toScreen( base ) * ( 1. - A ), A );
}`;
const DOME_V = /* glsl */`precision highp float; in vec3 position; in vec2 uv; uniform mat4 projectionMatrix, viewMatrix; uniform float uTurn; out highp vec2 vC; out mediump vec3 vB;
${GLSL_BASE}
${GLSL_SCREEN}
void main() { vC = vec2( uv.x + uTurn, uv.y ); vB = toScreen( skyBase( normalize( position ) ) ); gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position.z = gl_Position.w * .9999999; }`;
const DOME_F = /* glsl */`precision mediump float; in highp vec2 vC; in mediump vec3 vB; out vec4 o; uniform sampler2D uLit;
void main() { vec4 t = texture( uLit, vC ); highp float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); o = vec4( vB * ( 1. - t.a ) + ( t.rgb + ( n - .5 ) / 255. ), 1. ); }`; // n: renk basamağı oluşmasın
/** Güneş ve ay diski, yalnız kendi küçük karelerinde. position: xy köşe işareti, z 0 güneş, 1 ay. */
const DISC_V = /* glsl */`precision highp float; in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 uSunDir, uMoonDir, uSunCol; uniform float uNight, uTurn; uniform sampler2D uClouds; out highp vec2 vQ; flat out highp vec4 vK; flat out vec2 vS;
void main() {
  bool moon = position.z > .5; vec3 d = moon ? uMoonDir : uSunDir, x = normalize( vec3( d.z, 0., - d.x ) ), y = cross( d, x ); vQ = position.xy * ( moon ? .036 : .13 );
  float cl = smoothstep( 0., .567, textureLod( uClouds, vec2( atan( d.z, d.x ) / 6.2831853 + uTurn, sqrt( max( d.y, 0. ) ) ), 0. ).r ), up = smoothstep( - .12, .06, uSunDir.y ); vK = moon ? vec4( 0., 0., 0., uNight * ( 1. - cl * .8 ) ) : vec4( uSunCol, 0. ); vS = vec2( up, 1. - cl * .87 );
  gl_Position = ( moon ? uNight > .02 : uNight < .98 && d.y > - .14 ) ? projectionMatrix * vec4( mat3( viewMatrix ) * ( d + x * vQ.x + y * vQ.y ), 1. ) : vec4( 2., 2., 2., 1. ); gl_Position.z = gl_Position.w * .9999998;
}`;
const DISC_F = /* glsl */`precision highp float; in highp vec2 vQ; flat in highp vec4 vK; flat in vec2 vS; out vec4 o; uniform sampler2D uMacro;
${GLSL_SCREEN}
void main() {
  float r = dot( vQ, vQ ); if ( vK.a > 0. ) { float a = smoothstep( .0007, .00044, r ) * vK.a; o = vec4( toScreen( vec3( .93, .93, .86 ) * ( .72 + .4 * texture( uMacro, vQ * 9. + .3 ).r ) ) * a, a ); return; }
  vec3 b = vec3( .35 ); o = vec4( toScreen( b + vK.rgb * ( vS.x * .2 * exp2( - 505. * r ) + smoothstep( .00024, .00012, r ) * 2. * vS.y ) ) - toScreen( b ), 0. );
}`;
const discGeometry = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap(z => [-1, -1, z, 1, -1, z, 1, 1, z, -1, -1, z, 1, 1, z, -1, 1, z]), 3)); return g; };
const DOME = 40;
/** Yarım küre: halkalar ufka doğru sıklaşır (renk orada hızlı değişir). uv.x yön, uv.y = √yükseklik. Altı yoktur: orayı deniz ve kara örter. Üçgenler dilim dilim dizilir ve iki kez yazılır: görünen dilimler hep tek parçadır (faceDome). */
function domeGeometry(n = DOME) {
  const Y = [-0.05, 0, 0.008, 0.018, 0.03, 0.044, 0.06, 0.08, 0.103, 0.13, 0.16, 0.2, 0.245, 0.3, 0.36, 0.43, 0.51, 0.6, 0.7, 0.81, 0.92, 1], P = [], U = [], I = [];
  Y.forEach((y, j) => { const r = Math.sqrt(1 - y * y); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; P.push(Math.cos(a) * r, y, Math.sin(a) * r); U.push(i / n, Math.sqrt(Math.max(0, y))); } });
  for (let i = 1; i <= n * 2; i++) for (let j = 1; j < Y.length; j++) { const c = j * (n + 1) + (i > n ? i - n : i), b = c - n - 1; I.push(b - 1, c - 1, b, b, c - 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

const _look = new THREE.Vector3();
/** Bakış yönü ile ekranın en uzak köşesi arasındaki açı (radyan). İzdüşümden okunur: açılış ekranının kaydırılmış görüntüsünde de doğrudur. */
export const viewCone = ({ projectionMatrix: { elements: p } }) => Math.atan(Math.hypot((1 + Math.abs(p[8])) / p[0], (1 + Math.abs(p[9])) / p[5]));
/** Kubbenin yalnız bakılan dilimlerini çizer. Kamera hep ortadadır; yukarı bakınca görünen yön aralığı genişler, tepe görünüyorsa bütün kubbe çizilir. */
function faceDome(renderer, scene, camera) {
  const g = this.geometry, per = g.index.count / DOME / 2, d = camera.getWorldDirection(_look), flat = Math.hypot(d.x, d.z), s = camera.isPerspectiveCamera ? Math.sin(viewCone(camera)) / Math.max(flat, 1e-3) : 9; if (s > 0.97) return void g.setDrawRange(0, per * DOME);
  const half = Math.asin(s) + 0.02, k = DOME / Math.PI / 2, a = Math.floor((Math.atan2(d.z, d.x) - half) * k), n = Math.min(DOME, Math.ceil(half * 2 * k) + 1); g.setDrawRange((((a % DOME) + DOME) % DOME) * per, n * per);
}

const _sea = new THREE.Matrix4();
/** Denizin yalnız ekrana girebilen sıralarını çizer (sıra: doğudan batıya bir kuşak). Kuzeye bakınca güneydeki deniz çizilmez. */
function faceSea(renderer, scene, camera) {
  const g = this.geometry, rows = g.userData.rows, e = _sea.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, per = g.index.count / rows.length; let lo = rows.length, hi = -1;
  for (let j = 0; j < rows.length; j++) { // köşelerin hepsi ekranın aynı kenarının dışındaysa kuşak görünmez
    let out = 15; for (let k = 0; k < 4; k++) { const x = k & 1 ? 12e3 : -12e3, z = rows[j][k >> 1], w = e[3] * x + e[11] * z + e[15], X = e[0] * x + e[8] * z + e[12], Y = e[1] * x + e[9] * z + e[13]; out &= (X > w ? 1 : 0) | (X < -w ? 2 : 0) | (Y > w ? 4 : 0) | (Y < -w ? 8 : 0); } if (!out) { if (j < lo) lo = j; hi = j; }
  }
  g.setDrawRange(hi < 0 ? 0 : lo * per, hi < 0 ? 0 : (hi - lo + 1) * per);
}

// ---------------------------------------------------------------- yıldızlar
const STAR_V = /* glsl */`precision highp float; in vec3 position; in vec2 uv; uniform mat4 projectionMatrix, viewMatrix; uniform sampler2D uClouds; uniform float uTurn, uNight, uCloudT, uPx; out float vA;
void main() {
  float az = atan( position.z, position.x ) / 6.2831853; vA = uNight * uv.x * smoothstep( .02, .3, position.y ) * ( .75 + .25 * sin( uCloudT * 2.5 + uv.y ) ) * ( 1. - smoothstep( .05, .4, textureLod( uClouds, vec2( az + uTurn, sqrt( max( position.y, 0. ) ) ), 0. ).r ) );
  gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position.z = gl_Position.w * .9999998; gl_PointSize = uPx * ( 1.6 + 1.6 * uv.x );
}`;
const STAR_F = 'precision mediump float; in float vA; out vec4 o; void main() { float r = length( gl_PointCoord - .5 ) * 2.; o = vec4( vec3( .85, .92, 1. ) * ( vA * max( 0., 1. - r * r ) ), 1. ); }';
function starGeometry(n = 620) {
  let s = 77; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, P = [], U = []; for (let i = 0; i < n; i++) { const y = 0.02 + 0.98 * R(), r = Math.sqrt(1 - y * y), a = R() * Math.PI * 2; P.push(Math.cos(a) * r, y, Math.sin(a) * r); U.push(0.25 + 0.75 * R() ** 3, R() * 900); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
}

// ---------------------------------------------------------------- deniz
const SEA_V = /* glsl */`precision highp float; in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform vec4 uHeightBox; uniform float uTime, uSea; uniform vec3 uSunCol; out highp vec4 vW, vUa; out highp vec2 vUb; flat out vec3 vT;
void main() { vec2 p = position.xz; vW = vec4( position, smoothstep( 290., 620., position.z ) * 26. + smoothstep( 720., 860., abs( position.x ) ) * 90. ); vUa = vec4( p * .021 + uTime * vec2( .003, -.008 ), p.yx * vec2( .067, -.059 ) + uTime * vec2( -.013, .006 ) ); vUb = p * .23 + uTime * vec2( .02, -.034 );
  vT = mix( vec3( 1. ), uSunCol / max( uSunCol.r, .05 ), .45 ) * uSea; gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); ${FAR_Z} }`;
const SEA_F = /* glsl */`precision mediump float; in highp vec4 vW, vUa; in highp vec2 vUb; flat in vec3 vT; out vec4 o; uniform highp vec3 cameraPosition;
uniform highp sampler2D uHeight; uniform sampler2D uWater, uMacro, uRamp; uniform highp vec4 uHeightBox; uniform highp vec3 uSunCol; uniform vec3 uSunDir, uZenith, uMid, uHorizon, uGlow; uniform highp float uTime, uFog, uSea; uniform float uGlowK; uniform vec2 uSunFlat;
${GLSL_SCREEN}
void main() {
  highp vec2 p = vW.xz; highp vec3 E = cameraPosition - vW.xyz; highp float id = inversesqrt( dot( E, E ) ); vec3 V = E * id; float near = id / ( id + .012 );
  highp vec2 hd = texture( uHeight, ( p - uHeightBox.xy ) * uHeightBox.zw ).rg; float depth = vW.w - hd.r, dd = vW.w + hd.g;
  vec3 a = texture( uWater, vUa.xy ).xyz, b = texture( uWater, vUa.zw ).xyz; vec2 n = ( a.xy - .5 ) * ( .078 + .26 * near ) + ( b.xy - .5 ) * ( .048 + .24 * near );
  if ( near > .26 ) n += ( texture( uWater, vUb ).xy - .5 ) * min( near * .34, ( near - .26 ) * 2.4 ); n *= clamp( depth * .44 + .29, .25, 1. );
  float nv = max( V.y + dot( n, V.xz ), 0. ), q = 1. - nv, q2 = q * q, F = min( .02 + .98 * q2 * q2 * q, .4 + .22 * near ), e = exp2( - 4.47 * ( abs( 2. * nv - V.y ) + .18 - .16 * near ) ), e2 = e * e, sd = .5 - .5 * dot( V.xz, uSunFlat ), g = sd * sd; g *= g * g * uGlowK;
  vec3 ref = mix( mix( mix( uZenith, uMid, e ), uHorizon, e2 * e2 ), uGlow, g * e2 ); vec4 ramp = texture( uRamp, vec2( sqrt( clamp( dd * .0416, 0., 1. ) ), .5 ) );
  vec3 col = mix( ramp.rgb * ramp.rgb * vT * ( 1. + ( a.z * .55 + b.z * .45 - .5 ) * .55 * near ), ref, F );
  float lane = sd * 2. - 1.; float rs = 2. * ( V.y + 1.5 * dot( n, V.xz ) ) * ( uSunDir.y + 1.5 * dot( n, uSunDir.xz ) ) / ( 1. + 2.25 * dot( n, n ) ) - dot( V, uSunDir );
  if ( lane > .55 || rs > .8 ) {
    highp float lv = max( - log2( id * 50. ), 0. ) * .63, l0 = floor( lv ), k = .31 * exp2( - 1.6 * l0 ); highp vec2 dx = dFdx( p ) * k, dy = dFdy( p ) * k; float l2 = max( lane, 0. ); l2 *= l2; float l4 = l2 * l2, l8 = l4 * l4; highp vec2 sq = p + n * 3.;
    vec2 g0 = textureGrad( uWater, sq * k + uTime * vec2( .017, -.03 ), dx, dy ).xz, g1 = textureGrad( uWater, sq * k * .33 + uTime * vec2( -.009, .013 ), dx * .33, dy * .33 ).zy; float tw = smoothstep( .36, .52, mix( g0.y * g0.x, g1.x * g1.y, lv - l0 ) );
    float w = rs - 1., sp = exp2( w * 260. ) * .9 + exp2( w * 37.5 ) * .1, path = l8 * l8 * l8 * l8 * l8 * .85 + l4 * l2 * .16;
    col += uSunCol * ( ( sp * ( .5 + 1.4 * tw ) + tw * path * ( .5 + F ) * smoothstep( .75, .1, uSunDir.y ) ) * smoothstep( -.02, .1, uSunDir.y ) );
  }
  float foam = 0.;
  if ( depth < 2.8 ) {
    float br = texture( uMacro, p * .16 + uTime * .006 ).g * .6 + texture( uMacro, p * .47 - uTime * .01 ).a * .4, nz = textureLod( uMacro, p * .021, 1. ).r + .5, lap = .16 + .15 * sin( uTime * .55 + nz * 9. );
    foam = smoothstep( .3, .02, abs( depth - lap ) ) * smoothstep( .32, .62, br + .1 ); float w = fract( depth * .42 + uTime * .06 + nz * .6 ); foam = max( foam, smoothstep( .0, .1, w ) * smoothstep( .34, .1, w ) * smoothstep( 2.7, .9, depth ) * smoothstep( .1, .5, depth ) * smoothstep( .44, .66, br ) );
  } else if ( a.z > .6 && near > .1 ) foam = clamp( a.z * 5. + b.z * 1.4 - 5.2, 0., 1. ) * .5 * near * clamp( depth * .2 - .8, 0., 1. );
  if ( foam > .004 ) col = mix( col, mix( uHorizon, vec3( 1. ), .55 ) * min( uSea + .05, 1. ), min( foam, 1. ) * .9 );
  float fog = 1. - exp2( - .606 * uFog / id ), alpha = depth < - .6 ? 0. : max( max( ramp.a, fog ), max( F, foam ) ); if ( depth > 3. ) alpha = 1.;
  o = vec4( toScreen( mix( col, mix( uHorizon, uGlow, g ), fog ) ), alpha );
}`;
/** Suyun derinliğe göre rengi (karekök) ve örtüsü: x = √(derinlik / 24). */
function rampTexture() {
  const n = 128, d = new Uint8Array(n * 4), S = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, M = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) ** 2 * 24, c = M(M(M([.15, .7, .6], [0, .42, .47], S(.2, 3, x)), [0, .2, .4], S(3, 8, x)), [.004, .085, .24], S(7, 24, x)), al = Math.max(.16 + .825 * (1 - Math.exp(-x * .85)), S(2.4, 3.2, x)); for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(Math.sqrt(c[k]) * 255); d[i * 4 + 3] = Math.round(al * 255); }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- uzak kara: bütün ışık köşede
/** Uzak kara (masaüstüyle ortak: environment.js). Köşede ağaçlığın, kayanın ve pusun payı vardır (farLandGeometry); çamla kuru otun sınırını gürültü dokusu çizer. Pus ufka doğru sıcak, yukarıda gök mavisidir: uzaklık bejleşmez, mavileşir. */
export const GLSL_LAND = /* glsl */`
const vec3 PINE = vec3( .05, .11, .03 );
vec3 landOpen( float rock ) { return mix( vec3( .22, .225, .065 ), vec3( .4, .34, .23 ), rock ); }
float landWood( float t, float share ) { return smoothstep( - .26, .26, share - t ); }
vec3 landLight( vec3 N ) { return uSunCol * ( max( dot( N, uSunDir ), 0. ) * 1.25 * smoothstep( -.05, .1, uSunDir.y ) ) + mix( uMid, uZenith, .4 ) * ( uSea * ( .5 + .3 * N.y ) ); }
vec3 landHaze( vec3 d ) { return mix( horizonColor( d ), mix( uMid, uZenith, .25 ), .42 ); }`;
export const GLSL_LAND_UV = 'vec3 landUv( vec3 p ) { return vec3( ( p.xz + p.y * vec2( .7, -.5 ) ) * ( dot( p.xz, p.xz ) > 7.3e6 ? .0012 : .0036 ), 0. ); }'; // 2,7 km'den ötede desen iridir: pikselden küçük kalmasın
const LAND_V = /* glsl */`precision highp float; in vec3 position, normal; in vec4 aLand; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition, uSunCol, uSunDir; uniform float uSea; out mediump vec3 vOpen, vPine; out highp vec3 vM;
${GLSL_BASE}
${GLSL_SCREEN}
${GLSL_LAND}
${GLSL_LAND_UV}
void main() {
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); ${FAR_Z} gl_Position.z -= gl_Position.w * 5e-5; vM = landUv( position ); vM.z = aLand.x;
  vec3 light = landLight( normal ) * aLand.z, haze = landHaze( position - cameraPosition ); vOpen = toScreen( mix( landOpen( aLand.y ) * light, haze, aLand.w ) ); vPine = toScreen( mix( PINE * light, haze, aLand.w ) );
}`;
const LAND_F = `precision mediump float; in vec3 vOpen, vPine; in highp vec3 vM; uniform sampler2D uMacro; out vec4 o; void main() { o = vec4( mix( vOpen, vPine, smoothstep( - .26, .26, vM.z - texture( uMacro, vM.xy ).g ) ), 1. ); }`;

/** U: environment.js uniformları. landGeometry, seaGeometry: aynı dosyanın ağları. */
export function createPhoneSky({ renderer, root, U, level, landGeometry, seaGeometry, faceLand }) {
  const mid = level !== 'low', raw = (name, vertexShader, fragmentShader, uniforms, o) => { const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, name, vertexShader, fragmentShader, uniforms, ...o }); mats.push(m); return m; }, mats = [], geos = [];
  const add = (g, m, order, name, Type = THREE.Mesh) => { const o = new Type(g, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.name = name; geos.push(g); root.add(o); return o; };
  const cloudRT = new THREE.WebGLRenderTarget(mid ? 2048 : 1024, mid ? 512 : 256, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const bakeScene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), raw('bulut-pisir', `precision highp float; ${CLOUD_V}`, CLOUD_F, { uMacro: U.uMacro }, { depthTest: false, depthWrite: false })), flatCam = new THREE.Camera(); quad.frustumCulled = false; bakeScene.add(quad); geos.push(quad.geometry);
  const V = { ...U, uClouds: { value: cloudRT.texture }, uTurn: { value: 0 }, uSunC: { value: new THREE.Vector2() }, uPx: { value: 1 } };
  const litRT = new THREE.WebGLRenderTarget(mid ? 2048 : 1024, 256, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }), STRIP = litRT.width / 16; V.uLit = { value: litRT.texture }; litRT.scissorTest = true;
  const litScene = new THREE.Scene(), litQuad = new THREE.Mesh(quad.geometry, raw('gok-pisir', `precision highp float; ${CLOUD_V}`, LIT_F, V, { depthTest: false, depthWrite: false })); litQuad.frustumCulled = false; litScene.add(litQuad);
  const sky = add(domeGeometry(), raw('gokyuzu', DOME_V, DOME_F, V, { side: THREE.DoubleSide, depthWrite: false }), 60, 'gokyuzu'); sky.onBeforeRender = faceDome;
  add(discGeometry(), raw('gunes', DISC_V, DISC_F, V, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 62, 'gunes');
  const stars = add(starGeometry(), raw('yildiz', STAR_V, STAR_F, V, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 61, 'yildizlar', THREE.Points); stars.visible = false; stars.onBeforeRender = r => { const t = r.getRenderTarget(); V.uPx.value = Math.max(1, (t ? t.height : r.domElement.height) / 540); };
  const land = add(landGeometry, raw('uzak-kara', LAND_V, LAND_F, U, { side: THREE.DoubleSide }), 50, 'uzak-kara'); land.onBeforeRender = faceLand; const L = landGeometry.attributes.position; for (let i = 0; i < L.count; i++) if (L.getY(i) < 0 && L.getZ(i) > 0) L.setY(i, 0); // ada etekleri su çizgisinde biter: piksel atmaya gerek kalmaz
  const ramp = rampTexture();
  // Karıştırmalı ama opak sırada: karadan sonra, gökten önce. Böylece denizin arkasındaki gök hiç boyanmaz
  const sea = add(seaGeometry, raw('deniz', SEA_V, SEA_F, { ...U, uRamp: { value: ramp } }, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), 55, 'deniz'); sea.onBeforeRender = faceSea;
  const paint = renderer.render; // denemeler oyunu çizmeden ilerletirken renderer.render'ı susturur; gök yine de pişmeli
  const draw = (rt, sc) => { const old = renderer.getRenderTarget(), now = renderer.render, auto = renderer.autoClear; renderer.autoClear = false; renderer.render = paint; renderer.setRenderTarget(rt); renderer.render(sc, flatCam); renderer.setRenderTarget(old); renderer.render = now; renderer.autoClear = auto; };
  const light = (x, w) => { litRT.scissor.set(x, 0, w, 256); draw(litRT, litScene); };
  const seen = new Float32Array(5).fill(9), now = new Float32Array(5); let next = 0, wait = 0;
  const bake = () => { draw(cloudRT, bakeScene); seen.fill(9); }; bake();
  return {
    sky, sea, land, bake,
    /** Her karede: bulutların dönüşü ve gök örtüsünün sıradaki dilimi (sekiz karede bir, bütünü iki saniyede). Saat atlarsa örtü o karede baştan pişer. */
    update() {
      const k = U.uCloudT.value * 3.2e-4, a = k * Math.PI * 2, f = U.uSunFlat.value, c = Math.cos(a), s = Math.sin(a), q = U.uSunDir.value, L = U.uCloudLit.value; V.uTurn.value = k % 1; V.uSunC.value.set(f.x * c - f.y * s, f.x * s + f.y * c); stars.visible = U.uNight.value > 0.02;
      now[0] = q.x; now[1] = q.y; now[2] = q.z; now[3] = U.uNight.value; now[4] = L.r + L.g + L.b; let jump = 0; for (let i = 0; i < 5; i++) jump = Math.max(jump, Math.abs(now[i] - seen[i]));
      if (jump > 0.06) { seen.set(now); light(0, litRT.width); } else if (++wait > 7) { wait = 0; if (!next) seen.set(now); light(next * STRIP, STRIP); next = (next + 1) % 16; }
    },
    dispose() { cloudRT.dispose(); litRT.dispose(); ramp.dispose(); for (const m of mats) m.dispose(); for (const g of geos) g.dispose(); },
  };
}

/**
 * Yansıma dokusu (PMREM), kare kare. three bunu tek seferde ve piksel başına 256 örnekle kurar; telefonda oyunun ortasında takılma demektir.
 * Burada her pürüzlülük kademesi ayrı karede arka dokuya çizilir, bitince sahneye takılır. bake(true): hemen, tek seferde (yükleme).
 */
export function createEnvBaker({ renderer, scene, source, size }) {
  const P = new THREE.PMREMGenerator(renderer), X = renderer.extensions, able = X.has('EXT_color_buffer_float') || X.has('EXT_color_buffer_half_float'), split = ['_setSize', '_allocateTargets', '_sceneToCubeUV', '_applyGGXFilter', '_cleanup'].every(k => typeof P[k] === 'function');
  let front = null, back = null, at = 0; const zero = new THREE.Vector3(), show = rt => { scene.environment = rt.texture; front?.dispose(); front = rt; };
  const paint = renderer.render; // denemeler oyunu çizmeden ilerletirken renderer.render'ı susturur; yansıma yine de çizilmeli
  const guard = f => { const old = renderer.getRenderTarget(), auto = renderer.autoClear, now = renderer.render; renderer.autoClear = false; renderer.render = paint; f(); renderer.render = now; renderer.autoClear = auto; renderer.setRenderTarget(old); };
  return {
    get busy() { return !!back; },
    bake(now) {
      if (!able) return; back?.dispose(); back = null; if (now || !split) return show(P.fromScene(source, 0, 0.1, 10, { size }));
      guard(() => { P._setSize(size); back = P._allocateTargets(); back.depthBuffer = true; P._sceneToCubeUV(source, 0.1, 10, back, zero); }); at = 1;
    },
    /** Her karede bir kademe. */
    step() { if (!back) return; guard(() => { P._applyGGXFilter(back, at - 1, at); at++; if (at >= P._lodMeshes.length) { P._cleanup(back); show(back); back = null; } }); },
    dispose() { front?.dispose(); back?.dispose(); P.dispose(); },
  };
}
