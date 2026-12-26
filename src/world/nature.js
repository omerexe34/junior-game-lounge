import * as THREE from 'three';
import { BOUNDS, baseHeight } from './layout.js';
import { clamp, fbm2, lerp, noise2, rng, smooth } from '../core/math.js';
import { leanProp } from './lite-prop.js';
import { SHARED, phonePath, worldMaterial } from './materials.js';
import { baking, keep as store } from './pismis.js';
import { mountainField, nearTrail } from './mountain-field.js';
import { isRoad } from './mountain-mesh.js';
import { fringe, isCut } from './mountain-skin.js';
import { rootTrees } from './mountain-rough.js';
import { PIT } from './mountain-park-plan.js';
import { MILL, FARM, terraced } from './mountain-olive-plan.js';
import { SUMMIT } from './mountain-lines.js';
import { FAR, atlasTexture, farUV, makePlants, paintAtlases } from './mountain-flora.js';
/**
 * Bitki örtüsü: kızılçam ormanı, zeytinlik, maki, funda, kuru ot ve kaya.
 * Yakında tür başına tek InstancedMesh: 16 m'lik karelerden, yakından uzağa ve yalnız bakılan yöne doğru doldurulur;
 * her karede en çok birkaç tür yenilenir. Uzakta 320 m'lik parça başına tek ağda toplanmış "afiş" dörtgenleri.
 * Geçiş gölgelendiricide mesafeye göre yapılır (lodMaterial); işlemci yalnızca yakındakileri seçer.
 */
/** SPARE: çizim menzilinin ötesinde hazır tutulan pay (m); CONE: bakış açısı payı (kosinüs, ~72 derece); BACK: arkadaki ağaçlar gölgeleri için bu kadar yakındaysa kalır. */
const SPARE = 5, CONE = 0.3, BACK = 34;
const CELL = 16, GX = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / CELL) + 1, GZ = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / CELL) + 1, HALF = CELL * Math.SQRT1_2;
/** Uzak afişlerin parça boyu (m). */
const FC = 320;
/** Bitki başına kayıt: x, y, z, ölçek, yön, yatıklık, renk (3). */
const STRIDE = 9;
/** Bir türün bütün bitkileri; dizi dolunca ikiye katlanır. */
export class Stand {
  constructor() { this.n = 0; this.a = new Float32Array(STRIDE * 256); }
  add(x, y, z, s, yaw, lean, r, g, b) {
    let o = this.n++ * STRIDE; if (o + STRIDE > this.a.length) { const a = new Float32Array(this.a.length * 2); a.set(this.a); this.a = a; }
    const a = this.a; a[o++] = x; a[o++] = y; a[o++] = z; a[o++] = s; a[o++] = yaw; a[o++] = lean; a[o++] = r; a[o++] = g; a[o] = b;
  }
}
/** Kaya kalıbı: birim küreye yakın, 80 düz yüz. */
const BALL = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
const slot = (v, v0, n) => Math.max(0, Math.min(n - 1, Math.floor((v - v0) / CELL)));
/** Kayıtları karelere göre sıralar, matris ve renge çevirir. first[k]..first[k + 1]: k karesinin bitkileri. */
export function pack({ n, a }) {
  const first = new Int32Array(GX * GZ + 1), cell = new Int32Array(n), mat = new Float32Array(n * 16), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = cell[i] = slot(a[i * STRIDE + 2], BOUNDS.z0, GZ) * GX + slot(a[i * STRIDE], BOUNDS.x0, GX); first[k + 1]++; }
  for (let k = 0; k < GX * GZ; k++) first[k + 1] += first[k];
  const next = first.slice();
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE, k = next[cell[i]]++, m = k * 16, s = a[o + 3], c = Math.cos(a[o + 4]) * s, d = Math.sin(a[o + 4]) * s, lc = Math.cos(a[o + 5]), ls = Math.sin(a[o + 5]);
    mat[m] = c; mat[m + 1] = ls * d; mat[m + 2] = -lc * d; mat[m + 5] = lc * s; mat[m + 6] = ls * s; mat[m + 8] = d; mat[m + 9] = -ls * c; mat[m + 10] = lc * c; // önce kendi ekseninde döner, sonra yatar
    mat[m + 12] = a[o]; mat[m + 13] = a[o + 1]; mat[m + 14] = a[o + 2]; mat[m + 15] = 1; col[k * 3] = a[o + 6]; col[k * 3 + 1] = a[o + 7]; col[k * 3 + 2] = a[o + 8];
  }
  return { n, first, mat, col };
}
/** Uzak ağaçlar: 320 m'lik parça başına tek ağda, ağaç başına bir dörtgen. */
function posters(stands, plants) {
  const NX = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / FC) + 1, at = (a, o) => Math.floor((a[o + 2] - BOUNDS.z0) / FC) * NX + Math.floor((a[o] - BOUNDS.x0) / FC), size = new Map(), parts = new Map(), out = [];
  for (const kind of FAR) { const S = stands[kind]; if (S) for (let i = 0; i < S.n; i++) { const k = at(S.a, i * STRIDE); size.set(k, (size.get(k) || 0) + 1); } }
  for (const [k, n] of size) parts.set(k, { n: 0, p: new Float32Array(n * 12), nor: new Float32Array(n * 12), u: new Float32Array(n * 8), c: new Float32Array(n * 12), a: new Float32Array(n * 12), o: new Float32Array(n * 4), i: n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6) });
  FAR.forEach((kind, fi) => {
    const S = stands[kind]; if (!S) return; const unit = plants[kind].size, uv = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => farUV(fi, u, v));
    for (let i = 0; i < S.n; i++) {
      const A = S.a, o = i * STRIDE, F = parts.get(at(A, o)), b = F.n++ * 4, s = A[o + 3], w = unit / 2 * s * (A[o + 4] > 3.14 ? -1 : 1), h = unit * s;
      for (let q = 0; q < 4; q++) {
        const j = b + q, side = q === 1 || q === 2 ? w : -w; F.p[j * 3] = A[o] + side; F.p[j * 3 + 1] = A[o + 1] + (q > 1 ? h : 0); F.p[j * 3 + 2] = A[o + 2]; F.nor[j * 3 + 1] = 0.92; F.nor[j * 3 + 2] = 0.39; F.u[j * 2] = uv[q][0]; F.u[j * 2 + 1] = uv[q][1];
        for (let e = 0; e < 3; e++) F.c[j * 3 + e] = A[o + 6 + e]; F.a[j * 3] = A[o]; F.a[j * 3 + 1] = A[o + 2]; F.a[j * 3 + 2] = A[o + 1]; F.o[j] = side;
      }
      const t = (F.n - 1) * 6, I = F.i; I[t] = b; I[t + 1] = b + 1; I[t + 2] = b + 2; I[t + 3] = b; I[t + 4] = b + 2; I[t + 5] = b + 3;
    }
  });
  for (const F of parts.values()) {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', F.p, 3], ['normal', F.nor, 3], ['uv', F.u, 2], ['color', F.c, 3], ['aC', F.a, 3], ['aOff', F.o, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, n));
    g.setIndex(new THREE.BufferAttribute(F.i, 1)); g.computeBoundingSphere(); g.boundingSphere.radius += 4; out.push(g);
  }
  return out;
}
/**
 * Mesafe geçişi. 'yakin' (ağaç): R'nin içinde görünür; 'uzak': dışında görünür ve kameraya döner; 'yer' (ot, küçük çalı): uzakta karşılığı yoktur, R'ye varırken toprağa çekilir.
 * 'cali' ağaç gibi geçer. Çalı ve ot kameranın dibine gelince de toprağa çekilir: takip eden kamera çalıya girse bile sürücü yaprağın arkasında kalmaz.
 * Kuşağın ortasında yakın ağaç da afişi de tamdır, biri açılıp öbürü ondan sonra kapanır: ne delik ne nokta deseni görünür. Çok örnekli ekranda kapanan ağaç gerçekten
 * saydamlaşır (alphaToCoverage); öbüründe yaprakları kenarından yenerek seyrelir. Kameranın burnundaki dal da öyle kapanır.
 */
/** Yaprak dokusunun metre başına nokta sayısı: ağaç, çalı, ot, uzak afiş. */
const GRAIN = { yakin: 95, cali: 205, yer: 260, uzak: 24 };
export function lodMaterial(map, R, band, role, lite, sway) {
  const far = role === 'uzak', soft = SHARED.msaa, m = worldMaterial(new THREE.MeshStandardMaterial({ map, alphaTest: far ? 0.5 : 0.42, alphaToCoverage: soft, vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { var: 0.2, warm: 0.06, leaf: true, sway: far ? 0 : sway, lite });
  const base = m.onBeforeCompile, uR = { value: new THREE.Vector4(R, band, role === 'yer' || role === 'cali' ? 1 : 0, GRAIN[role]) }; m.userData.uR = uR; m.name = far ? 'afis' : 'bitki'; m.customProgramCacheKey = () => 'jf-bitki-' + (role === 'cali' ? 'yakin' : role); // uR: yarıçap, kuşak, kameranın dibinde çekilir mi, dokunun sıklığı (çalı ağacın programını kullanır, sayısı ayrıdır)
  m.onBeforeCompile = s => {
    base(s); s.uniforms.uR = uR;
    s.vertexShader = s.vertexShader.replace('void main() {', `uniform vec4 uR; ${phonePath() ? '' : 'varying '}float vFade;\n${far ? 'attribute vec3 aC;' : ''}\nvoid main() {`).replace('#include <project_vertex>', far ? `
      vec3 farN; // afiş yassıdır ama taç yuvarlaktır: güneşe bakan yanı aydınlık, öbür yanı gölgede kalır
      { vec3 c = vec3( aC.x, transformed.y, aC.y ); vec2 d = cameraPosition.xz - c.xz; float l = max( length( d ), .01 ); d /= l; vFade = min( 1., 2. * smoothstep( uR.x - uR.y, uR.x, l ) );
        float e = max( 0., cameraPosition.y - c.y ) / max( length( cameraPosition - c ), .01 ), k = smoothstep( .45, .95, e ) * .9; // kuşbakışında afiş arkaya yatar
        float h = transformed.y - aC.z; transformed.xz = c.xz + vec2( d.y, - d.x ) * uv2x - d * h * k; transformed.y = aC.z + h * ( 1. - k * .75 ); farN = normalize( vec3( d.x * .5, .62, d.y * .5 ) + vec3( d.y, 0., - d.x ) * sign( aOff ) * .75 ); if ( vFade <= 0. ) transformed = vec3( 0., -1e4, 0. ); }
      #include <project_vertex>`.replace('uv2x', 'aOff') : `
      { vec3 e = cameraPosition - ( modelMatrix * instanceMatrix * vec4( 0., 0., 0., 1. ) ).xyz; float k = 1. - smoothstep( uR.x - uR.y, uR.x, length( e.xz ) ); vFade = min( 1., k * 2. );
        transformed *= ${role === 'yer' ? 'k' : 'step( 1e-4, k )'} * mix( 1., smoothstep( 1.2, 3., length( vec3( e.x, max( 0., e.y - 2. ), e.z ) ) ), uR.z ); }
      #include <project_vertex>
      vFade *= smoothstep( .8, 1.5, - mvPosition.z ); // kameranın burnundaki dal`);
    if (far) s.vertexShader = s.vertexShader.replace('attribute vec3 aC;', 'attribute vec3 aC; attribute float aOff;');
    if (phonePath()) return leanProp(s, { map: true, alpha: far ? '.5' : '.42', grain: 'uR.w', fade: true, soft, leaf: true, lift: !far, far, normal: far ? 'farN' : '', vary: far ? '' : '.12' });
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vFade;\nvoid main() {').replace('#include <alphatest_fragment>', soft ? '#include <alphatest_fragment>\ndiffuseColor.a *= vFade;' : 'diffuseColor.a = min( diffuseColor.a, sampledDiffuseColor.a - .62 + vFade * 1.3 );\n#include <alphatest_fragment>');
  }; return m;
}

/** Bütün bitkileri ve kayaları diker: gövdeler ground'a, kayalar batch'e girer. keep: [{x,z,r}] yapıların çevresi (ağaçsız). Dönen: { counts: sayılar, stands: tür → Stand }. */
function plant({ batch, ground, quality, plans, keep }) {
  const dens = clamp(quality.foliage ?? 1, 0, 1), field = mountainField(), trails = field.trails;
  const avoid = plans.flatMap(p => p.avoid || []), blocked = (x, z) => { for (const f of avoid) if (f(x, z)) return true; for (const k of keep) if ((x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r) return true; return false; };
  const stands = {}, counts = { tree: 0, shrub: 0, grass: 0, rock: 0 }, o = {}, nr = {};
  const put = (kind, x, z, s, y, cr, cg, cb, yaw, lean = 0) => (stands[kind] ||= new Stand()).add(x, y, z, s, yaw, lean, cr, cg, cb);
  /** Hat kenarına gerçek uzaklık; atlayışlarda ve dik virajların çıkışında güvenlik payı düşülür. */
  const jumpRoom = (T, s) => { for (const j of T.jumps) if (s > j.sL - 5 && s < j.sE + 3) return 1.7; return 0; };
  const cornerRoom = (T, s) => { const k = Math.max(Math.abs(T.curv(s)), Math.abs(T.curv(s - 6)), Math.abs(T.curv(s - 12)), Math.abs(T.curv(s - 20)) * 0.8) * 22 * (1 + 4 * Math.max(0, Math.abs(T.slope(s, 6)) - 0.15)); return Math.min(4.6, k); };
  const edge = (x, z) => { let d = 40; for (const T of trails) { const q = T.index.nearest(x, z, nr); if (q) d = Math.min(d, q.d - T.half(q.s) - jumpRoom(T, q.s) - cornerRoom(T, q.s)); } return d; };
  const taken = new Map(), space = (x, z, r) => { const i = Math.floor(x / 5), j = Math.floor(z / 5); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const c = taken.get(a * 4096 + b); if (c) for (const q of c) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < (r + q[2]) ** 2) return false; } return true; };
  const TR = { cam0: [0.27, 1.5, 1.35], cam1: [0.3, 1.6, 1.35], cam2: [0.22, 1.5, 1.4], servi: [0.34, 1.1, 1.1], zeytin0: [0.36, 1.9, 1.9], zeytin1: [0.3, 1.7, 1.8], cinar: [0.52, 4, 2.2] };
  function tree(kind, x, z, s, r) {
    const [rad, room, clear] = TR[kind]; if (blocked(x, z) || !space(x, z, room * s) || edge(x, z) < clear) return false; const y = ground.terrainY(x, z), top = ground.height(x, z, y + 30, o); if (top > y + 0.3) return false; // taş duvar üstü, yapı
    const v = r.range(0.84, 1.14), w = r.range(-0.07, 0.07), key = Math.floor(x / 5) * 4096 + Math.floor(z / 5); put(kind, x, z, s, y - 0.05, v * (1 + w), v, v * (1 - w), r() * 6.283, r.range(0, 0.05));
    ground.addCylinder({ x, z, r: rad * s, y0: y - 1, y1: y + (kind[0] === 'z' ? 1.35 : kind === 'servi' ? 5 : 4.2) * s, mat: 'wood', noTop: true, tag: 'agac' }); (taken.get(key) || taken.set(key, []).get(key)).push([x, z, room * s]); counts.tree++; if (DH && kind[0] === 'c' && kind !== 'cinar') pad(x, y, z, s * rad); return true;
  }
  /** Blackroot'ta virajların savurduğu yandaki ağaçların gövdesine sarılı koruma minderi. */
  const DH = trails.find(T => T.id === 'sarikiz'); function pad(x, y, z, rad) {
    const q = DH.index.nearest(x, z, nr); if (!q || q.d - DH.half(q.s) > 4.4) return; const { s, u } = q, c = DH.path.corners.find(e => s > e.s0 - 2 && s < e.s1 + 11); if (!c || u * c.side > 0) return;
    DH.path.at(s, o); const w = rad * 2 + 0.2, yaw = Math.atan2(o.tx, o.tz); batch.box({ x, z, w, d: w, y0: y + 0.12, y1: y + 1.72, yaw, mat: 'paint', color: '#c4281e' }); batch.box({ x, z, w: w + 0.03, d: w + 0.03, y0: y + 0.86, y1: y + 1.0, yaw, mat: 'paint', color: '#f2ede0', top: false });
  }
  const inPark = (x, z) => x > PIT.x0 - 6 && x < 296 && z > PIT.z0 - 18 && z < 46;

  // ---- Çınar ve servi vurguları
  { const r = rng(9001); for (const [k, x, z, s] of [['cinar', FARM.x + 11, FARM.z + 7, 0.72], ['cinar', 160, -110, 0.8], ['cinar', 24, -172, 0.9], ['cinar', 23, -527, 0.55], ['cinar', 146, -36, 0.75], ['zeytin0', MILL.x + 13, MILL.z + 7, 1.2]]) tree(k, x, z, s, r);
    for (let i = 0; i < 9; i++) { tree('servi', FARM.x - 15 - (i % 2) * 0.6, FARM.z - 11 + i * 3.4, r.range(0.75, 1.05), r); tree('servi', -10 - i * 5.2, -147 + r.range(-0.8, 0.8), r.range(0.7, 1), r); tree('servi', MILL.x - 14, MILL.z - 14 + i * 3.6, r.range(0.6, 0.95), r); }
    for (let i = 0; i < 8; i++) tree('servi', 152 + i * 7, 45.5 + r.range(-1, 1), r.range(0.7, 1.05), r); }
  // ---- Kök halısını salan çamlar: yerleri mountain-rough.js'te, kökler oradan çıkar
  { const r = rng(31); for (const e of rootTrees(trails)) tree('cam1', e.x, e.z, e.size, r); }
  // ---- Uzun çam koridorları: hat gövdelerin arasından geçer, sonra açıklığa çıkıp denizi gösterir. Ağaç sınırının üstünde de sürer
  { const r = rng(43); for (const [id, open, from] of [['cam', 0.44, 66], ['sarikiz', 0.4, 34], ['kaz', 0.52, 34]]) { const T = trails.find(q => q.id === id); for (let s = from; s < T.length - 30; s += 3.1) for (const sg of [-1, 1]) {
    const g = noise2(s * 0.021 + 3, sg * 1.3 + T.length), a = r(), b = r(), q = r(); if (g < open || a > lerp(0.36, 0.6, dens)) continue; T.path.at(s, o); const u = sg * (T.half(s) + 1.75 + b * 6.5); tree(q < 0.55 ? 'cam1' : 'cam0', o.x + o.tz * u, o.z - o.tx * u, lerp(1.05, 1.5, r()), r);
  } } }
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
    if (q < bp && d > 1.2) { const yy = ground.terrainY(px, pz); if (ground.height(px, pz, yy + 9, o) < yy + 0.2) { const v = r.range(0.8, 1.2); put(s < 0.45 ? 'cali' : s < 0.75 ? 'cali2' : 'funda', px, pz, r.range(0.75, 1.35), yy - 0.06, v * 1.02, v, v * 0.95, r() * 6.28); counts.shrub++; } }
    else if (q > 0.975 - (hill ? 0.012 : 0) - high * 0.03 && !park && !terr && d > 1.9) rock(px, pz, lerp(0.35, 1.25, s * s), r);
  } }
  // ---- Kuru ot
  { const r = rng(515), st = lerp(3.2, 1.6, dens); for (const [ax, bx, az, bz] of areas) for (let z = az; z < bz; z += st) for (let x = ax; x < bx; x += st) {
    const px = x + r() * st, pz = z + r() * st, d = nearTrail(px, pz), g = noise2(px * 0.09, pz * 0.09), p = r(), s = r(); if (d < 0.75 || p > (d < 12 ? 0.85 : 0.4) * smooth(0.25, 0.6, g) + 0.08 || blocked(px, pz)) continue; const m = field.M[Math.round((pz - BOUNDS.z0) / 2) * 321 + Math.round((px - BOUNDS.x0) / 2)]; if (m === 3 || m === 4 || (m === 2 && p > 0.12)) continue;
    const yy = ground.terrainY(px, pz); if (ground.height(px, pz, yy + 9, o) > yy + 0.35) continue; const v = r.range(0.82, 1.15); put(s < 0.04 ? 'funda' : s < 0.6 ? 'ot' : 'ot2', px, pz, r.range(0.7, 1.35), yy - 0.04, v * 0.7, v * lerp(0.7, 0.82, g), v * 0.62, r() * 6.28); counts.grass++;
  } }
  // ---- Hatların kıyısı: hız, yakından geçenle duyulur. Şeridin hemen dışında ot, alçak çalı ve funda; eteğin üstünde durur (yüksekliği şeridin kendi ağından okur), çarpışması yoktur
  { const r = rng(616), SHORE = { cam: [0.62, 0.2], sarikiz: [0.5, 0.26], kaz: [0.5, 0.12] }; for (const T of trails) { if (isRoad(T) || T.id === 'pump' || T.id === 'duvar') continue; const [low, green] = SHORE[T.id] || [0.34, 0.03];
    for (let s = 3; s < T.length - 3; s += lerp(1.1, 0.55, dens)) for (const sg of [-1, 1]) {
      const p = r(), q = r(), f = r(), v = r.range(0.82, 1.15), yaw = r() * 6.28, z = r.range(0.7, 1.2); if (p > low + green) continue; const bush = p < green, part = T.partAt(s), j = T.jumpAt(s); if (part.deck || part.kind === 'none' || (j && s > j.sL - 2.5 && s < j.sK + 1)) continue;
      T.path.at(s, o); const u = sg * (T.half(s) + (bush ? 0.5 : 0.1) + f * f * 1.7), px = o.x + o.tz * u, pz = o.z - o.tx * u; if (trails.some(t => t !== T && t.index.nearest(px, pz, nr) && nr.d < t.half(nr.s) + 0.3)) continue; const yy = ground.height(px, pz, T.y(s) + 2.5, o); if (yy > ground.terrainY(px, pz) + 2.4 || yy > T.surf(s, sg * T.half(s)) + 1.4) continue;
      if (bush) { put(q < 0.7 ? 'cali2' : 'funda', px, pz, z * 0.62, yy - 0.05, v * 0.86, v * 1.04, v * 0.72, yaw); counts.shrub++; } else { put(q < 0.62 ? 'ot2' : 'ot', px, pz, z * 0.8, yy - 0.05, v * 0.62, v * lerp(0.72, 0.86, q), v * 0.5, yaw); counts.grass++; }
    } } }
  // ---- Toprağın ot sınırı: tutamlar kenarın üstüne sarkar, çizilen ağın köşeli kenarı okunmaz. Otun kesik kile dayandığı yerde şev boyunca bir sıra daha
  { const r = rng(727), st = lerp(0.85, 0.46, dens); for (const T of trails) { if (isRoad(T)) continue; const cutAt = s => { const p = T.partAt(s); return p.deck || p.kind === 'none' || isCut(T, p, s); };
    const blade = (s, sg, u, z) => { T.path.at(s, o); const px = o.x + o.tz * u * sg, pz = o.z - o.tx * u * sg; if (trails.some(t => t !== T && t.index.nearest(px, pz, nr) && nr.d < t.half(nr.s) + 0.2)) return; const yy = ground.height(px, pz, T.surf(s, sg * T.half(s)) + 0.5), v = r.range(0.85, 1.15), q = r(); put(q < 0.8 ? 'ot2' : 'ot', px, pz, z, yy - 0.06, v * lerp(0.6, 0.84, q), v * 0.76, v * 0.48, r() * 6.28); counts.grass++; };
    for (let s = 2; s < T.length - 2; s += st) { const cut = cutAt(s); for (const sg of [-1, 1]) if (!cut && r() < 0.86) { const w = T.half(s); blade(s + r.range(-0.15, 0.15), sg, w - fringe(T, s, sg, w) + r.range(-0.02, 0.2), r.range(0.42, 0.78)); for (let q = r() < 0.75 ? 2 : 1; q; q--) blade(s + r.range(-0.2, 0.2), sg, w + 0.25 + r() * 2.7, r.range(0.55, 1.15)); } if (cut !== cutAt(s + st)) for (const sg of [-1, 1]) for (let q = 2; q < 4; q++) blade(s + (cut ? st + 0.3 : -0.3), sg, T.half(s) + q * 0.5 + r.range(-0.1, 0.2), r.range(0.4, 0.7)); }
  } }

  /** Yuvarlatılmış köşeli kaya; ortak 'rock' parçasına girer. */
  function rock(x, z, s, r) {
    if (!space(x, z, s + 0.4) || edge(x, z) < s * 0.95 + 0.5) return; const y = ground.terrainY(x, z); if (ground.height(x, z, y + 20, o) > y + 0.2) return;
    const sd = r() * 99, hx = r.range(0.85, 1.25), hy = r.range(0.55, 0.85), hz = r.range(0.85, 1.2), P = new Float32Array(BALL.length), N = new Float32Array(BALL.length);
    for (let i = 0; i < P.length; i += 3) { const a = BALL[i], b = BALL[i + 1], c = BALL[i + 2], k = 0.78 + noise2(a * 1.9 + sd, b * 1.7 + c * 2.3 + sd) * 0.42; P[i] = a * k * hx; P[i + 1] = b * k * hy; P[i + 2] = c * k * hz; }
    for (let i = 0; i < P.length; i += 9) { // düz yüzler
      const ax = P[i + 6] - P[i + 3], ay = P[i + 7] - P[i + 4], az = P[i + 8] - P[i + 5], bx = P[i] - P[i + 3], by = P[i + 1] - P[i + 4], bz = P[i + 2] - P[i + 5];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); for (let q = i; q < i + 9; q += 3) { N[q] = nx * l; N[q + 1] = ny * l; N[q + 2] = nz * l; }
    }
    const g = new THREE.BufferGeometry(), v = r.range(0.85, 1.12), yaw = r() * 6.28, c = Math.cos(yaw) * s, d = Math.sin(yaw) * s; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    batch.geo(g, 'rock', new THREE.Matrix4().set(c, 0, d, x, 0, s, 0, y + s * 0.12, -d, 0, c, z, 0, 0, 0, 1), '#' + new THREE.Color().setRGB(v * 0.86, v * 0.83, v * 0.77, THREE.SRGBColorSpace).getHexString());
    ground.addCylinder({ x, z, r: s * 0.9, y0: y - 1, y1: y + s * (hy * 0.78 + 0.12), mat: 'rock', noTop: true, tag: 'kaya' }); counts.rock++; const key = Math.floor(x / 5) * 4096 + Math.floor(z / 5); (taken.get(key) || taken.set(key, []).get(key)).push([x, z, s + 0.4]);
  }

  return { counts, stands };
}

/** hot: pişmiş dünya (pismis.js); verilirse bitkiler oradan gelir, hiçbir şey dikilmez. keep: plant. */
export function createNature({ scene, batch, ground, quality = {}, plans = [], keep = [], hot = null }) {
  const { counts, stands } = hot?.bitki || plant({ batch, ground, quality, plans, keep }); if (baking) store('bitki', { counts, stands: Object.fromEntries(Object.entries(stands).map(([k, { n, a }]) => [k, { n, a: a.subarray(0, n * STRIDE) }])) }); if (typeof document === 'undefined') return { counts, stands, update() {}, setDetail() {} };
  const level = quality.level || 'high', R = { low: 40, mid: 56, high: 74 }[level] ?? 60, Rg = { low: 26, mid: 36, high: 48 }[level] ?? 36;
  // ---- Çizim
  const plants = makePlants(), paint = hot?.yaprak || store('yaprak', paintAtlases(plants)), leaf = atlasTexture(paint.near), farMap = atlasTexture(paint.far), lite = level === 'low';
  const near = lodMaterial(leaf, R, 9, 'yakin', lite, 0.05), bush = lodMaterial(leaf, R, 9, 'cali', lite, 0.05), low = lodMaterial(leaf, Rg, 10, 'yer', lite, 0.07), far = lodMaterial(farMap, R, 9, 'uzak', lite, 0);
  const root = new THREE.Group(), LOW = new Set(['cali2', 'funda', 'ot', 'ot2']), CAP = { ot: 1900, ot2: 1500, cali: 420, cali2: 420, funda: 420 }; root.name = 'bitki'; root.matrixAutoUpdate = false;
  for (const g of posters(stands, plants)) { const m = new THREE.Mesh(g, far); m.matrixAutoUpdate = false; m.name = 'afis'; root.add(m); }
  const white = new THREE.Color(1, 1, 1), kinds = Object.keys(plants).filter(k => stands[k]).map(kind => {
    const g = LOW.has(kind), S = pack(stands[kind]), m = new THREE.InstancedMesh(plants[kind].geo, g ? low : kind === 'cali' ? bush : near, Math.min(S.n, CAP[kind] || 260)); m.setColorAt(0, white); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.visible = false; m.castShadow = !g; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'bitki-' + kind; root.add(m);
    return { mesh: m, ground: g, x: 1e9, z: 1e9, fx: 0, fz: 0, thin: g && kind !== 'cali2', ranges: [{ start: 0, count: 0 }, { start: 0, count: 0 }], ...S };
  });
  scene.add(root); const full = { tree: R, ground: Rg }; let turn = 0, share = 1;
  /** Çevre kareler, yakından uzağa: öndekiler önce çizilir (arkadakilerin boyanması azalır), yer kalmazsa en uzaktakiler düşer. */
  const ring = []; { const n = Math.ceil((R + SPARE) / CELL) + 1; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) ring.push({ i, j, d: i * i + j * j }); ring.sort((a, b) => a.d - b.d); }
  const send = (a, range, n) => { range.start = 0; range.count = n; a.updateRanges.length = 0; a.updateRanges.push(range); a.needsUpdate = true; };
  /** Türün yakındaki bitkilerini kendi ağına yazar. (fx, fz): bakış yönü, 0 ise her yön. */
  function fill(K, px, pz, fx, fz) {
    const { mesh, first, mat, col } = K, out = mesh.instanceMatrix.array, oc = mesh.instanceColor.array, cap = out.length / 16, reach = (K.ground ? full.ground : full.tree) + SPARE, keep = K.ground ? 8 : BACK, aim = fx || fz ? 1 : 0; let n = 0;
    const ci = Math.floor((px - BOUNDS.x0) / CELL), cj = Math.floor((pz - BOUNDS.z0) / CELL), last = ((reach + HALF) / CELL + 1) ** 2, step = K.thin && share < 1 ? 1 / share : 1;
    for (let r = 0; r < ring.length && n < cap; r++) {
      const q = ring[r], i = ci + q.i, j = cj + q.j; if (q.d > last) break; if (i < 0 || j < 0 || i >= GX || j >= GZ) continue; const c = j * GX + i, e = first[c + 1]; if (first[c] === e) continue;
      const x = BOUNDS.x0 + (i + 0.5) * CELL - px, z = BOUNDS.z0 + (j + 0.5) * CELL - pz, d = Math.sqrt(x * x + z * z); if (d > reach + HALF || (aim && d > keep + HALF && x * fx + z * fz < CONE * (d - HALF) - HALF)) continue;
      for (let f = first[c]; f < e && n < cap; f += step) {
        const s = Math.floor(f) * 16, dx = mat[s + 12] - px, dz = mat[s + 14] - pz, d2 = dx * dx + dz * dz; if (d2 > reach * reach || (aim && d2 > keep * keep && dx * fx + dz * fz < CONE * Math.sqrt(d2))) continue;
        const o = n * 16, u = n * 3, v = s / 16 * 3; for (let w = 0; w < 16; w++) out[o + w] = mat[s + w]; oc[u] = col[v]; oc[u + 1] = col[v + 1]; oc[u + 2] = col[v + 2]; n++;
      }
    }
    K.x = px; K.z = pz; K.fx = fx; K.fz = fz; mesh.count = n; mesh.visible = n > 0; if (n) { send(mesh.instanceMatrix, K.ranges[0], n * 16); send(mesh.instanceColor, K.ranges[1], n * 3); }
  }
  /** Türler sırayla yenilenir: kare başına iki tür; kamera hızlı döner ya da sıçrarsa gecikenlerin hepsi. */
  function update(dt, view) {
    const cam = view?.camera; if (!cam) return; const { x, z } = cam.position, q = cam.quaternion, gx = -2 * (q.x * q.z + q.w * q.y), gz = 2 * (q.x * q.x + q.y * q.y) - 1, l = Math.sqrt(gx * gx + gz * gz);
    const fx = l > 0.3 ? gx / l : 0, fz = l > 0.3 ? gz / l : 0, n = kinds.length; let left = 2, last = -1; // tepeden bakışta yön yoktur: her yan doldurulur
    for (let k = 0; k < n; k++) {
      const K = kinds[(turn + k) % n], d2 = (x - K.x) ** 2 + (z - K.z) ** 2, same = fx || fz ? fx * K.fx + fz * K.fz : K.fx || K.fz ? -1 : 1, late = d2 > 9 || same < 0.978;
      if (late || (left > 0 && (d2 > 2.2 || same < 0.997))) { fill(K, x, z, fx, fz); left--; last = k; }
    }
    if (last >= 0) turn = (turn + last + 1) % n;
  }
  return {
    counts, update, root, materials: [near, bush, low, far],
    /** k: 2 tam, 0 en az. Ot seyrelir, ağaçlar afişe daha yakında döner; geçiş yine yumuşaktır. */
    setDetail(k) {
      const f = clamp(k / 2, 0, 1); share = lerp(0.45, 1, f); full.tree = R * lerp(0.7, 1, f); full.ground = Rg * lerp(0.75, 1, f); for (const m of [near, bush, far]) m.userData.uR.value.x = full.tree; low.userData.uR.value.x = full.ground; for (const K of kinds) K.x = 1e9;
    },
  };
}
