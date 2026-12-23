import * as THREE from 'three';
import { BOUNDS } from './layout.js';
import { AT, GLSL_LAMP, GLSL_OUT, GLSL_PACK, GLSL_VERTEX_LIGHT, PK, SUN_TEX, glslSun } from './lite-glsl.js';
import { SHARED } from './materials.js';
/**
 * Yakın çim (telefon): kameranın çevresindeki çayırda hücre başına birkaç üçgen sap, tek örnekli çizim. Otun nerede bittiğini, boyunu ve rengini işlemci zemin haritasından
 * okur: 8x8 hücrelik öbeklerin yalnız yeni girilenleri hesaplanır, görünen hücreler sıkışık bir tampona yazılır. Köşe gölgelendiricisi doku okumaz (eski Mali'de pahalıdır),
 * piksel yalnız güneş haritasını okur; ne atma ne karıştırma vardır. Yol ve patika kenarında ot kısalıp biter, yapıların altında hiç yoktur: kenar çizgisi hep görünür.
 */
export const GRASS = { low: { cell: 0.36, reach: 13, blades: 4, most: 1300 }, mid: { cell: 0.31, reach: 19, blades: 5, most: 3100 } }; // hücre (m), menzil (m), hücre başına sap, en çok hücre
const SIDE = 8, CELLS = SIDE * SIDE, HASTE = 10; // öbeğin kenarı (hücre); bir karede en çok kaç öbek hesaplanır
const full = v => (v === 1 ? 255 : v), smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const VERT = ({ cell, reach }) => /* glsl */`
precision highp float; precision highp int;
in vec3 position; in vec4 aAt, aInk, aMore; // position: yan (-1, 1; uçta 0), boy payı, sap sırası. aAt: hücrenin kökü ve sayısı. aInk: zeminin rengi, boy payı. aMore: eğim (2), gürlük, menzil
uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition, uBike; uniform float uWide;
${GLSL_PACK}
out mediump vec3 vLit, vDark; out highp vec3 vSunN, vSunF;
${GLSL_VERTEX_LIGHT}
${GLSL_LAMP}
${GLSL_OUT}
void main() {
  float lush = aMore.z, t = position.y; bool bloom = fract( aAt.w * 417.3 ) > .955 - lush * .05 && position.z < 1.5; // çiçek: ters ve düz iki üçgen üst üste, küçük bir yıldız
  vec4 q = fract( aAt.w * vec4( 91.7, 57.3, 31.9, 73.1 ) + ( bloom ? 0. : position.z ) * vec4( .618, .382, .754, .247 ) ); vec2 o = ( q.xy - .5 ) * ${(cell * 0.8).toFixed(3)}, slope = ( aMore.xy - .5 ) * 3.;
  vec3 root = aAt.xyz + vec3( o.x, dot( o, slope ) - .02, o.y ), d = root - cameraPosition; float l = length( d.xz ), k = aInk.a * smoothstep( 1., .78, l / ( aMore.w * ${reach.toFixed(1)} ) ) * smoothstep( .7, 1.6, l );
  if ( k < .04 ) { gl_Position = vec4( 2., 2., 2., 1. ); vLit = vDark = vec3( 0. ); vSunN = vSunF = vec3( 0. ); return; }
  float h = ( .12 + .14 * q.z + .17 * lush * q.w ) * k, time = uPk[ ${AT.flat} ].w, a = q.w * 6.2832, gust = sin( time * 1.9 + root.x * .55 + root.z * .4 ) * .5 + sin( time * 3.1 + root.x * 1.7 ) * .25;
  vec2 dir = vec2( cos( a ), sin( a ) ), side = vec2( - d.z, d.x ) / max( l, .01 ), away = root.xz - uBike.xz; float push = max( 0., 1. - length( away ) / .8 ) * step( abs( root.y - uBike.y ), 1. ); // tekerin değdiği ot yana yatar
  float wide = max( bloom ? .02 + .0016 * l : .009 + .0018 * l, l * uPk[ ${AT.lift} ].z * .7 ) * uWide; // sap hep kameraya enlidir ve bir pikselden ince olmaz
  vec3 P = root; P.xz += side * ( position.x * wide ); h *= 1. - push * .7;
  if ( bloom ) P.y += h + ( position.z < .5 ? 1.73 : -1.73 ) * ( .667 - t ) * wide; else {
     P.xz += t * ( h * ( dir * .6 + vec2( .35, .15 ) * gust ) + normalize( away + 1e-4 ) * push * .3 ); P.y += h * t; }
  gl_Position = projectionMatrix * ( viewMatrix * vec4( P, 1. ) ); pkSunAt( root + vec3( 0., .1, 0. ), vec3( 0., 1., 0. ), vSunN, vSunF, false );
  vec3 N = normalize( vec3( dir.x * .14 - slope.x, 1., dir.y * .14 - slope.y ) ), L = uPk[ ${AT.sun} ].xyz, base = aInk.rgb * aInk.rgb, c = mix( base * .7, base * mix( vec3( 1.3, 1.38, 1. ), vec3( 1.85, 1.5, .95 ), step( .74, q.y ) ) + vec3( .02, .024, .004 ), t );
  if ( bloom ) c = q.y > .6 ? vec3( .7, .07, .04 ) : q.y > .3 ? vec3( .85, .6, .1 ) : q.y > .15 ? vec3( .46, .3, .66 ) : vec3( .8, .76, .66 );
  vec3 amb = pkAmbient( N ) * ( .7 + .3 * t ) + uPk[ ${AT.amb} ].w; if ( uPk[ ${AT.sun} ].w > .01 ) amb += pkLamp( P, 1. ); float back = max( dot( normalize( d ), L ), 0. ); back *= back; // güneşe karşı uçlar parlar
  vec4 fog = pkFog( P - cameraPosition ); vDark = pkOut( c * amb ) * fog.a + fog.rgb; vLit = pkOut( c * ( amb + uPk[ ${AT.light} ].rgb * ( max( dot( N, L ), 0. ) + back * back * .5 * t ) ) ) * fog.a + fog.rgb;
}`;
const FRAG = mid => /* glsl */`
precision mediump float;
${GLSL_PACK}
in vec3 vLit, vDark; in highp vec3 vSunN, vSunF; out vec4 outColor;
${glslSun(mid)}
void main() { outColor = vec4( mix( vDark, vLit, pkSun( vSunN, vSunF ) ), 1. ); }`;

/** ground: Ground (arazinin yüksekliği). macro: { size, data } gürültü. Dönen: { mesh, open(field), update(view), setDetail(k), count }. field: { W, H, base, green } (lite-terrain.js); green: otun payı, 1: üstü çimli duvar. */
export function createGrass({ scene, ground, level, macro }) {
  const G = GRASS[level], { cell, reach, blades, most } = G, B = cell * SIDE, half = Math.ceil(reach / B), M = 2 * half + 2, { x0, z0, x1, z1 } = BOUNDS;
  // ---- ağ: hücre başına blades üçgen
  const P = [], at = new Float32Array(most * 4), ink = new Uint8Array(most * 8), geo = new THREE.InstancedBufferGeometry(); for (let b = 0; b < blades; b++) P.push(-1, 0, b, 1, 0, b, 0, 1, b);
  const aAt = new THREE.InstancedBufferAttribute(at, 4), pair = new THREE.InstancedInterleavedBuffer(ink, 8); for (const a of [aAt, pair]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aAt', aAt); geo.setAttribute('aInk', new THREE.InterleavedBufferAttribute(pair, 4, 0, true)); geo.setAttribute('aMore', new THREE.InterleavedBufferAttribute(pair, 4, 4, true)); geo.instanceCount = 1; // 1: yükleme perdesindeki çizimde gölgelendirici derlensin
  const uBike = { value: new THREE.Vector3() }, uWide = { value: 1 }, mesh = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, name: 'cim', vertexShader: VERT(G), fragmentShader: FRAG(level === 'mid'), side: THREE.DoubleSide, uniforms: { uPk: { value: PK }, uSunT: { value: SUN_TEX }, uLamps: SHARED.uLamps, uBike, uWide } }));
  mesh.name = 'cim'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = -1; scene.add(mesh); // araziden önce çizilir: otun arkasında kalan zemin boyanmaz

  // ---- öbekler: kameranın çevresinde dönen M x M'lik halka. Öbeğin yalnız ot biten hücreleri saklanır
  const S = M * M, own = new Int32Array(S * 2).fill(1e9), live = new Uint8Array(S), CA = new Float32Array(S * CELLS * 4), CI = new Uint8Array(S * CELLS * 8), CI32 = new Uint32Array(CI.buffer), ink32 = new Uint32Array(ink.buffer), ring = [];
  for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) ring.push([i, j, Math.hypot(i, j)]); ring.sort((a, b) => a[2] - b[2]);
  const RI = Int16Array.from(ring, r => r[0]), RJ = Int16Array.from(ring, r => r[1]), mod = v => ((v % M) + M) % M, ranges = [{ start: 0, count: 0 }, { start: 0, count: 0 }], send = (a, r, n) => { r.start = 0; r.count = n; a.updateRanges.length = 0; a.updateRanges.push(r); a.needsUpdate = true; };
  let field = null, share = 1, count = 0, bx = 1e9, bz = 1e9, pending = false, lx = 1e9, lz = 1e9, lfx = 0, lfz = 0;

  /** (bi, bj) öbeğini s yuvasına eker. */
  function sow(s, bi, bj) {
    own[s * 2] = bi; own[s * 2 + 1] = bj; const { W, H, base, green } = field, kx = W / (x1 - x0), kz = H / (z1 - z0), MS = macro.size, MM = MS - 1, hm = ground.hm; let n = 0, o = s * CELLS * 4, c = s * CELLS * 8;
    for (let q = 0; q < CELLS; q++) {
      const ci = bi * SIDE + (q & 7), cj = bj * SIDE + (q >> 3); let h = Math.imul(ci, 374761393) + Math.imul(cj, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; // hücrenin değişmez sayıları
      const x = (ci + (h & 1023) / 1024) * cell, z = (cj + (h >>> 10 & 1023) / 1024) * cell, far = h >>> 20 & 1023, u = (x - x0) * kx - 0.5, v = (z - z0) * kz - 0.5, iu = Math.floor(u), iv = Math.floor(v); if (iu < 0 || iv < 0 || iu >= W - 1 || iv >= H - 1) continue;
      const fu = u - iu, fv = v - iv, m = iv * W + iu, k = (fv > 0.5 ? m + W : m) + (fu > 0.5 ? 1 : 0), wall = green[k] === 1, g = (full(green[m]) * (1 - fu) + full(green[m + 1]) * fu) * (1 - fv) + (full(green[m + W]) * (1 - fu) + full(green[m + W + 1]) * fu) * fv; if (g < 135) continue;
      const mt = ((Math.floor(z * 0.06 * MS) & MM) * MS + (Math.floor(x * 0.06 * MS) & MM)) * 4, lush = smooth(0.3, 0.62, (macro.data[mt + 1] * 0.6 + macro.data[mt + 2] * 0.4) / 255), seed = (Math.imul(h, -1640531535) >>> 0) / 4294967296; if (seed > 0.45 + lush * 0.6) continue;
      const gx = (x - hm.x0) / hm.cell, gz = (z - hm.z0) / hm.cell, ix = gx | 0, iz = gz | 0, a = gx - ix, b = gz - iz, D = hm.data, e = iz * hm.nx + ix, up = a + b <= 1, sx = wall ? 0 : (up ? D[e + 1] - D[e] : D[e + hm.nx + 1] - D[e + hm.nx]) / hm.cell, sz = wall ? 0 : (up ? D[e + hm.nx] - D[e] : D[e + hm.nx + 1] - D[e + 1]) / hm.cell; // arazi üçgeninin eğimi
      const y = wall ? Math.max(D[e], D[e + 1], D[e + hm.nx], D[e + hm.nx + 1]) + 0.04 : up ? D[e] + a * sx * hm.cell + b * sz * hm.cell : D[e + hm.nx + 1] - (1 - a) * sx * hm.cell - (1 - b) * sz * hm.cell; // teras duvarının üstü yukarı terasın kotundadır
      CA[o] = x; CA[o + 1] = y; CA[o + 2] = z; CA[o + 3] = seed; o += 4;
      CI[c] = base[k * 4]; CI[c + 1] = base[k * 4 + 1]; CI[c + 2] = base[k * 4 + 2]; CI[c + 3] = 255 * smooth(135, 235, g); CI[c + 4] = Math.max(0, Math.min(255, 127.5 + sx * 85)); CI[c + 5] = Math.max(0, Math.min(255, 127.5 + sz * 85)); CI[c + 6] = lush * 255; CI[c + 7] = 107 + far * 0.1446; c += 8; n++; // menzil hücreden hücreye değişir: çayır uzakta seyrelerek biter
    }
    live[s] = n;
  }
  /** Görünen hücreleri çizim tamponuna yazar, yakından uzağa; yer kalmazsa en uzaktakiler düşer. */
  function gather(x, z, fx, fz, cone) {
    let n = 0; const R = reach + B, aim = fx || fz;
    for (let r = 0; r < RI.length && n < most; r++) {
      const i = bx + RI[r], j = bz + RJ[r], s = mod(i) * M + mod(j), m = live[s]; if (!m || own[s * 2] !== i || own[s * 2 + 1] !== j) continue;
      const dx = (i + 0.5) * B - x, dz = (j + 0.5) * B - z, d = Math.sqrt(dx * dx + dz * dz); if (d > R || (aim && d > B && dx * fx + dz * fz < cone * d - B)) continue;
      for (let q = 0, o = s * CELLS * 4, c = s * CELLS * 2; q < m && n < most; q++, o += 4, c += 2) {
        if (CA[o + 3] > share) continue; const ex = CA[o] - x, ez = CA[o + 2] - z, far = CI[c * 4 + 7] * reach / 255 + 0.4; if (ex * ex + ez * ez > far * far) continue;
        const p = n * 4; at[p] = CA[o]; at[p + 1] = CA[o + 1]; at[p + 2] = CA[o + 2]; at[p + 3] = CA[o + 3]; ink32[n * 2] = CI32[c]; ink32[n * 2 + 1] = CI32[c + 1]; n++;
      }
    }
    count = n; mesh.visible = n > 0; geo.instanceCount = Math.max(1, n); if (n) { send(aAt, ranges[0], n * 4); send(pair, ranges[1], n * 8); }
  }
  return {
    mesh, get count() { return count; },
    /** Zemin haritası hazır: bundan sonra ot biter. */
    open(f) { field = f; },
    update(view) {
      const cam = view?.camera; if (!cam || !field || share <= 0) return; const { x, z } = cam.position, q = cam.quaternion, p = view.player?.pos; if (p) uBike.value.set(p.x, p.y, p.z);
      const i0 = Math.floor(x / B), j0 = Math.floor(z / B); if (i0 !== bx || j0 !== bz) { bx = i0; bz = j0; pending = true; }
      let fresh = false; if (pending) { let left = HASTE; pending = false; for (let r = 0; r < RI.length; r++) { const i = bx + RI[r], j = bz + RJ[r], s = mod(i) * M + mod(j); if (own[s * 2] === i && own[s * 2 + 1] === j) continue; if (left-- <= 0) { pending = true; break; } sow(s, i, j); fresh = true; } }
      const gx = -2 * (q.x * q.z + q.w * q.y), gz = 2 * (q.x * q.x + q.y * q.y) - 1, l = Math.sqrt(gx * gx + gz * gz), fx = l > 0.5 ? gx / l : 0, fz = l > 0.5 ? gz / l : 0; // tepeden bakışta yön yoktur
      if (!fresh && (x - lx) ** 2 + (z - lz) ** 2 < 0.09 && (fx || fz ? fx * lfx + fz * lfz > 0.9986 : !lfx && !lfz)) return; lx = x; lz = z; lfx = fx; lfz = fz;
      const wide = Math.atan(Math.tan((cam.fov || 60) * Math.PI / 360) * (cam.aspect || 1.8) * 1.15) + 0.12; gather(x, z, fx, fz, wide < 1.5 ? Math.cos(wide) : 0);
    },
    /** k: 2 tam, 1 seyrek, 0 hiç. Telefon kareyi yetiştiremeyince önce ot gider. */
    setDetail(k) { share = k >= 2 ? 1 : k < 0.25 ? 0 : k / 2 * 0.9; uWide.value = share ? Math.min(1.35, 1 / Math.sqrt(share)) : 1; lx = 1e9; if (!share) { count = 0; mesh.visible = false; } },
  };
}
