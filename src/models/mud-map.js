import { DataTexture, LinearMipmapLinearFilter, LinearFilter, RepeatWrapping, Vector3 } from 'three';
import { rng } from '../core/math.js';
/**
 * Bisikletin ve giysinin üstündeki çamur: malzemenin içinde bir maske. Yeni çizim, yeni program ve ek ağ yoktur; temiz bisiklette bedeli pikselde bir karşılaştırmadır.
 * Maskenin yeri köşede, bekleme duruşundaki konumdan bulunur (lastiğin sırtı, kadronun altı, bacaklar, sırtın ortası), lekelerin biçimi küçük bir dokudan gelir.
 */
/** Oyuncunun çamuru, 0..1: x lastik, y bisiklet, z sürücü (game/mud.js yazar). CLEAN: başkalarınınki ve raftaki bisiklet. */
export const MUD = new Vector3(), CLEAN = new Vector3();
const N = 128; let tex = null;
/** R: lekenin sırası (değerler 0..1 arasına eşit yayılır: miktar a ise yüzün a kadarı örtülür), G: çamurun koyusu açığı. */
export function mudMap() {
  if (tex) return tex; const R = rng(4177), H = new Float32Array(N * N), G = new Float32Array(N * N), at = (x, y) => ((y + N * 9) % N) * N + (x + N * 9) % N;
  for (const [cells, k] of [[5, 0.5], [11, 0.4], [23, 0.28]]) { const v = Array.from({ length: cells * cells }, () => R()), g = (i, j) => v[(j % cells) * cells + i % cells], s = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * cells, w = y / N * cells, i = Math.floor(u), j = Math.floor(w), a = s(u - i), b = s(w - j), q = (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; H[y * N + x] += q * k; G[y * N + x] += cells > 5 ? q * 0.7 : 0; } }
  for (let n = 0; n < 260; n++) { const x = Math.floor(R() * N), y = Math.floor(R() * N), r = 0.8 + 4.6 * R() ** 3, k = 0.35 + 0.4 * R(), m = Math.ceil(r) + 1; for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const d = Math.hypot(i, j) / r; if (d < 1.25) { const q = at(x + i, y + j); H[q] = Math.max(H[q], H[q] * 0.5 + k * Math.min(1, (1.25 - d) * 2.4) + 0.3); } } } // tek tek sıçrayan damlalar
  const order = Array.from(H.keys()).sort((a, b) => H[a] - H[b]), d = new Uint8Array(N * N * 4); order.forEach((q, i) => { d[q * 4] = Math.round(i / (N * N) * 254); d[q * 4 + 1] = Math.round(Math.max(0, Math.min(1, G[q] * 2 - 0.4)) * 255); d[q * 4 + 3] = 255; });
  tex = new DataTexture(d, N, N); tex.wrapS = tex.wrapT = RepeatWrapping; tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 2; tex.needsUpdate = true; return tex;
}
/** p: bekleme duruşunda yer (m, y yerden), n: oradaki normal, s: MUD. */
export const GLSL_MUD_V = /* glsl */`
float mudBike( vec3 p, vec3 n, bool tread, bool wheel, vec3 s ) { return tread ? s.x : wheel ? max( s.y * .7, s.x * .55 ) : s.y * /* teker döner: çamuru yüksekliğe bakmaz */ smoothstep( 1.05, .15, p.y ) * ( .66 + .34 * clamp( .3 - 1.6 * n.y, 0., 1. ) ); }
float mudRider( vec3 p, vec3 n, vec3 s ) { float back = smoothstep( -.1, -.7, n.z ) * smoothstep( .21, .03, abs( p.x ) ) * .58; return s.z * max( smoothstep( 1.05, .1, p.y ), step( .85, p.y ) * max( back, step( 1.5, p.y ) * .2 ) ); }
vec2 mudSpot( vec3 p, float k ) { return vec2( p.z + p.x * .8, p.y + p.z * .15 ) * k; } // k: sıklık; giyside damla ince, yoksa kamuflaj deseni gibi durur`;
/** Taban rengini boyar, örtülen payı döndürür: orada parıltı söner. a: miktar. */
export const GLSL_MUD_F = /* glsl */`
float muddy( inout vec3 base, vec4 m, float a ) { float k = smoothstep( 0., .1, m.r - 1. + a ); base = mix( mix( base, vec3( .17, .115, .07 ), a * .3 ), mix( vec3( .062, .036, .019 ), vec3( .155, .098, .055 ), m.g ), k ); return max( k, a * .35 ); }`;
