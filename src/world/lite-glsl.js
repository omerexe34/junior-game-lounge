import { smooth } from '../core/math.js';
/**
 * Telefon yolunun (low ve mid) ortak uniform paketi ve GLSL parçaları. three'ye bağımlı değildir.
 *
 * Bütün dünya, model ve canlı malzemeleri aynı `uPk` dizisini okur. Değer düz bir Float32Array'dir: three malzeme uniformlarını
 * kopyalarken tipli dizinin başvurusunu korur, bu yüzden paketi bir kez doldurmak hepsini günceller (bkz. materials.js patchChunks).
 */
/** Paketteki vec4 sıraları. V ile bitenler kamera uzayındadır (three'nin hazır malzemeleri için). */
export const AT = {
  sun: 0, //     xyz güneş yönü (dünya), w gece katsayısı
  light: 1, //   rgb güneş ışığı (renk · güç / π), w gölge gücü: 0 ise güneş haritası hiç okunmaz (vitrin sahnesi)
  amb: 2, //     üç satır: ortam ışığı = [0] + [1]·n.y + [2]·dot(n.xz, güneş yatayı). w: [0] ince parıltı, [1] ıslaklık payı, [2] boş
  horizon: 5, // rgb ufuk rengi (ekran rengi), w parıltı gücü
  glow: 6, //    rgb güneş yanı ufuk rengi (ekran rengi), w sis yoğunluğu
  flat: 7, //    xy güneşin yatay yönü, z 1 / uzak düzlem, w saat (sn)
  upV: 8, sunV: 9, flatV: 10, // dünya yukarısı, güneş ve güneş yatayı kamera uzayında
  zenith: 11, // rgb tepe rengi (ekran rengi)
  near: 12, far: 15, // güneş haritalarının üçer satırı: dünya konumu → [0,1]³
  rider: 18, //  üç satır: yakın harita koordinatı → oyuncunun gölge penceresi. riderOn.w: 0 ise kapalı
  nearV: 21, farV: 24, // aynıları kamera uzayından
  lift: 30, //   gölge okuması için yüzeyden öteleme (m): x yakın, y dünya haritası. z: 1 m uzakta bir pikselin kapladığı boy (m)
  riderOn: 31,
  box: 32, //   xy yükseklik dokusunun köşesi, zw ölçeği (uHeight ve uLamps)
  beam: 33, beamD: 34, // bisiklet farının yeri (dünya) ve gücü (0: kapalı), yönü
};
export const PK_ROWS = 35;
export const PK = new Float32Array(PK_ROWS * 4);
/** Bir satırı yazar. */
export function put4(i, x, y, z, w) { const k = i * 4; PK[k] = x; PK[k + 1] = y; PK[k + 2] = z; if (w !== undefined) PK[k + 3] = w; }
/** 4x4 (sütun öncelikli) matrisin ilk üç satırını yazar. */
export function putRows(i, e) { for (let r = 0; r < 3; r++) { const k = (i + r) * 4; PK[k] = e[r]; PK[k + 1] = e[4 + r]; PK[k + 2] = e[8 + r]; PK[k + 3] = e[12 + r]; } }

export const GLSL_PACK = `uniform highp vec4 uPk[ ${PK_ROWS} ];`;

/** Güneş haritalarının sırası: 0 yakın (keskin), 1 bütün dünya, 2 oyuncu. Dizi benzeri düz nesnedir: three doku dizilerini kopyalamasın. */
export const SUN_TEX = { length: 3, 0: null, 1: null, 2: null };

/** Köşe gölgelendiricisi: sis (ekran rengiyle önceden çarpılmış, w = geriye kalan pay) ve ortam ışığı. d: kameradan noktaya. */
export const GLSL_VERTEX_LIGHT = /* glsl */`
vec4 pkFog( highp vec3 d ) {
  highp float l = length( d ); float f = max( 1. - exp( - uPk[ ${AT.glow} ].w * l ), smoothstep( .74, .97, l * uPk[ ${AT.flat} ].z ) );
  float m = dot( d.xz, uPk[ ${AT.flat} ].xy ) / max( length( d.xz ), 1e-3 ) * .5 + .5; m *= m;
  return vec4( mix( uPk[ ${AT.horizon} ].rgb, uPk[ ${AT.glow} ].rgb, m * m * m * uPk[ ${AT.horizon} ].w ) * f, 1. - f );
}
/** Pürüzlü zeminin güneşe karşı ışıltısı (GGX, pürüz .88): akşam güneşine bakınca taş ve asfalt ılık parlar. d: kameradan noktaya. Güneş ışığıyla çarpılır. */
float pkSheen( vec3 n, highp vec3 d ) {
  vec3 v = normalize( - d ), l = uPk[ ${AT.sun} ].xyz, h = normalize( v + l + vec3( 0., 1e-4, 0. ) ); float nl = max( dot( n, l ), 0. ), nv = max( dot( n, v ), .02 ), nh = max( dot( n, h ), 0. ), f = 1. - max( dot( v, h ), 0. ), q = nh * nh * - .4 + 1.;
  return .3 * nl * ( .04 + f * f * f * f * f ) / ( q * q * mix( 2. * nl * nv, nl + nv, .77 ) );
}
vec3 pkAmbient( vec3 n ) { return uPk[ ${AT.amb} ].rgb + uPk[ ${AT.amb + 1} ].rgb * n.y + uPk[ ${AT.amb + 2} ].rgb * dot( n.xz, uPk[ ${AT.flat} ].xy ); }
/** Köşede gölge koordinatı: p noktası, n yönünde öteleme payı kadar yüzeyden ayrılmış. rows: AT.near ya da AT.nearV (kamera uzayı). */
void pkSunAt( highp vec3 p, highp vec3 n, out highp vec3 a, out highp vec3 b, bool view ) {
  int k = view ? ${AT.nearV} : ${AT.near}; highp vec4 q = vec4( p + n * uPk[ ${AT.lift} ].x, 1. ), r = vec4( p + n * uPk[ ${AT.lift} ].y, 1. );
  a = vec3( dot( uPk[ k ], q ), dot( uPk[ k + 1 ], q ), dot( uPk[ k + 2 ], q ) ); b = vec3( dot( uPk[ k + 3 ], r ), dot( uPk[ k + 4 ], r ), dot( uPk[ k + 5 ], r ) );
}`;

/**
 * Güneş görünürlüğü 0..1. n: yakın haritadaki, f: dünya haritasındaki yer (pkSunAt). Tek süzülmüş okuma; yalnız yakın karenin kenar
 * bandında ikinci okuma vardır (keskinden yumuşağa geçiş). rider: oyuncunun kendi gölgesi de okunur (mid).
 */
export const glslSun = (rider = false) => /* glsl */`
uniform highp sampler2DShadow uSunT[ 3 ];
float pkSun( highp vec3 n, highp vec3 f ) {
  if ( uPk[ ${AT.light} ].w <= 0. ) return 1.;
  highp vec2 c = abs( n.xy - .5 ); highp float e = max( c.x, c.y ); float s = 1.;
  if ( e < .497 ) s = textureLod( uSunT[ 0 ], n, 0. );
  if ( e > .45 ) s = mix( s, textureLod( uSunT[ 1 ], f, 0. ), smoothstep( .45, .496, e ) );
  ${rider ? `if ( uPk[ ${AT.riderOn} ].w > 0. ) {
    highp vec4 q = vec4( n, 1. ); highp vec2 r = vec2( dot( uPk[ ${AT.rider} ], q ), dot( uPk[ ${AT.rider + 1} ], q ) ); c = abs( r - .5 );
    if ( max( c.x, c.y ) < .49 ) s = min( s, textureLod( uSunT[ 2 ], vec3( r, dot( uPk[ ${AT.rider + 2} ], q ) ), 0. ) );
  }` : ''}
  return s;
}`;

/**
 * Son dokunuş, ekran renginde: renkler biraz doyar, koyular serine, açıklar ılığa çalar; krem duvar, krem taş ve krem zemin böyle ayrışır. Gökyüzüne, denize ve
 * sise uygulanmaz. name: iki yolun parçaları aynı gölgelendiricide buluşabilir, adları ayrı olmalı. GRADE işlemcideki karşılığı da besler (denemeler).
 */
export const GRADE = { sat: 1.12, low: [0.94, 0.99, 1.07], high: [1.03, 1, 0.95], s: 0.5, mid: 0.45 };
const vec = a => `vec3( ${a.map(v => v.toFixed(4)).join(', ')} )`;
export const glslGrade = name => /* glsl */`
vec3 ${name}( vec3 c ) { float l = dot( c, vec3( .3, .59, .11 ) ); return max( l + ( c - l ) * ${GRADE.sat.toFixed(4)}, 0. ) * mix( ${vec(GRADE.low)}, ${vec(GRADE.high)}, l ); }`;
/**
 * Ton eğrisi, karşıtlık ve sRGB tek adımda: karekök uzayında dördüncü derece polinom (environment.js installToneMapping eğrisine uydurulmuştur,
 * ortalama sapma 1 / 255). c: doğrusal renk.
 */
const OUT = [0.7042, 1.6161, -1.909, 0.5324];
export const GLSL_OUT = /* glsl */`${glslGrade('pkGrade')}
vec3 pkOut( vec3 c ) { c = min( sqrt( max( c, 0. ) ), 1.2327 ); return pkGrade( c * ( ${OUT[0]} + c * ( ${OUT[1]} + c * ( ${OUT[2]} + c * ${OUT[3]} ) ) ) ); }`;
/** pkOut'un işlemcideki karşılığı. c: doğrusal [r, g, b], dönen: ekran rengi. */
export const pkOut = c => grade(c.map(v => { const s = Math.min(Math.sqrt(Math.max(v, 0)), 1.2327); return s * (OUT[0] + s * (OUT[1] + s * (OUT[2] + s * OUT[3]))); }));
export const grade = c => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return c.map((v, k) => Math.max(l + (v - l) * GRADE.sat, 0) * (GRADE.low[k] + (GRADE.high[k] - GRADE.low[k]) * l)); };

/**
 * Sokak lambasının havuzu. r: lamba haritasındaki parlaklık, h: lambanın yüzeyden yüksekliği (m), n: gece katsayısı. Dönen, yüzeyin baktığı yöne göre kısılıp ışığa
 * eklenir. Düşüş kareseldir: lambanın altı beyaza yanmaz, taşın dokusu kalır; lambalar güneş ufka değerken tam yanar, alacakaranlıkta da havuzları görünür.
 */
const GLSL_POOL = 'vec3 lampPool( float r, float h, float n ) { return vec3( 1.15, .6, .22 ) * ( r * r * min( 1., n * 2.5 ) * smoothstep( 9.5, 2., h ) * smoothstep( -1.6, .2, h ) ); }';
/** lampPool'un işlemcideki karşılığı; yalnız güç, renksiz (environment.js lampAt). */
export const lampPool = (r, h, n) => r * r * Math.min(1, n * 2.5) * smooth(9.5, 2, h) * smooth(-1.6, 0.2, h);

/**
 * Bisiklet farı (yalnız gece, models/headlamp.js açar). p: dünya noktası, at: farın yeri ve gücü, dir: yönü. Dönen, ışığa eklenir.
 * Gerçek bisiklet farı gibi yolu yakından uzağa eşit aydınlatır: yüzeyin eğimi sorulmaz, uzaklıkla ağır ağır söner.
 */
export const GLSL_BEAM = /* glsl */`
${GLSL_POOL}
vec3 bikeBeam( highp vec3 p, highp vec4 at, highp vec3 dir ) {
  highp vec3 v = p - at.xyz; highp float f = dot( v, dir ), r = length( v - dir * f ) / ( .7 + max( f, 0. ) * .78 );
  float m = 1. - min( r, 1. ), c = 1. - min( r * 2.3, 1. ); m = ( m * m * .46 + c * c * ( 3. - 2. * c ) * .26 ) * smoothstep( - .3, 5., f ); // geniş yaygın ışık ve parlak orta; tekerin dibi kısık, yoksa taş beyaza yanar
  return vec3( 1.08, 1., .86 ) * ( at.w * m / ( 1. + f * f * .0032 ) );
}`;

/** Gece ışığı: sokak lambalarının sıcak havuzu ve bisikletin farı. xz: dünya, y: yükseklik. Dönen, ışığa eklenir. */
export const GLSL_LAMP = /* glsl */`
uniform sampler2D uLamps;
${GLSL_BEAM}
vec3 pkLamp( highp vec3 p, float up ) {
  vec4 l = textureLod( uLamps, ( p.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw, 0. ); float h = l.g * 200. - p.y;
  vec3 c = lampPool( l.r, h, uPk[ ${AT.sun} ].w ) * ( .4 + .6 * max( up, 0. ) );
  return uPk[ ${AT.beam} ].w > 0. ? c + bikeBeam( p, uPk[ ${AT.beam} ], uPk[ ${AT.beamD} ].xyz ) : c;
}`;

/** Yön → sekizyüzlü yansıma haritasındaki yer (lite-env.js). Yönün boyu önemsizdir. */
export const GLSL_OCT = 'vec2 octAt( vec3 r ) { r /= abs( r.x ) + abs( r.y ) + abs( r.z ); return ( r.y >= 0. ? r.xz : ( 1. - abs( r.zx ) ) * vec2( r.x >= 0. ? 1. : -1., r.z >= 0. ? 1. : -1. ) ) * .5 + .5; }';
