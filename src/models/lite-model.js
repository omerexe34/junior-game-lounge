/**
 * Telefonda (low, mid) sürücünün, bisikletin ve dükkân odasının gölgelendiricileri. three'nin fiziksel malzemesi (GGX, PMREM, vernik) burada yoktur; masaüstünde kalır.
 * Altı program vardır: kumaş, takım, bisiklet, oda, birlikte sürerken uzaktaki sürücü ve kalabalık (far-model.js, far-crowd.js; yalnız odaya girilince kurulur). Dünyada, açılış ekranında, kazada, fotoğrafta ve dükkânda aynı programlar çalışır, yalnız uniformlar değişir
 * (lite-light.js ışık takımı): dükkân ilk açıldığında hiçbir şey derlenmez. Bu yüzden çeşit (#define) yoktur, her doku hep bağlıdır.
 *
 * Köşede: kemik, ortam ışığı, gölge yeri, bakış yönü, yansımanın bulanıklığı. Pikselde: taban rengi, bir ya da iki gölge okuması, tek yansıma okuması, güneşin
 * iki parıltısı (malzemenin kendi pürüzü ve üstündeki vernik), kenar ışığı. Türev ve discard yoktur: 4x MSAA ucuz kalır. Hesap dünya uzayındadır.
 * Köşeden gelen ışık, yön ve malzeme sayıları centroid okunur: kenarı ancak bir örneğinden geçen dar üçgende (çatal köprüsünün pahı) pikselin ortası üçgenin dışındadır, orada uzatılan değer kenar boyunca açıklı koyulu nokta dizisi çiziyordu.
 */
import { Color, DataArrayTexture, DataTexture, DoubleSide, GLSL3, LinearFilter, LinearMipmapLinearFilter, OneFactor, RawShaderMaterial, RepeatWrapping, SRGBColorSpace, Vector2, Vector3, Vector4 } from 'three';
import { GLSL_OCT, GLSL_OUT } from '../world/lite-glsl.js';
import { ROOM, SCALE as BIKE_SCALE } from './builder.js';
import { F, F_ROWS, noShade, V, V_ROWS } from './lite-light.js';
import { GLSL_BRUSH, GLSL_CILA, GLSL_FLEX, GLSL_KROM, GLSL_TURNED, GLSL_YAG } from './model-material.js';
import { DUR, SCALE } from './rider-build.js';
import { FLAP, LENS } from './rider-material.js';
import { SKIN_COUNT } from './rider-rig.js';
import { GLSL_MUD_F, GLSL_MUD_V, mudMap } from './mud-map.js';
import { STRIP } from './livery.js';
import { SLICES, SPOKE, treadMap } from './wheel.js';

const DESK = /[?&]gpu=0/.test(globalThis.location?.search || ''); // ?gpu=0: kıyas için masaüstü yolu (world/materials.js ile aynı)
/** Bu ayarda ışık yolu mu çizer? level: 'low' | 'mid' | 'high'. */
export const isLite = level => !DESK && (level === 'low' || level === 'mid');

const f1 = v => v.toFixed(4), OCT = 'vec3 octN(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }';
const HEAD = `precision highp float; precision highp int;\n${OCT}`;
/** Köşenin ortak işi. k: gömülü gölge, r: yüzeyin kıvrım yarıçapı (m). Uzaktan bakınca ince boru bütün göğü birkaç piksele sığdırır (vWide: bir pikselin yansımada taradığı açı): yansıma o kadar bulanık okunur, parıltı o kadar yayılır; yoksa sürerken kırpışır. */
const PLACE = `
uniform vec4 uL[${V_ROWS}]; uniform mediump vec4 uF[${F_ROWS}]; centroid out mediump vec3 vN, vV, vA; out vec3 vS, vR; centroid out mediump vec4 vO; float wide, mud = 0.; // vO.w: çamur (mud-map.js)
${GLSL_MUD_V}
float crease(float ao) { return ao * ao * .35 + ao * .65; }
void place(vec3 P, vec3 N, float k, float lod, float r) {
  vec4 p = vec4(P, 1.), a = vec4(N, 1.), b = N.xyzz * N.yzzx; gl_Position = vec4(dot(uL[0], p), dot(uL[1], p), dot(uL[2], p), dot(uL[3], p));
  vec3 v = uL[${V.eye}].xyz - P; float d = length(v); vN = N; vV = v / d; wide = uL[${V.eye}].w * d / r;
  vA = max(vec3(dot(uL[${V.amb}], a), dot(uL[${V.amb + 1}], a), dot(uL[${V.amb + 2}], a)) + vec3(dot(uL[${V.quad}], b), dot(uL[${V.quad + 1}], b), dot(uL[${V.quad + 2}], b)) + uL[${V.cross}].rgb * (N.x * N.x - N.y * N.y), 0.) * k;
  vO = vec4((.72 + .28 * k) * clamp(dot(uL[${V.fall}], p), 0., 2.), max(lod, log2(wide * 18.)) + uL[${V.sun}].w, uL[${V.cross}].w * (.6 + .4 * N.y), mud);
  p.xyz += N * uL[${V.lift}].x; vS = vec3(dot(uL[${V.near}], p), dot(uL[${V.near + 1}], p), dot(uL[${V.near + 2}], p)); vR = vec3(dot(uL[${V.self}], p), dot(uL[${V.self + 1}], p), dot(uL[${V.self + 2}], p));
}`;
/**
 * Malzemenin pikselde değişmeyen sayıları köşede bir kez hesaplanır. vM: metalin (taban renginde) yansıması, öteki yüzeylerin dik ve eğik bakışta yansıması, krom mu (GLSL_KROM; 1 + çizginin yayılması), cilalı boru mu (GLSL_CILA; -1).
 * vG: güneşin iki parıltısının sıklığı ve gücü: malzemenin kendi pürüzü ve üstteki verniğinki (vernik yoksa yine kendisininki). Gece parıldayan sokak lambasıdır: yakın ve
 * iridir, her yüzeyde geniş, sıcak bir leke bırakır; gücü bakış açısıyla büyümesin diye yansıma payına burada bölünür.
 */
const SURFACE = `
centroid out mediump vec4 vM, vG;
float surface(float rough, float metal, float coat, float k) {
  float a = max(rough * rough, .02), q = 1. / (a * a); vec4 g = vec4(min(.36 * q, 450.), min(.28 * q, 60.) * (1. - .25 * rough), 420., 38.); if (coat < .05) g.zw = g.xy;
  float d = 1. - metal * (.92 - .5 * smoothstep(.2, .3, rough)); vA *= d; vO.x *= d; // fırçalanmış çelik (disk, kaset, krank) her yandan gelen ışığı dağıtır, parlatılmış krom yalnız yansıtır
  vM = vec4(metal, .04 * max(coat, 1. - metal), (1. - rough) * .85 * (1. - .4 * metal) + .9 * coat, 0.) * k; vM.w = step(.95, metal) * step(rough, .14) * (1. + min(14. * wide * wide, .5)) - step(.5, metal) * step(metal, .95) * step(.15, rough) * step(rough, .23);
  if (uF[${F.gloss}].w > .5) { float n = .18 * mix(140., 5., sqrt(rough)), A = mix(1.1, .03, rough) * k, e = 1. - max(dot(vN, vV), 0.); e *= e * e; g = vec4(n, 1.6 * A, n, A / (vM.y + e * e * vM.z + .001)); }
  vec2 f = 1. / (1. + g.xz * min(wide * wide, .16)); vG = vec4(g.xz * f, g.yw * sqrt(f)).xzyw; return 0.;
}
float blur(float rough, float metal, float coat) { return mix(rough * 5., .35, coat * (1. - metal)); }`;
const PIXEL = `
uniform mediump vec4 uF[${F_ROWS}]; uniform mediump sampler2D uEnv; uniform highp sampler2DShadow uSunT[3]; centroid in vec3 vN, vV, vA; in highp vec3 vS, vR; centroid in vec4 vO; out vec4 o; float dull = 1.; // dull: çamurun örtmediği pay, parıltı orada kalır
${GLSL_OUT}
float sun() { float s = 1.; if (uF[${F.sun}].w > 0.) { s = textureLod(uSunT[0], vS, 0.); if (uF[${F.light}].w > 0.) s = min(s, textureLod(uSunT[2], vR, 0.)); } return s; }`;
const LIT = `
centroid in vec4 vM, vG;
${GLSL_OCT}
${GLSL_KROM}
${GLSL_CILA}
float sunIn, sunAt; // güneşin gölgeden geçen payı ve yüze geliş açısı (ten okur)
vec3 lit(vec3 base, vec3 N, float bump) {
  float nv = max(dot(N, vV), 0.), q = 1. - nv, q3 = q * q * q, s = sun(), nl = dot(N, uF[${F.sun}].xyz); sunIn = s * vO.x; sunAt = nl; nl = max(nl + bump, 0.); nl *= min(1., .3 + 3. * nl) * sunIn; // yüz güneşten dönerken ışık erken söner: kendi gölgesinin basamaklı kenarı görünmez
  vec3 R = 2. * nv * N - vV, d = R - uF[${F.gloss}].xyz, env = textureLod(uEnv, octAt(R), vO.y).rgb * dull, S = uF[${F.shine}].rgb * (max(s, uF[${F.gloss}].w) * dull); vec2 g = exp2(-dot(d, d) * vG.xz) * vG.yw;
  base *= 1. - .16 * uF[${F.rim}].w; base *= mix(1., krom(R.y, vM.w - 1.), clamp(vM.w, 0., 1.)); vec3 C = vec3(0.); if (vM.w < -.5) { vec2 k = cila(dot(N, normalize(cross(vec3(0., 1., 0.), vV))), base); C = (env * .9 + S * .10) * cilaRengi(base) * k.x; base *= 1. - .45 * k.y; }
  return C + base * (vA * (1. + (1. - dull) * vM.x) + uF[${F.light}].rgb * nl + (env + S * g.x) * vM.x) + (env + S * g.y) * (vM.y + q3 * q * q * vM.z + uF[${F.rim}].w * (.03 + .22 * q3)) + uF[${F.rim}].rgb * (vO.z * q3);
}`;

// ---------------------------------------------------------------- sürücü: iki malzeme aynı kemikleri okur
const RIDER = `
in vec4 position, aMix, skinIndex, skinWeight; in vec2 normal, uv; uniform vec4 uBone[${SKIN_COUNT * 3}], uWind; vec4 bx, by, bz;
void skin() { ivec4 i = ivec4(skinIndex) * 3; bx = uBone[i.x] * skinWeight.x + uBone[i.y] * skinWeight.y; by = uBone[i.x + 1] * skinWeight.x + uBone[i.y + 1] * skinWeight.y; bz = uBone[i.x + 2] * skinWeight.x + uBone[i.y + 2] * skinWeight.y;
  if (skinWeight.z > 0.) { bx += uBone[i.z] * skinWeight.z + uBone[i.w] * skinWeight.w; by += uBone[i.z + 1] * skinWeight.z + uBone[i.w + 1] * skinWeight.w; bz += uBone[i.z + 2] * skinWeight.z + uBone[i.w + 2] * skinWeight.w; } }
vec3 bend(vec3 v) { return vec3(dot(bx.xyz, v), dot(by.xyz, v), dot(bz.xyz, v)); }
vec3 bend(vec4 p) { return vec3(dot(bx, p), dot(by, p), dot(bz, p)); }`;
/** Kumaşın kırışık eğimi ışıkla teğet düzlemde çarpılır: güneş ve yukarı yön köşede o düzleme çevrilir (vT). Teğet, köşeye rider-build.js'te yazılır. vH: gece sokak lambasının kumaştaki geniş parıltısı; köşede hesaplanacak kadar yumuşaktır. */
const CLOTH_V = `${HEAD}${PLACE}${RIDER}
in vec4 aDur, aDurN; out vec4 vUv; out mediump vec4 vT; out mediump vec2 vC; out mediump vec3 vH;
void main() {
  skin(); vec3 objectNormal = normalize(mix(octN(normal), octN(aDurN.xy), uWind.w)), n0 = octN(normal), p = position.xyz * ${f1(SCALE)}; ${FLAP}
  p += aDur.xyz * (${DUR.toFixed(5)} * uWind.w) + n0 * puff; float ao = aMix.y / 255.; ao += (1. - ao) * .7 * uWind.w;
  vec3 N = normalize(bend(objectNormal)), T = bend(octN(vec2(aMix.w / 127.5 - 1., abs(position.w) * 2. - 1.))), B = cross(N, T) * (position.w < 0. ? -1. : 1.), L = uL[${V.sun}].xyz;
  vT = vec4(dot(T, L), dot(B, L), vec2(T.y, B.y) * .5) * (1. - .45 * uWind.w); vC = vec2(.45 + .275 * uWind.w, .55 - .275 * uWind.w); vUv = vec4(uv, mudSpot(p, 4.6)); mud = mudRider(p, n0, uL[${V.lift}].yzw); place(bend(vec4(p, 1.)), N, crease(ao), 0., 1.);
  float h = max(dot(N, normalize(uF[${F.gloss}].xyz + vV)), 0.); h *= h * h; h *= h; vH = (uF[${F.shine}].rgb * (h * h * (uF[${F.gloss}].w * .14 + .1 * uF[${F.rim}].w)) + uL[${V.amb}].w * .1 * uF[${F.rim}].w * pow(1. - abs(dot(N, vV)), 3.)) * crease(ao); // ıslak kumaş: kenarında göğün donuk ışığı
}`;
const CLOTH_F = `precision mediump float; ${PIXEL}
uniform sampler2D uMap, uNor, uMud; in highp vec4 vUv; in vec4 vT; in vec2 vC; in vec3 vH;
${GLSL_MUD_F}
void main() {
  vec3 base = texture(uMap, vUv.xy).rgb + .016, m = texture(uNor, vUv.xy).xyz, N = normalize(vN); // .016: en koyu kumaşın bile yüzünden dönen ışık, yoksa siyah pantolon delik gibi durur
  vec2 t = (m.xy * 2. - 1.) * 1.8; float cav = vC.x + vC.y * m.z, nv = dot(N, vV); cav *= cav; // telefonda biniciye 6 m'den bakılır: kıvrım gerçeğinden derin çizilir, yoksa forma boyalı plastik gibi durur
  N -= (1.8 * min(nv, 0.)) * vV; // keskin kıvrımda öteye bakan yüz kararmasın
  if (uF[${F.shine}].w > 0.) muddy(base, texture(uMud, vUv.zw), vO.w);
  base *= 1. - .3 * uF[${F.rim}].w; float q = 1. - abs(nv), nl = max(dot(N, uF[${F.sun}].xyz) + dot(t, vT.xy), 0.); nl *= min(1., .3 + 3. * nl) * sun() * vO.x; vec3 tuy = (base * .28 + .028) * (q * q * (1. - .7 * uF[${F.rim}].w)); // tuy: kumaşın eğik bakışta parlayan ince tüyü (gündüz de), yoksa düz renk lastik gibi durur; ıslakken yatar
  o = vec4(pkOut(base * (vA * (cav + dot(t, vT.zw)) + uF[${F.light}].rgb * (nl * (.6 + .4 * cav))) + tuy * (vA + uF[${F.light}].rgb * (.35 * nl)) + uF[${F.rim}].rgb * (q * q * q * vO.z) + vH), 1.);
}`;
/** aColor: karekök renk, pürüz. aSurf: metal, vernik, tür (x 1/8), saydamlık. aMix.x: desen sıklığı / 4. Hepsi giyinirken köşeye yazılır: palet okuması yok. */
const GEAR_V = `${HEAD}${PLACE}${SURFACE}${RIDER}
in vec4 aColor, aSurf; out vec4 vUv; flat out mediump vec4 vC, vK; flat out mediump float vI; out vec2 vSpot;
void main() {
  skin(); vec3 N = normalize(bend(octN(normal))); float kind = floor(aSurf.z * 31.875 + .5); vec3 c = aColor.rgb * aColor.rgb; bool skinTex = kind == 3. || kind == 6.;
  vC = vec4(c * (1. - aSurf.w), aSurf.w); vI = kind == 1. || kind == 2. ? 1. : skinTex ? 2. : kind == 7. ? 3. : 0.; vK = kind == 2. ? vec4(2., 0., 0., 0.) : kind == 4. ? vec4(0., 2., 0., 0.) : kind == 5. ? vec4(0., 0., 2., 0.) : vec4(0., 0., 0., 1.); vUv = vec4(uv, uv * aMix.x);
  vec3 p = position.xyz * ${f1(SCALE)}; vSpot = mudSpot(p, 4.6); mud = mudRider(p, octN(normal), uL[${V.lift}].yzw); float k = crease(aMix.y / 255.); place(bend(vec4(p, 1.)), N, k, blur(aColor.a, aSurf.x, aSurf.y), .06); surface(aColor.a, aSurf.x, aSurf.y, k);
}`;
const GEAR_F = `precision mediump float; ${PIXEL}${LIT}${LENS}
uniform sampler2D uArt, uSkin, uPat, uMud; in highp vec4 vUv; in highp vec2 vSpot; flat in vec4 vC, vK; flat in float vI;
${GLSL_MUD_F}
void main() {
  vec3 base = vC.rgb * dot(vec4(texture(uPat, vUv.zw).rgb, 1.), vK); float see = vC.a;
  if (vI > 1.5 && vI < 2.5) base *= texture(uSkin, vUv.xy).rgb; else if (vI > .5) { vec4 a = vI > 2.5 ? lensArt(uArt, vUv.xy, 1. - abs(dot(normalize(vN), vV))) : texture(uArt, vUv.xy); float k = 1. - a.a; base = base * k + a.rgb; see *= k; }
  if (uF[${F.shine}].w > 0.) dull -= muddy(base, texture(uMud, vSpot), vO.w * (1. - see));
  vec3 c = lit(base, normalize(gl_FrontFacing ? vN : -vN), 0.); if (vI > 1.5 && vI < 2.5) { float b = max(1. - abs(sunAt - .1) * 1.8, 0.); c += base * uF[${F.light}].rgb * (vec3(.085, .026, .013) * (b * b * sunIn)); } // ten: ışığın döndüğü yerde kan rengi
  c = pkOut(c); float k = 1. - see; o = vec4(c * (k + c * see), k); // karışım ekran renginde olur: camın yansıması doğrusal büyüklüğüyle eklenir
}`;

// ---------------------------------------------------------------- bisiklet
export const MATS = ROOM; // yalnız kullanılan malzeme yer kaplar (builder.js squeeze)
const BONES = 18; // bike-spec.js BONE
const BIKE_V = `${HEAD}${PLACE}${SURFACE}
in vec4 position, aMix; in vec2 normal, aUv; uniform vec4 uBone[${BONES * 3}], uPal[${MATS * 3}]; uniform mediump vec3 uSpin; ${GLSL_FLEX}
${GLSL_BRUSH}
${GLSL_YAG}
out vec4 vUv; flat out mediump vec4 vC, vC2; flat out mediump vec3 vC3; out mediump vec4 vT; out mediump vec2 vD;
void main() {
  vec4 rest = vec4(position.xyz * ${f1(BIKE_SCALE)}, 1.); vec3 n = octN(normal); mat3x4 bm = boneOf(aMix.z > 199.5 ? 0 : int(aMix.z + .5)); float side = n.x; flexible(rest, n, bm);
  int m = int(aMix.x + .5) * 3; vec4 p0 = uPal[m], p1 = uPal[m + 1], p2 = uPal[m + 2]; float kind = p2.w, metal = floor(p1.w) / 255., coat = fract(p1.w); vec3 P = rest * bm, N = normalize(n * mat3(bm[0].xyz, bm[1].xyz, bm[2].xyz));
  if (kind == .5) P += N * max(.4 * uL[${V.eye}].w * length(uL[${V.eye}].xyz - P) - ${SPOKE}, 0.); // tel pikselden ince çizilirse kopuk noktalara döner, sürerken pırıldar
  vC = vec4(p0.rgb, kind > 4.5 ? (abs(side) > .5 && abs(side) < .96 ? 3. : 0.) : kind == 1. || kind == 3. ? 1. : kind == 3.25 ? 4. : kind > 3.5 && aUv.y > .001 || kind == 2. ? 2. : 0.); vC2 = vec4(p1.rgb, kind == 2. ? 1. : kind == 1. && side < 0. && aUv.y > ${STRIP} ? .5 : 0.); vC3 = p2.rgb; // .a: desenin yarısı; üçgen boyunca sabittir, kenar yüzünde iki yarı arasında atlayıp yanlış mip okumaz
  vUv.zw = mudSpot(rest.xyz, 2.4); mud = mudBike(rest.xyz, n, kind > 3.5 && kind < 4.5, aMix.z > 2.5 && aMix.z < 4.5, uL[${V.lift}].yzw); vUv.xy = vec2(kind > 4.5 ? rest.zy : kind == 2. ? (abs(side) > .5 ? rest.zy : rest.zx) * vec2(130., 43.3333) : kind > 3.5 ? aUv * vec2(${SLICES}., 1.) : aUv); vD.x = kind == 1. ? (aUv.y < ${STRIP} ? 1. : smoothstep(.1, .28, abs(side))) : min(uL[${V.eye}].w * length(uL[${V.eye}].xyz - P) * 1000., 4.);
  vec3 L = uL[${V.sun}].xyz, l = L.x * bm[0].xyz + L.y * bm[1].xyz + L.z * bm[2].xyz, t = vec3(0., n.z, -n.y); float w = max(length(t.yz), .2); t /= w; vec3 b = vec3(w, -n.x * n.yz / w); vT = kind > 3.5 ? vec4(dot(t, l), dot(b, l), dot(t, bm[1].xyz) * .5, dot(b, bm[1].xyz) * .5) * vec4(uSpin.yzyz) : vec4(0.);
  if (kind > 4.5) N = brushed(n, mat3(bm[0].xyz, bm[1].xyz, bm[2].xyz), normalize(L + normalize(uL[${V.eye}].xyz - P)));
  if (kind == 3.25) vT = vec4(yag(rest.xyz, abs(dot(N, normalize(uL[${V.eye}].xyz - P)))), aUv.y > .001 ? 1. : 0.);
  float k = crease(aMix.y / 255.); place(P, N, k, blur(p0.a, metal, coat), .02); surface(p0.a, metal, coat, k); vD.y = clamp(.0023 / (uL[${V.eye}].w * length(uL[${V.eye}].xyz - P)), 1., 9.);
}`;
const BIKE_F = `precision mediump float; precision mediump sampler2DArray; ${PIXEL}${LIT}
uniform sampler2D uLiv, uMud; uniform sampler2DArray uPat; uniform mediump vec3 uSpin; in highp vec4 vUv; flat in vec4 vC, vC2; flat in vec3 vC3; in vec4 vT; in vec2 vD;
${GLSL_TURNED}
${GLSL_MUD_F}
void main() {
  vec3 base = vC.rgb; float bump = 0., gl = 1.; // gl: boyanın fırça gölgesi (livery.js shade), vernikle parıltıyı da söndürür
  if (vC.a > 3.5) base = mix(vT.rgb, vC3, clamp((texture(uLiv, vUv.xy).g - .5) * vD.y + .5, 0., 1.) * vT.a);
  else if (vC.a > 2.5) base *= mix(1., turned(vUv.xy, vD.x), vM.x * vM.x);
  else if (vC.a > 1.5) { vec4 t = texture(uPat, vec3(vUv.xy, vC2.a)); float h = mix(t.b, t.a, uSpin.x); vec2 k = t.rg * 2. - 1.; base *= (.34 + .96 * h) * (1. + dot(k, vT.zw)); bump = dot(k, vT.xy); }
  else if (vC.a > .5) { vec4 L = texture(uLiv, vec2(vUv.x + vC2.a, vUv.y)); vec2 k = clamp((L.rg - .5) * vD.y + .5, 0., 1.); base = mix(mix(base, vC2.rgb, max(L.b, k.x)), vC3, k.y * vD.x) * L.a; gl = L.a; }
  if (uF[${F.shine}].w > 0.) { float k = muddy(base, texture(uMud, vUv.zw), vO.w); dull -= k; gl = mix(gl, 1., k); }
  o = vec4(pkOut(lit(base, normalize(vN), bump) * (.4 + .6 * gl)), 1.);
}`;

// ---------------------------------------------------------------- birlikte sürerken uzaktaki sürücü: bisikletiyle tek ağ, doku yok
/** Uzaktaki sürücünün kemikleri: önce bisikletinkiler, sonra bedenin parmaksız kemikleri. Kemikler kendi çerçevesindedir, çerçevelerin yeri uRoot'ta (bisiklet, beden): duruş seyrek hesaplansa da yer her karede akar. */
export const FAR_BONES = 50;
const FAR_V = `${HEAD}${PLACE}${SURFACE}
in vec3 position; in vec2 normal; in vec4 aColor, aSurf, aSkin; uniform vec4 uBone[${FAR_BONES * 3}], uRoot[6]; out mediump vec3 vC;
void main() {
  int i = int(aSkin.x) * 3, j = int(aSkin.y) * 3; float w = aSkin.z / 255.; vec4 p = vec4(position, 1.), x = mix(uBone[j], uBone[i], w), y = mix(uBone[j + 1], uBone[i + 1], w), z = mix(uBone[j + 2], uBone[i + 2], w); vec3 n = octN(normal); n = vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)); p.xyz = vec3(dot(x, p), dot(y, p), dot(z, p));
  int r = i < ${BONES * 3} ? 0 : 3; vec3 N = normalize(vec3(dot(uRoot[r].xyz, n), dot(uRoot[r + 1].xyz, n), dot(uRoot[r + 2].xyz, n))); float k = crease(aSkin.w / 255.); vC = aColor.rgb * aColor.rgb; place(vec3(dot(uRoot[r], p), dot(uRoot[r + 1], p), dot(uRoot[r + 2], p)), N, k, blur(aColor.a, aSurf.x, aSurf.y), .06); surface(aColor.a, aSurf.x, aSurf.y, k);
}`;
const FAR_F = `precision mediump float; ${PIXEL}${LIT}
uniform mediump float uShow; in vec3 vC;
void main() { o = vec4(pkOut(lit(vC, normalize(gl_FrontFacing ? vN : -vN), 0.)), uShow); }`;

// ---------------------------------------------------------------- kalabalık: uzaktakilerin hepsi tek çizim (far-crowd.js)
/** Kişi başına bir doku satırı (vec4): kemikler, iki kökün üçer satırı, görünme payı, renkler. Köşenin rengi kendisinindir ya da kişinin bir rengidir (aSurf.z: hangisi, w: koyuluğu). */
export const CROWD = { root: FAR_BONES * 3, show: FAR_BONES * 3 + 6, tone: FAR_BONES * 3 + 7, tones: 16, width: FAR_BONES * 3 + 23 };
const CROWD_V = `${HEAD}${PLACE}${SURFACE}
in vec3 position; in vec2 normal; in vec4 aColor, aSurf, aSkin; in float aRow; uniform highp sampler2D uCrowd; out mediump vec3 vC; flat out mediump float vShow;
vec4 row(int x) { return texelFetch(uCrowd, ivec2(x, int(aRow + .5)), 0); }
void main() {
  int i = int(aSkin.x) * 3, j = int(aSkin.y) * 3; float w = aSkin.z / 255.; vec4 p = vec4(position, 1.), x = row(i), y = row(i + 1), z = row(i + 2); if (i != j) { x = mix(row(j), x, w); y = mix(row(j + 1), y, w); z = mix(row(j + 2), z, w); } vec3 n = octN(normal); n = vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)); p.xyz = vec3(dot(x, p), dot(y, p), dot(z, p));
  int r = i < ${BONES * 3} ? ${CROWD.root} : ${CROWD.root + 3}, t = int(aSurf.z * 255. + .5); vec4 a = row(r), b = row(r + 1), c = row(r + 2); vec3 N = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n))); float k = crease(aSkin.w / 255.); vC = t > 0 ? min(row(${CROWD.tone} + t).rgb * (aSurf.w * 1.9922), 1.) : aColor.rgb * aColor.rgb; vShow = row(${CROWD.show}).x;
  place(vec3(dot(a, p), dot(b, p), dot(c, p)), N, k, blur(aColor.a, aSurf.x, aSurf.y), .06); surface(aColor.a, aSurf.x, aSurf.y, k);
}`;
const CROWD_F = `precision mediump float; ${PIXEL}${LIT}
in vec3 vC; flat in float vShow;
void main() { o = vec4(pkOut(lit(vC, normalize(gl_FrontFacing ? vN : -vN), 0.)), vShow); }`;

// ---------------------------------------------------------------- gölge haritasına çizim (mid)
const DEPTH_F = 'precision mediump float; void main() {}';
/** Kumaş ve takım aynı programla çizilir: takımda aDur yoktur (0 okunur). Ayakta kumaş içeri çekilir ki kendi üstüne leke düşürmesin; saydam camın köşeleri (aMix.w 1) tek noktaya toplanır. */
const RIDER_D = `${HEAD}${RIDER}
in vec4 aDur; uniform mat4 projectionMatrix;
void main() { skin(); vec3 p = position.xyz * ${f1(SCALE)} + aDur.xyz * (${DUR.toFixed(5)} * uWind.w) - octN(normal) * (aMix.z / 255. * uWind.w * .035); gl_Position = projectionMatrix * vec4(aMix.w == 1. ? vec3(0.) : bend(vec4(p, 1.)), 1.); }`;
const BIKE_D = `precision highp float; in vec4 position, aMix; uniform vec4 uBone[${BONES * 3}]; uniform mat4 projectionMatrix;
void main() { vec4 p = vec4(position.xyz * ${f1(BIKE_SCALE)}, 1.); int b = int(aMix.z + .5) * 3; gl_Position = projectionMatrix * vec4(dot(uBone[b], p), dot(uBone[b + 1], p), dot(uBone[b + 2], p), 1.); }`;

// ---------------------------------------------------------------- oda ve küçük parçalar
/** Dükkân odası, yer gölgeleri, bisiklet lambaları: ışığı köşe renginde hazır gelir. color.a: rengin ana lambadan gelen payı, gölge haritasında karanlıkta kalan yer o kadar kısılır. */
const ROOM_V = `precision highp float; in vec3 position; in vec2 uv; in vec4 color; uniform mat4 projectionMatrix, viewMatrix, modelMatrix; uniform mediump vec4 uInk; uniform vec4 uNear[3]; uniform vec2 uTurn; out vec2 vUv; out mediump vec4 vC; out vec3 vS;
void main() { vec4 p = modelMatrix * vec4(position, 1.); vec2 t = uv - .5; vUv = vec2(t.x * uTurn.x - t.y * uTurn.y, t.x * uTurn.y + t.y * uTurn.x) + .5; vC = vec4(color.rgb * uInk.rgb, color.a); vS = vec3(dot(uNear[0], p), dot(uNear[1], p), dot(uNear[2], p)); gl_Position = projectionMatrix * (viewMatrix * p); }`;
const ROOM_F = `precision mediump float; uniform sampler2D uMap; uniform highp sampler2DShadow uShade; uniform mediump vec4 uInk; uniform float uDark; in highp vec2 vUv; in vec4 vC; in highp vec3 vS; out vec4 o;
${GLSL_OUT}
void main() { vec4 t = texture(uMap, vUv); vec3 c = t.rgb * vC.rgb; if (uDark > 0.) c *= 1. - vC.a * (1. - textureLod(uShade, vS, 0.)); o = vec4(pkOut(c), t.a * uInk.a); }`;

/** Program adı → [köşe, piksel]. Dışa açık: ölçüm aracı ve denemeler metni buradan okur. */
export const SOURCES = { kumas: [CLOTH_V, CLOTH_F], takim: [GEAR_V, GEAR_F], bisiklet: [BIKE_V, BIKE_F], oda: [ROOM_V, ROOM_F], uzak: [FAR_V, FAR_F], suru: [CROWD_V, CROWD_F], 'surucu-golge': [RIDER_D, DEPTH_F], 'bisiklet-golge': [BIKE_D, DEPTH_F] };
const raw = (name, uniforms, o) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader: SOURCES[name][0], fragmentShader: SOURCES[name][1], uniforms, ...o }), is = value => ({ value });

// ---------------------------------------------------------------- küçük desen dokuları (kat kat süzülür: uzaktan bakınca desen kendiliğinden düz renge karışır)
const tiled = t => { t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
/** Karbon örgünün parlaklığı; x, y: örgü gözü. */
const twill = (x, y) => (((Math.floor(x) + Math.floor(y)) % 4) < 2 ? 1.38 : 0.62);
let patterns = null;
/** Takımın desenleri; değer 2'ye bölünmüştür, ortalaması 1'dir. R karbon örgü (4x4 göz), G fitilli örgü (2 fitil x 2 sıra), B petek (2x2 altıgen göz: dibi gölgede, duvarı aydınlık; file ve delikli köpük). */
const gearPatterns = () => {
  if (patterns) return patterns; const N = 64, d = new Uint8Array(N * N * 4), S = v => Math.max(0, Math.min(1, v)), put = v => Math.round(S(v / 2) * 255);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * 2, y = (j + 0.5) / N * 2, f = (y + (Math.floor(x) % 2) * 0.5) % 1, [u, w] = [0, 1, 2].map(j => [x + 0.5 * j - Math.round(x + 0.5 * j), y - j]).reduce((a, b) => (Math.hypot(...b) < Math.hypot(...a) ? b : a)), q = S((Math.max(Math.abs(u), Math.abs(u) * 0.4 + Math.abs(w) * 0.8) - 0.37) / 0.07), h = q * q * (3 - 2 * q), k = (j * N + i) * 4;
    d[k] = put(twill(x * 2, y * 2)); d[k + 1] = put((0.55 + 0.5 * (0.5 + 0.5 * Math.sin(x * Math.PI * 2)) + 0.12 * Math.abs(f - 0.5) * 2) / 0.86); d[k + 2] = put((0.74 - 0.34 * w) * (1 - h) + 1.45 * h); d[k + 3] = 255;
  }
  return patterns = tiled(new DataTexture(d, N, N));
};
const LAYERS = new Map();
/** Lastik sırtı (wheel.js treadMap) ve karbon örgü tek dizide, iki kat: bisiklet ikisini tek okumayla alır. */
export function bikePatterns(knob) {
  const { data, width: w, height: h } = treadMap(knob).image; let t = LAYERS.get(data); if (t) return t; const n = w * h * 4, d = new Uint8Array(n * 2); d.set(data);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = n + (j * w + i) * 4; d[k] = d[k + 1] = 128; d[k + 2] = d[k + 3] = Math.max(0, Math.min(1, (twill(i / w * 4, j / h * 12) - 0.34) / 0.96)) * 255; }
  t = tiled(new DataArrayTexture(d, w, h, 2)); LAYERS.set(data, t); return t;
}

// ---------------------------------------------------------------- malzemeler
/** Sürücünün ortak uniformları: kemikler dünya uzayında, 3x4 satırlar (lite-light.js carry). */
export const riderBones = () => is(new Float32Array(SKIN_COUNT * 12));
export const liteCloth = (lights, { map, normal, bone, wind }) => raw('kumas', { ...lights.uniforms, uBone: bone, uWind: wind, uMap: is(map), uNor: is(normal), uMud: is(mudMap()) });
/** Tek kat plakanın içi de dolu görünür. Saydam cam için karışım rider.js'te açılır. */
export const liteGear = (lights, { art, skin, bone, wind }) => raw('takim', { ...lights.uniforms, uBone: bone, uWind: wind, uArt: is(art), uSkin: is(skin), uPat: is(gearPatterns()), uMud: is(mudMap()) }, { side: DoubleSide, blendSrc: OneFactor });
export const liteRiderDepth = (bone, wind) => raw('surucu-golge', { uBone: bone, uWind: wind }, { colorWrite: false });
/** Takım renkleri köşeye yazılır. geo: SoftBuilder ağı, specs: malzeme numarasına göre kayıtlar (model-material.js Palette.set ile aynı alanlar). */
export function paintGear(geo, specs) {
  const M = geo.attributes.aMix.array, n = M.length / 4, C = new Uint8Array(n * 4), S = new Uint8Array(n * 4), c = new Color(), byte = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
  const tone = specs.map(({ color = '#888', rough = 0.5, metal = 0, coat = 0, kind = 0, glow = 0, freq = 0 }) => { c.set(kind === 6 ? '#fff' : color); return [byte(Math.sqrt(c.r)), byte(Math.sqrt(c.g)), byte(Math.sqrt(c.b)), byte(rough), byte(metal), byte(coat), kind * 8, byte(glow), Math.round(freq / (kind === 2 ? 4 : 2))]; });
  for (let i = 0, k = 0; i < n; i++, k += 4) { const t = tone[M[k]]; for (let j = 0; j < 4; j++) { C[k + j] = t[j]; S[k + j] = t[4 + j]; } M[k] = t[8]; M[k + 3] = t[7] ? 1 : 0; }
  return [C, S];
}
/** flex: kablo ve zincir uniformları (bike.js). */
export function liteBike(lights, flex) {
  const m = raw('bisiklet', { ...lights.uniforms, ...flex, uBone: is(new Float32Array(BONES * 12)), uPal: is(new Float32Array(MATS * 12)), uLiv: is(null), uPat: is(null), uMud: is(mudMap()), uSpin: is(new Vector3(0, 1, 1)) }), c = new Color();
  /** Palet kaydı: üç satır (renk + pürüz, ikinci renk + metal ve vernik, yazı rengi + tür). */
  m.userData.paint = (i, { color = '#888', rough = 0.5, metal = 0, coat = 0, kind = 0, second = color, text = second }) => { if (i >= MATS) return console.warn('bisiklet paleti dolu:', i); const d = m.uniforms.uPal.value; [[color, rough], [second, Math.round(metal * 255) + Math.min(coat, 1) * 0.996], [text, kind]].forEach(([q, w], r) => { c.set(q); const k = (i * 3 + r) * 4; d[k] = c.r; d[k + 1] = c.g; d[k + 2] = c.b; d[k + 3] = w; }); };
  return m;
}
/** Saydamlaşabilir (uShow): kameranın önüne giren ya da hattı kopan sürücü solar. */
export const liteFar = lights => raw('uzak', { ...lights.uniforms, uBone: is(new Float32Array(FAR_BONES * 12)), uRoot: is(new Float32Array(24)), uShow: is(1) }, { side: DoubleSide, transparent: true });
export const liteCrowd = (lights, map) => raw('suru', { ...lights.uniforms, uCrowd: is(map) }, { side: DoubleSide, transparent: true });
export const liteBikeDepth = mat => raw('bisiklet-golge', { uBone: mat.uniforms.uBone }, { colorWrite: false });
let white = null; const blank = () => { if (!white) { white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.colorSpace = SRGBColorSpace; white.needsUpdate = true; } return white; };
/** shade: { rows, tex } ana lambanın gölge haritası; verilmezse okunmaz. turn: dokunun ortası çevresinde dönüşü (cos, sin). */
export const liteRoom = ({ map = null, color = '#fff', opacity = 1, shade = null, turn = new Vector2(1, 0), ...o } = {}) => { const { r, g, b } = new Color(color); return raw('oda', { uMap: is(map || blank()), uInk: is(new Vector4(r, g, b, opacity)), uTurn: is(turn), uNear: is(shade?.rows || new Float32Array(12)), uShade: is(shade?.tex || noShade()), uDark: is(shade ? 1 : 0) }, o); };
