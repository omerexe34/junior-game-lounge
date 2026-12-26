import * as THREE from 'three';
import { TAU } from '../core/math.js';
import { phonePath, SHARED, worldMaterial } from '../world/materials.js';
/**
 * Bezin ortak parçaları: köşe biriktirici, rüzgârda salınan ve bisikletten kaçan malzeme, esnek direk, iki yüzlü bez, yalnız yakındakini çizen dizin.
 * Hedefin bayrakları ve yer boyası (markers.js) ile yarışın kalıcı bezleri (race-cloth.js) aynı malzemeyi ve atlası kullanır: ek program ve doku yoktur.
 */
const _c = new THREE.Color();

/** Köşe biriktirici: konum, normal, uv, renk, salınım (yön xz, bükülme payı, faz) ve yerden çıkış (dip kotu, dikildiği an). */
export class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.r = []; this.i = []; this.base = 0; this.born = 0; }
  vert(x, y, z, nx, ny, nz, u, v, col, sx = 0, sz = 0, bend = 0, ph = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(col.r, col.g, col.b); this.s.push(sx, sz, bend, ph); this.r.push(this.base, this.born); return this.p.length / 3 - 1; }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aSway', this.s, 4); f('aRise', this.r, 2); g.setIndex(this.i); return g;
  }
}

/** Telefonda dünyanın ince gölgelendiricisi (world/lite-prop.js), masaüstünde three'nin kendi ışığı. lean: onun seçenekleri. more: malzemenin köşe koduna eklenen parça. */
export function markerMaterial(o, key, lean, more = null) {
  const m = new THREE.MeshStandardMaterial(o), lite = !!phonePath(); if (lite) worldMaterial(m, { lean }); const base = m.onBeforeCompile;
  if (more) { m.customProgramCacheKey = () => key + lite; m.onBeforeCompile = s => { if (lite) base(s); more(s, lite); }; } return m;
}
/** Bezin arkasından güneş vurunca hafif ışık sızar. Kameranın burnundaki ve sürücüyle kamera arasındaki direk incelip kaybolur, bez silinir: ekranı da sürücüyü de kapatmaz. */
export function clothMaterial(tex, U) {
  const soft = SHARED.msaa || !phonePath(), m = markerMaterial({ map: tex, vertexColors: true, roughness: 0.95, metalness: 0, alphaTest: soft ? 0.1 : 0.5, alphaToCoverage: soft }, 'bez', { map: true, alpha: '.5', grain: 60, fade: true, soft: SHARED.msaa, leaf: true, glow: 'base * .24' }, (s, lite) => {
    s.uniforms.uT = U.t; s.uniforms.uP = U.p;
    s.vertexShader = 'attribute vec4 aSway; attribute vec2 aRise; uniform float uT; uniform vec3 uP; varying float vFade;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float rq = clamp( ( uT - aRise.y ) * 2.2, 0., 1. ); // yeni dikilen yerden yaylanarak çıkar
      transformed.y = aRise.x + ( transformed.y - aRise.x ) * ( 1. - ( 1. - rq ) * ( 1. - rq ) * ( 1. - rq ) + .16 * sin( rq * 3.1416 ) );
      float sw = sin(uT * 2.1 + aSway.w + transformed.y * .9) * .55 + sin(uT * 4.3 + aSway.w * 1.7 + (transformed.x + transformed.z) * 1.4) * .3 + .25;
      transformed.xz += aSway.xy * sw;
      vec2 pd = transformed.xz - uP.xz; float pl = length(pd);
      float pk = (1. - smoothstep(.15, 1.25, pl)) * aSway.z * step(abs(transformed.y - uP.y - 1.), 2.6);
      transformed.xz += pd / max(pl, .05) * pk; transformed.y -= pk * .35;
      vec3 ey = ( viewMatrix * vec4( transformed, 1. ) ).xyz; float deep = - ey.z;
      vFade = max( smoothstep( 3.4, 4.4, deep ), smoothstep( .16, .36, max( abs( ey.x ), ey.y ) / max( deep, .1 ) ) * smoothstep( 1.1, 2.8, deep ) );
      if ( aSway.w < 0. ) { transformed.xz += normal.xz * aSway.w * ( 1. - vFade ); vFade = 1.; } // direk: w eksi yarıçaptır`);
    if (!lite) s.fragmentShader = 'varying float vFade;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a = vFade;\n#include <alphatest_fragment>').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .24;');
  });
  return m;
}

/** Eğri boyunca n kenarlı direk. pts: [x,y,z,bükülme payı] */
export function pole(S, W, pts, r, color, n = 6) {
  _c.set(color); const u = (W[0] + W[2]) / 2, v = (W[1] + W[3]) / 2, o = S.p.length / 3;
  pts.forEach(([x, y, z, b], k) => { const q = r * (1 - 0.45 * k / (pts.length - 1)); for (let a = 0; a < n; a++) { const t = a / n * TAU, c = Math.cos(t), s = Math.sin(t); S.vert(x + c * q, y, z + s * q, c, 0, s, u, v, _c, 0, 0, b, -q); } });
  for (let k = 0; k < pts.length - 1; k++) for (let a = 0; a < n; a++) { const i = o + k * n + a, j = o + k * n + (a + 1) % n; S.i.push(i, i + n, j, j, i + n, j + n); }
}
/** İki yüzlü bez. at(s,t) -> [x,y,z,salınım], uv(s,t); N: ön yüz yönü (yatay birim). Arka yüzde yazı ters dönmez. ph: salınımın fazı, artı sayı (eksi, direğin yarıçapıdır). */
export function cloth(S, ns, nt, at, uv, N, ph, bend = 0, color = '#fff') {
  _c.set(color); ph = Math.abs(ph);
  for (const f of [1, -1]) {
    const o = S.p.length / 3; for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const s = i / ns, t = j / nt, [x, y, z, w] = at(s, t), [u, v] = uv(f > 0 ? s : 1 - s, t); S.vert(x + N[0] * 0.012 * f, y, z + N[1] * 0.012 * f, N[0] * f, 0, N[1] * f, u, v, _c, N[0] * w, N[1] * w, bend, ph); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const a = o + j * (ns + 1) + i, b = a + 1, c = a + ns + 1, d = c + 1; f > 0 ? S.i.push(a, b, d, a, d, c) : S.i.push(b, a, c, b, c, d); }
  }
}

/**
 * Yelken bayrak: tepede bezin üstüne kıvrılan esnek direk, dikey bez, yerde küçük ağırlık. C: atlas hücresi, W: direğin boyandığı düz yer, h: boy.
 * seg, side: direğin parça ve kenar sayısı; ns, nt: bezin bölmesi. Uzaktan geçilen kalıcı bayraklar daha azıyla çizilir.
 */
export function feather(S, W, C, x, y, z, yaw, { h = 2.4, color = '#26343f', seg = 11, side = 6, ns = 4, nt = 11 } = {}) {
  const k0 = h / 2.4, dx = Math.cos(yaw), dz = -Math.sin(yaw), N = [Math.sin(yaw), Math.cos(yaw)], ph = x * 1.3 + z * 0.9, wide = 0.58 * k0, P = [], low = Math.max(2, Math.round(seg * 0.45)); S.base = y - 0.1;
  const hook = v => wide * Math.max(0, (v - 0.66) / 0.34) ** 2.6, up = v => h * (v - 0.09 * hook(v) / wide);
  for (let k = 0; k <= seg; k++) { const v = k < low ? k * 0.66 / low : 0.66 + (k - low) * 0.34 / (seg - low), q = hook(v); P.push([x + dx * q, y + up(v) - (k ? 0 : 0.05), z + dz * q, v ** 1.6]); } pole(S, W, P, 0.028 * k0, color, side);
  pole(S, W, [[x, y - 0.05, z, 0], [x, y + 0.07, z, 0]], 0.14 * k0, color, side);
  cloth(S, ns, nt, (s, t0) => { const t = 1 - (1 - t0) ** 1.7, v = 0.2 + 0.8 * t, q = hook(v), out = wide * (t < 0.1 ? 0.6 + 4 * t : 1), xx = q + 0.015 + Math.max(0, out - q) * s; return [x + dx * xx, y + up(v) - 0.1 * s * (1 - t), z + dz * xx, 0.17 * k0 * s * (1 - 0.6 * t)]; },
    (s, t0) => { const t = 1 - (1 - t0) ** 1.7, q = hook(0.2 + 0.8 * t) / wide; return [C[0] + (C[2] - C[0]) * (q + (1 - q) * s), C[1] + (C[3] - C[1]) * t]; }, N, ph, 0.55);
}

/** Yakındaki ve bakıştaki boya resimlerinin dizin tamponu: oyuncu 6 m ilerleyince ya da kamera dönünce yeniden dizilir. items: { x, y, z, size, a, b, far2 }; far2: öğenin kendi görünürlük uzaklığının karesi (yoksa ortak range). */
export class NearIndex {
  constructor(mesh, items, full, range) {
    const g = mesh.geometry, n = g.attributes.position.count; this.mesh = mesh; this.items = items; this.full = Uint32Array.from(full); this.range2 = range * range; this.x = this.z = 1e9;
    this.out = new (n > 65535 ? Uint32Array : Uint16Array)(Math.max(3, full.length)); this.attr = new THREE.BufferAttribute(this.out, 1).setUsage(THREE.DynamicDrawUsage); this.range = { start: 0, count: 0 }; g.setIndex(this.attr);
  }
  /** sight: görüş hacmi (yoksa her yan); turned: bakış değişti. */
  update(x, z, sight, turned) {
    if (!turned && (x - this.x) ** 2 + (z - this.z) ** 2 < 36) return; this.x = x; this.z = z; const I = this.items, src = this.full, o = this.out; let n = 0;
    for (let k = 0; k < I.length; k++) { const i = I[k]; if ((i.x - x) ** 2 + (i.z - z) ** 2 > (i.far2 || this.range2) || (sight && !sight.sees(i.x, i.y, i.z, i.size + 5))) continue; for (let q = i.a; q < i.b; q++) o[n++] = src[q]; } // 5 m: iki yenileme arasında alınan yol
    this.range.count = n; this.attr.updateRanges.length = 0; this.attr.updateRanges.push(this.range); this.attr.needsUpdate = n > 0; this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0;
  }
}
