import * as THREE from 'three';
import { fbm2, smooth } from '../core/math.js';
import { BOUNDS, baseHeight } from './layout.js';
import { GROUND_LAYERS, SHARED, dataTexture, worldMaterial } from './materials.js';
/**
 * plans: town.plan() ve mountain.plan() çıktıları. Yükseklik haritasını kurar, ground'a verir, ağı çizer.
 * Çarpışma ağı 2 m hücrelidir ve yakın ağla birebir aynıdır; uzaktaki parçalar 4 m'lik, hep biraz ALÇAK bir ağa geçer (yollardan taşmasın).
 */
const CELL = 2, CHUNK = 64, FAR_LOD = { low: 130, mid: 150, high: 190 };
const inB = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
/** Fizik malzemesi → [katman, köşe tonu]. Tonlar doku rengini çarpar. */
const LAYER_OF = {
  grass: ['grass', '#ffffff'], dirt: ['dirt', '#ffffff'], trail: ['trail', '#ffffff'], sand: ['sand', '#ffffff'], rock: ['rock', '#ffffff'], gravel: ['gravel', '#ffffff'],
  cobble: ['cobble', '#ffffff'], asphalt: ['asphalt', '#ffffff'], concrete: ['asphalt', '#ffffff', 2.1], stone: ['cobble', '#fff4dc', 1.12], tile: ['cobble', '#ffe0c8', 1.1], wood: ['dirt', '#ffffff'], metal: ['asphalt', '#ffffff'],
};

export function buildTerrain({ scene, ground, mats, plans, quality = {} }) {
  const nx = (BOUNDS.x1 - BOUNDS.x0) / CELL + 1, nz = (BOUNDS.z1 - BOUNDS.z0) / CELL + 1, data = new Float32Array(nx * nz);
  const mods = plans.flatMap(p => p.mods || []), surf = plans.flatMap(p => p.surfaces || []);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = BOUNDS.x0 + i * CELL, z = BOUNDS.z0 + j * CELL; let y = baseHeight(x, z); for (const m of mods) if (inB(m.bounds, x, z)) y = m.fn(x, z, y); data[j * nx + i] = y; }
  const matAt = (x, z) => { for (let k = surf.length - 1; k >= 0; k--) if (inB(surf[k].bounds, x, z)) { const m = surf[k].fn(x, z); if (m) return m; } return z > 178 ? 'sand' : 'grass'; };
  const hm = { x0: BOUNDS.x0, z0: BOUNDS.z0, cell: CELL, nx, nz, data }; ground.setHeightmap(hm, matAt);

  const names = new Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) names[j * nx + i] = matAt(BOUNDS.x0 + i * CELL, BOUNDS.z0 + j * CELL);
  shareHeights(hm); const material = terrainMaterial(mats, splatMaps(names, matAt, nx, nz), quality), root = new THREE.Group(); root.name = 'arazi';
  const at = (a, b) => data[(b < 0 ? 0 : b >= nz ? nz - 1 : b) * nx + (a < 0 ? 0 : a >= nx ? nx - 1 : a)], tints = new Map(Object.entries(LAYER_OF).map(([k, v]) => { const c = new THREE.Color(v[1]).multiplyScalar(v[2] || 1); return [k, c]; }));

  /** step 1: çarpışmayla birebir ağ. step 2: uzak ağ; yükseklik çevre 3x3'ün en alçağı, kenarlarda etek. */
  const chunkGeometry = (ci, cj, w, h, step) => {
    const P = [], N = [], C = [], I = [], W = w / step, H = h / step, low = step > 1;
    const vert = (i, j, drop) => {
      const gi = ci + i, gj = cj + j; let y = at(gi, gj); if (low) { for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) y = Math.min(y, at(gi + p, gj + q)); y -= 0.12 + drop; }
      P.push(BOUNDS.x0 + gi * CELL, y, BOUNDS.z0 + gj * CELL); const dx = at(gi - 1, gj) - at(gi + 1, gj), dz = at(gi, gj - 1) - at(gi, gj + 1), l = Math.hypot(dx, 2 * CELL, dz); N.push(dx / l, 2 * CELL / l, dz / l);
      const c = tints.get(names[Math.min(nz - 1, gj) * nx + Math.min(nx - 1, gi)]) || tints.get('grass'); C.push(c.r, c.g, c.b); return P.length / 3 - 1;
    };
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) vert(i * step, j * step, 0);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, d = a + 1, b = a + W + 1, e = b + 1; I.push(a, b, d, b, e, d); }
    if (low) {
      const skirt = (idx, flip) => { let p = -1; for (const [i, j, top] of idx) { const s = vert(i, j, 4); if (p >= 0) { const t0 = idx[p][2], s0 = s - 1; flip ? I.push(t0, top, s0, top, s, s0) : I.push(t0, s0, top, top, s0, s); } p++; } };
      const row = j => Array.from({ length: W + 1 }, (_, i) => [i * step, j * step, j * (W + 1) + i]), col = i => Array.from({ length: H + 1 }, (_, j) => [i * step, j * step, j * (W + 1) + i]);
      skirt(row(0), true); skirt(row(H), false); skirt(col(0), false); skirt(col(W), true);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  };
  for (let cj = 0; cj < nz - 1; cj += CHUNK) for (let ci = 0; ci < nx - 1; ci += CHUNK) {
    const w = Math.min(CHUNK, nx - 1 - ci), h = Math.min(CHUNK, nz - 1 - cj), lod = new THREE.LOD(), cx = BOUNDS.x0 + (ci + w / 2) * CELL, cz = BOUNDS.z0 + (cj + h / 2) * CELL, cy = at(ci + (w >> 1), cj + (h >> 1));
    lod.position.set(cx, cy, cz);
    for (const [step, dist] of [[1, 0], [2, FAR_LOD[quality.level] || 190]]) { const g = chunkGeometry(ci, cj, w, h, step).translate(-cx, -cy, -cz), m = new THREE.Mesh(g, material); m.receiveShadow = true; m.castShadow = step > 1 || quality.level === 'high'; m.matrixAutoUpdate = false; lod.addLevel(m, dist, 0.04); }
    lod.matrixAutoUpdate = false; lod.updateMatrix(); lod.updateMatrixWorld(true); root.add(lod);
  }
  root.add(outskirts(hm, material)); scene.add(root); return hm;
}

/** Deniz gölgelendiricisi derinliği buradan okur (kıyı rengi ve köpük). */
function shareHeights(hm) {
  const h = new Uint16Array(hm.nx * hm.nz); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(hm.data[i]);
  const t = new THREE.DataTexture(h, hm.nx, hm.nz, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  SHARED.uHeight.value?.dispose(); SHARED.uHeight.value = t; SHARED.uHeightBox.value.set(hm.x0 - CELL / 2, hm.z0 - CELL / 2, 1 / (hm.nx * CELL), 1 / (hm.nz * CELL));
}

/** 1 m çözünürlüklü iki RGBA ağırlık haritası (8 katman). Yalnız malzemenin değiştiği hücreler ayrıntılı örneklenir. */
function splatMaps(names, matAt, nx, nz) {
  const W = (nx - 1) * 2, H = (nz - 1) * 2, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), idx = new Uint8Array(W * H), id = n => Math.max(0, GROUND_LAYERS.indexOf((LAYER_OF[n] || LAYER_OF.grass)[0]));
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const n = names[j * nx + i], same = n === names[j * nx + i + 1] && n === names[(j + 1) * nx + i] && n === names[(j + 1) * nx + i + 1];
    for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) idx[(j * 2 + q) * W + i * 2 + p] = id(same ? n : matAt(BOUNDS.x0 + i * CELL + p + 0.5, BOUNDS.z0 + j * CELL + q + 0.5));
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // hafif bulanıklık: basamak basamak kenar olmasın
    const o = (y * W + x) * 4; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const xx = Math.min(W - 1, Math.max(0, x + p)), yy = Math.min(H - 1, Math.max(0, y + q)), k = idx[yy * W + xx], w = p && q ? 14 : p || q ? 28 : 87; k < 4 ? a[o + k] += w : b[o + k - 4] += w; }
  }
  const tex = d => dataTexture(d, W, { height: H, clamp: true }); return [tex(a), tex(b)];
}

function terrainMaterial(mats, [wa, wb], quality) {
  const G = mats.ground, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }); mat.name = 'arazi';
  worldMaterial(mat, { var: 0, lite: G.lite }); const base = mat.onBeforeCompile, n = GROUND_LAYERS.length;
  mat.defines.JF_TERRAIN = ''; if (quality.level !== 'low') mat.defines.JF_DETAIL = '';
  mat.customProgramCacheKey = () => 'jf-arazi';
  mat.onBeforeCompile = s => {
    base(s); Object.assign(s.uniforms, { uLA: { value: G.albedo }, uLN: { value: G.normal }, uWA: { value: wa }, uWB: { value: wb }, uScale: { value: G.scale }, uTerr: { value: new THREE.Vector4(BOUNDS.x0, BOUNDS.z0, 1 / (BOUNDS.x1 - BOUNDS.x0), 1 / (BOUNDS.z1 - BOUNDS.z0)) } });
    s.fragmentShader = 'precision highp sampler2DArray;\n' + s.fragmentShader.replace('void main() {', `
      uniform sampler2DArray uLA, uLN; uniform sampler2D uWA, uWB; uniform float uScale[ ${n} ], uTime; uniform vec4 uTerr; uniform vec3 uSunDir;
      vec3 jfWN; vec4 jfC, jfNr; float jfSum; vec2 jfDx, jfDy;
      void layer( int i, float w, vec2 uv, float k ) {
        if ( w < .012 ) return; vec4 c = textureGrad( uLA, vec3( uv * k, float( i ) ), jfDx * k, jfDy * k ), n = textureGrad( uLN, vec3( uv * k, float( i ) ), jfDx * k, jfDy * k );
        float f = w * w * ( .12 + c.a ); jfC.rgb += c.rgb * f; jfNr += vec4( ( n.xy * 2. - 1. ) * f, c.a * f, n.a * f ); jfSum += f;
      }
      varying vec3 vJfN;
      void main() {`).replace(/\{ \/\/ tekrar desenini[\s\S]*?#endif\s*\}/, `
      {
        vec2 q = vJfW.xz, uv = ( q - uTerr.xy ) * uTerr.zw; jfDx = dFdx( q ); jfDy = dFdy( q ); jfWN = normalize( vJfN );
        vec4 a = texture2D( uWA, uv ), b = texture2D( uWB, uv ), big = texture2D( uMacro, q * .0043 ), mid = texture2D( uMacro, q * .021 ), fine = texture2D( uMacro, q * .11 );
        // doğal geçişler: dik yerde kaya, çimde açılmış toprak, kıyıda kum
        float grass = a.r, m = mid.r * .55 + big.g * .25 + fine.g * .2, steep = 1. - jfWN.y, rk = smoothstep( .13, .27, steep + ( m - .5 ) * .22 ), soft = grass + a.g * .75;
        b.r += soft * rk; a.r *= 1. - rk; a.g *= 1. - .75 * rk;
        float beach = smoothstep( 2.6, 1.3, vJfW.y + ( m - .5 ) * 1.6 ); a.a += a.r * beach; a.r *= 1. - beach;
        float bare = smoothstep( .6, .74, mid.b * .6 + fine.r * .4 ) * .85; a.g += a.r * bare; a.r *= 1. - bare;
        jfC = vec4( 0. ); jfNr = vec4( 0. ); jfSum = 0.;
        layer( 0, a.r, q, uScale[ 0 ] ); layer( 1, a.g, q, uScale[ 1 ] ); layer( 2, a.b, q, uScale[ 2 ] ); layer( 3, a.a, q, uScale[ 3 ] );
        layer( 5, b.g, q, uScale[ 5 ] ); layer( 6, b.b, q, uScale[ 6 ] ); layer( 7, b.a, q, uScale[ 7 ] );
        if ( b.r > .012 ) { // kaya dik yüzeyde uzamasın: baskın yan düzlemden kapla
          vec3 an = abs( jfWN ); bool side = max( an.x, an.z ) > .42; vec2 sq = an.x > an.z ? vJfW.zy : vJfW.xy; if ( side ) { jfDx = dFdx( sq ); jfDy = dFdy( sq ); } layer( 4, b.r, side ? sq : q, uScale[ 4 ] );
          jfDx = dFdx( q ); jfDy = dFdy( q );
        }
        float inv = 1. / max( jfSum, 1e-4 ); vec3 col = jfC.rgb * inv; jfNr *= inv; float dist = length( vViewPosition );
        #ifdef JF_DETAIL // uzakta ince doku mip'te kaybolur; iri ölçekli ikinci okuma yüzeyi canlı tutar
          if ( dist > 14. && a.r > .02 ) { float f = smoothstep( 14., 60., dist ) * a.r; vec3 g = textureGrad( uLA, vec3( q * .047, 0. ), jfDx * .047, jfDy * .047 ).rgb; col = mix( col, col * ( .35 + g / vec3( .27, .27, .075 ) * .65 ), f * .75 ); }
        #endif
        // kuru Ege otu: samandan zeytin yeşiline; çukur ve gölgeli kuzey yüzlerde daha yeşil
        float dry = smoothstep( .2, .7, big.r * .55 + mid.g * .45 + jfWN.z * .28 ); vec3 tint = mix( vec3( .8, .9, .74 ), vec3( 1.5, 1.2, 1.12 ), dry );
        col *= mix( vec3( 1. ), tint, a.r ); col *= 1. + ( ( mid.r - .5 ) * .34 + ( fine.g - .5 ) * .22 ) * ( 1. - .25 * ( b.b + b.a ) );
        // ıslak kum ve su altı
        float swash = .32 + .16 * sin( uTime * .55 + ( big.r + mid.r ) * 9. ), wet = smoothstep( swash + .28, swash - .12, vJfW.y ) * ( 1. - b.b * .5 ); col *= mix( vec3( 1. ), vec3( .6, .58, .56 ), wet );
        jfRough = mix( jfNr.w, .24, wet * .85 );
        if ( vJfW.y < 0. ) { vec4 w1 = texture2D( uMacro, q * .16 + uTime * vec2( .012, .007 ) ), w2 = texture2D( uMacro, q * .13 - uTime * vec2( .009, .011 ) ); float ca = 1. - abs( w1.g - w2.a ) * 3.2; col *= 1. + smoothstep( .55, 1., ca ) * .9 * smoothstep( 0., -.4, vJfW.y ) * smoothstep( -5., -1., vJfW.y ); }
        diffuseColor.rgb *= col;
      }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n')
      .replace(/#if defined\( JF_TRI \)[\s\S]*?#ifdef JF_GLASS/, `{ float k = 1.15 * smoothstep( 90., 12., length( vViewPosition ) ) + .25; normal = normalize( ( viewMatrix * vec4( normalize( jfWN + vec3( jfNr.x, 0., jfNr.y ) * k * jfWN.y ), 0. ) ).xyz ); }
      #ifdef JF_GLASS`);
    s.vertexShader = s.vertexShader.replace('varying vec3 vJfW;', 'varying vec3 vJfW; varying vec3 vJfN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvJfN = normal;');
  };
  return mat;
}

/**
 * Oynanan alanın dışındaki tepeler: sınır köşelerinden dışa doğru halkalar. İlk halka sınırla birebir, sonrası seyrekleşir ve yükselir.
 * Oyuncu buraya giremez; amaç dünyanın kenarını gizlemek.
 */
function outskirts(hm, material) {
  const { x0, x1, z0, z1 } = BOUNDS, ring = [], D = [-1, 0, 7, 18, 36, 66, 110, 170, 250, 350, 480], P = [], C = [], I = [], Y = (x, z) => hm.data[Math.round((z - z0) / CELL) * hm.nx + Math.round((x - x0) / CELL)];
  const fan = (x, z, a0, a1) => { for (let k = 1; k < 8; k++) { const a = a0 + (a1 - a0) * k / 8; ring.push([x, z, Math.cos(a), Math.sin(a)]); } };
  for (let z = z1; z >= z0; z -= CELL) ring.push([x0, z, -1, 0]); fan(x0, z0, Math.PI, Math.PI * 1.5);
  for (let x = x0; x <= x1; x += CELL) ring.push([x, z0, 0, -1]); fan(x1, z0, -Math.PI / 2, 0);
  for (let z = z0; z <= z1; z += CELL) ring.push([x1, z, 1, 0]);
  const M = ring.length, hill = (x, z) => { const inland = smooth(150, 20, z), r = fbm2(x * 0.006 + 40, z * 0.006 + 9, 4), s = fbm2(x * 0.02, z * 0.02, 3); return baseHeight(Math.max(-430, Math.min(430, x)), Math.max(-620, z)) * 0.8 + inland * ((r - 0.32) * 120 + (s - 0.5) * 22) + 10 * inland; };
  for (const d of D) for (const [x, z, dx, dz] of ring) { const e = Math.max(d, 0), px = x + dx * e, pz = z + dz * e, t = smooth(0, 200, d) * smooth(190, 110, pz); P.push(px, d < 0 ? Y(x, z) - 6 : d ? Y(x, z) * (1 - t) + hill(px, pz) * t : Y(x, z), pz); // ilk halka: uzak ağla arada boşluk kalmasın diye etek
    C.push(1, 1, 1); }
  // Dışa doğru köşe adımı 1 → 8: iç sıra ince ağla dikişsiz, dış sıralar ucuz
  const STEP = [1, 1, 2, 4, 4, 4, 4, 8, 8, 8, 8], L = M - 1;
  for (let k = 0; k < D.length - 1; k++) { const s0 = STEP[k], s1 = STEP[k + 1]; for (let i = 0; i < L; i += s1) { const e = Math.min(L, i + s1), o0 = (k + 1) * M + i, o1 = (k + 1) * M + e; for (let q = i; q < e; q += s0) I.push(k * M + q, k * M + Math.min(e, q + s0), o0); I.push(k * M + e, o1, o0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const A = g.attributes.normal, at = (i, j) => hm.data[Math.max(0, Math.min(hm.nz - 1, j)) * hm.nx + Math.max(0, Math.min(hm.nx - 1, i))]; // sınırdaki normal içerideki ağla aynı olsun: dikiş görünmesin
  ring.forEach(([x, z], k) => { const i = (x - x0) / CELL, j = (z - z0) / CELL, nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), l = Math.hypot(nx, 2 * CELL, nz); for (const o of [k, k + M]) A.setXYZ(o, nx / l, 2 * CELL / l, nz / l); });
  const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'cevre-tepeler'; return mesh;
}
