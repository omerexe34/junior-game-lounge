import * as THREE from 'three';
import { rng, sat, smooth, TAU } from '../core/math.js';
import { createFrustum } from '../core/frustum.js';
import { phonePath, SHARED, worldMaterial } from '../world/materials.js';
import { clothAtlas, paintAtlas, CLOTH, INK } from './markers-art.js';

/**
 * Dünya içi işaretler: yere krem boyayla çizilmiş resimler, altın simitler, hedefin bayrakları, süren yarışın takları.
 * Kasabada kalıcı bayrak ve tak yoktur: bez yalnız etkin görevin ya da sıradaki önerinin yerinde durur. Kalıcı olan boyadır; zorluğu kalkış okunun yanındaki küçük renkli çentik söyler.
 * Direkler esnek cam elyafıdır: çarpışmaları yoktur, bisiklet değince gölgelendiricide yana yatarlar.
 * Çizim çağrısı: boya 1, bez 0-1, simit 0-2, konfeti 0-1 (+ gölge geçişi). Uzaktaki ve bakış dışındaki boya hiç çizilmez: bkz. NearIndex.
 */
/** Boyanın silinip kaybolduğu uzaklık (m). */
const REACH = { low: 55, mid: 75, high: 90 };
const FLAG = 2.4; // hedef bayrağının boyu (m): omuz hizasını az geçer, bakışı örtmez
const FRESH = 0.92, DONE = 0.45; // boyanın örtücülüğü: yapılmamış ve yapılmış transfer
const _c = new THREE.Color(), _o = { y: 0, mat: '', solid: null };

/** Köşe biriktirici: konum, normal, uv, renk, salınım (yön xz, bükülme payı, faz) ve yerden çıkış (dip kotu, dikildiği an). */
class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.r = []; this.i = []; this.base = 0; this.born = 0; }
  vert(x, y, z, nx, ny, nz, u, v, col, sx = 0, sz = 0, bend = 0, ph = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(col.r, col.g, col.b); this.s.push(sx, sz, bend, ph); this.r.push(this.base, this.born); return this.p.length / 3 - 1; }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aSway', this.s, 4); f('aRise', this.r, 2); g.setIndex(this.i); return g;
  }
}

/** Telefonda dünyanın ince gölgelendiricisi (world/lite-prop.js), masaüstünde three'nin kendi ışığı. lean: onun seçenekleri. more: malzemenin köşe koduna eklenen parça. */
function markerMaterial(o, key, lean, more = null) {
  const m = new THREE.MeshStandardMaterial(o), lite = !!phonePath(); if (lite) worldMaterial(m, { lean }); const base = m.onBeforeCompile;
  if (more) { m.customProgramCacheKey = () => key + lite; m.onBeforeCompile = s => { if (lite) base(s); more(s, lite); }; } return m;
}
/** Bezin arkasından güneş vurunca hafif ışık sızar. Kameranın burnundaki ve sürücüyle kamera arasındaki direk incelip kaybolur, bez silinir: ekranı da sürücüyü de kapatmaz. */
function clothMaterial(tex, U) {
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

/** Eğri boyunca altıgen direk. pts: [x,y,z,bükülme payı] */
function pole(S, W, pts, r, color) {
  _c.set(color); const u = (W[0] + W[2]) / 2, v = (W[1] + W[3]) / 2, o = S.p.length / 3;
  pts.forEach(([x, y, z, b], k) => { const q = r * (1 - 0.45 * k / (pts.length - 1)); for (let a = 0; a < 6; a++) { const t = a / 6 * TAU, c = Math.cos(t), s = Math.sin(t); S.vert(x + c * q, y, z + s * q, c, 0, s, u, v, _c, 0, 0, b, -q); } });
  for (let k = 0; k < pts.length - 1; k++) for (let a = 0; a < 6; a++) { const i = o + k * 6 + a, j = o + k * 6 + (a + 1) % 6; S.i.push(i, i + 6, j, j, i + 6, j + 6); }
}
/** İki yüzlü bez. at(s,t) -> [x,y,z,salınım], uv(s,t); N: ön yüz yönü (yatay birim). Arka yüzde yazı ters dönmez. ph: salınımın fazı, artı sayı (eksi, direğin yarıçapıdır). */
function cloth(S, ns, nt, at, uv, N, ph, bend = 0) {
  _c.set('#fff'); ph = Math.abs(ph);
  for (const f of [1, -1]) {
    const o = S.p.length / 3; for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const s = i / ns, t = j / nt, [x, y, z, w] = at(s, t), [u, v] = uv(f > 0 ? s : 1 - s, t); S.vert(x + N[0] * 0.012 * f, y, z + N[1] * 0.012 * f, N[0] * f, 0, N[1] * f, u, v, _c, N[0] * w, N[1] * w, bend, ph); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const a = o + j * (ns + 1) + i, b = a + 1, c = a + ns + 1, d = c + 1; f > 0 ? S.i.push(a, b, d, a, d, c) : S.i.push(b, a, c, b, c, d); }
  }
}

/** Yakındaki ve bakıştaki boya resimlerinin dizin tamponu: oyuncu 6 m ilerleyince ya da kamera dönünce yeniden dizilir. items: { x, y, z, size, a, b }. */
class NearIndex {
  constructor(mesh, items, full, range) {
    const g = mesh.geometry, n = g.attributes.position.count; this.mesh = mesh; this.items = items; this.full = Uint32Array.from(full); this.range2 = range * range; this.x = this.z = 1e9;
    this.out = new (n > 65535 ? Uint32Array : Uint16Array)(Math.max(3, full.length)); this.attr = new THREE.BufferAttribute(this.out, 1).setUsage(THREE.DynamicDrawUsage); this.range = { start: 0, count: 0 }; g.setIndex(this.attr);
  }
  /** sight: görüş hacmi (yoksa her yan); turned: bakış değişti. */
  update(x, z, sight, turned) {
    if (!turned && (x - this.x) ** 2 + (z - this.z) ** 2 < 36) return; this.x = x; this.z = z; const I = this.items, src = this.full, o = this.out; let n = 0;
    for (let k = 0; k < I.length; k++) { const i = I[k]; if ((i.x - x) ** 2 + (i.z - z) ** 2 > this.range2 || (sight && !sight.sees(i.x, i.y, i.z, i.size + 5))) continue; for (let q = i.a; q < i.b; q++) o[n++] = src[q]; } // 5 m: iki yenileme arasında alınan yol
    this.range.count = n; this.attr.updateRanges.length = 0; this.attr.updateRanges.push(this.range); this.attr.needsUpdate = n > 0; this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0;
  }
}

/** far: susamsız, seyrek halka. */
function simitGeometry(far = false) { // iki kollu burma halka + susam
  const p = [], c = [], idx = [], A = far ? 16 : 44, B = far ? 4 : 7, R = 0.3, dark = new THREE.Color('#b8741a'), light = new THREE.Color('#ffd35a'), seed = new THREE.Color('#fff0c0'), k = new THREE.Color();
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
    const a = i / A * TAU, b = j / B * TAU, tw = Math.cos(2 * b - 11 * a), r = 0.085 * (0.86 + 0.2 * tw), q = R + Math.cos(b) * r;
    p.push(Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * r); k.copy(dark).lerp(light, sat(0.55 + tw * 0.5)); c.push(k.r, k.g, k.b); const i2 = (i + 1) % A, j2 = (j + 1) % B; idx.push(i * B + j, i2 * B + j, i2 * B + j2, i * B + j, i2 * B + j2, i * B + j2);
  }
  const r = rng(12);
  for (let n = 0; n < (far ? 0 : 96); n++) { // susam: yüzeye yatık küçük baklavalar
    const a = r() * TAU, b = r() * TAU, q = 0.085 * (0.9 + 0.2 * Math.cos(2 * b - 11 * a)), cx = Math.cos(a) * (R + Math.cos(b) * q), cy = Math.sin(a) * (R + Math.cos(b) * q), cz = Math.sin(b) * q;
    const nx = Math.cos(a) * Math.cos(b), ny = Math.sin(a) * Math.cos(b), nz = Math.sin(b), s = r() * TAU, tx = -Math.sin(a) * Math.cos(s), ty = Math.cos(a) * Math.cos(s), bx = -Math.cos(a) * nz * Math.sin(s), by = -Math.sin(a) * nz * Math.sin(s), bz = Math.cos(b) * Math.sin(s);
    const ux = tx + bx, uy = ty + by, uz = bz, vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, o = p.length / 3;
    for (const [f, g, h] of [[0.012, 0, 0.001], [0, 0.0055, 0.004], [-0.012, 0, 0.001], [0, -0.0055, 0.004]]) { p.push(cx + ux * f + vx * g + nx * h, cy + uy * f + vy * g + ny * h, cz + uz * f + vz * g + nz * h); c.push(seed.r, seed.g, seed.b); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function createMarkers({ scene, ground, races = [], transfers = [], zones = [], deliveries = [], simit = [], simitci = null, quality = null }) {
  const RANGE = REACH[quality?.level] || REACH.high, U = { t: { value: 0 }, p: { value: new THREE.Vector3(0, -999, 0) } }, root = new THREE.Group(); root.name = 'isaretler'; scene.add(root);
  const art = clothAtlas([{ key: 'next', style: 'next' }, { key: 'gate', style: 'gate' }, { key: 'finish', style: 'finish', text: 'Bitiş' }, ...races.map(r => ({ key: 'r:' + r.id, style: 'race', text: r.name }))]);
  const paint = paintAtlas(), white = art.cells.white, mat = clothMaterial(art.tex, U);

  const height = (x, z, y, up = 1.2) => ground.height(x, z, y + up, _o);
  /** Ayak basabilir mi: benzer kotta ve katı cismin dışında. */
  const clear = (x, z, y, tol) => Math.abs(height(x, z, y) - y) <= tol && !ground.inside(x, _o.y + 0.4, z) && !ground.inside(x, _o.y + 1.6, z);

  /**
   * İki direk arası boyalı bez. x,y,z yol ortası, w yol genişliği. Bez, takip kamerasının bakışını hiç kesmeyecek kadar yukarıdadır;
   * direkler de kapının sayıldığı genişliğin sonunda durur (raceRun: yarım genişlik + 0,8 m).
   */
  function arch(S, { x, y, z, yaw = 0, w = 4 }, key, { top = 5.8, h = 0.92, poleColor = CLOTH.lime } = {}) {
    const lx = Math.cos(yaw), lz = -Math.sin(yaw), ph = x * 0.7 + z * 0.4, foot = side => { let d = w / 2 + 0.7; const bad = () => { const px = x + lx * side * d, pz = z + lz * side * d; return ground.inside(px, y + 1.4, pz) || height(px, pz, y) < y - 1.2; }; while (d > w * 0.3 && bad()) d -= 0.25; return d * side; }; // direk duvarın içine girmez, köprüden aşağıdaki yola inmez
    const a = foot(1), b = foot(-1), W = a - b, Y = y + top; S.base = y - 0.2;
    for (const s of [a, b]) { const px = x + lx * s, pz = z + lz * s, y0 = Math.max(y - 9, height(px, pz, y)) - 0.15, H = Y + 0.18 - y0, P = []; for (let k = 0; k <= 5; k++) P.push([px, y0 + H * k / 5, pz, (k / 5) ** 1.6 * 0.9]); pole(S, white, P, 0.055, poleColor); }
    const C = art.cells[key]; h = Math.min(h, Math.max(0.5, W * 1.25 / art.aspect)); const tw = Math.min(W - 0.16, h * art.aspect), pad = (W - 0.16 - tw) / 2 / (W - 0.16), eu = (C[2] - C[0]) * 0.006, N = [Math.sin(yaw), Math.cos(yaw)];
    // ön yüz -z'den gelen sürücüye (yola) bakar: s ekranda soldan sağa
    cloth(S, 14, 3, (s, t) => { const q = a - 0.08 - (W - 0.16) * s, sag = 4 * s * (1 - s); return [x + lx * q, Y - 0.05 - sag * 0.05 * W ** 0.8 - (1 - t) * h * (1 - 0.05 * sag), z + lz * q, 0.16 * sag * (0.35 + 0.65 * (1 - t))]; },
      (s, t) => [s < pad ? C[0] + eu : s > 1 - pad ? C[2] - eu : C[0] + (C[2] - C[0]) * (pad < 0.499 ? (s - pad) / (1 - 2 * pad) : s), C[1] + (C[3] - C[1]) * t], [-N[0], -N[1]], ph);
  }
  /** Yelken bayrak: tepede bezin üstüne kıvrılan esnek direk, dikey bez, yerde küçük ağırlık. */
  function feather(S, x, y, z, yaw, key) {
    const h = FLAG, dx = Math.cos(yaw), dz = -Math.sin(yaw), N = [Math.sin(yaw), Math.cos(yaw)], C = art.cells[key], ph = x * 1.3 + z * 0.9, wide = 0.58, P = []; S.base = y - 0.1;
    const hook = v => wide * Math.max(0, (v - 0.66) / 0.34) ** 2.6, up = v => h * (v - 0.09 * hook(v) / wide);
    for (let k = 0; k <= 11; k++) { const v = k < 5 ? k * 0.132 : 0.66 + (k - 5) * 0.34 / 6, q = hook(v); P.push([x + dx * q, y + up(v) - (k ? 0 : 0.05), z + dz * q, v ** 1.6]); } pole(S, white, P, 0.028, CLOTH.night);
    pole(S, white, [[x, y - 0.05, z, 0], [x, y + 0.07, z, 0]], 0.14, CLOTH.night);
    cloth(S, 4, 11, (s, t0) => { const t = 1 - (1 - t0) ** 1.7, v = 0.2 + 0.8 * t, q = hook(v), out = wide * (t < 0.1 ? 0.6 + 4 * t : 1), xx = q + 0.015 + Math.max(0, out - q) * s; return [x + dx * xx, y + up(v) - 0.1 * s * (1 - t), z + dz * xx, 0.17 * s * (1 - 0.6 * t)]; },
      (s, t0) => { const t = 1 - (1 - t0) ** 1.7, q = hook(0.2 + 0.8 * t) / wide; return [C[0] + (C[2] - C[0]) * (q + (1 - q) * s), C[1] + (C[3] - C[1]) * t]; }, N, ph, 0.55);
  }

  // ---- Yer boyası: zemine oturan küçük kareler; merdivende basamak üstlerine yatar. Düz zeminde kareler birleşir ----
  const K = { p: [], u: [], c: [], i: [], items: [] }, FLAT = 0.008;
  function decal({ x, y, z, yaw = 0 }, w, d, cell, res = 0.2) {
    const from = K.p.length / 3, sy = Math.sin(yaw), cy = Math.cos(yaw), nx = Math.max(2, Math.round(w / res)), nz = Math.max(2, Math.round(d / res)), h0 = height(x, z, y, 0.9);
    if (Math.abs(h0 - y) > 1.5) return [from, 0];
    const X = (a, b) => x + (0.5 - a / nx) * w * cy + (b / nz - 0.5) * d * sy, Z = (a, b) => z - (0.5 - a / nx) * w * sy + (b / nz - 0.5) * d * cy;
    /** Şerit: j satırında i0..i1 arası; h: köşe kotları (ön sol, ön sağ, arka sağ, arka sol). Altı boşsa null. */
    const read = (i, j) => {
      const mx = X(i + 0.5, j + 0.5), mz = Z(i + 0.5, j + 0.5), my = height(mx, mz, y, 1.1); if (my < y - 1.4) return null; const s = _o.solid;
      if (s && s.kind === 2) { const lz = (mx - s.x) * s.s + (mz - s.z) * s.c, t = s.yLow + (Math.min(s.steps - 1, Math.floor((lz + s.hd) / s.run)) + 1) * s.rise; return { i0: i, i1: i + 1, j0: j, j1: j + 1, h: [t, t, t, t] }; }
      const at = (a, b) => { const h = height(X(a, b), Z(a, b), my, 0.2); return h < my - 0.25 ? my : h; }; return { i0: i, i1: i + 1, j0: j, j1: j + 1, h: [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] };
    };
    const near = (a, b) => Math.abs(a - b) < FLAT;
    /** q, p'nin sağına (ya da arkasına) düz bir yüzey olarak eklenebiliyor mu? k: ortak kenarın p üzerindeki oranı. */
    const joinX = (p, q) => { if (!q || !near(p.h[1], q.h[0]) || !near(p.h[2], q.h[3])) return false; const k = (p.i1 - p.i0) / (q.i1 - p.i0); return near(p.h[1], p.h[0] + (q.h[1] - p.h[0]) * k) && near(p.h[2], p.h[3] + (q.h[2] - p.h[3]) * k); };
    const joinZ = (p, q) => { if (q.i0 !== p.i0 || q.i1 !== p.i1 || q.j0 !== p.j1 || !near(p.h[3], q.h[0]) || !near(p.h[2], q.h[1])) return false; const k = (p.j1 - p.j0) / (q.j1 - p.j0); return near(p.h[3], p.h[0] + (q.h[3] - p.h[0]) * k) && near(p.h[2], p.h[1] + (q.h[2] - p.h[1]) * k); };
    const done = []; let open = [];
    for (let j = 0; j < nz; j++) {
      const row = []; let run = null; for (let i = 0; i < nx; i++) { const q = read(i, j); if (run && joinX(run, q)) { run.i1 = q.i1; run.h[1] = q.h[1]; run.h[2] = q.h[2]; } else { run = q; if (q) row.push(q); } }
      const next = []; for (const q of row) { const p = open.find(o => joinZ(o, q)); if (p) { p.j1 = q.j1; p.h[2] = q.h[2]; p.h[3] = q.h[3]; next.push(p); } else { done.push(q); next.push(q); } } open = next;
    }
    for (const q of done) {
      const o = K.p.length / 3;
      for (const [a, b, h] of [[q.i0, q.j0, q.h[0]], [q.i1, q.j0, q.h[1]], [q.i1, q.j1, q.h[2]], [q.i0, q.j1, q.h[3]]]) { K.p.push(X(a, b), h + 0.018, Z(a, b)); K.u.push(cell[0] + (cell[2] - cell[0]) * a / nx, cell[1] + (cell[3] - cell[1]) * b / nz); K.c.push(1, 1, 1, FRESH); }
      K.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const l = K.items[K.items.length - 1]; K.items.push({ x, y: h0, z, size: Math.max(w, d) * 0.75, a: l ? l.b : 0, b: K.i.length }); return [from, K.p.length / 3 - from];
  }
  const mark = b => { const q = Math.min(2.3, (b.w || 3) * 0.75); return [q, Math.min(q * 1.35, (b.d || 3) * 0.95)]; };
  /**
   * Kalkışın boyası: uzun ok, gerisinde iki köşeli çizgi, yanında zorluk çentiği. Okun ucu dudağa değecek kadar geriye kayar, boşluğa taşmaz.
   * Boy enin iki katından fazla: takip kamerası yere yatık baktığı için kısa ok uzaktan çizgi gibi görünürdü. Dama inip aynı damdan kalkılan
   * yerde ok, iniş işaretinin üstüne binmeyecek kadar kısalır.
   */
  function takeoff(a, level) {
    const s = Math.sin(a.yaw || 0), c = Math.cos(a.yaw || 0), wide = Math.min(2.1, (a.w || 3) * 0.75), C = paint.cells, ok = q => Math.abs(height(a.x + s * q, a.z + c * q, a.y, 0.6) - a.y) < 0.9; let k = (a.d || 3) / 2, room = 99;
    while (k > -4 && !(ok(k) && ok(k - 0.4))) k -= 0.2; const tip = k - 0.25, put = (q, side, w, d, cell) => decal({ x: a.x + s * q + c * side, y: height(a.x + s * q, a.z + c * q, a.y, 0.6), z: a.z + c * q - s * side, yaw: a.yaw }, w, d, cell);
    for (const { to: b } of transfers) { const dx = b.x - a.x, dz = b.z - a.z, q = tip - dx * s - dz * c - mark(b)[1] / 2 - 0.3; if (q > 0 && Math.abs(dx * c - dz * s) < wide && Math.abs(b.y - a.y) < 1.5) room = Math.min(room, q); }
    const long = Math.min(wide * 2.2, Math.max(wide * 1.35, room)); put(tip - long / 2, 0, wide, long, C.arrow); if (level) put(tip - long * 0.66, -wide * 0.4, wide * 0.24, wide * 0.42, C['tick' + level]);
    for (const q of [tip - long - wide * 0.4, tip - long - wide * 1.2]) if (tip - q + wide * 0.3 < room && ok(q) && ok(q - wide * 0.3) && _o.solid?.kind !== 2) put(q, 0, wide, wide * 0.62, C.chevron); // merdivenden kırılan kalkışta basamaklara çizilmez
  }
  const grade = t => Math.min(5, Math.max(1, t.difficulty || 1)), painted = transfers.map(t => { const from = K.p.length / 3; takeoff(t.from, grade(t)); decal(t.to, ...mark(t.to), paint.cells.land); return [from, K.p.length / 3]; });
  for (const { points: [p], sea: q } of races) { decal(p, Math.min(p.w || 4, 9), 1.1, paint.cells.start, 0.22); if (q) takeoff({ x: q.x - Math.sin(q.yaw) * 0.5, y: q.y + q.h, z: q.z - Math.cos(q.yaw) * 0.5, yaw: q.yaw, w: q.w, d: 2.4 }); } // sea: yarışın sonundaki deniz rampası (dudağı), zorluğu yoktur
  for (const z of zones) decal(z, 2.6, 2.6, paint.cells.star);
  for (const d of deliveries) decal(d, 1.7, 1.7, paint.cells.simit);
  if (simitci && !deliveries.some(d => Math.hypot(d.x - simitci.x, d.z - simitci.z) < 4)) decal(simitci, 2, 2, paint.cells.simit);

  // ---- Bayraklar ----
  /** Burası sürülen bir çizginin ortası mı: merdivenin ve önünün ekseni ya da yarış hattı. Direk oraya dikilirse iniş yolunda engel gibi durur, bezi de sürücüyü örter. */
  const flights = (ground.solids || []).filter(s => s.kind === 2 && s.hw >= 0.9 && s.yHigh - s.yLow > 1);
  function onLine(x, y, z) {
    for (const s of flights) { const dx = x - s.x, dz = z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (Math.abs(lx) < s.hw - 0.35 && Math.abs(lz) < s.hd + 7 && y > s.yLow - 1.5 && y < s.yHigh + 1.5) return true; }
    for (const r of races) for (let i = 1; i < r.points.length; i++) { const a = r.points[i - 1], b = r.points[i], ux = b.x - a.x, uz = b.z - a.z, k = Math.min(1, Math.max(0, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(a.x + ux * k - x, a.z + uz * k - z) < 1.7 && Math.abs(a.y + (b.y - a.y) * k - y) < 3) return true; }
    return false;
  }
  /** Kutunun yanına, olmazsa biraz gerisine bayrak diker; hiçbir yer uygun değilse dikmez. ys: kutu ekseninde denenecek yerler. */
  function sideFlag(S, b, key, ys = [0, -1, 1], sides = [-1, 1]) {
    const s = Math.sin(b.yaw || 0), c = Math.cos(b.yaw || 0);
    for (const lz of ys) for (const e of [0.55, 1.2, 2, 2.9]) for (const m of sides) { const lx = m * ((b.w || 3) / 2 + e), x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c; if (clear(x, z, b.y, 1.1) && !onLine(x, _o.y, z)) return feather(S, x, _o.y, z, (b.yaw || 0) + (m > 0 ? 0 : Math.PI), key); }
  }
  const pair = (S, b, w, key) => { for (const m of [-1, 1]) sideFlag(S, { x: b.x, y: b.y, z: b.z, yaw: b.yaw, w }, key, undefined, [m]); }, same = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 0.5;
  /** Hedefin bayrakları: transferde kalkış ve iniş, merdivende tepe, puan bölgesinde yıldızın iki yanı (koşu sürerken bölgenin sınırı), yarışta boyalı çizginin iki ucu, teslimatta simitçi. */
  function plant(S, g, running) {
    const t = transfers.find(t => same(t.from, g)); if (t) { sideFlag(S, t.from, 'grade' + grade(t), [0, -1.5, -3, -4.5]); sideFlag(S, t.to, 'grade' + grade(t), [0, 2, -2, 4]); return; }
    const z = zones.find(z => same(z, g)); if (z && !running) return pair(S, z, 2.6, 'star');
    if (z) { for (let k = 0; k < 7; k++) for (const f of [1, 0.85, 0.7]) { const a = k / 7 * TAU + 0.4, x = z.x + Math.sin(a) * z.r * f, w = z.z + Math.cos(a) * z.r * f; if (clear(x, w, z.y, 0.8) && !onLine(x, _o.y, w)) { feather(S, x, _o.y, w, a, 'star'); break; } } return; }
    const r = races.find(r => same(r.points[0], g)); if (r) return pair(S, r.points[0], r.points[0].w || 4, 'start');
    if (simitci && same(simitci, g)) return pair(S, simitci, 2.4, 'simitflag');
    const s = g.yaw != null && flights.find(s => Math.abs(s.yHigh - g.y) < 0.5 && Math.hypot(s.x + s.s * s.hd - g.x, s.z + s.c * s.hd - g.z) < 1.6); if (s) pair(S, g, s.hw * 2, 'stairs');
  }

  const add = (geo, m, name, shadow) => { const o = new THREE.Mesh(geo, m); o.name = name; o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; root.add(o); return o; };
  const blank = () => { const S = new Soup(); for (let i = 0; i < 3; i++) S.vert(0, -99, 0, 0, 1, 0, 0, 0, _c); S.i.push(0, 1, 2); return S.geometry(); }; // boşken de çizilebilir durur: gölgelendiricisi yüklemede derlensin
  const none = blank(), live = add(none, mat, 'bezler', true); live.visible = false; live.onBeforeShadow = () => {}; // telefonda yakın gölge haritası sonradan kurulan ağı bundan tanır (sun-casters.js)
  const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(K.p, 3)); kg.setAttribute('uv', new THREE.Float32BufferAttribute(K.u, 2)); kg.setAttribute('color', new THREE.Float32BufferAttribute(K.c, 4)); kg.setIndex(K.i); kg.computeVertexNormals();
  const GONE = `( 1. - smoothstep( ${RANGE - 25}., ${RANGE - 8}., length( mvPosition.xyz ) ) )`; // uzaktaki boya silinerek kaybolur
  const paintMat = markerMaterial({ map: paint.tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 }, 'boya', { map: true, clear: 'vColor.a * ' + GONE }, (s, lite) => {
    if (!lite) { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vGone;\nvoid main() {').replace('#include <project_vertex>', `#include <project_vertex>\n vGone = ${GONE};`); s.fragmentShader = 'varying float vGone;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vGone;'); }
  });
  const paintMesh = add(kg, paintMat, 'boyalar', false); paintMesh.renderOrder = 1; paintMesh.frustumCulled = false; const paintNear = new NearIndex(paintMesh, K.items, K.i, RANGE);
  /** goal: bayrağı dikili hedef; way, stood: süren yarışın kapıları ve her birinin dikildiği an; held: bez yarışın ya da teslimatın, öneriye bayrak dikilmez. */
  const goal = { x: 0, z: 0, set: false, running: false }; let way = null, stood = [], held = false, reach = 0;
  function show(S) {
    if (live.geometry !== none) live.geometry.dispose(); reach = 0; live.visible = false; if (!S?.i.length) { live.geometry = none; return; }
    const g = live.geometry = S.geometry(); g.computeBoundingSphere(); g.boundingSphere.radius += 1; reach = (g.boundingSphere.radius + RANGE * 2) ** 2; live.visible = true;
  }

  // ---- Altın simitler ----
  const pos = simit.map(s => { const g = ground.height(s.x, s.z, s.y + 0.5); return { x: s.x, y: s.y - g < 0.7 ? g + 0.95 : s.y, z: s.z }; }), gone = new Uint8Array(simit.length);
  const simitMat = markerMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, emissive: '#c77b12', emissiveIntensity: 0.35 }, 'simit', { gloss: '.68', metal: '.35', pars: 'uniform vec3 emissive;', glow: 'emissive' });
  const simitMesh = (far, name) => { const m = new THREE.InstancedMesh(simitGeometry(far), simitMat, Math.max(1, simit.length)); m.name = name; m.frustumCulled = false; m.castShadow = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; }, sm = simitMesh(false, 'simitler'), smFar = simitMesh(true, 'simitler-uzak');
  // ---- Konfeti / susam saçılması ----
  const N = 70, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), markerMaterial({ side: THREE.DoubleSide, roughness: 0.8 }, 'konfeti', { leaf: true }), N), B = new Float32Array(N * 7), rb = rng(99); let bit = 1; bits.name = 'konfeti'; bits.frustumCulled = false; bits.visible = false; root.add(bits); let life = 9;
  for (let i = 0; i < N; i++) bits.setColorAt(i, _c.set('#fff'));
  const sight = createFrustum(0.3), look = { x: 0, y: 0, z: 0 }, spin = [{ start: 0, count: 0 }, { start: 0, count: 0 }], PALETTES = { simit: ['#ffd35a', '#fff3c4', '#d99a3c'], party: [INK.sun, INK.tile, INK.sea, INK.lime, INK.blue] };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  /** Simit matrisi: hafif yatık, kendi çevresinde döner. */
  const roll = (m, n, x, y, z, yaw, k) => { const o = m.instanceMatrix.array, j = n * 16, c = Math.cos(yaw) * k, s = Math.sin(yaw) * k, u = 0.9928, v = 0.1197; o[j] = c; o[j + 1] = v * s; o[j + 2] = -u * s; o[j + 4] = 0; o[j + 5] = u * k; o[j + 6] = v * k; o[j + 8] = s; o[j + 9] = -v * c; o[j + 10] = u * c; o[j + 12] = x; o[j + 13] = y; o[j + 14] = z; o[j + 15] = 1; };
  const spun = (m, n, range) => { m.count = n; m.visible = n > 0; if (!n) return; range.count = n * 16; const a = m.instanceMatrix; a.updateRanges.length = 0; a.updateRanges.push(range); a.needsUpdate = true; };

  return {
    root, simit: pos, /** Kamera verilirse bakış dışında kalanlar çizilmez. */ eye: null,
    /**
     * Süren yarışın takları: i. kapı vurgulu, arkasında iki kapı daha. 0: başlangıç takı. Az önce geçilen kapı da durur, sürücünün başının üstünde yok olmaz.
     * points null ise hepsi kalkar.
     */
    gates(points, i = 0) {
      if (points !== way) { way = points; stood = []; } held = !!points && i < points.length; goal.set = false; if (!held) return show(null); const S = new Soup(), n = points.length, id = races.find(r => r.points === points)?.id;
      for (let k = Math.max(0, i - 1); k < Math.min(n, i + 3); k++) { const start = !k && id, end = k === n - 1; S.born = stood[k] ??= U.t.value; arch(S, points[k], start ? 'r:' + id : end ? 'finish' : k === i ? 'next' : 'gate', start || end ? { top: 6.2, h: 0.95, poleColor: CLOTH.tile } : k === i ? { top: 5.9, h: 0.95, poleColor: CLOTH.sun } : { top: 5.5, h: 0.7 }); }
      show(S);
    },
    /** Teslimat hedefi: iki yanında kırmızı beyaz bayrak. */
    target(p) {
      held = !!p; goal.set = false; if (!p) return show(null); const S = new Soup(); S.born = U.t.value;
      for (let k = 0, n = 0; k < 8 && n < 2; k++) { const a = (p.yaw || 0) + k * TAU / 8 * 3, x = p.x + Math.sin(a) * 1.7, z = p.z + Math.cos(a) * 1.7; if (clear(x, z, p.y, 1)) { feather(S, x, _o.y, z, a, 'target'); n++; } } show(S);
    },
    /** Yapılmış transferin boyası soluklaşır. */
    transferDone(i, done) { const r = painted[i], c = kg.attributes.color; if (!r) return; for (let k = r[0]; k < r[1]; k++) c.setW(k, done ? DONE : FRESH); c.needsUpdate = true; },
    simitGone(i, v = true) { gone[i] = +v; },
    burst(x, y, z, kind = 'party') {
      life = 0; bits.visible = true; bit = kind === 'party' ? 1.3 : 0.45; const pal = PALETTES[kind], v = kind === 'party' ? 4.5 : 2.6;
      for (let i = 0; i < N; i++) { const a = rb() * TAU, u = rb.range(0.2, 1), j = i * 7; B[j] = x; B[j + 1] = y; B[j + 2] = z; B[j + 3] = Math.cos(a) * u * v * 0.7; B[j + 4] = rb.range(0.3, 1.1) * v; B[j + 5] = Math.sin(a) * u * v * 0.7; B[j + 6] = rb() * 9; bits.setColorAt(i, _c.set(pal[i % pal.length])); }
      bits.instanceColor.needsUpdate = true;
    },
    /** aim: etkin görevin ya da sıradaki önerinin yeri ({x, y, z}); bayrak yalnız oraya dikilir. running: görev sürüyor. */
    update(dt, time, p, aim = null, running = false) {
      U.t.value = time; if (p) U.p.value.copy(p.pos); const P = U.p.value, eye = this.eye; let n = 0, nf = 0, turned = false;
      if (!held && (aim ? !goal.set || running !== goal.running || !same(goal, aim) : goal.set)) { goal.set = !!aim; goal.running = running; const S = new Soup(); S.born = time; if (aim) { goal.x = aim.x; goal.z = aim.z; plant(S, aim, running); } show(S); }
      if (reach) { const b = live.geometry.boundingSphere.center; live.visible = (b.x - P.x) ** 2 + (b.z - P.z) ** 2 < reach; }
      if (eye) { sight.update(eye); const e = eye.matrixWorld.elements; turned = e[8] * look.x + e[9] * look.y + e[10] * look.z < 0.99; if (turned) { look.x = e[8]; look.y = e[9]; look.z = e[10]; } } // 8 derece
      paintNear.update(P.x, P.z, eye && sight, turned);
      for (let i = 0; i < pos.length; i++) {
        if (gone[i]) continue; const s = pos[i], dx = s.x - P.x, dz = s.z - P.z, d2 = dx * dx + dz * dz; if (d2 > 130 * 130 || (eye && !sight.sees(s.x, s.y, s.z, 1))) continue;
        const k = 1.35 * smooth(130, 100, Math.sqrt(d2)), y = s.y + Math.sin(time * 2.2 + i) * 0.07; if (d2 < 15 * 15) roll(sm, n++, s.x, y, s.z, time * 1.8 + i, k); else roll(smFar, nf++, s.x, y, s.z, time * 1.8 + i, k);
      }
      spun(sm, n, spin[0]); spun(smFar, nf, spin[1]);
      if (life < 1.8) {
        life += dt; const drag = Math.exp(-1.6 * dt), k = bit * sat((1.8 - life) / 0.5);
        for (let i = 0; i < N; i++) { const j = i * 7; B[j + 3] *= drag; B[j + 5] *= drag; B[j + 4] = B[j + 4] * drag - 7 * dt; B[j] += B[j + 3] * dt; B[j + 1] += B[j + 4] * dt; B[j + 2] += B[j + 5] * dt; const w = B[j + 6] + life * 9; _e.set(w, w * 0.7, w * 0.4); bits.setMatrixAt(i, _m.compose(_p.set(B[j], B[j + 1], B[j + 2]), _q.setFromEuler(_e), _s.setScalar(k))); }
        bits.instanceMatrix.needsUpdate = true; if (life >= 1.8) bits.visible = false;
      }
    },
  };
}
