import * as THREE from 'three';
import { clamp, fbm2, lerp, noise2, sat, smooth } from '../core/math.js';
import { BOUNDS } from './layout.js';
import { GLSL_HORIZON, SHARED, dataTexture, phonePath } from './materials.js';
import { AT, PK, lampPool, put4, rise } from './lite-glsl.js';
import { installToneMapping } from './ton.js';
import { createPhoneLight } from './lite-light.js';
import { GLSL_LAND, GLSL_LAND_UV, createPhoneSky, viewCone } from './lite-sky.js';
import { pickTiles } from './lod-tiles.js';
import { createSunMaps } from './sun.js';
/**
 * Çevre: gün döngüsü, gökyüzü, güneş ve iki kademeli gölge, ortam yansıması, sis, deniz, uzak ada ve dağlar.
 * Gökyüzü/deniz/ufuk renkleri doğrudan ekran rengidir (ton eşlemesinden geçmez); bu yüzden sis ile birebir buluşurlar.
 */
const FAIR = 0.42; // açık günün bulutu: göğün boş kalan yerinde tek tük pamuk değil, birkaç dolgun küme
const RAD = Math.PI / 180, DEFAULT_HOUR = 17.2, SECONDS_PER_HOUR = 300, SHADOW_HALF = 36, FAR_HALF = 290;
// Güneş yüksekliğine (derece) göre renk anahtarları: [açı, tepe, orta, ufuk, güneş yanı, ışık rengi, ışık gücü, gök dolgusu, yer dolgusu, dolgu gücü, parıltı, deniz ışığı, bulut aydınlık, bulut gölge]
const KEYS = [
  [-18, '#0c1938', '#172b4c', '#294268', '#294268', '#a9c2f0', 1.45, '#7896ce', '#4e5976', 1.2, 0.0, 0.10, '#3a4c6c', '#17243c'],
  [-9, '#152853', '#284674', '#4a5d84', '#7c5c74', '#a9c2f0', 1.05, '#7996c9', '#525b78', 1.08, 0.5, 0.15, '#56637f', '#24304c'],
  [-5, '#22407a', '#46679a', '#8f86a0', '#e07a52', '#ff8a4a', 0.0, '#7c92bf', '#5e5a68', 0.75, 0.85, 0.28, '#d98d7c', '#4d5476'],
  [-1, '#2a5099', '#6c84bc', '#e4a08c', '#ff8b4a', '#ff8848', 0.35, '#94a5c9', '#8a7468', 0.85, 0.95, 0.5, '#ffb08a', '#7b7690'],
  [4, '#2a55a2', '#7f97c8', '#f7b680', '#ff9644', '#ff9a50', 3.4, '#93a6d8', '#a68c70', 0.8, 0.95, 0.74, '#ffd2a2', '#9c93a4'],
  [13, '#235dae', '#669fd2', '#ecd0a4', '#ffc068', '#ffc98c', 4.1, '#a9bfdb', '#b59e82', 0.68, 0.9, 0.92, '#ffecd0', '#b3b0b8'],
  [29, '#1c5bb6', '#559ad8', '#b8d7e6', '#fbe0b2', '#ffddbc', 4.75, '#a4c0e4', '#bca88c', 0.55, 0.7, 1.0, '#fffaf0', '#bcc6d0'],
  [58, '#1553b6', '#4893da', '#a8cfe6', '#ecead8', '#fff1e2', 4.0, '#b0c8e4', '#c2b196', 0.56, 0.28, 1.05, '#ffffff', '#c4d0da'],
];
const COLS = KEYS.map(k => k.map(v => typeof v === 'string' ? new THREE.Color(v) : v));
/** Işığın tonu, [gündüz, gece] çarpanı: gündüz güneş ılık, gölge koyu ve serin; gece gölge ay mavisi. Yalnız yüzeylere düşen ışığı boyar, gökyüzünün kendi rengi değişmez. Gölgenin kırmızısı mavisinin onda sekizinin altına inerse taş morarır. */
const TINT = { sun: [new THREE.Vector3(1.12, 1.02, 0.9), new THREE.Vector3(1, 1, 1)], sky: [new THREE.Vector3(0.57, 0.64, 0.76), new THREE.Vector3(0.85, 0.95, 1.12)] };

const GLSL_SKY = /* glsl */`
uniform vec3 uZenith, uMid, uSunDir, uSunCol; uniform float uNight; uniform sampler2D uMacro;
${GLSL_HORIZON}
vec3 skyBase( vec3 d ) {
  float y = max( d.y, 0. ); vec3 c = mix( uZenith, uMid, exp( - y * 3.1 ) ); c = mix( c, uHorizon, exp( - y * 12.5 ) );
  return mix( c, uGlow, glowAt( d ) * exp( - y * 6.2 ) );
}`;
const SKY_VERT = /* glsl */`varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1. ); gl_Position.z = gl_Position.w * .9999999; }`;
const SKY_FRAG = /* glsl */`
varying vec3 vD; uniform vec3 uCloudLit, uCloudDark, uMoonDir, uGround, uEnvTint; uniform float uCloudT, uEnv, uBulut;
${GLSL_SKY}
float dens( vec2 p ) { return texture2D( uMacro, p * .115 + uCloudT * .0011 ).r * .62 + texture2D( uMacro, p * .27 + uCloudT * vec2( .0021, .0006 ) ).g * .27 + texture2D( uMacro, p * .8 + uCloudT * .003 ).a * .11; }
float hash( vec3 p ) { p = fract( p * .3183 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
void main() {
  vec3 d = normalize( vD ); vec3 c = skyBase( d ); float mu = dot( d, uSunDir ), up = smoothstep( - .12, .06, uSunDir.y );
  if ( uNight > .02 && d.y > 0. ) { // yıldızlar + ay
    vec3 q = d * 130., f = floor( q ), r = q - f - .5; float h = hash( f ), s = smoothstep( .982, 1., h ) * smoothstep( .34, .0, length( r + ( vec3( hash( f + 3. ), hash( f + 7. ), hash( f + 11. ) ) - .5 ) * .4 ) );
    c += s * vec3( .85, .92, 1. ) * uNight * smoothstep( .02, .3, d.y ) * ( .75 + .25 * sin( uCloudT * 2.5 + h * 900. ) );
    float m = dot( d, uMoonDir ), disc = smoothstep( .99965, .99978, m ); vec3 mt = d - uMoonDir; c += uNight * ( vec3( .16, .2, .28 ) * pow( max( m, 0. ), 90. ) + vec3( .1, .13, .18 ) * pow( max( m, 0. ), 900. ) );
    c = mix( c, vec3( .93, .93, .86 ) * ( .72 + .4 * texture2D( uMacro, mt.xy * 9. + .3 ).r ), disc * uNight );
  }
  if ( d.y > .015 ) {
    vec2 p = d.xz / ( d.y + .2 ); float cover = texture2D( uMacro, p * .1 + .37 + uCloudT * .0006 ).b, n = dens( p ), th = mix( .635, .445, smoothstep( .3, .7, cover ) ) - .26 * uBulut;
    float a = smoothstep( th, th + .17, n ), lit = clamp( .62 + ( n - dens( p + uSunFlat * .24 ) ) * 3.2, 0., 1. ), thick = smoothstep( th + .05, th + .3, n );
    vec3 cc = mix( uCloudLit, uCloudDark, ( 1. - lit ) * .7 + thick * .35 ); cc = mix( cc, uGlow, .3 * glowAt( d ) ) + uSunCol * .22 * pow( max( mu, 0. ), 14. ) * ( 1. - thick ) * up;
    float ci = smoothstep( .5, .86, texture2D( uMacro, vec2( p.x * .09 + p.y * .05, p.y * .42 - p.x * .16 ) + .4 ).g ) * .22 * smoothstep( .35, .65, texture2D( uMacro, p * .07 + .8 ).b ); c = mix( c, uCloudLit, ci * smoothstep( .05, .4, d.y ) );
    c = mix( c, cc, a * .92 * smoothstep( .02, .2, d.y ) );
    if ( uEnv < .5 ) c += uSunCol * smoothstep( .99988, .99994, mu ) * ( 1. - a * .8 ) * 2.;
  }
  if ( uEnv < .5 ) c += uSunCol * up * ( .2 * pow( max( mu, 0. ), 700. ) + .09 * pow( max( mu, 0. ), 40. ) );
  else { c = mix( vec3( 1.06, 1., .92 ) * dot( c, vec3( .3, .55, .15 ) ), c, mix( .4, .75, uNight ) ); // mavi gök gölgeleri mora boyamasın
    c = mix( c, uGround, smoothstep( .02, - .12, d.y ) ); c = c * uEnv * uEnvTint + uSunCol * up * ( 2.2 * pow( max( mu, 0. ), 60. ) + .5 * pow( max( mu, 0. ), 8. ) ); }
  gl_FragColor = vec4( c, 1. );
  #include <colorspace_fragment>
  gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.; // renk basamağı oluşmasın
}`;

// Kameranın uzak düzleminin ötesinde de çizilir: derinlik, mesafeyle artan çok dar bir banda sıkıştırılır
const GLSL_FAR_DEPTH = 'gl_Position.z = min( gl_Position.z, gl_Position.w * ( 1. - 2e-5 * ( 1. - min( gl_Position.w / 2e4, 1. ) ) ) );';
const SEA_VERT = /* glsl */`varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1. ); ${GLSL_FAR_DEPTH} }`;
const SEA_FRAG = /* glsl */`
varying vec3 vW; uniform sampler2D uWater, uHeight; uniform vec4 uHeightBox; uniform float uTime, uFog, uSea;
${GLSL_SKY}
void main() {
  vec2 p = vW.xz; vec3 V = cameraPosition - vW; float dist = length( V ); V /= dist;
  float depth = - texture2D( uHeight, ( p - uHeightBox.xy ) * uHeightBox.zw ).r + smoothstep( 290., 620., p.y ) * 26. + smoothstep( 720., 860., abs( p.x ) ) * 90.; if ( depth < -.6 ) discard;
  float t = uTime, near = 1. / ( 1. + dist * .012 );
  vec3 a = texture2D( uWater, p * .021 + t * vec2( .003, -.008 ) ).xyz, b = texture2D( uWater, p.yx * vec2( .067, -.059 ) + t * vec2( -.013, .006 ) ).xyz, c = texture2D( uWater, p * .23 + t * vec2( .02, -.034 ) ).xyz, e = texture2D( uWater, p * .0057 - t * vec2( .0011, .0021 ) ).xyz;
  vec2 n = ( a.xy - .5 ) * .2 * ( .3 + near ) + ( b.xy - .5 ) * .24 * ( .2 + near ) + ( c.xy - .5 ) * .34 * near + ( e.xy - .5 ) * .12; n *= smoothstep( -.1, 1.6, depth ) * .75 + .25;
  vec3 N = normalize( vec3( n.x, 1., n.y ) ); float nv = max( dot( N, V ), 0. ), F = .02 + .98 * pow( 1. - nv, 5. ); F = min( F, mix( .4, .62, near ) ); // uzakta dalga eğimi aynayı bozar: deniz kendi laciverdini korur
  vec3 R = reflect( - V, N ); R.y = abs( R.y ) + .02 + .16 * ( 1. - near ); vec3 ref = skyBase( normalize( R ) );
  float patchy = texture2D( uMacro, p * .0061 ).r, dd = depth + ( patchy - .5 ) * min( depth, 5. ) * .9;
  vec3 body = mix( vec3( .15, .7, .6 ), vec3( .0, .42, .47 ), smoothstep( .2, 3., dd ) ); body = mix( body, vec3( .0, .2, .4 ), smoothstep( 3., 8., dd ) ); body = mix( body, vec3( .004, .085, .24 ), smoothstep( 7., 24., dd ) );
  body *= mix( vec3( 1. ), uSunCol / max( uSunCol.r, .05 ), .45 ) * ( 1. + ( a.z * .55 + b.z * .45 - .5 ) * .55 * near ); vec3 col = mix( body * uSea, ref, F );
  // güneş/ay pırıltısı: geniş iz + tek tek parlayan dalgacıklar
  vec3 Rs = reflect( - V, normalize( vec3( n.x * 1.5, 1., n.y * 1.5 ) ) ); float rs = max( dot( Rs, uSunDir ), 0. ), lane = max( dot( normalize( vec3( - V.x, 0., - V.z ) ), normalize( vec3( uSunDir.x, 0., uSunDir.z ) ) ), 0. );
  // pırıltı ekranda hep birkaç piksellik kalsın: desen uzaklığa göre üçer kat irileşen iki ölçek arasında geçer
  float lv = max( log2( dist * .02 ), 0. ) * .63, l0 = floor( lv ); vec2 sq = p + n * 3.; vec2 g0 = texture2D( uWater, sq * .31 * pow( .33, l0 ) + t * vec2( .017, -.03 ) ).xz, g1 = texture2D( uWater, sq * .31 * pow( .33, l0 + 1. ) + t * vec2( -.009, .013 ) ).zy; float gl = mix( g0.y * g0.x, g1.x * g1.y, lv - l0 );
  float sp = pow( rs, 180. ) * .9 + pow( rs, 26. ) * .1, tw = smoothstep( .36, .52, gl ), path = pow( lane, 46. ) * .85 + pow( lane, 7. ) * .16;
  col += uSunCol * ( sp * ( .5 + 1.4 * tw ) + tw * path * ( .5 + F ) * smoothstep( .75, .1, uSunDir.y ) ) * smoothstep( -.02, .1, uSunDir.y );
  // kıyı köpüğü: karaya vuran kenar ve arkadan gelen iki dalga sırtı
  float br = texture2D( uMacro, p * .16 + t * .006 ).g * .6 + texture2D( uMacro, p * .47 - t * .01 ).a * .4, nz = texture2D( uMacro, p * .021 ).r + texture2D( uMacro, p * .0043 ).r;
  float lap = .16 + .15 * sin( t * .55 + nz * 9. ), foam = smoothstep( .3, .02, abs( depth - lap ) ) * smoothstep( .32, .62, br + .1 );
  float w = fract( depth * .42 + t * .06 + nz * .6 ), crest = smoothstep( .0, .1, w ) * smoothstep( .34, .1, w ) * smoothstep( 2.7, .9, depth ) * smoothstep( .1, .5, depth ); foam = max( foam, crest * smoothstep( .44, .66, br ) );
  foam += smoothstep( .8, .96, a.z * .5 + e.z * .55 ) * smoothstep( .5, .72, br ) * smoothstep( 4., 9., depth ) * .55 * near; foam = clamp( foam, 0., 1. );
  col = mix( col, mix( uHorizon, vec3( 1. ), .55 ) * min( uSea + .05, 1. ), foam * .9 );
  float alpha = max( mix( .16, .985, 1. - exp( - max( depth, 0. ) * .85 ) ), max( F, foam ) ), fog = 1. - exp( - uFog * .42 * dist ); // deniz karadan daha az puslanır: ufuk çizgisi lacivert ve net kalır
  gl_FragColor = vec4( mix( col, horizonColor( - V ), fog ), mix( alpha, 1., fog ) );
  #include <colorspace_fragment>
}`;

const LAND_VERT = /* glsl */`attribute vec4 aLand; varying vec3 vW, vN, vM; varying vec4 vL; ${GLSL_LAND_UV} void main() { vW = position; vN = normal; vL = aLand; vM = landUv( position ); vec4 mv = viewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * mv; ${GLSL_FAR_DEPTH} gl_Position.z -= gl_Position.w * 5e-5; }`; // küçük pay: iri denizin derinlik hatası ada eteğini yemesin
const LAND_FRAG = /* glsl */`varying vec3 vW, vN, vM; varying vec4 vL; uniform float uSea;
${GLSL_SKY}${GLSL_LAND}
void main() {
  if ( vW.y < 0. && vW.z > 0. ) discard; float t = texture2D( uMacro, vM.xy ).g, u = texture2D( uMacro, vM.xy * 3.7 ).g; vec3 N = normalize( normalize( vN ) + vec3( t - .5, 0., u - .5 ) * .5 );
  gl_FragColor = vec4( mix( mix( landOpen( vL.y ), PINE, landWood( t * .8 + u * .2, vL.x ) ) * landLight( N ) * vL.z, landHaze( vW - cameraPosition ), vL.w * .68 ), 1. );
  #include <colorspace_fragment>
}`;

/**
 * Uzak kara parçaları: kuzey/doğu/batıda sıradağlar, güneyde Ayvalık adaları ve arkada Midilli. Tek çizim çağrısı. few: telefon, köşeler seyrek.
 * Normaller ağdan değil yüksekliğin kendisinden, köşe aralığından sık örneklenerek çıkar: sırtlar ve dereler üçgen sayısı artmadan ışık alır. Dereler yamaç aşağı uzanır, köşe sıraları da
 * öyle: ışık bantlanmaz. aLand: ağaçlığın payı, kayanın payı, dere loşluğu, pus.
 */
export function farLandGeometry(few = false) {
  const P = [], N = [], K = [], I = [], ridge = (x, z, s) => { const q = 1 - Math.abs(fbm2(x * s, z * s, 4) * 2 - 1); return q * q; };
  /** at(u, v) → [x, z]; h(x, z) → yükseklik; gap: normalin örnek aralığı (m); haze(v, y): pus; hem(j, y): sıranın çizildiği yükseklik. */
  const sheet = (nu, rows, at, h, gap, haze, hem) => {
    const o = P.length / 3, W = nu + 1;
    rows.forEach((v, j) => {
      for (let i = 0; i <= nu; i++) {
        const [x, z] = at(i / nu, v), y = h(x, z), e = h(x + gap, z), w = h(x - gap, z), n = h(x, z + gap), q = h(x, z - gap), dx = (e - w) / gap / 2, dz = (n - q) / gap / 2, up = 1 / Math.hypot(dx, 1, dz), hollow = ((e + w + n + q) / 4 - y) / gap;
        P.push(x, hem(j, y), z); N.push(-dx * up, up, -dz * up);
        K.push(255 * (0.96 - 0.62 * smooth(0.36, 0.66, fbm2(x * 0.003 + 7, z * 0.003, 3) + (1 - up) * 0.2)), 255 * smooth(0.18, 0.4, 1 - up), 255 * clamp(0.86 - hollow * 1.6, 0.55, 1), 255 * Math.min(1, haze(v, Math.max(y, 0))));
      }
    });
    const near = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nu; i++) { const a = o + j * W + i, b = a + 1, c = a + W, d = c + 1; if (near(a, d) > near(b, c)) I.push(a, b, d, a, d, c); else I.push(a, b, c, b, d, c); } // köşegen, ışığı birbirine benzeyen iki köşeyi bağlar: sırtta testere dişi olmaz
  };
  const range = (r0, r1, top, seed, haze, k, a0, a1, nu, rows) => { // açı: 0 doğu, -90 kuzey. k: şekillerin sıklığı (uzak sırada geniş)
    const span = (a0 - a1) * RAD, mid = (r0 + r1) / 2; sheet(nu, rows, (u, v) => { const a = lerp(a0, a1, u) * RAD, r = lerp(r0, r1, v); return [Math.cos(a) * r, Math.sin(a) * r - 130]; }, (x, z) => {
      const r = Math.hypot(x, z + 130), v = (r - r0) / (r1 - r0); let a = a0 * RAD - Math.atan2(z + 130, x); if (a < -0.1) a += TURN; const u = a / span, uc = u + (noise2(u * 40 + seed, v * 2) - 0.5) * 0.045, cape = smooth(0.01, 0.1, uc) * smooth(0.99, 0.9, uc);
      const s = a * mid, lean = noise2(s * 0.0009 * k + seed, 3.7) - 0.5, t = s + (r1 - r) * lean * 1.1 + seed, rib = ridge(t, r * 0.4, 0.002 * k), big = ridge(x + seed, z, 0.00065 * k), foot = smooth(0, 0.3, v) * (1 - 0.75 * smooth(0.34, 0.6, v)) * (0.25 + 1.1 * ridge(t + 900, r * 0.5, 0.0011 * k)); // lean: sırtlar yamaç aşağı düz değil, verev iner
      return top * cape * (0.34 * foot * (0.75 + 0.5 * rib) + smooth(0.34, 1, v) * (0.4 + 0.6 * big + 0.3 * Math.sqrt(big) * rib + 0.24 * (rib - 0.35) + 0.14 * (fbm2(s * 0.011 * k, r * 0.004, 2) - 0.5))) - 25 * (1 - cape);
    }, mid * 0.008, haze, (j, y) => (j ? y : y - 60));
  };
  range(3000, 5200, 800, 900, (v, y) => 0.5 + 0.2 * Math.exp(-y / 200), 0.6, 34, -214, few ? 120 : 220, few ? [0, 0.4, 0.62, 0.8, 1] : [0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1]);
  range(860, 2300, 370, 0, (v, y) => 0.12 + 0.15 * v + 0.18 * Math.exp(-y / 70), 1, 26, -206, few ? 220 : 360, few ? [0, 0.12, 0.23, 0.34, 0.5, 0.64, 0.77, 0.89, 1] : [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.45, 0.55, 0.64, 0.73, 0.82, 0.91, 1]);
  if (few) { // masaüstü suyun altında kalan pikseli atar; telefonda dağların denize inen yüzü su çizgisinde kesilir (adaların eteğini lite-sky.js suya oturtur, kuzeyde deniz yoktur)
    const all = I.splice(0), made = new Map(), mix = (L, n, a, b, t) => { for (let k = 0; k < n; k++) L.push(lerp(L[a * n + k], L[b * n + k], t)); }, shore = (a, b) => { if (a > b) return shore(b, a); const k = a * 1e4 + b; if (!made.has(k)) { const t = P[a * 3 + 1] / (P[a * 3 + 1] - P[b * 3 + 1]); made.set(k, P.length / 3); mix(P, 3, a, b, t); P[P.length - 2] = 0; mix(N, 3, a, b, t); mix(K, 4, a, b, t); } return made.get(k); };
    for (let i = 0; i < all.length; i += 3) {
      const T = all.slice(i, i + 3), O = []; if (T.every(v => P[v * 3 + 2] <= 0)) { I.push(...T); continue; }
      T.forEach((a, k) => { const b = T[(k + 1) % 3], dry = P[a * 3 + 1] > 0; if (dry) O.push(a); if (dry !== P[b * 3 + 1] > 0) O.push(shore(a, b)); }); for (let k = 2; k < O.length; k++) I.push(O[0], O[k - 1], O[k]);
    }
  }
  const island = (x, z, rx, rz, h, seed, haze) => { // tepeden kıyıya halkalar; telefonda yalnız kasabaya bakan yanı ve iki ucu
    const rows = few ? (rx > 200 ? 6 : 4) : 10, arc = few ? 230 * RAD : TURN, a0 = Math.atan2((-100 - z) / rz, -x / rx) - arc / 2, rim = a => 0.72 + 0.5 * noise2(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7 + 5);
    sheet(few ? (rx > 2e3 ? 44 : rx > 200 ? 26 : 12) : 64, Array.from({ length: rows + 1 }, (_, j) => j / rows), (u, v) => { const a = a0 + arc * u, r = v * rim(a); return [x + Math.cos(a) * r * rx, z + Math.sin(a) * r * rz]; }, (px, pz) => {
      const X = (px - x) / rx, Z = (pz - z) / rz, f = 1 - Math.hypot(X, Z) / rim(Math.atan2(Z, X)); return h * smooth(0, 0.75, f) * (0.24 + 0.85 * fbm2(px / rx * 2.1 + seed, pz / rz * 1.6 + seed, 3) + 0.4 * (ridge(X * 3 + seed, Z * 2 + seed, 0.8) - 0.3)) + 2;
    }, rx * 0.03, (v, y) => haze + 0.3 * Math.exp(-y / Math.max(12, h * 0.25)), (j, y) => (j === rows ? -6 : y));
  };
  island(-900, 7600, 5200, 1500, 760, 3, 0.62); island(-5200, 5600, 2300, 1200, 380, 11, 0.6); // Midilli
  island(-1750, 1500, 620, 380, 105, 21, 0.2); island(-760, 2250, 520, 300, 74, 22, 0.28); island(330, 1750, 330, 210, 48, 23, 0.22); island(1050, 2500, 560, 330, 92, 24, 0.32); island(1900, 1450, 760, 420, 120, 25, 0.24); island(-150, 1080, 105, 70, 17, 26, 0.12); island(760, 1240, 75, 55, 12, 27, 0.14);
  // Üçgenler, kasabadan bakılan yöne göre 32 dilime dizilir ve dizin iki kez yazılır: hangi yöne bakılırsa bakılsın görünen dilimler tek parçadır (faceFarLand)
  const cut = Array.from({ length: SLICES }, () => []); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]; cut[Math.floor((Math.atan2(P[a + 2] + P[b + 2] + P[c + 2] + 390, P[a] + P[b] + P[c]) / Math.PI / 2 + 1) * SLICES) % SLICES].push(I[i], I[i + 1], I[i + 2]); }
  const at = [0]; I.length = 0; for (let r = 0; r < 2; r++) for (const s of cut) { for (const v of s) I.push(v); at.push(I.length); }
  const g = new THREE.BufferGeometry(); g.userData.at = at; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aLand', new THREE.Uint8BufferAttribute(K, 4, true)); g.setIndex(I);
  return g;
}

const SLICES = 32, TURN = Math.PI * 2, _look = new THREE.Vector3();
/** Yalnız görünen dağ ve ada dilimlerini çizer. Dilim, kameradan bakınca köşelerinin (en yakın ve en uzak kara: 860 ve 9000 m) arasında kalan açıdır; pay, dilimden taşan üçgenler içindir. */
function faceFarLand(renderer, scene, camera) {
  const at = this.geometry.userData.at, d = camera.getWorldDirection(_look), flat = Math.hypot(d.x, d.z); if (!camera.isPerspectiveCamera || flat < 0.75) return void this.geometry.setDrawRange(0, at[SLICES]);
  const e = camera.matrixWorld.elements, look = Math.atan2(d.z, d.x), half = viewCone(camera) / flat + 0.09, s = Math.floor(look / TURN * SLICES); let lo = 99, hi = -99;
  for (let i = -SLICES / 2; i < SLICES / 2; i++) {
    let a = 9, b = -9; for (let k = 0; k < 4; k++) { const t = (s + i + (k & 1)) / SLICES * TURN, r = k & 2 ? 9000 : 860; let q = Math.atan2(Math.sin(t) * r - 130 - e[14], Math.cos(t) * r - e[12]) - look; q -= Math.round(q / TURN) * TURN; if (q < a) a = q; if (q > b) b = q; }
    if (b - a < Math.PI && b > -half && a < half) { if (i < lo) lo = i; if (i > hi) hi = i; }
  }
  const n = Math.min(SLICES, hi - lo + 1), f = (((s + lo) % SLICES) + SLICES) % SLICES; n > 0 ? this.geometry.setDrawRange(at[f], at[f + n] - at[f]) : this.geometry.setDrawRange(0, 0);
}

/** Deniz yüzeyi: kıyıda sık, ufka doğru seyrekleşen ızgara (y = 0). */
function seaGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 40, 24).rotateX(-Math.PI / 2), A = g.attributes.position; g.deleteAttribute('normal'); g.deleteAttribute('uv');
  for (let i = 0; i < A.count; i++) { const u = A.getX(i) * 2, v = A.getZ(i) + 0.5; A.setXYZ(i, u * (500 + 11500 * u * u), 0, -60 - 3200 * smooth(0.36, 0.62, Math.abs(u)) * (1 - v) ** 3 + 660 * v + 14000 * v ** 4); }
  g.userData.rows = Array.from({ length: 24 }, (_, j) => { const r = [1e9, -1e9]; for (let i = j * 41; i < (j + 2) * 41; i++) { r[0] = Math.min(r[0], A.getZ(i)); r[1] = Math.max(r[1], A.getZ(i)); } return r; }); return g; // rows: her sıranın kuzey ve güney ucu (lite-sky.js faceSea)
}

/** Kuşbakışı lamba haritası: R parlaklık, G lamba yüksekliği / 200 m, B karanlığa eklenecek ekran payı (yüzeyler hazır okur, lite-glsl.js). Yükseklik havuzun dışına da yayılır: köşesi karanlıkta kalan büyük döşeme de onu doğru okur. */
function lampMap(list) {
  const W = 512, H = 688, { x0, z0, x1, z1 } = BOUNDS, kx = W / (x1 - x0), kz = H / (z1 - z0), d = new Uint8Array(W * H * 4), near = new Float32Array(W * H).fill(1e9), R = 12.5, FAR = 28;
  for (const l of list) {
    const cx = (l.x - x0) * kx, cz = (l.z - z0) * kz, y = clamp(l.y / 200, 0, 1) * 255;
    for (let j = Math.max(0, Math.floor(cz - FAR * kz)); j <= Math.min(H - 1, cz + FAR * kz); j++) for (let i = Math.max(0, Math.floor(cx - FAR * kx)); i <= Math.min(W - 1, cx + FAR * kx); i++) {
      const m = Math.hypot((i + 0.5 - cx) / kx, (j + 0.5 - cz) / kz), f = 1 - m / R, o = (j * W + i) * 4; if (m < near[o / 4]) { near[o / 4] = m; d[o + 1] = y; } if (f <= 0) continue;
      const v = f * f * (3 - 2 * f) * 235; d[o] = Math.min(255, Math.max(d[o], v) + Math.min(d[o], v) * 0.5);
    }
  }
  for (let o = 0; o < d.length; o += 4) if (d[o]) d[o + 2] = rise(1.15 * (d[o] / 255) ** 2) * 255;
  return dataTexture(d, W, { height: H, clamp: true });
}
function lampHalos(list, U) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(l => [l.x, l.y, l.z]), 3));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uNight: U.uNight, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vF; uniform float uPx; void main() { vec4 v = modelViewMatrix * vec4( position, 1. ); float d = length( v.xyz ); gl_Position = projectionMatrix * v; gl_PointSize = clamp( uPx * 3.2 / d, 4., uPx * .3 ); vF = smoothstep( .8, 4., d ) * exp( - d * .0022 ); }',
    fragmentShader: 'varying float vF; uniform float uNight; void main() { float r = length( gl_PointCoord - .5 ) * 2., a = max( 0., 1. - r ); gl_FragColor = vec4( vec3( 1., .62, .26 ) * ( a * a * a * .6 + pow( a, 9. ) * .7 ) * vF * uNight, 1. ); }' }));
  p.name = 'lamba-haleleri'; p.frustumCulled = false; p.renderOrder = 70; const vp = new THREE.Vector4(); p.onBeforeRender = (r, s, cam) => { p.material.uniforms.uPx.value = r.getCurrentViewport(vp).w * cam.projectionMatrix.elements[5] * 0.5; }; return p;
}

/** Saat → güneş yönü. 39° kuzey yaz sonu; öğle 13.2. Batı biraz güneye kaydırıldı: gün batımı denize düşsün. */
function sunDirection(hour, out) {
  const H = (hour - 13.2) * 15 * RAD, lat = 39 * RAD, dec = 11 * RAD, y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const west = Math.cos(dec) * Math.sin(H), south = Math.sin(lat) * Math.cos(dec) * Math.cos(H) - Math.cos(lat) * Math.sin(dec), t = -0.62 * sat((hour - 13.2) / 4), c = Math.cos(t), s = Math.sin(t);
  return out.set(-(west * c + south * s), y, south * c - west * s).normalize();
}

export function createEnvironment({ scene, renderer, quality = {} }) {
  const phone = phonePath() ? createPhoneLight() : null, maps = phone && createSunMaps({ renderer, level: quality.level, own: !quality.lean, rich: quality.rich, world: phone.world }), lite = !phone && quality.level === 'low', shadows = !phone && quality.shadows !== false, size = quality.shadowSize || (quality.level === 'high' ? 2048 : 1024), farShadow = shadows && !lite;
  installToneMapping(renderer); renderer.shadowMap.enabled = quality.shadows !== false; renderer.shadowMap.type = THREE.PCFShadowMap;
  const S = SHARED, U = {
    uZenith: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3(0.42, 0.62, 0.66).normalize() }, uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() }, uEnvTint: { value: new THREE.Vector3(1, 1, 1) }, uCloudT: { value: 0 }, uBulut: { value: 0 }, uFog: { value: 0.0004 }, uSea: { value: 1 }, uEnv: { value: 0 }, uHorizon: S.uHorizon, uGlow: S.uGlow, uGlowK: S.uGlowK, uSunFlat: S.uSunFlat, uNight: S.uNight, uMacro: S.uMacro, uWater: S.uWater, uHeight: S.uHeight, uHeightBox: S.uHeightBox, uTime: S.uTime,
  };
  const root = new THREE.Group(); root.name = 'cevre'; scene.add(root);
  const add = (g, mat, order) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; root.add(m); return m; };
  const shader = (vertexShader, fragmentShader, o) => new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, ...o });

  // Gökyüzü opaklardan sonra çizilir: kapalı pikseller hesaplanmaz. Telefonda gök, deniz ve uzak kara lite-sky.js'ten gelir
  const ball = new THREE.SphereGeometry(1, 32, 20), seaGeo = seaGeometry(), lit = phone && createPhoneSky({ renderer, root, U, level: quality.level, landGeometry: farLandGeometry(true), seaGeometry: seaGeo, faceLand: faceFarLand });
  const sky = lit?.sky || add(ball, shader(SKY_VERT, SKY_FRAG, { side: THREE.BackSide, depthWrite: false }), 60); sky.name = 'gokyuzu';
  const land = lit?.land || add(farLandGeometry(), shader(LAND_VERT, LAND_FRAG, { side: THREE.DoubleSide }), 50); land.name = 'uzak-kara'; land.onBeforeRender = faceFarLand;
  const sea = lit?.sea || add(seaGeo, shader(SEA_VERT, SEA_FRAG, { transparent: true, depthWrite: true }), -1); sea.name = 'deniz'; if (lit) scene.background = S.uHorizon.value; // kubbenin altı yok: açık kalan yer ufuk renginde

  // Işıklar
  const sun = new THREE.DirectionalLight('#ffffff', 3), hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); sun.name = 'gunes'; root.add(sun, sun.target, hemi);
  const setupShadow = (l, half, px, radius, nb, bias) => { l.castShadow = true; const c = l.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = half * 2 + 330; l.shadow.mapSize.set(px, px); l.shadow.radius = radius; l.shadow.normalBias = nb; l.shadow.bias = bias; c.updateProjectionMatrix(); };
  let far = null; if (shadows) setupShadow(sun, SHADOW_HALF, size, 1.7, 0.035, -0.00025);
  if (farShadow) { far = new THREE.DirectionalLight('#000000', 1); setupShadow(far, FAR_HALF, quality.level === 'high' ? 2048 : 1024, -1.6, 0.45, -0.0008); far.shadow.autoUpdate = false; far.shadow.camera.userData.uzak = true; far.name = 'uzak-golge'; root.add(far, far.target); }
  scene.fog = new THREE.FogExp2('#dfe6df', U.uFog.value);

  // Ortam yansıması (yalnız masaüstü): güneşsiz gökyüzü + yer rengi küçük bir sahneden süzülür. Telefonda parlayan her şey lite-env.js'in haritasını okur, three'ninki hiç kurulmaz
  const pmrem = phone ? null : new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envUniforms = { ...U, uEnv: { value: 1 } };
  if (pmrem) { envScene.add(new THREE.Mesh(ball, new THREE.ShaderMaterial({ uniforms: envUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }))); envScene.children[0].frustumCulled = false; }
  let halo = null, envRT = null, envHour = -99; const skyNow = [U.uZenith.value, U.uMid.value, S.uHorizon.value, S.uGlow.value, U.uGround.value], envSky = Array.from({ length: 5 }, () => new THREE.Color(9, 9, 9));
  const bakeEnv = () => { if (!pmrem) return; const rt = pmrem.fromScene(envScene, 0, 0.1, 10); scene.environment = rt.texture; envRT?.dispose(); envRT = rt; envHour = hour; };

  // ---- gün döngüsü
  let pace = 1, hour = DEFAULT_HOUR, flow = true, applied = -99, night = 0, gloom = 0, dull = 0, puffs = FAIR, envDull = 0; /* gloom: istenen kapalılık, dull: göğe işlenmiş olanı, puffs: bölgenin kendi bulutu */ const ash = new THREE.Color(); const dir = new THREE.Vector3(), light = new THREE.Vector3(), lastLight = new THREE.Vector3(), farDir = new THREE.Vector3(), farAt = new THREE.Vector3(1e9, 0, 0); let farAge = 1e9;
  const tint = (c, [a, b]) => c.setRGB(c.r * lerp(a.x, b.x, night), c.g * lerp(a.y, b.y, night), c.b * lerp(a.z, b.z, night));
  /** Yağmur bulutu: rengi kendi aydınlığında griye çeker, k kadar koyulaştırır; gölgenin serinliği kalır. */
  const greyed = (c, share, k) => { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; return c.lerp(ash.setRGB(l * 0.94, l, l * 1.08), share * dull).multiplyScalar(lerp(1, k, dull)); };
  const applyHour = () => {
    applied = hour; dull = gloom; sunDirection(hour, dir); const el = Math.asin(clamp(dir.y, -1, 1)) / RAD; let i = 1; while (i < COLS.length - 1 && el > COLS[i][0]) i++;
    const A = COLS[i - 1], B = COLS[i], k = sat((el - A[0]) / (B[0] - A[0])), col = (n, out) => out.copy(A[n]).lerp(B[n], k), num = n => lerp(A[n], B[n], k);
    col(1, U.uZenith.value); col(2, U.uMid.value); col(3, S.uHorizon.value); col(4, S.uGlow.value); col(5, sun.color); sun.intensity = num(6); col(7, hemi.color); col(8, hemi.groundColor); hemi.intensity = num(9) * (lite ? 1 : 0.62); S.uGlowK.value = num(10); U.uSea.value = num(11); col(12, U.uCloudLit.value); col(13, U.uCloudDark.value);
    if (dull > 0) { // bulut güneşi örter: doğrudan ışık onda bire iner, gök her yandan yumuşak aydınlatır
      const Z = U.uZenith.value, H = S.uHorizon.value; greyed(H, 0.86, 0.8); greyed(S.uGlow.value, 0.9, 0.7); greyed(U.uMid.value, 0.9, 1); U.uMid.value.lerp(H, 0.45 * dull); greyed(Z, 0.88, 1); Z.lerp(H, 0.3 * dull); greyed(U.uCloudLit.value, 0.85, 0.52); greyed(U.uCloudDark.value, 0.8, 0.56);
      greyed(sun.color, 0.8, 1); sun.intensity *= lerp(1, 0.2, dull); greyed(hemi.color, 0.5, 1.5); greyed(hemi.groundColor, 0.5, 1.25); S.uGlowK.value *= 1 - 0.85 * dull; U.uSea.value *= lerp(1, 0.72, dull);
    }
    night = smooth(5, -4.5, el); S.uNight.value = night; if (S.emissive) S.emissive.emissiveIntensity = lerp(0.12, 2.6, night); if (halo) halo.visible = night > 0.02; S.uLite.value = 1.25; scene.environmentIntensity = 0.95; scene.fog.color.copy(S.uHorizon.value); U.uFog.value = scene.fog.density = 0.00022 * (1 + 3 * dull);
    const moonlit = el < -5; light.copy(moonlit ? U.uMoonDir.value : dir); if (light.y < 0.04) { light.y = 0.04; light.normalize(); }
    U.uSunDir.value.copy(moonlit ? U.uMoonDir.value : dir); S.uSunDir.value.copy(U.uSunDir.value); S.uSunFlat.value.set(dir.x, dir.z).normalize(); U.uSunCol.value.copy(sun.color).multiplyScalar(Math.min(1, sun.intensity / 3));
    envUniforms.uEnv.value = lerp(1.15, 1.5, night); U.uGround.value.copy(hemi.groundColor).multiplyScalar(lerp(0.12, 0.55, sat(sun.intensity / 3.4)));
    tint(sun.color, TINT.sun); tint(hemi.color, TINT.sky); tint(hemi.groundColor, TINT.sky); U.uEnvTint.value.lerpVectors(TINT.sky[0], TINT.sky[1], night);
    hemi.position.set(-light.x * 0.45, 1, -light.z * 0.45); // yer yer zıplayan ışık güneşin karşısından gelsin
    if (lastLight.dot(light) < 0.99998) lastLight.copy(light); // gölge yönü küçük adımlarla döner: kenarlar titremez
    maps?.turn(lastLight); phone?.apply({ sun, hemi, light: lastLight, envK: 0.95, sky: { zenith: U.uZenith.value, mid: U.uMid.value, horizon: S.uHorizon.value, glow: S.uGlow.value, ground: U.uGround.value, sunCol: U.uSunCol.value, sun: U.uSunDir.value, flat: S.uSunFlat.value, glowK: S.uGlowK.value, night, env: envUniforms.uEnv.value, tint: U.uEnvTint.value } });
    // Ortam yansıması yalnız gökyüzü rengi gözle görülür biçimde değişince yenilenir: gün ortasında dakikalarca, gün batımında ~1 dk'da bir
    const gap = 12 - Math.abs(Math.abs(hour - envHour) % 24 - 12); let shift = 0; skyNow.forEach((q, i) => { const w = envSky[i]; shift = Math.max(shift, Math.abs(q.r - w.r), Math.abs(q.g - w.g), Math.abs(q.b - w.b)); });
    if (pmrem && (gap > 2.5 || (gap > 0.3 && shift > 0.02) || Math.abs(dull - envDull) > 0.24 || dull !== envDull && !(dull % 1))) { skyNow.forEach((q, i) => envSky[i].copy(q)); envDull = dull; bakeEnv(); }
  };

  const X = new THREE.Vector3(), Y = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(), fwd = new THREE.Vector3(), _at = new THREE.Vector3(), _dir = new THREE.Vector3();
  /** Gölge kamerasını hedefe oturtur; hedef, ışık düzleminde tam doku adımına yuvarlanır. */
  const aim = (l, d, at, half) => {
    X.crossVectors(UP, d).normalize(); Y.crossVectors(d, X); const tx = half * 2 / l.shadow.mapSize.x, a = Math.round(at.dot(X) / tx) * tx, b = Math.round(at.dot(Y) / tx) * tx, z = Math.round(at.dot(d));
    l.target.position.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(d, z); l.position.copy(l.target.position).addScaledVector(d, half + 150); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  };
  const env = {
    sun, sky, sea, far, group: root, maps,
    get hour() { return hour; }, get nightFactor() { return night; }, get flowing() { return flow; }, /** Zamanın akışı kaç kat (bankta dinlenen için güneş yürür: game/oturma.js). */ get pace() { return pace; }, set pace(v) { pace = v; },
    /** Saate atlar; zaman oradan yavaşça akmayı sürdürür. hold=true: o saatte sabitler. setHour(null): sabitlemeyi kaldırır. */
    setHour(h, hold = false) { flow = !hold; if (h == null) return; const was = hour; hour = ((h % 24) + 24) % 24; farAge = 1e9; applyHour(); if (Math.abs(hour - was) > 0.05) maps?.refresh(); },
    /** WebGL bağlamı geri gelince GPU'da silinen yansıma ve uzak gölge haritasını yeniler. */
    /** Telefon yolu: durağan dünya kurulunca güneş haritaları onu toplar (sun.js). */
    setWorld(o) { maps?.setWorld({ scene, ...o }); },
    /** Telefon yolu: gölgesi her karede çizilen gruplar (sürücü ve bisiklet). */
    setPlayer(...groups) { maps?.setPlayer(...groups); },
    /** Güneş haritalarının bu karedeki payı; dünyanın öteki güncellemelerinden sonra çağrılır. */
    drawSun(view) { const p = view?.player?.pos || view?.camera?.position; if (p) maps?.step(p); },
    /** Sokak lambaları [{x,y,z}] (kit.lamps): gece zeminde ışık havuzu ve lamba çevresinde hale. Dünya kurulduktan sonra bir kez çağrılır. */
    setLamps(list) { const old = S.uLamps.value; S.uLamps.value = lampMap(list); old?.dispose(); if (halo) { root.remove(halo); halo.geometry.dispose(); halo.material.dispose(); } root.add(halo = lampHalos(list, U)); halo.visible = night > 0.02; },
    /** Bisiklet farı: at dünya noktası, dir birim yön, power 0 ise kapalı. Dünya, eşya ve canlılar bununla aydınlanır (lite-glsl.js GLSL_BEAM). */
    setBeam(at, dir, power) {
      const w = power * night; S.uBeam.value.w = w > 0.01 ? w : 0; if (w > 0.01) { S.uBeam.value.set(at.x, at.y, at.z, w); S.uBeamD.value.copy(dir); }
      const B = S.uBeam.value, D = S.uBeamD.value; put4(AT.beam, B.x, B.y, B.z, B.w); put4(AT.beamD, D.x, D.y, D.z, 0);
    },
    /** Bir noktadaki lamba ışığı: out.xyz lambaya doğru birim yön, out.w güç 0..1 (gündüz 0). Oyuncunun ağları bununla aydınlanır (models/lamp-light.js). */
    lampAt(x, y, z, out) {
      out.set(0, 1, 0, 0); const t = S.uLamps.value?.image, b = S.uHeightBox.value; if (night < 0.01 || !t || t.width < 2) return out;
      const W = t.width, H = t.height, d = t.data, u = (x - b.x) * b.z * W - 0.5, v = (z - b.y) * b.w * H - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 1 || j < 1 || i > W - 3 || j > H - 3) return out;
      const at = (a, c) => d[((j + c) * W + i + a) * 4] / 255, p = u - i, q = v - j, r = lerp(lerp(at(0, 0), at(1, 0), p), lerp(at(0, 1), at(1, 1), p), q); if (r < 0.004) return out;
      const h = d[((q > 0.5 ? j + 1 : j) * W + (p > 0.5 ? i + 1 : i)) * 4 + 1] / 255 * 200 - y, gx = lerp(at(1, 0) + at(2, 0) - at(-1, 0) - at(0, 0), at(1, 1) + at(2, 1) - at(-1, 1) - at(0, 1), q) * b.z * W, gz = lerp(at(0, 1) + at(0, 2) - at(0, -1) - at(0, 0), at(1, 1) + at(1, 2) - at(1, -1) - at(1, 0), p) * b.w * H;
      const g = Math.hypot(gx, gz) || 1, far = 12.5 * (0.5 + Math.sin(Math.asin(clamp(1 - 2 * r / 0.92, -1, 1)) / 3)), l = Math.hypot(far, h) || 1; // lampMap'in düşüş eğrisinin tersi: lambaya yatay uzaklık
      return out.set(gx / g * far / l, h / l, gz / g * far / l, 0.5 * lampPool(r, h, night)); // yarısı: oyuncunun malzemesi (models/lamp-light.js) lamba rengini iki kat güçlü tutar
    },
    /** Göğün bulutu: 0 olağan, 1 iri beyaz bulutlar. */
    setClouds(k) { puffs = Math.max(k, FAIR); U.uBulut.value = Math.max(puffs, gloom); },
    /**
     * Yağmur (game/weather.js): cloud göğün kapalılığı, wet yerin ıslaklığı, rain yağış; hepsi 0..1. Yalnız sayı değişir, malzeme aynı kalır. Gök yüzde birlik adımlarla kararır:
     * her karede yeniden hesaplanmaz.
     */
    setWeather({ cloud, wet, rain }) {
      const c = cloud < 0.005 ? 0 : cloud > 0.995 ? 1 : Math.round(cloud * 100) / 100; if (c !== gloom) { gloom = c; U.uBulut.value = Math.max(puffs, c); applyHour(); }
      const W = S.uWet.value; W.x = wet; W.y = rain; PK[AT.wet * 4 + 3] = wet; PK[AT.rain * 4 + 3] = rain;
    },
    /** Filmin izi için (game/film-iz.js) hava ve far, f'nin i. yerinden: AIR sayı. Geri yazarken aynı sıra. */
    air(f, i, back = false) {
      const B = S.uBeam.value, D = S.uBeamD.value, W = S.uWet.value; if (!back) { f[i] = gloom; f[i + 1] = W.x; f[i + 2] = W.y; B.toArray(f, i + 3); D.toArray(f, i + 7); return; }
      this.setWeather({ cloud: f[i], wet: f[i + 1], rain: f[i + 2] }); _at.fromArray(f, i + 3); _dir.fromArray(f, i + 7); if (_dir.lengthSq() > 0) _dir.normalize(); this.setBeam(_at, _dir, night > 0.01 ? f[i + 6] / night : 0);
    },
    update(dt, view) {
      S.uTime.value = (S.uTime.value + dt) % 7200; U.uCloudT.value += dt; lit?.update();
      if (flow) { hour = (hour + dt / SECONDS_PER_HOUR * Math.max(pace, night > 0.95 ? 4 : 1)) % 24; if (Math.abs(hour - applied) > 0.004) applyHour(); }
      const cam = view?.camera, p = view?.player?.pos || cam?.position; if (!p) return;
      if (shadows) {
        c.copy(p); if (cam) { cam.getWorldDirection(fwd); fwd.y = 0; c.addScaledVector(fwd.normalize(), SHADOW_HALF * 0.5); }
        farAge += dt; const moved = Math.hypot(p.x - farAt.x, p.z - farAt.z), fresh = farAge > 1e8 || moved > 200, redraw = far && (fresh || moved > 90 || (farAge > 15 && farDir.dot(lastLight) < 0.9996));
        const small = scene.userData.nearShadow; if (small && small[0] && small[0].castShadow !== (!redraw || fresh)) for (const m of small) m.castShadow = !m.castShadow; // yalnız uzak haritanın çizildiği karede ince işler hiç sorulmaz
        sun.shadow.autoUpdate = !redraw || fresh; if (sun.shadow.autoUpdate) aim(sun, lastLight, c, SHADOW_HALF); // iki harita aynı karede çizilmez: yakın gölge o kare için olduğu gibi kalır (ışınlanma dışında)
        if (redraw) { farAge = 0; farAt.copy(p); farDir.copy(lastLight); aim(far, farDir, p, FAR_HALF); far.shadow.needsUpdate = true; }
      } else { if (cam) maps?.plan(p, cam); sun.position.copy(p).addScaledVector(light, 100); sun.target.position.copy(p); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); }
    },
    dispose() { scene.remove(root); maps?.dispose(); envRT?.dispose(); pmrem?.dispose(); lit?.dispose(); ball.dispose(); seaGeo.dispose(); land.geometry.dispose(); for (const m of [sky, land, sea]) m.material.dispose(); sun.dispose(); far?.dispose(); },
  };
  if (phone) { const vp = new THREE.Vector4(); scene.onBeforeRender = (r, sc, cam) => { phone.box(S.uHeightBox.value); phone.before(cam, scene.fog.density, S.uTime.value, r.getCurrentViewport(vp).w); pickTiles(scene, cam); }; scene.onAfterRender = () => phone.after(); }
  lastLight.set(0, 0, 0); applyHour(); return env;
}
