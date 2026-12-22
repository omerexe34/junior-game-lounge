import * as THREE from 'three';
import { rng, sat, smooth, TAU } from '../core/math.js';
import { clothAtlas, chalkAtlas, INK } from './markers-art.js';

/**
 * Dünya içi işaretler: boyalı bez taklar, yelken bayraklar, tebeşir zemin resimleri, altın simitler.
 * Direkler esnek cam elyafıdır: çarpışmaları yoktur, bisiklet değince gölgelendiricide yana yatarlar.
 * Çizim çağrısı: durağan bez 1, tebeşir 1, etkin kapılar 0-1, simit 0-2, konfeti 0-1 (+ gölge geçişi).
 * Uzaktaki işaret seyrek dokunmuş bezle çizilir, daha da uzaktaki hiç çizilmez: bkz. NearIndex.
 */
/** Tebeşir çizimleri bu uzaklıkta kaybolur (m). */
const DARK_ON = new Set(['stone', 'concrete', 'cobble', 'tile', 'sand', 'gravel', 'wood']); // açık renkli zemin: koyu boya kullan
const CHALK_LIGHT = ['#fffdf5', '#d9f5b0', '#bfe4ff', '#ffc9b4', '#fff6da', '#ffc4e2'], CHALK_DARK = ['#1747a6', '#2f7a28', '#1747a6', '#b82e1c', '#1a232b', '#b01f6c'];
const _c = new THREE.Color(), _o = { y: 0, mat: '', solid: null };

/** Köşe biriktirici: konum, normal, uv, renk ve salınım (yön xz, bükülme payı, faz). */
class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; this.f = []; this.items = []; }
  /** Buraya kadar eklenen köşeler tek işarettir. range: görünür kaldığı uzaklık (m). */
  mark(x, z, range) { const I = this.items, l = I[I.length - 1]; I.push({ x, z, range, a: l ? l.b : 0, b: this.i.length, fa: l ? l.fb : 0, fb: this.f.length }); }
  vert(x, y, z, nx, ny, nz, u, v, col, sx = 0, sz = 0, bend = 0, ph = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(col.r, col.g, col.b); this.s.push(sx, sz, bend, ph); return this.p.length / 3 - 1; }
  geometry(g = new THREE.BufferGeometry()) {
    const f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aSway', this.s, 4); g.setIndex(this.i); g.boundingSphere = null; if (this.p.length) g.computeBoundingSphere(); return g;
  }
}

function clothMaterial(tex, U) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = s => {
    s.uniforms.uT = U.t; s.uniforms.uP = U.p;
    s.vertexShader = 'attribute vec4 aSway; uniform float uT; uniform vec3 uP;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sw = sin(uT * 2.1 + aSway.w + transformed.y * .9) * .55 + sin(uT * 4.3 + aSway.w * 1.7 + (transformed.x + transformed.z) * 1.4) * .3 + .25;
      transformed.xz += aSway.xy * sw;
      vec2 pd = transformed.xz - uP.xz; float pl = length(pd);
      float pk = (1. - smoothstep(.15, 1.25, pl)) * aSway.z * step(abs(transformed.y - uP.y - 1.), 2.6);
      transformed.xz += pd / max(pl, .05) * pk; transformed.y -= pk * .35;`);
    // Bezin arkasından güneş vurunca hafif ışık sızar
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .24;');
  };
  return m;
}

/** Eğri boyunca altıgen direk. pts: [x,y,z,bükülme payı] */
function pole(S, W, pts, r, color) {
  _c.set(color); const u = (W[0] + W[2]) / 2, v = (W[1] + W[3]) / 2, o = S.p.length / 3;
  pts.forEach(([x, y, z, b], k) => { const q = r * (1 - 0.45 * k / (pts.length - 1)); for (let a = 0; a < 6; a++) { const t = a / 6 * TAU, c = Math.cos(t), s = Math.sin(t); S.vert(x + c * q, y, z + s * q, c, 0, s, u, v, _c, 0, 0, b); } });
  for (let k = 0; k < pts.length - 1; k++) for (let a = 0; a < 6; a++) { const i = o + k * 6 + a, j = o + k * 6 + (a + 1) % 6; S.i.push(i, i + 6, j, j, i + 6, j + 6); }
  for (const [k, l] of steps(pts.length - 1, 4)) for (let a = 0; a < 6; a += 2) { const i = o + k * 6 + a, j = o + k * 6 + (a + 2) % 6, d = (l - k) * 6; S.f.push(i, i + d, j, j, i + d, j + d); }
}
/** 0..n aralığını en çok m eşit adıma böler: [[a, b], ...] */
function steps(n, m) { m = Math.min(n, m); const out = []; for (let k = 0; k < m; k++) out.push([Math.round(k * n / m), Math.round((k + 1) * n / m)]); return out; }
/** İki yüzlü bez. at(s,t) -> [x,y,z,salınım], uv(s,t); N: ön yüz yönü (yatay birim). Arka yüzde yazı ters dönmez. */
function cloth(S, ns, nt, at, uv, N, ph, bend = 0, col = '#fff') {
  _c.set(col);
  for (const f of [1, -1]) {
    const o = S.p.length / 3; for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const s = i / ns, t = j / nt, [x, y, z, w] = at(s, t), [u, v] = uv(f > 0 ? s : 1 - s, t); S.vert(x + N[0] * 0.012 * f, y, z + N[1] * 0.012 * f, N[0] * f, 0, N[1] * f, u, v, _c, N[0] * w, N[1] * w, bend, ph); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const a = o + j * (ns + 1) + i, b = a + 1, c = a + ns + 1, d = c + 1; f > 0 ? S.i.push(a, b, d, a, d, c) : S.i.push(b, a, c, b, c, d); }
    for (const [j, l] of steps(nt, nt > 4 ? 4 : 1)) for (const [i, e] of steps(ns, nt > 4 ? 1 : 4)) { const a = o + j * (ns + 1) + i, b = o + j * (ns + 1) + e, c = o + l * (ns + 1) + i, d = o + l * (ns + 1) + e; f > 0 ? S.f.push(a, b, d, a, d, c) : S.f.push(b, a, c, b, c, d); }
  }
}

/**
 * Yakındaki işaretlerin dizin tamponu: oyuncu yer değiştirdikçe yeniden dizilir. Sıra: gölge atan yakınlar, ötekiler, uzak sürümler.
 * full / far: bütün işaretlerin ayrıntılı ve sade dizinleri; items: { x, z, range, a, b, fa, fb }.
 */
class NearIndex {
  constructor(mesh, items, full, far, lod, shade) {
    this.mesh = mesh; this.items = items; this.full = full; this.far = far; this.lod = lod; this.shade = shade; this.x = this.z = 1e9; const n = mesh.geometry.attributes.position.count;
    this.out = new (n > 65535 ? Uint32Array : Uint16Array)(Math.max(3, full.length)); this.attr = new THREE.BufferAttribute(this.out, 1).setUsage(THREE.DynamicDrawUsage); mesh.geometry.setIndex(this.attr);
    const g = mesh.geometry, near = this; near.cast = near.count = 0; mesh.onBeforeShadow = (r, o, cam, sc) => { g.drawRange.count = sc.userData.uzak ? 0 : near.cast; }; mesh.onAfterShadow = () => { g.drawRange.count = near.count; };
  }
  _put(src, a, b) { const o = this.out; for (let i = a; i < b; i++) o[this.n++] = src[i]; }
  update(x, z) {
    if ((x - this.x) ** 2 + (z - this.z) ** 2 < 36) return; this.x = x; this.z = z; this.n = 0; const I = this.items, d2 = i => (i.x - x) ** 2 + (i.z - z) ** 2, s2 = this.shade ** 2, l2 = this.lod ** 2;
    if (s2) for (const i of I) if (d2(i) < s2) this._put(this.full, i.a, i.b); this.cast = this.n;
    for (const i of I) { const d = d2(i); if (d >= s2 && d < l2) this._put(this.full, i.a, i.b); } if (this.far) for (const i of I) { const d = d2(i); if (d >= l2 && d < i.range * i.range) this._put(this.far, i.fa, i.fb); }
    this.count = this.n; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, this.n); this.attr.needsUpdate = true; this.mesh.geometry.setDrawRange(0, this.n); this.mesh.visible = this.n > 0;
  }
}

/** far: susamsız, seyrek halka. */
function simitGeometry(far = false) { // iki kollu burma halka + susam
  const p = [], c = [], idx = [], A = far ? 16 : 60, B = far ? 4 : 8, R = 0.3, dark = new THREE.Color('#b8741a'), light = new THREE.Color('#ffd35a'), seed = new THREE.Color('#fff0c0'), k = new THREE.Color();
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
    const a = i / A * TAU, b = j / B * TAU, tw = Math.cos(2 * b - 11 * a), r = 0.085 * (0.86 + 0.2 * tw), q = R + Math.cos(b) * r;
    p.push(Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * r); k.copy(dark).lerp(light, sat(0.55 + tw * 0.5)); c.push(k.r, k.g, k.b); const i2 = (i + 1) % A, j2 = (j + 1) % B; idx.push(i * B + j, i2 * B + j, i2 * B + j2, i * B + j, i2 * B + j2, i * B + j2);
  }
  const r = rng(12);
  for (let n = 0; n < (far ? 0 : 130); n++) { // susam: yüzeye yatık küçük baklavalar
    const a = r() * TAU, b = r() * TAU, q = 0.085 * (0.9 + 0.2 * Math.cos(2 * b - 11 * a)), cx = Math.cos(a) * (R + Math.cos(b) * q), cy = Math.sin(a) * (R + Math.cos(b) * q), cz = Math.sin(b) * q;
    const nx = Math.cos(a) * Math.cos(b), ny = Math.sin(a) * Math.cos(b), nz = Math.sin(b), s = r() * TAU, tx = -Math.sin(a) * Math.cos(s), ty = Math.cos(a) * Math.cos(s), bx = -Math.cos(a) * nz * Math.sin(s), by = -Math.sin(a) * nz * Math.sin(s), bz = Math.cos(b) * Math.sin(s);
    const ux = tx + bx, uy = ty + by, uz = bz, vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, o = p.length / 3;
    for (const [f, g, h] of [[0.012, 0, 0.001], [0, 0.0055, 0.004], [-0.012, 0, 0.001], [0, -0.0055, 0.004]]) { p.push(cx + ux * f + vx * g + nx * h, cy + uy * f + vy * g + ny * h, cz + uz * f + vz * g + nz * h); c.push(seed.r, seed.g, seed.b); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function createMarkers({ scene, ground, races = [], transfers = [], zones = [], deliveries = [], simit = [], simitci = null, quality = null }) {
  const CHALK_RANGE = quality?.level === 'low' ? 62 : 90; // tebeşir işaretlerinin görünme uzaklığı (m)
  const U = { t: { value: 0 }, p: { value: new THREE.Vector3(0, -999, 0) } }, root = new THREE.Group(); root.name = 'isaretler'; scene.add(root);
  const art = clothAtlas([{ key: 'next', style: 'next' }, { key: 'gate', style: 'gate' }, { key: 'finish', style: 'finish', text: 'Bitiş' }, { key: 'simit', style: 'simit', text: 'Taze simit' },
    ...races.map(r => ({ key: 'r:' + r.id, style: 'race', text: r.name })), ...zones.map(z => ({ key: 'z:' + z.id, style: 'zone', text: z.name }))]);
  const chalk = chalkAtlas(), white = art.cells.white, mat = clothMaterial(art.tex, U);

  const height = (x, z, y, up = 1.2) => ground.height(x, z, y + up, _o);
  /** Ayak basabilir mi: benzer kotta ve katı cismin dışında. */
  const clear = (x, z, y, tol) => Math.abs(height(x, z, y) - y) <= tol && !ground.inside(x, _o.y + 0.4, z) && !ground.inside(x, _o.y + 1.6, z);

  /** İki direk arası boyalı bez. x,y,z yol ortası, w yol genişliği. */
  function arch(S, { x, y, z, yaw = 0, w = 4 }, key, { top = 4.05, h = 0.92, poleColor = INK.lime } = {}) {
    const lx = Math.cos(yaw), lz = -Math.sin(yaw), ph = x * 0.7 + z * 0.4, foot = side => { let d = w / 2 + 0.25; while (d > w * 0.3 && ground.inside(x + lx * side * d, y + 1.4, z + lz * side * d)) d -= 0.25; return d * side; };
    const a = foot(1), b = foot(-1), W = a - b, Y = y + top;
    for (const s of [a, b]) { const px = x + lx * s, pz = z + lz * s, y0 = Math.max(y - 9, height(px, pz, y)) - 0.15, H = Y + 0.18 - y0, P = []; for (let k = 0; k <= 5; k++) P.push([px, y0 + H * k / 5, pz, (k / 5) ** 1.6 * 0.9]); pole(S, white, P, 0.045, poleColor); }
    const C = art.cells[key]; h = Math.min(h, Math.max(0.5, W * 1.25 / art.aspect)); const tw = Math.min(W - 0.16, h * art.aspect), pad = (W - 0.16 - tw) / 2 / (W - 0.16), eu = (C[2] - C[0]) * 0.006, N = [Math.sin(yaw), Math.cos(yaw)];
    // ön yüz -z'den gelen sürücüye (yola) bakar: s ekranda soldan sağa
    cloth(S, 14, 3, (s, t) => { const q = a - 0.08 - (W - 0.16) * s, sag = 4 * s * (1 - s); return [x + lx * q, Y - 0.05 - sag * 0.05 * W ** 0.8 - (1 - t) * h * (1 - 0.05 * sag), z + lz * q, 0.16 * sag * (0.35 + 0.65 * (1 - t))]; },
      (s, t) => [s < pad ? C[0] + eu : s > 1 - pad ? C[2] - eu : C[0] + (C[2] - C[0]) * (pad < 0.499 ? (s - pad) / (1 - 2 * pad) : s), C[1] + (C[3] - C[1]) * t], [-N[0], -N[1]], ph); S.mark(x, z, 340);
  }
  /** Yelken bayrak: tepede bezin üstüne kıvrılan esnek direk, dikey bez, yerde küçük ağırlık. */
  function feather(S, x, y, z, yaw, key, h = 3.3) {
    const dx = Math.cos(yaw), dz = -Math.sin(yaw), N = [Math.sin(yaw), Math.cos(yaw)], C = art.cells[key], ph = x * 1.3 + z * 0.9, wide = 0.7, P = [];
    const hook = v => wide * Math.max(0, (v - 0.66) / 0.34) ** 2.6, up = v => h * (v - 0.09 * hook(v) / wide);
    for (let k = 0; k <= 11; k++) { const v = k < 5 ? k * 0.132 : 0.66 + (k - 5) * 0.34 / 6, q = hook(v); P.push([x + dx * q, y + up(v) - (k ? 0 : 0.05), z + dz * q, v ** 1.6]); } pole(S, white, P, 0.03, INK.night);
    pole(S, white, [[x, y - 0.05, z, 0], [x, y + 0.07, z, 0]], 0.15, INK.night);
    cloth(S, 4, 11, (s, t0) => { const t = 1 - (1 - t0) ** 1.7, v = 0.24 + 0.76 * t, q = hook(v), out = wide * (t < 0.1 ? 0.6 + 4 * t : 1), xx = q + 0.015 + Math.max(0, out - q) * s; return [x + dx * xx, y + up(v) - 0.1 * s * (1 - t), z + dz * xx, 0.2 * s * (1 - 0.6 * t)]; },
      (s, t0) => { const t = 1 - (1 - t0) ** 1.7, q = hook(0.24 + 0.76 * t) / wide; return [C[0] + (C[2] - C[0]) * (q + (1 - q) * s), C[1] + (C[3] - C[1]) * t]; }, N, ph, 0.55); S.mark(x, z, 230);
  }

  // ---- Tebeşir: zemine oturan küçük kareler; merdivende basamak üstlerine yatar ----
  const K = { p: [], u: [], c: [], i: [], items: [] };
  function decal({ x, y, z, yaw = 0 }, w, d, cell, grade = 0, res = 0.2) {
    const from = K.p.length / 3, sy = Math.sin(yaw), cy = Math.cos(yaw), nx = Math.max(2, Math.round(w / res)), nz = Math.max(2, Math.round(d / res)), h0 = height(x, z, y, 0.9);
    if (Math.abs(h0 - y) > 1.5) return [from, 0];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const L = (a, b) => { const lx = (0.5 - a / nx) * w, lz = (b / nz - 0.5) * d; return [x + lx * cy + lz * sy, z - lx * sy + lz * cy]; }, [mx, mz] = L(i + 0.5, j + 0.5), my = height(mx, mz, y, 1.1); if (my < y - 1.4) continue;
      const s = _o.solid, o = K.p.length / 3; let tread = null; _c.set((DARK_ON.has(_o.mat) ? CHALK_DARK : CHALK_LIGHT)[grade]);
      if (s && s.kind === 2) { const lz = (mx - s.x) * s.s + (mz - s.z) * s.c; tread = s.yLow + (Math.min(s.steps - 1, Math.floor((lz + s.hd) / s.run)) + 1) * s.rise; }
      for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) { const [px, pz] = L(a, b); let h = tread; if (h === null) { h = height(px, pz, my, 0.2); if (h < my - 0.25) h = my; } K.p.push(px, h + 0.018, pz); K.u.push(cell[0] + (cell[2] - cell[0]) * a / nx, cell[1] + (cell[3] - cell[1]) * b / nz); K.c.push(_c.r, _c.g, _c.b, 0.92); }
      K.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const l = K.items[K.items.length - 1]; K.items.push({ x, z, a: l ? l.b : 0, b: K.i.length }); return [from, K.p.length / 3 - from];
  }

  const S = new Soup(), doneRange = [];
  for (const r of races) { const g = r.points[0]; arch(S, g, 'r:' + r.id, { top: 4.3, h: 1.05, poleColor: INK.tile }); decal(g, Math.min(g.w || 4, 9), 1.1, chalk.cells.start, 0, 0.22); }
  /** Kutunun yanına, olmazsa biraz gerisine bayrak diker; hiçbir yer uygun değilse dikmez. ys: kutu ekseninde denenecek yerler. */
  const sideFlag = (b, key, ys) => {
    const s = Math.sin(b.yaw || 0), c = Math.cos(b.yaw || 0);
    for (const lz of ys) for (const e of [0.55, 1.2, 2]) for (const m of [-1, 1]) { const lx = m * ((b.w || 3) / 2 + e), x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c; if (clear(x, z, b.y, 1.1)) return feather(S, x, _o.y, z, (b.yaw || 0) + (m > 0 ? 0 : Math.PI), key); }
  };
  /** Kalkış oku: ucu dudağa değecek kadar geriye kayar, boşluğa taşmaz. */
  function takeoffArrow(a, g) {
    const s = Math.sin(a.yaw || 0), c = Math.cos(a.yaw || 0), l = 3.4, ok = q => Math.abs(height(a.x + s * q, a.z + c * q, a.y, 0.6) - a.y) < 0.9; let k = (a.d || 3) / 2;
    while (k > -4 && !(ok(k) && ok(k - 0.4))) k -= 0.2; const q = k - 0.25 - l / 2; return decal({ x: a.x + s * q, z: a.z + c * q, y: height(a.x + s * q, a.z + c * q, a.y, 0.6), yaw: a.yaw }, Math.min(1.9, (a.w || 3) * 0.75), l, chalk.cells.arrow, g);
  }
  for (const t of transfers) {
    const g = Math.min(5, Math.max(1, t.difficulty || 1)), a = t.from, b = t.to, r1 = takeoffArrow(a, g), q = Math.min(2.2, (b.w || 3) * 0.75, (b.d || 3) * 0.95), r2 = decal(b, q, q, chalk.cells.land, g); doneRange.push([r1[0], r1[1] + r2[1]]);
    sideFlag(a, 'grade' + g, [0, -1.5, -3, -4.5]); sideFlag(b, 'grade' + g, [0, 2, -2, 4]);
  }
  for (const z of zones) {
    decal(z, 2.6, 2.6, chalk.cells.star, 0); let placed = false;
    for (const tol of [0.4, 2.5]) for (let k = 0; k < 24 && !placed; k++) { // ad bezi: önce meydanın kendi düzleminde yer ara
      const a = k * 2.4, q = z.r * (0.86 - 0.02 * k), x = z.x + Math.sin(a) * q, w = z.z + Math.cos(a) * q, lx = Math.cos(a) * 2.3, lz = -Math.sin(a) * 2.3;
      if (clear(x, w, z.y, tol) && clear(x + lx, w + lz, z.y, tol) && clear(x - lx, w - lz, z.y, tol)) { arch(S, { x, y: height(x, w, z.y, 2.6), z: w, yaw: a, w: 4.2 }, 'z:' + z.id, { top: 3.8, poleColor: INK.night }); placed = true; }
    }
    for (let k = 0; k < 7; k++) for (const f of [1, 0.85, 0.7]) { const a = k / 7 * TAU + 0.4, x = z.x + Math.sin(a) * z.r * f, w = z.z + Math.cos(a) * z.r * f; if (clear(x, w, z.y, 0.8)) { feather(S, x, _o.y, w, a, 'star', 2.9); break; } }
  }
  for (const d of deliveries) decal(d, 1.7, 1.7, chalk.cells.simit, 0);
  if (simitci) { if (!deliveries.some(d => Math.hypot(d.x - simitci.x, d.z - simitci.z) < 4)) decal(simitci, 2, 2, chalk.cells.simit, 0); sideFlag({ ...simitci, w: 2.4 }, 'simitflag', [0, 1, -1]); }

  const add = (geo, m, name, shadow) => { const o = new THREE.Mesh(geo, m); o.name = name; o.castShadow = shadow; o.receiveShadow = true; o.matrixAutoUpdate = false; o.frustumCulled = false; root.add(o); return o; };
  const still = add(S.geometry(), mat, 'taklar', true), stillNear = new NearIndex(still, S.items, S.i, S.f, 48, 42);
  const live = add(new THREE.BufferGeometry(), mat, 'kapilar', true); live.visible = false;
  const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(K.p, 3)); kg.setAttribute('uv', new THREE.Float32BufferAttribute(K.u, 2)); kg.setAttribute('color', new THREE.Float32BufferAttribute(K.c, 4)); kg.setIndex(K.i); kg.computeVertexNormals();
  const chalkMesh = add(kg, new THREE.MeshStandardMaterial({ map: chalk.tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 }), 'tebesir', false); chalkMesh.renderOrder = 1; const chalkNear = new NearIndex(chalkMesh, K.items, K.i, null, CHALK_RANGE, 0);
  chalkMesh.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.a *= 1. - smoothstep( ${CHALK_RANGE - 25}., ${CHALK_RANGE - 8}., length( vViewPosition ) );`); }; // uzaktaki tebeşir silinerek kaybolur

  // ---- Altın simitler ----
  const pos = simit.map(s => { const g = ground.height(s.x, s.z, s.y + 0.5); return { x: s.x, y: s.y - g < 0.7 ? g + 0.95 : s.y, z: s.z }; }), gone = new Uint8Array(simit.length);
  const simitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, emissive: '#c77b12', emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const simitMesh = (far, name) => { const m = new THREE.InstancedMesh(simitGeometry(far), simitMat, Math.max(1, simit.length)); m.name = name; m.frustumCulled = false; m.castShadow = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; }, sm = simitMesh(false, 'simitler'), smFar = simitMesh(true, 'simitler-uzak');
  // ---- Konfeti / susam saçılması ----
  const N = 70, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), N), B = new Float32Array(N * 7), rb = rng(99); let bit = 1; bits.name = 'konfeti'; bits.frustumCulled = false; bits.visible = false; root.add(bits); let life = 9;
  for (let i = 0; i < N; i++) bits.setColorAt(i, _c.set('#fff'));
  const PALETTES = { simit: ['#ffd35a', '#fff3c4', '#d99a3c'], party: [INK.sun, INK.tile, INK.sea, INK.lime, INK.blue] };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const show = S2 => { live.geometry.dispose(); live.geometry = S2 ? S2.geometry() : new THREE.BufferGeometry(); live.visible = !!S2; };

  return {
    root, simit: pos,
    /** Yarışın i. kapısından başlayarak görünen üç kapıyı kurar; ilki vurgulu. points null ise kaldırır. */
    gates(points, i = 0) { if (!points || i >= points.length) return show(null); const S2 = new Soup(); for (let k = Math.min(points.length, i + 3) - 1; k >= i; k--) arch(S2, points[k], k === points.length - 1 ? 'finish' : k === i ? 'next' : 'gate', { top: k === i ? 4.15 : 3.7, h: k === i ? 1.05 : 0.7, poleColor: k === i ? INK.sun : INK.lime }); show(S2); },
    /** Teslimat hedefi: iki yanında kırmızı beyaz bayrak. */
    target(p) { if (!p) return show(null); const S2 = new Soup(); for (let k = 0, n = 0; k < 8 && n < 3; k++) { const a = (p.yaw || 0) + k * TAU / 8 * 3, x = p.x + Math.sin(a) * 1.7, z = p.z + Math.cos(a) * 1.7; if (clear(x, z, p.y, 1)) { feather(S2, x, _o.y, z, a, 'target', 4); n++; } } show(S2.p.length ? S2 : null); },
    /** Yapılmış transferin tebeşiri soluklaşır. */
    transferDone(i, done) { const r = doneRange[i], c = kg.attributes.color; if (!r) return; for (let k = r[0]; k < r[0] + r[1]; k++) c.setW(k, done ? 0.4 : 0.92); c.needsUpdate = true; },
    simitGone(i, v = true) { gone[i] = +v; },
    burst(x, y, z, kind = 'party') {
      life = 0; bits.visible = true; bit = kind === 'party' ? 1.3 : 0.45; const pal = PALETTES[kind], v = kind === 'party' ? 4.5 : 2.6;
      for (let i = 0; i < N; i++) { const a = rb() * TAU, u = rb.range(0.2, 1), j = i * 7; B[j] = x; B[j + 1] = y; B[j + 2] = z; B[j + 3] = Math.cos(a) * u * v * 0.7; B[j + 4] = rb.range(0.3, 1.1) * v; B[j + 5] = Math.sin(a) * u * v * 0.7; B[j + 6] = rb() * 9; bits.setColorAt(i, _c.set(pal[i % pal.length])); }
      bits.instanceColor.needsUpdate = true;
    },
    update(dt, time, p) {
      U.t.value = time; if (p) U.p.value.copy(p.pos); const P = U.p.value; let n = 0, nf = 0; stillNear.update(P.x, P.z); chalkNear.update(P.x, P.z);
      for (let i = 0; i < pos.length; i++) {
        if (gone[i]) continue; const s = pos[i], dx = s.x - P.x, dz = s.z - P.z, d2 = dx * dx + dz * dz; if (d2 > 130 * 130) continue;
        _e.set(0.12, time * 1.8 + i, 0); const k = 1.35 * smooth(130, 100, Math.sqrt(d2)); _m.compose(_p.set(s.x, s.y + Math.sin(time * 2.2 + i) * 0.07, s.z), _q.setFromEuler(_e), _s.setScalar(k)); if (d2 < 22 * 22) sm.setMatrixAt(n++, _m); else smFar.setMatrixAt(nf++, _m);
      }
      sm.count = n; sm.visible = n > 0; if (n) sm.instanceMatrix.needsUpdate = true; smFar.count = nf; smFar.visible = nf > 0; if (nf) smFar.instanceMatrix.needsUpdate = true;
      if (life < 1.8) {
        life += dt; const drag = Math.exp(-1.6 * dt), k = bit * sat((1.8 - life) / 0.5);
        for (let i = 0; i < N; i++) { const j = i * 7; B[j + 3] *= drag; B[j + 5] *= drag; B[j + 4] = B[j + 4] * drag - 7 * dt; B[j] += B[j + 3] * dt; B[j + 1] += B[j + 4] * dt; B[j + 2] += B[j + 5] * dt; const w = B[j + 6] + life * 9; _e.set(w, w * 0.7, w * 0.4); bits.setMatrixAt(i, _m.compose(_p.set(B[j], B[j + 1], B[j + 2]), _q.setFromEuler(_e), _s.setScalar(k))); }
        bits.instanceMatrix.needsUpdate = true; if (life >= 1.8) bits.visible = false;
      }
    },
  };
}
