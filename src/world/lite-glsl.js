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
  amb: 2, //     üç satır: ortam ışığı = [0] + [1]·n.y + [2]·dot(n.xz, güneş yatayı). w: [0] ince parıltı, [1] yerin ıslaklığı, [2] yağış (environment.js setWeather)
  wet: 3, rain: 4,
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
  if ( uPk[ ${AT.light} ].w <= 0. ) { a = vec3( 9. ); b = vec3( .5, .5, 0. ); } // dünya dışındaki sahne: harita okunmaz, her yer güneşlidir
}`;

/**
 * Güneş görünürlüğü 0..1. n: yakın haritadaki, f: dünya haritasındaki yer (pkSunAt). Tek süzülmüş okuma; yalnız yakın karenin kenar
 * bandında ikinci okuma vardır (keskinden yumuşağa geçiş). rider: oyuncunun kendi gölgesi de okunur (SHARED.own).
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

/** Yüzeylerin güneşi: yakın harita, kenar bandında dünya haritasına yumuşak geçiş. Oyuncunun kendi gölgesini malzeme ayrıca okur (yeri köşede hesaplanır). */
export const GLSL_SUN2 = /* glsl */`
uniform highp sampler2DShadow uSunT[ 3 ];
float pkSun2( highp vec3 n, highp vec3 f ) {
  highp vec2 c = abs( n.xy - .5 ); highp float e = max( c.x, c.y ); float s = 1.;
  if ( e < .497 ) s = textureLod( uSunT[ 0 ], n, 0. );
  if ( e > .45 ) s = mix( s, textureLod( uSunT[ 1 ], f, 0. ), clamp( float( e ) * 21.7 - 9.77, 0., 1. ) );
  return s;
}`;

/**
 * Son dokunuş, ekran renginde: renkler biraz doyar, koyular serine, açıklar ılığa çalar; krem duvar, krem taş ve krem zemin böyle ayrışır. Gökyüzüne, denize ve
 * sise uygulanmaz. name: iki yolun parçaları aynı gölgelendiricide buluşabilir, adları ayrı olmalı. GRADE işlemcideki karşılığı da besler (denemeler).
 */
export const GRADE = { sat: 1.2, low: [0.97, 1, 1.035], high: [1.015, 1, 0.975], s: 0.5, mid: 0.45 };
const vec = a => `vec3( ${a.map(v => v.toFixed(4)).join(', ')} )`;
export const glslGrade = name => /* glsl */`
vec3 ${name}( vec3 c ) { float l = dot( c, vec3( .3, .59, .11 ) ); return max( l + ( c - l ) * ${GRADE.sat.toFixed(4)}, 0. ) * mix( ${vec(GRADE.low)}, ${vec(GRADE.high)}, l ); }`;
/**
 * Ton eğrisi, karşıtlık ve sRGB tek adımda: karekök uzayında dördüncü derece polinom (ton.js installToneMapping eğrisine uydurulmuştur,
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

// ---------------------------------------------------------------- yüzeyler (yapı, arazi): ton eğrisi köşede, pikselde tek karekök
/** Kanal başına ton eğrisi: pkOut'un, renk dokunuşu içine katılmış (doygunluk hariç) hâli. Girdi rengin kareköküdür. TONE işlemcideki karşılığını da besler (denemeler). */
export const TONE = [[0.6726, 0.7042, 0.7428], [1.6635, 1.6161, 1.5449], [-1.8833, -1.909, -1.9334], [0.5029, 0.5324, 0.5688]];
/**
 * Yüzey ışığı köşede: m yüzeyin ortalama rengi (karekök), a ortam ışığı, veil sisten geriye kalan pay. lo.rgb gölgedeki, lo.rgb + hi.rgb güneşe tam bakan yüzün ekrandaki
 * rengi (yüzey rengine oranı). Piksel kabartmayı ve gölgeyi tek sayıda (e: ışığın ortam ışığına oranı) toplar, iki renk arasındaki yerini karekökü verir: üç kanal için
 * ayrı ayrı karekök ve ton eğrisi hesaplanmaz. lo.w güneşin ortama oranı, hi.w ölçek.
 */
export const GLSL_SURFACE = /* glsl */`
vec3 pkTone( vec3 c ) { c = min( c, 1.2 ); return c * ( ${TONE.map(vec).join(' + c * ( ')} ) ) ) ); }
void pkSurface( vec3 m, vec3 a, float veil, out vec4 lo, out vec4 hi ) {
  vec3 s = uPk[ ${AT.light} ].rgb, l = vec3( .3, .55, .15 ); float r = dot( s, l ) / max( dot( a, l ), 1e-3 ); m = max( m, .04 ); a = max( a, 0. ); vec3 top = pkTone( m * sqrt( a + s ) ); top -= .55 * max( min( top.r, min( top.g, top.b ) ) - .72, 0. ); // öğle güneşinde beyaz basamak kâğıt gibi yanmaz: derzi, lekesi ve kabartması kalır. En koyu kanala bakar: sarı, toprak ve turuncu olduğu gibi durur
  lo = vec4( pkTone( m * sqrt( a ) ) / m * veil, r ); hi = vec4( top / m * veil - lo.rgb, 1. / max( sqrt( 1. + r ) - 1., .02 ) );
}`;
/**
 * Yağmurda ıslanan yüzey (yalnız uPk[ wet ].w > 0 iken hesaplanır; kuru günde bedeli bir karşılaştırmadır). Köşe: ıslaklığın payı (üstü açık yüz tam, duvar üçte bir, saçak altı kuru)
 * ve yansımanın gücü (eğik bakışta büyür). Piksel: su birikintisinde (p) ıslaktan daha koyu ve daha parlaktır; göğün yansıması tek renktir, dik bakışta tepe, eğik bakışta ufuk.
 */
export const GLSL_WET_V = /* glsl */`
float pkSoak( vec3 n ) { return uPk[ ${AT.wet} ].w * ( n.y < - .2 ? 0. : .32 + .68 * max( n.y, 0. ) ); }
float pkMirror( vec3 n, highp vec3 d, float soak, float veil ) { float q = 1. - max( - dot( n, d ) / max( length( d ), .01 ), 0. ), up = max( n.y, 0. ); q *= q; return soak * up * up * up * ( .085 + .85 * q * q ) * veil; }`;
export const GLSL_WET_F = /* glsl */`
vec3 pkWet( vec3 c, float r, float p, vec3 night ) { float far = min( .1 + r * 1.6, 1. ); r = min( r * ( .55 + 1.25 * p ), .8 ); return mix( c * ( 1. - .28 * p ), mix( uPk[ ${AT.zenith} ].rgb, uPk[ ${AT.horizon} ].rgb, far ) * .9, r ) + night * ( r * 1.5 ); }`;
/** Pikselde yüzey ışığı. e: 1 + gölgede kabartma + güneş (açı x gölge x lo.w). */
export const GLSL_LIT = `vec3 pkVivid( vec3 c ) { return max( c * ${GRADE.sat.toFixed(3)} - dot( c, vec3( ${[0.3, 0.59, 0.11].map(v => (v * (GRADE.sat - 1)).toFixed(4)).join(', ')} ) ), 0. ); } // rengin doygunluğu yüzeylerde ışıktan önce verilir (GRADE)
vec3 pkLit( vec4 lo, vec4 hi, float e ) { return lo.rgb + hi.rgb * ( ( sqrt( max( e, 0. ) ) - 1. ) * hi.w ); }`;
/** Karekök uzayında, gecenin karanlığına (.03) eklenen ışığın payı. p2: ışığın doğrusal gücü. */
export const rise = p2 => Math.sqrt(0.03 + p2) - Math.sqrt(0.03);
/**
 * Yüzeylerin gece ışığı: lamba haritasının B kanalı ve farın deseni (beamPattern), ikisi de karekök uzayında karanlığa eklenecek payı hazır tutar (rise). Köşe yalnız rengi ve
 * sönmeyi verir: lamp.rgb lambanın payı (yüksekliğe ve yüzün yönüne göre), lamp.w farınki (önünde açılır, 50 m'de söner). Far, desenin perspektifle yansıtılmasıdır: beam üç
 * köşede doğrusaldır. at: lamba haritasındaki yer. m, a, veil: pkSurface'teki gibi; ton eğrisinin omzu burada hesaba girer, açık renkli taş parlamaz.
 */
export const GLSL_NIGHT_V = /* glsl */`uniform mediump sampler2D uLamps; // iki aşamada aynı duyarlık: farklısını telefonun derleyicisi bağlamaz
void pkNight( highp vec3 p, highp vec2 at, float up, vec3 m, vec3 a, float veil, out vec4 lamp, out highp vec3 beam ) {
  lamp = vec4( 0. ); beam = vec3( 0., 0., 1. ); if ( uPk[ ${AT.sun} ].w <= .01 ) return; m = max( m, .04 );
  vec3 gain = ( pkTone( m * sqrt( a + 1. ) ) - pkTone( m * sqrt( a ) ) ) / m * veil * ${(1 / rise(1)).toFixed(3)}; float h = textureLod( uLamps, at, 0. ).g * 200. - p.y;
  highp vec3 d = uPk[ ${AT.beamD} ].xyz, v = p - uPk[ ${AT.beam} ].xyz, x = normalize( vec3( - d.z, 0., d.x ) ), y = cross( x, d ); highp float f = dot( v, d ), w = .7 + f * .78;
  lamp = vec4( gain * vec3( 1., .723, .437 ) * sqrt( min( 1., uPk[ ${AT.sun} ].w * 2.5 ) * smoothstep( 9.5, 2., h ) * smoothstep( - 1.6, .2, h ) * ( .4 + .6 * max( up, 0. ) ) ), clamp( min( .2 + f * .3, 1. - f * .02 ), 0., 1. ) * gain.g * sqrt( uPk[ ${AT.beam} ].w ) );
  beam = vec3( vec2( dot( v, x ), dot( v, y ) ) * .5 + .5 * w, w );
}`;
export const GLSL_NIGHT_F = /* glsl */`uniform mediump sampler2D uLamps, uCookie;
vec3 pkNight( highp vec2 at, vec4 lamp, highp vec3 beam ) { vec3 a = lamp.rgb * textureLod( uLamps, at, 0. ).b; return a + ( vec3( 1.02, .97, .87 ) - a * .6 ) * ( textureProj( uCookie, beam ).r * lamp.w ); }`; // iki ışığın üst üste geldiği yer patlamasın
/** Farın deseni, n x n RGBA8 (yalnız R okunur): ortada parlak, enine yayvan bir göbek ve ona yumuşak karışan geniş ışık. Kenarı sıfırdır. Güç birdir; farınki vRamp'tadır. */
export function beamPattern(n) {
  const d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1, r = Math.min(1, Math.hypot(x, y)), q = Math.min(1, Math.hypot(x * 1.9, (y - 0.02) * 2.7)), m = 1 - r, c = 1 - q, edge = i && j && i < n - 1 && j < n - 1;
    d.fill(edge ? Math.min(255, Math.round(rise(m * m * (0.44 + 0.05 * Math.cos(r * 21) * m) + c * c * (3 - 2 * c) * 0.27) * 255)) : 0, (j * n + i) * 4, (j * n + i) * 4 + 3); d[(j * n + i) * 4 + 3] = 255;
  } return d;
}

/** Yön → sekizyüzlü yansıma haritasındaki yer (lite-env.js). Yönün boyu önemsizdir. */
export const GLSL_OCT = 'vec2 octAt( vec3 r ) { r /= abs( r.x ) + abs( r.y ) + abs( r.z ); return ( r.y >= 0. ? r.xz : ( 1. - abs( r.zx ) ) * vec2( r.x >= 0. ? 1. : -1., r.z >= 0. ? 1. : -1. ) ) * .5 + .5; }';
