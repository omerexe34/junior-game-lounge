import * as THREE from 'three';
import { BOUNDS, baseHeight } from './layout.js';
import { clamp, fbm2, lerp, noise2, rng, smooth } from '../core/math.js';
import { worldMaterial } from './materials.js';
import { mountainField, nearTrail } from './mountain-field.js';
import { PIT } from './mountain-park-plan.js';
import { MILL, FARM, terraced } from './mountain-olive-plan.js';
import { SUMMIT } from './mountain-lines.js';
import { FAR, farUV, makePlants, paintFarAtlas, paintLeafAtlas } from './mountain-flora.js';
/**
 * Bitki örtüsü: kızılçam ormanı, zeytinlik, maki, funda, kuru ot ve kaya.
 * Yakında tür başına tek InstancedMesh (64 m'lik parçalardan mesafe ve bakış yönüne göre doldurulur),
 * uzakta 160 m'lik parça başına tek ağda toplanmış "afiş" dörtgenleri.
 * Geçiş gölgelendiricide mesafeye göre noktalı saydamlıkla yapılır; işlemci yalnızca yakındakileri seçer.
 */
const CH = 64;
/** Mesafe geçişi. near: R'nin içinde görünür; far: dışında görünür ve kameraya döner. */
function lodMaterial(map, R, band, far, lite, sway) {
  const m = worldMaterial(new THREE.MeshStandardMaterial({ map, alphaTest: far ? 0.5 : 0.42, vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { var: 0.2, warm: 0.06, leaf: true, sway: far ? 0 : sway, lite });
  const base = m.onBeforeCompile, uR = { value: new THREE.Vector2(R, band) }; m.userData.uR = uR; m.name = far ? 'afis' : 'bitki'; m.customProgramCacheKey = () => 'jf-bitki-' + (far ? 1 : 0);
  m.onBeforeCompile = s => {
    base(s); s.uniforms.uR = uR;
    s.vertexShader = s.vertexShader.replace('void main() {', `uniform vec2 uR; varying float vFade;\n${far ? 'attribute vec3 aC;' : ''}\nvoid main() {`).replace('#include <project_vertex>', far ? `
      { vec3 c = vec3( aC.x, transformed.y, aC.y ); vec2 d = cameraPosition.xz - c.xz; float l = max( length( d ), .01 ); d /= l; vFade = smoothstep( uR.x - uR.y, uR.x, l );
        float e = max( 0., cameraPosition.y - c.y ) / max( length( cameraPosition - c ), .01 ), k = smoothstep( .45, .95, e ) * .9; // kuşbakışında afiş arkaya yatar
        float h = transformed.y - aC.z; transformed.xz = c.xz + vec2( d.y, - d.x ) * uv2x - d * h * k; transformed.y = aC.z + h * ( 1. - k * .75 ); if ( vFade <= 0. ) transformed = vec3( 0., -1e4, 0. ); }
      #include <project_vertex>`.replace('uv2x', 'aOff') : `
      { vec3 c = ( modelMatrix * instanceMatrix * vec4( 0., 0., 0., 1. ) ).xyz; float l = distance( c.xz, cameraPosition.xz ); vFade = 1. - smoothstep( uR.x - uR.y, uR.x, l ); if ( vFade <= 0. ) transformed = vec3( 0. ); }
      #include <project_vertex>
      vFade *= smoothstep( .8, 2.6, - mvPosition.z ); // kameranın burnundaki yaprak saydamlaşır`);
    if (far) s.vertexShader = s.vertexShader.replace('attribute vec3 aC;', 'attribute vec3 aC; attribute float aOff;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vFade;\nvoid main() {').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); if ( ${far ? 'n > vFade' : '1. - n > vFade'} ) discard; }`);
  }; return m;
}

/** keep: [{x,z,r}] yapıların çevresi (ağaçsız). */
export function createNature({ scene, batch, ground, quality = {}, plans = [], keep = [] }) {
  const dens = clamp(quality.foliage ?? 1, 0, 1), level = quality.level || 'high', R = { low: 40, mid: 56, high: 74 }[level] ?? 60, Rg = { low: 26, mid: 36, high: 48 }[level] ?? 36, field = mountainField(), trails = field.trails;
  const avoid = plans.flatMap(p => p.avoid || []), blocked = (x, z) => { for (const f of avoid) if (f(x, z)) return true; for (const k of keep) if ((x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r) return true; return false; };
  const chunks = new Map(), counts = { tree: 0, shrub: 0, grass: 0, rock: 0 }, o = {}, nr = {};
  const put = (kind, x, z, s, y, tint, yaw, lean = 0) => { const k = Math.floor(x / CH) + '|' + Math.floor(z / CH); let c = chunks.get(k); if (!c) chunks.set(k, c = { cx: (Math.floor(x / CH) + 0.5) * CH, cz: (Math.floor(z / CH) + 0.5) * CH, kinds: {} }); (c.kinds[kind] ||= []).push(x, y, z, s, yaw, lean, tint[0], tint[1], tint[2]); };
  /** Hat kenarına gerçek uzaklık; atlayışlarda ve dik virajların çıkışında güvenlik payı düşülür. */
  const jumpRoom = (T, s) => { for (const j of T.jumps) if (s > j.sL - 5 && s < j.sE + 3) return 1.7; return 0; };
  const cornerRoom = (T, s) => { const k = Math.max(Math.abs(T.curv(s)), Math.abs(T.curv(s - 6)), Math.abs(T.curv(s - 12)), Math.abs(T.curv(s - 20)) * 0.8) * 22 * (1 + 4 * Math.max(0, Math.abs(T.slope(s, 6)) - 0.15)); return Math.min(4.6, k); };
  const edge = (x, z) => { let d = 40; for (const T of trails) { const q = T.index.nearest(x, z, nr); if (q) d = Math.min(d, q.d - T.half(q.s) - jumpRoom(T, q.s) - cornerRoom(T, q.s)); } return d; };
  const taken = new Map(), space = (x, z, r) => { const i = Math.floor(x / 5), j = Math.floor(z / 5); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const c = taken.get(a * 4096 + b); if (c) for (const q of c) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < (r + q[2]) ** 2) return false; } return true; };
  const TR = { cam0: [0.27, 1.5, 1.35], cam1: [0.3, 1.6, 1.35], cam2: [0.22, 1.5, 1.4], servi: [0.34, 1.1, 1.1], zeytin0: [0.36, 1.9, 1.9], zeytin1: [0.3, 1.7, 1.8], cinar: [0.52, 4, 2.2] };
  function tree(kind, x, z, s, r) {
    const [rad, room, clear] = TR[kind]; if (blocked(x, z) || !space(x, z, room * s) || edge(x, z) < clear) return false; const y = ground.terrainY(x, z), top = ground.height(x, z, y + 30, o); if (top > y + 0.3) return false; // taş duvar üstü, yapı
    const v = r.range(0.84, 1.14), w = r.range(-0.07, 0.07), key = Math.floor(x / 5) * 4096 + Math.floor(z / 5); put(kind, x, z, s, y - 0.05, [v * (1 + w), v, v * (1 - w)], r() * 6.283, r.range(0, 0.05));
    ground.addCylinder({ x, z, r: rad * s, y0: y - 1, y1: y + (kind[0] === 'z' ? 1.35 : kind === 'servi' ? 5 : 4.2) * s, mat: 'wood', noTop: true, tag: 'agac' }); (taken.get(key) || taken.set(key, []).get(key)).push([x, z, room * s]); counts.tree++; return true;
  }
  const inPark = (x, z) => x > PIT.x0 - 6 && x < 296 && z > PIT.z0 - 18 && z < 46;

  // ---- Çınar ve servi vurguları
  { const r = rng(9001); for (const [k, x, z, s] of [['cinar', FARM.x + 11, FARM.z + 7, 0.72], ['cinar', 160, -110, 0.8], ['cinar', 24, -172, 0.9], ['cinar', 23, -527, 0.55], ['cinar', 146, -36, 0.75], ['zeytin0', MILL.x + 13, MILL.z + 7, 1.2]]) tree(k, x, z, s, r);
    for (let i = 0; i < 9; i++) { tree('servi', FARM.x - 15 - (i % 2) * 0.6, FARM.z - 11 + i * 3.4, r.range(0.75, 1.05), r); tree('servi', -10 - i * 5.2, -147 + r.range(-0.8, 0.8), r.range(0.7, 1), r); tree('servi', MILL.x - 14, MILL.z - 14 + i * 3.6, r.range(0.6, 0.95), r); }
    for (let i = 0; i < 8; i++) tree('servi', 152 + i * 7, 45.5 + r.range(-1, 1), r.range(0.7, 1.05), r); }
  // ---- Zeytinlik: her terasın ortasına sıra
  { const r = rng(77); for (let x = -300; x < -165; x += 6.4) { const xx = x + r.range(-0.7, 0.7); let z0 = -73, y0 = ground.terrainY(xx, z0); for (let z = -72; z <= 121; z += 1) { const y = ground.terrainY(xx, z); if (Math.abs(y - y0) > 0.45 || z === 121) { if (z - z0 > 5 && r() < 0.5 + dens * 0.5) tree(r() < 0.5 ? 'zeytin0' : 'zeytin1', xx, (z + z0) / 2 + r.range(-0.4, 0.4), r.range(0.8, 1.15), r); z0 = z + 2; y0 = ground.terrainY(xx, z0); z += 1; } } } }
  // ---- Orman ve maki
  const areas = [[-318, 318, -556, -136], [138, 318, -136, 168], [-318, -152, -136, 172]];
  for (const [ax, bx, az, bz] of areas) { const r = rng(ax * 7 + bz); for (let z = az; z < bz; z += 4) for (let x = ax; x < bx; x += 4) {
    const px = x + r.range(0.2, 3.8), pz = z + r.range(0.2, 3.8), p = r(), q = r(), s = r(), d = nearTrail(px, pz), y = baseHeight(px, pz); if (d < 0.9 || blocked(px, pz)) continue;
    const park = inPark(px, pz), terr = terraced(px, pz), hill = pz < -150, patch = fbm2(px * 0.017 + 4, pz * 0.017, 3), high = smooth(142, 162, y), dSum = Math.hypot(px - SUMMIT.x, pz - SUMMIT.z);
    if (hill && dSum > SUMMIT.r + 4) { // orman: hat kıyısında sık koridor, içeride açıklıklı
      const c = (d < 9 ? 0.6 : d < 24 ? 0.34 : 0.1 + 0.36 * smooth(0.4, 0.6, patch)) * lerp(1, 0.32, high) * (pz > -185 ? 0.55 : 1) * lerp(0.45, 1, dens);
      if (p < c) { const low = pz > -205; const kind = low && q < 0.3 ? 'zeytin0' : low && q < 0.42 ? 'servi' : q < 0.46 ? 'cam0' : q < 0.8 ? 'cam1' : 'cam2'; if (tree(kind, px, pz, (kind[0] === 'c' ? lerp(0.72, 1.22, s) : lerp(0.85, 1.15, s)) * lerp(1, 0.72, high), r)) continue; }
    } else if (!terr && !park && !hill && p < 0.045 * lerp(0.5, 1, dens) + (patch > 0.6 ? 0.05 : 0)) { if (tree(q < 0.55 ? 'zeytin1' : q < 0.8 ? 'cam2' : 'servi', px, pz, lerp(0.75, 1.1, s), r)) continue; }
    // maki ve kaya
    const bp = (park ? 0.012 : terr ? 0.02 : d < 7 ? 0.2 : 0.09 + 0.12 * smooth(0.45, 0.6, patch)) * lerp(0.4, 1, dens);
    if (q < bp && d > 1.2) { const yy = ground.terrainY(px, pz); if (ground.height(px, pz, yy + 9, o) < yy + 0.2) { const v = r.range(0.8, 1.2); put(s < 0.45 ? 'cali' : s < 0.75 ? 'cali2' : 'funda', px, pz, r.range(0.75, 1.35), yy - 0.06, [v * 1.02, v, v * 0.95], r() * 6.28); counts.shrub++; } }
    else if (q > 0.975 - (hill ? 0.012 : 0) - high * 0.03 && !park && !terr && d > 1.9) rock(px, pz, lerp(0.35, 1.25, s * s), r);
  } }
  // ---- Kuru ot
  { const r = rng(515), st = lerp(3.2, 1.6, dens); for (const [ax, bx, az, bz] of areas) for (let z = az; z < bz; z += st) for (let x = ax; x < bx; x += st) {
    const px = x + r() * st, pz = z + r() * st, d = nearTrail(px, pz), g = noise2(px * 0.09, pz * 0.09), p = r(), s = r(); if (d < 0.75 || p > (d < 12 ? 0.85 : 0.4) * smooth(0.25, 0.6, g) + 0.08 || blocked(px, pz)) continue; const m = field.M[Math.round((pz - BOUNDS.z0) / 2) * 321 + Math.round((px - BOUNDS.x0) / 2)]; if (m === 3 || m === 4 || (m === 2 && p > 0.12)) continue;
    const yy = ground.terrainY(px, pz); if (ground.height(px, pz, yy + 9, o) > yy + 0.35) continue; const v = r.range(0.82, 1.15); put(s < 0.04 ? 'funda' : s < 0.6 ? 'ot' : 'ot2', px, pz, r.range(0.7, 1.35), yy - 0.04, [v * 0.7, v * lerp(0.7, 0.82, g), v * 0.62], r() * 6.28); counts.grass++;
  } }

  /** Yuvarlatılmış köşeli kaya; ortak 'rock' parçasına girer. */
  function rock(x, z, s, r) {
    if (!space(x, z, s + 0.4) || edge(x, z) < s * 0.95 + 0.5) return; const y = ground.terrainY(x, z), top = ground.height(x, z, y + 20, o); if (top > y + 0.2) return; const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, sd = r() * 99, hx = r.range(0.85, 1.25), hy = r.range(0.55, 0.85), hz = r.range(0.85, 1.2);
    for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getY(i), c = P.getZ(i), k = 0.78 + noise2(a * 1.9 + sd, b * 1.7 + c * 2.3 + sd) * 0.42; P.setXYZ(i, a * k * hx, b * k * hy, c * k * hz); } g.computeVertexNormals(); g.deleteAttribute('uv');
    const v = r.range(0.85, 1.12), hex = '#' + new THREE.Color().setRGB(v * 0.86, v * 0.83, v * 0.77, THREE.SRGBColorSpace).getHexString(); batch.geo(g, 'rock', new THREE.Matrix4().compose(new THREE.Vector3(x, y + s * 0.12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(s, s, s)), hex);
    ground.addCylinder({ x, z, r: s * 0.9, y0: y - 1, y1: y + s * (hy * 0.78 + 0.12), mat: 'rock', noTop: true, tag: 'kaya' }); counts.rock++; const key = Math.floor(x / 5) * 4096 + Math.floor(z / 5); (taken.get(key) || taken.set(key, []).get(key)).push([x, z, s + 0.4]);
  }

  if (typeof document === 'undefined') return { counts, update() {} };
  // ---- Çizim
  const plants = makePlants(), leaf = paintLeafAtlas(), farMap = paintFarAtlas(leaf.canvas, plants), lite = level === 'low', near = lodMaterial(leaf.tex, R, 9, false, lite, 0.05), low = lodMaterial(leaf.tex, Rg, 10, false, lite, 0.07), far = lodMaterial(farMap, R, 9, true, lite, 0);
  const root = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(); root.name = 'bitki'; root.matrixAutoUpdate = false;
  /** Tür başına tek InstancedMesh; içeriği oyuncu ilerledikçe yakındaki parçalardan yeniden doldurulur. */
  const GROUNDK = new Set(['cali2', 'funda', 'ot', 'ot2']), CAP = { ot: 1900, ot2: 1500, cali: 420, cali2: 420, funda: 420 }, meshes = {}, list = [...chunks.values()], FC = 160, farBuf = new Map();
  for (const kind in plants) {
    const g = GROUNDK.has(kind), m = new THREE.InstancedMesh(plants[kind].geo, g ? low : near, CAP[kind] || 260); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.visible = false; m.castShadow = !g; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'bitki-' + kind; root.add(m); meshes[kind] = m;
  }
  for (const c of list) for (const kind in c.kinds) {
    const A = c.kinds[kind], n = A.length / 9, pl = plants[kind], fi = FAR.indexOf(kind), mat = new Float32Array(n * 16), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [x, y, z, s, yaw, lean, cr, cg, cb] = A.slice(i * 9, i * 9 + 9); M.compose(V.set(x, y, z), Q.setFromEuler(E.set(lean, yaw, 0)), S.set(s, s, s)).toArray(mat, i * 16); col.set([cr, cg, cb], i * 3);
      if (fi < 0) continue; const k = Math.floor(x / FC) * 64 + Math.floor(z / FC); let F = farBuf.get(k); if (!F) farBuf.set(k, F = { p: [], n: [], u: [], c: [], a: [], o: [], i: [] });
      const w = pl.far.size / 2 * s * (yaw > 3.14 ? -1 : 1), h = pl.far.size * s, b = F.p.length / 3; for (const [q, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { F.p.push(x + q * w, y + t * h, z); F.n.push(0, 0.92, 0.39); F.u.push(...farUV(fi, q / 2 + 0.5, t)); F.c.push(cr, cg, cb); F.a.push(x, z, y); F.o.push(q * w); } F.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    c.kinds[kind] = { n, mat, col };
  }
  for (const F of farBuf.values()) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', F.p, 3], ['normal', F.n, 3], ['uv', F.u, 2], ['color', F.c, 3], ['aC', F.a, 3], ['aOff', F.o, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(F.i); g.computeBoundingSphere(); g.boundingSphere.radius += 4; const m = new THREE.Mesh(g, far); m.matrixAutoUpdate = false; m.name = 'afis'; root.add(m); }
  scene.add(root); let lx = 1e9, lz = 1e9, fx = 0, fz = 0; const dir = new THREE.Vector3(), names = Object.keys(plants);
  /** Kamera 3 m ilerleyince ya da ~9 derece dönünce yakın bitkiler yeniden seçilir (arkadakiler yalnız gölge menzilindeyse). */
  function update(dt, view) {
    const cam = view?.camera, p = cam?.position; if (!p) return; cam.getWorldDirection(dir); const l = Math.hypot(dir.x, dir.z), dx = l > 0.3 ? dir.x / l : 0, dz = l > 0.3 ? dir.z / l : 0; if ((p.x - lx) ** 2 + (p.z - lz) ** 2 < 9 && dx * fx + dz * fz > 0.987 && l > 0.3) return; lx = p.x; lz = p.z; fx = dx; fz = dz;
    for (let k = 0; k < names.length; k++) {
      const kind = names[k], g = GROUNDK.has(kind), mesh = meshes[kind], cap = mesh.instanceMatrix.count, RR = (g ? Rg : R) + 3, keepR = g ? 8 : 34, out = mesh.instanceMatrix.array, oc = mesh.instanceColor.array; let n = 0;
      for (let i = 0; i < list.length && n < cap; i++) { const c = list[i], K = c.kinds[kind]; if (!K || Math.abs(p.x - c.cx) > CH / 2 + RR || Math.abs(p.z - c.cz) > CH / 2 + RR) continue; const A = K.mat;
        for (let j = 0; j < K.n && n < cap; j++) { const x = A[j * 16 + 12] - p.x, z = A[j * 16 + 14] - p.z, d2 = x * x + z * z; if (d2 > RR * RR || (d2 > keepR * keepR && l > 0.3 && x * fx + z * fz < 0.42 * Math.sqrt(d2))) continue; for (let q = 0; q < 16; q++) out[n * 16 + q] = A[j * 16 + q]; for (let q = 0; q < 3; q++) oc[n * 3 + q] = K.col[j * 3 + q]; n++; } }
      mesh.count = n; mesh.visible = n > 0; if (!n) continue; for (const a of [mesh.instanceMatrix, mesh.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }
  return { counts, update, root, materials: [near, low, far] };
}
