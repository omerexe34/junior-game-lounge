import * as THREE from 'three';
import { AT, GLSL_LAMP, GLSL_OUT, GLSL_PACK, GLSL_VERTEX_LIGHT, SUN_TEX, PK, glslSun } from './lite-glsl.js';
/**
 * Telefon yolunun yapı malzemesi (duvar, yol, basamak, çatı...). Yalnız dağınık ışık: güneş + gökyüzü.
 * Piksel başına okuma: low 2 (paket doku + güneş haritası), mid 3 (artı ton değişimi).
 *
 * Paket doku: albedo ile normal tek RGBA8 katmanda. R parlaklık (karekök), G renk ekseni, BA normal xy. Bir taş ya da çim dokusunun renkleri
 * uzayda neredeyse bir doğru üstündedir; doğrunun iki ucu katman başına uniformdur, piksel yalnız doğrudaki yerini okur.
 */

/** sRGB bayt → doğrusal rengin karekökü. */

/** Köşe normaline göre teğet çatısının başlangıç ekseni; gölgelendiricideki jfT0 ile aynı kural. n: birim normal, ny: tampondaki (yuvarlanmış) y. */
export function tangentBase(nx, ny, nz, raw, out) {
  if (Math.abs(raw) > 0.9) { out[0] = 1 - nx * nx; out[1] = -nx * ny; out[2] = -nx * nz; } else { out[0] = nz; out[1] = 0; out[2] = -nx; }
  const l = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= l; out[1] /= l; out[2] /= l; return out;
}
/**
 * Dokunun yüzeydeki yönünü köşe normalinin boş baytına yazar: |w| teğetin açısı (1..127 → 0..360°), işareti ayna.
 * P konum, N normal (i8x4), U uv, I dizin.
 */
export function writeTangents(P, N, U, I) {
  const n = P.length / 3, T = new Float32Array(n * 3), B = new Float32Array(n * 3), t0 = [0, 0, 0];
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2], ux = U[b * 2] - U[a * 2], uy = U[b * 2 + 1] - U[a * 2 + 1], vx = U[c * 2] - U[a * 2], vy = U[c * 2 + 1] - U[a * 2 + 1], det = ux * vy - vx * uy; if (Math.abs(det) < 1e-12) continue;
    const s = det < 0 ? -1 : 1; // büyük üçgen daha çok söz sahibi olsun: alana bölünmez
    for (let k = 0; k < 3; k++) {
      const e = P[b * 3 + k] - P[a * 3 + k], f = P[c * 3 + k] - P[a * 3 + k], t = (e * vy - f * uy) * s, q = (f * ux - e * vx) * s;
      T[a * 3 + k] += t; T[b * 3 + k] += t; T[c * 3 + k] += t; B[a * 3 + k] += q; B[b * 3 + k] += q; B[c * 3 + k] += q;
    }
  }
  for (let i = 0; i < n; i++) {
    let x = N[i * 4], y = N[i * 4 + 1], z = N[i * 4 + 2]; const l = Math.hypot(x, y, z) || 1, raw = y / 127; x /= l; y /= l; z /= l; const j = i * 3, tx = T[j], ty = T[j + 1], tz = T[j + 2]; if (tx * tx + ty * ty + tz * tz < 1e-20) { N[i * 4 + 3] = 1; continue; }
    tangentBase(x, y, z, raw, t0); const bx = y * t0[2] - z * t0[1], by = z * t0[0] - x * t0[2], bz = x * t0[1] - y * t0[0];
    let a = Math.atan2(tx * bx + ty * by + tz * bz, tx * t0[0] + ty * t0[1] + tz * t0[2]); if (a < 0) a += Math.PI * 2;
    const hand = (y * tz - z * ty) * B[j] + (z * tx - x * tz) * B[j + 1] + (x * ty - y * tx) * B[j + 2] < 0 ? -1 : 1; N[i * 4 + 3] = hand * (1 + Math.round(a / (Math.PI * 2) * 126));
  }
}
/**
 * Kaya: masaüstünde üç yönden kaplanır (piksel başına altı okuma). Burada her üçgen baskın düzleminden bir kez kaplanır; düzlemi farklı
 * komşular köşe paylaşmaz. b: Batch kutusu (p, n, u, c, i, far dizileri), yerinde değişir.
 */
export function flatWrap(b) {
  const { p, n, c } = b, map = new Map(), P = [], N = [], C = [], U = [];
  const turn = I => {
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, d = I[t + 1] * 3, e = I[t + 2] * 3, ux = p[d] - p[a], uy = p[d + 1] - p[a + 1], uz = p[d + 2] - p[a + 2], vx = p[e] - p[a], vy = p[e + 1] - p[a + 1], vz = p[e + 2] - p[a + 2];
      const x = Math.abs(uy * vz - uz * vy), y = Math.abs(uz * vx - ux * vz), z = Math.abs(ux * vy - uy * vx), k = y >= x && y >= z ? 1 : x > z ? 0 : 2;
      for (let q = 0; q < 3; q++) {
        const v = I[t + q], key = v * 3 + k; let o = map.get(key);
        if (o === undefined) { map.set(key, o = P.length / 3); const j = v * 3; P.push(p[j], p[j + 1], p[j + 2]); N.push(n[j], n[j + 1], n[j + 2]); C.push(c[j], c[j + 1], c[j + 2]); U.push(k === 0 ? p[j + 2] : p[j], k === 1 ? p[j + 2] : p[j + 1]); }
        I[t + q] = o;
      }
    }
  };
  turn(b.i); turn(b.far); b.p = P; b.n = N; b.c = C; b.u = U;
}
/** Köşe gölgelendiricisinde aynı çatı. */
export const GLSL_TANGENT = /* glsl */`
void pkFrame( vec3 n, float raw, float w, out vec3 T, out vec3 B ) {
  vec3 t = normalize( abs( raw ) > .9 ? vec3( 1., 0., 0. ) - n * n.x : vec3( n.z, 0., - n.x ) ), b = cross( n, t ); float a = ( abs( w ) * 127. - 1. ) * .0498666; T = t * cos( a ) + b * sin( a ); B = cross( n, T ) * ( w < 0. ? - 1. : 1. );
}`;

const VERT = /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 normal; in vec2 uv; in vec4 color;
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
${GLSL_PACK}
uniform vec4 uLayP[ LAYERS ]; uniform vec2 uLayT[ LAYERS ]; uniform vec3 uLayC[ LAYERS * 2 ]; uniform sampler2D uHeight, uMacro;
out highp vec2 vUv; flat out highp float vL; out mediump vec3 vC0, vC1, vSn, vUt; out mediump vec4 vFog, vAmb; out highp vec3 vP, vSunN, vSunF;
#ifdef MID
  out highp vec2 vM; out mediump vec4 vWall; // ton değişimi payı, akıntı izi payı, yataylık, zeminden yükseklik
#endif
${GLSL_VERTEX_LIGHT}
${GLSL_TANGENT}
void main() {
  int l = int( color.a * 255. + .5 ); vec4 lp = uLayP[ l ]; vec3 N = normalize( normal.xyz ), T, B, C = color.rgb * 1.2247449; pkFrame( N, normal.y, normal.w, T, B );
  gl_Position = projectionMatrix * ( viewMatrix * vec4( position, 1. ) ); vUv = uv * lp.xw; vL = float( l );
  float up = 1. - abs( N.y ), hb = position.y - textureLod( uHeight, ( position.xz - uPk[ ${AT.box} ].xy ) * uPk[ ${AT.box} ].zw, 0. ).r;
  vec3 A = pkAmbient( N ), L = uPk[ ${AT.sun} ].xyz; vAmb = vec4( A, pkSheen( N, position - cameraPosition ) ); float k = lp.y * 2.;
  vSn = vec3( dot( N, L ), vec2( dot( T, L ), dot( B, L ) ) * k ); // ışık yönü dokunun ekseninde: kabartma tek iç çarpım
  vec2 sf = uPk[ ${AT.flat} ].xy; // gölgede de kabartma okunur: gökyüzü yukarıdan, sıçrayan ışık güneş yanından
  vUt = vec3( ( vec2( T.y, B.y ) * uPk[ ${AT.amb + 1} ].g + vec2( dot( T.xz, sf ), dot( B.xz, sf ) ) * uPk[ ${AT.amb + 2} ].g ) / max( A.g, .02 ) * k, N.y );
  #ifdef MID
    vWall = vec4( uLayT[ l ].x, uLayT[ l ].y * up, 1. - up, hb ); vM = up > .6 ? vec2( ( position.x + position.z ) * .075, position.y * .021 ) : position.xz * .034;
  #else // düşük ayarda ton değişimi köşeden köşeye geçer: piksel başına okuma yok
    vec4 m = textureLod( uMacro, position.xz * .021 + position.y * .013, 1. ); C *= 1. + ( ( m.r - .5 ) * .7 + ( m.g - .5 ) * .5 ) * lp.z; C *= mix( vec3( 1. ), mix( vec3( .87, .82, .76 ), vec3( 1. ), smoothstep( -.2, 2.2, hb ) ), up );
  #endif
  vC0 = uLayC[ l * 2 ] * C; vC1 = ( uLayC[ l * 2 + 1 ] - uLayC[ l * 2 ] ) * C;
  vFog = pkFog( position - cameraPosition ); vP = position; pkSunAt( position, N, vSunN, vSunF, false );
}`;

const FRAG = rider => /* glsl */`
precision mediump float; precision highp int; precision mediump sampler2DArray;
${GLSL_PACK}
uniform sampler2DArray uDet; uniform sampler2D uMacro;
in highp vec2 vUv; flat in highp float vL; in vec3 vC0, vC1, vSn, vUt; in vec4 vFog, vAmb; in highp vec3 vP, vSunN, vSunF;
#ifdef MID
  in highp vec2 vM; in vec4 vWall;
#endif
out vec4 outColor;
${glslSun(rider)}
${GLSL_LAMP}
${GLSL_OUT}
void main() {
  vec4 t = texture( uDet, vec3( vUv, vL ) ); vec2 n = t.ba - .5; vec3 g = t.r * ( vC0 + vC1 * t.g ); g *= g;
  #ifdef MID // tekrar desenini kıran ton değişimi, duvarda akıntı izi ve dibinde toz: tek okuma
    vec4 m = texture( uMacro, vM ); float v = ( ( m.r - .5 ) * 1.1 + ( m.g - .5 ) * .9 ) * vWall.x; g *= 1. + v * vec3( 1.12, 1., .82 );
    g *= mix( vec3( 1. ), vec3( .84, .79, .7 ), smoothstep( .5, .86, m.g * .7 + m.b * .4 ) * vWall.y );
    g *= mix( vec3( .8, .73, .63 ), vec3( 1. ), min( 1., smoothstep( - .1, .85, vWall.w + ( m.a - .5 ) * .9 ) + vWall.z ) );
  #endif
  float s = pkSun( vSunN, vSunF ); vec3 li = vAmb.rgb * ( 1. + dot( n, vUt.xy ) ) + uPk[ ${AT.light} ].rgb * ( max( vSn.x + dot( n, vSn.yz ), 0. ) * s );
  if ( uPk[ ${AT.sun} ].w > .01 ) li += pkLamp( vP, vUt.z );
  outColor = vec4( pkOut( g * li + uPk[ ${AT.light} ].rgb * ( vAmb.a * s * t.r * 1.4 ) + uPk[ ${AT.amb} ].w ) * vFog.a + vFog.rgb, 1. );
}`;

/**
 * detail: paket doku dizisi. P: katman başına (1/en, kabartma, ton payı, 1/boy). C: renk ekseninin iki ucu (katman başına iki Vector3).
 * T: katman başına (ton değişimi, akıntı izi) payı. mid: ton değişimi okuması ve oyuncunun kendi gölgesi açık.
 */
export function uberLite({ detail, P, C, T, mid, shared }) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, name: 'dunya', vertexShader: VERT, fragmentShader: FRAG(mid), defines: { LAYERS: P.length, ...(mid ? { MID: '' } : {}) },
    uniforms: {
      uPk: { value: PK }, uSunT: { value: SUN_TEX }, uDet: { value: detail }, uLayP: { value: P }, uLayT: { value: T }, uLayC: { value: C },
      uMacro: shared.uMacro, uHeight: shared.uHeight, uLamps: shared.uLamps,
    },
  });
}
