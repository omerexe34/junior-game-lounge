import * as THREE from 'three';
import { fbm2, ledge, smooth } from '../core/math.js';
import { BOUNDS, baseHeight } from './layout.js';
import { LodSet } from './lod.js';
import { GROUND_LAYERS, SHARED, dataTexture, worldMaterial } from './materials.js';
import { outsidePaint } from './ground-bake.js';
import { phoneTerrain, terrainMesh } from './lite-terrain.js';
import { keep } from './pismis.js';
import { tile } from './lod-tiles.js';
import { rtin } from './rtin.js';
/**
 * plans: town.plan() ve mountain.plan() çıktıları. Yükseklik haritasını kurar, ground'a verir, ağı çizer.
 * Çarpışma ağı 2 m hücrelidir ve yakın ağla birebir aynıdır; uzaktaki parçalar seyrek, hep biraz ALÇAK bir ağa geçer (yollardan taşmasın).
 * Seyreltme engebeye uyar (ikiye bölünen dik üçgenler): düzlük birkaç üçgene iner, tepe ve setler kalır.
 */
const CELL = 2, CHUNK = 64, FAR_LOD = { low: [16, 60, 125], mid: [100, 210, 340], high: [135, 260, 420] };
const inB = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
/** Fizik malzemesi → [katman, köşe tonu]. Tonlar doku rengini çarpar. */
const LAYER_OF = {
  grass: ['grass', '#ffffff'], dirt: ['dirt', '#ffffff'], trail: ['trail', '#ffffff'], sand: ['sand', '#ffffff'], rock: ['rock', '#ffffff'], gravel: ['gravel', '#ffffff'],
  cobble: ['cobble', '#ffffff'], asphalt: ['asphalt', '#ffffff'], concrete: ['asphalt', '#ffffff', 2.1], stone: ['cobble', '#fff4dc', 1.12], tile: ['cobble', '#ffe0c8', 1.1], wood: ['dirt', '#ffffff'], metal: ['asphalt', '#ffffff'],
};

export function buildTerrain({ scene, ground, mats, plans, quality = {}, hot = null }) {
  const nx = (BOUNDS.x1 - BOUNDS.x0) / CELL + 1, nz = (BOUNDS.z1 - BOUNDS.z0) / CELL + 1, data = hot?.yer.data || new Float32Array(nx * nz);
  const mods = plans.flatMap(p => p.mods || []), surf = plans.flatMap(p => p.surfaces || []);
  if (!hot) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = BOUNDS.x0 + i * CELL, z = BOUNDS.z0 + j * CELL; let y = NaN; for (const m of mods) if (m.own && inB(m.bounds, x, z)) y = m.own(x, z); if (Number.isNaN(y)) y = baseHeight(x, z); for (const m of mods) if (inB(m.bounds, x, z)) y = m.fn(x, z, y); data[j * nx + i] = y; } // own: doğal zemini zaten hesaba katmış hazır yükseklik
  const matAt = (x, z) => { for (let k = surf.length - 1; k >= 0; k--) if (inB(surf[k].bounds, x, z)) { const m = surf[k].fn(x, z); if (m) return m; } return z > 180.5 || (z > 171.5 && z > 176 + (fbm2(x * 0.09 + 7, z * 0.09, 3) - 0.5) * 9) ? 'sand' : 'grass'; };
  const hm = { x0: BOUNDS.x0, z0: BOUNDS.z0, cell: CELL, nx, nz, data }; ground.setHeightmap(hm, matAt);

  const nodes = () => { const L = new Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) L[j * nx + i] = matAt(BOUNDS.x0 + i * CELL, BOUNDS.z0 + j * CELL); return L; };
  const root = new THREE.Group(), lod = new LodSet(), G = mats.ground; root.name = 'arazi'; shareHeights(hm, G.phone ? G.macro : null); hm.lod = lod;
  if (G.phone) { // telefon yolu: zemin haritası ve karolu ağlar (lite-terrain.js)
    const all = Object.keys(LAYER_OF), kinds = all.map(k => { const [layer, hex, gain = 1] = LAYER_OF[k], c = new THREE.Color(hex); return { layer: GROUND_LAYERS.indexOf(layer), tint: [c.r * gain, c.g * gain, c.b * gain] }; });
    const g = phoneTerrain({ hm, ground: G, kinds, map: () => kindMap(nodes(), matAt, nx, nz, n => Math.max(0, all.indexOf(n))), root, scene, level: quality.level, hot });
    const far = terrainMesh(hot?.etek || keep('etek', outskirts(hm, null, null, g.ink)), g.material, scene); far.name = 'cevre-tepeler'; far.castShadow = far.receiveShadow = false; root.add(far); // dış tepeler: dilimler tek ağın karolarıdır (lod-tiles.js)
    scene.add(root); hm.ready = g.ready; hm.contact = g.contact; return hm; // ready: ağlar ayrı işçide örülür, dünya çizilmeden önce beklenir
  }
  const names = nodes(), material = terrainMaterial(mats, splatMaps(names, matAt, nx, nz), quality);
  const at = (a, b) => data[(b < 0 ? 0 : b >= nz ? nz - 1 : b) * nx + (a < 0 ? 0 : a >= nx ? nx - 1 : a)], tints = new Map(Object.entries(LAYER_OF).map(([k, v]) => { const c = new THREE.Color(v[1]).multiplyScalar(v[2] || 1); return [k, c]; }));

  /** Dört kademe tek köşe tamponunda: 0 çarpışmayla birebir ağ, ötekiler engebeye uyan seyrek ağlar. Ötekiler çevre 3x3'ün en alçağına oturur ve kenarlarında etek taşır. */
  const chunkGeometry = (ci, cj, w, h) => {
    const P = [], N = [], C = [], I = [], ranges = [], low = new Float32Array((w + 1) * (h + 1));
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { let y = 1e9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) y = Math.min(y, at(ci + i + p, cj + j + q)); low[j * (w + 1) + i] = y - 0.12; }
    const vert = (i, j, y) => {
      const gi = ci + i, gj = cj + j; P.push(BOUNDS.x0 + gi * CELL, y, BOUNDS.z0 + gj * CELL); const m = at(gi, gj), dx = ledge(at(gi - 1, gj), m, at(gi + 1, gj)), dz = ledge(at(gi, gj - 1), m, at(gi, gj + 1)), l = Math.hypot(dx, 2 * CELL, dz); N.push(dx / l * 127, 2 * CELL / l * 127, dz / l * 127, 0);
      const c = tints.get(names[Math.min(nz - 1, gj) * nx + Math.min(nx - 1, gi)]) || tints.get('grass'); C.push(c.r, c.g, c.b); return P.length / 3 - 1;
    };
    const close = f => { const a = I.length; f(); ranges.push([a, I.length - a]); }, lv = (i, j, drop = 0) => vert(i, j, low[j * (w + 1) + i] - drop);
    /** ids: [i, j, köşe] kenar boyunca; aşağı sarkan etek. */
    const skirt = (E, flip) => { let p = -1; for (const [i, j, top] of E) { const q = lv(i, j, 4); if (p >= 0) { const t = E[p][2], q0 = q - 1; flip ? I.push(t, top, q0, top, q, q0) : I.push(t, q0, top, top, q0, q); } p++; } };
    const square = w === h && !(w & w - 1), full = (i, j) => j * (w + 1) + i;
    close(() => { // 0: çarpışmayla birebir. Yalnız düzlemi, rengi ve ışığı hiç değişmeyen kareler birleşir (teraslar, meydanlar)
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) vert(i, j, at(ci + i, cj + j));
      if (!square) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = full(i, j), d = a + 1, b = a + w + 1, e = b + 1; I.push(a, b, d, b, e, d); } return; }
      const same = (a, b, m) => { for (let k = 0; k < 3; k++) if (Math.abs(C[a * 3 + k] + C[b * 3 + k] - 2 * C[m * 3 + k]) > 0.004 || Math.abs(N[a * 4 + k] + N[b * 4 + k] - 2 * N[m * 4 + k]) > 2) return false; return Math.abs(P[a * 3 + 1] + P[b * 3 + 1] - 2 * P[m * 3 + 1]) < 4e-4; };
      const Y = v => P[v * 3 + 1], bent = (i, j) => i >= 0 && j >= 0 && i < w && j < h && Math.abs(Y(full(i, j)) + Y(full(i + 1, j + 1)) - Y(full(i + 1, j)) - Y(full(i, j + 1))) > 4e-4, half = new Set();
      rtin(w, (ax, ay, bx, by, mx, my) => (!same(full(ax, ay), full(bx, by), full(mx, my)) || (Math.abs(ax - bx) + Math.abs(ay - by) === 2 && (ax === bx || ay === by) && (bent(mx - 1, my - 1) || bent(mx, my - 1) || bent(mx - 1, my) || bent(mx, my))) ? 2 : 0), (ax, ay, bx, by, cx, cy) => {
        const i = Math.min(ax, bx, cx), j = Math.min(ay, by, cy); if (Math.abs(ax - bx) === 1 && Math.abs(ay - by) === 1 && !((i + j) & 1) && bent(i, j)) { // bükük karenin köşegeni çarpışma ağıyla aynı yönde olmalı
          const a = full(i, j); if (half.has(a)) I.push(a, a + w + 1, a + 1, a + w + 1, a + w + 2, a + 1); half.add(a); return; }
        I.push(full(ax, ay), full(bx, by), full(cx, cy));
      });
    });
    const y = (i, j) => low[full(i, j)], coarse = (up, down) => close(() => { // ötekiler: engebeye uyan ağ. Yüzey, asıl zeminin üstüne en çok up, altına down kadar kayabilir; hat ve yol şeritleri gömülmez
      const used = new Map(), put = (i, j) => { const k = full(i, j); let v = used.get(k); if (v === undefined) used.set(k, v = lv(i, j)); return v; };
      rtin(w, (ax, ay, bx, by, mx, my) => { const d = (y(ax, ay) + y(bx, by)) / 2 - y(mx, my); return d > 0 ? d / up : -d / down; }, (ax, ay, bx, by, cx, cy) => I.push(put(ax, ay), put(bx, by), put(cx, cy)));
      const edge = f => [...used].map(([k, v]) => [k % (w + 1), Math.floor(k / (w + 1)), v]).filter(f).sort((a, b) => a[0] - b[0] || a[1] - b[1]); skirt(edge(e => e[1] === 0), true); skirt(edge(e => e[1] === h), false); skirt(edge(e => e[0] === 0), false); skirt(edge(e => e[0] === w), true);
    });
    if (square) { coarse(0.06, 0.3); coarse(0.12, 0.8); coarse(0.3, 2.2); } else close(() => {
      const o = P.length / 3, W = w / 2, H = h / 2, id = (i, j) => o + j * (W + 1) + i; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) lv(i * 2, j * 2);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) I.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j));
      const row = j => Array.from({ length: W + 1 }, (_, i) => [i * 2, j * 2, id(i, j)]), col = i => Array.from({ length: H + 1 }, (_, j) => [i * 2, j * 2, id(i, j)]); skirt(row(0), true); skirt(row(H), false); skirt(col(0), false); skirt(col(W), true);
    });
    const g = new THREE.BufferGeometry(), V = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(N, Math.round), 4, true)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(new (V > 65535 ? Uint32Array : Uint16Array)(I), 1)); return [g, ranges];
  };
  const steps = [0, ...(FAR_LOD[quality.level] || FAR_LOD.high)];
  for (let cj = 0; cj < nz - 1; cj += CHUNK) for (let ci = 0; ci < nx - 1; ci += CHUNK) {
    const w = Math.min(CHUNK, nx - 1 - ci), h = Math.min(CHUNK, nz - 1 - cj), [g, ranges] = chunkGeometry(ci, cj, w, h), m = new THREE.Mesh(g, material); m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; m.name = 'arazi'; root.add(m);
    lod.add(m, ranges, { steps: steps.slice(0, ranges.length), shadow: quality.level === 'high' ? 0 : -1, farShadow: 2 }); // orta kalitede yakın gölgeyi yalnız yapılar atar
  }
  root.add(outskirts(hm, material, lod)); scene.add(root); return hm;
}

/**
 * Deniz gölgelendiricisi derinliği buradan okur (kıyı rengi ve köpük). macro verilirse (telefon) ikinci kanal, su altındaki açık ve koyu öbeklerle
 * oynanmış derinliktir: deniz rengini tek okuma belirler.
 */
function shareHeights(hm, macro) {
  const n = hm.nx * hm.nz, half = THREE.DataUtils.toHalfFloat, h = new Uint16Array(macro ? n * 2 : n); if (!macro) for (let i = 0; i < n; i++) h[i] = half(hm.data[i]);
  else for (let i = 0; i < n; i++) {
    const x = hm.x0 + (i % hm.nx) * CELL, z = hm.z0 + Math.floor(i / hm.nx) * CELL, S = macro.size, u = Math.floor(x * 0.0061 * S) & (S - 1), v = Math.floor(z * 0.0061 * S) & (S - 1), d = -hm.data[i]; h[i * 2] = half(hm.data[i]); h[i * 2 + 1] = half(d + (macro.data[(v * S + u) * 4] / 255 - 0.5) * Math.min(d, 5) * 0.9);
  }
  const t = new THREE.DataTexture(h, hm.nx, hm.nz, macro ? THREE.RGFormat : THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  SHARED.uHeight.value?.dispose(); SHARED.uHeight.value = t; SHARED.uHeightBox.value.set(hm.x0 - CELL / 2, hm.z0 - CELL / 2, 1 / (hm.nx * CELL), 1 / (hm.nz * CELL));
}

/** 1 m çözünürlüklü malzeme haritası; id: malzeme adı → numara. Yalnız malzemenin değiştiği hücreler ayrıntılı örneklenir. */
function kindMap(names, matAt, nx, nz, id) {
  const W = (nx - 1) * 2, H = (nz - 1) * 2, idx = new Uint8Array(W * H), at = Uint8Array.from(names, id);
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i, n = names[k], o = j * 2 * W + i * 2; if (n === names[k + 1] && n === names[k + nx] && n === names[k + nx + 1]) { idx[o] = idx[o + 1] = idx[o + W] = idx[o + W + 1] = at[k]; continue; }
    for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) idx[o + q * W + p] = id(matAt(BOUNDS.x0 + i * CELL + p + 0.5, BOUNDS.z0 + j * CELL + q + 0.5));
  }
  return { W, H, idx };
}

/** Masaüstü: iki RGBA ağırlık haritası (8 katman). */
function splatMaps(names, matAt, nx, nz) {
  const { W, H, idx } = kindMap(names, matAt, nx, nz, n => Math.max(0, GROUND_LAYERS.indexOf((LAYER_OF[n] || LAYER_OF.grass)[0]))), a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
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
      void main() {`).replace(/\{ \/\/ tekrar desenini[\s\S]*?\/\/ jf-ton-son\s*\}/, `
      {
        vec2 q = vJfW.xz, uv = ( q - uTerr.xy ) * uTerr.zw; jfDx = dFdx( q ); jfDy = dFdy( q ); jfWN = normalize( vJfN );
        vec4 a = texture2D( uWA, uv ), b = texture2D( uWB, uv ), big = texture2D( uMacro, q * .0043 ), mid = texture2D( uMacro, q * .021 ), fine = texture2D( uMacro, q * .11 );
        // doğal geçişler: dik yerde kaya, çimde açılmış toprak, kıyıda kum
        float grass = a.r, m = mid.r * .55 + big.g * .25 + fine.g * .2, steep = 1. - jfWN.y, rk = smoothstep( .13, .27, steep + ( m - .5 ) * .22 ), soft = grass + a.g * .75;
        b.r += soft * rk; a.r *= 1. - rk; a.g *= 1. - .75 * rk;
        float beach = smoothstep( 2.6, 1.3, vJfW.y + ( m - .5 ) * 1.6 ); a.a += a.r * beach; a.r *= 1. - beach;
        float bare = smoothstep( .6, .74, mid.b * .6 + fine.r * .4 ) * .85; a.g += a.r * bare; a.r *= 1. - bare;
        float cl = smoothstep( .34, .5, steep ); a *= 1. - cl; b.gba *= 1. - cl; b.r = mix( b.r, 1., cl ); // sarp yüzde döşeme ve toprak uzayıp çizgi çizgi olur: hepsi kaya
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
        float dry = smoothstep( .2, .7, big.r * .55 + mid.g * .45 + jfWN.z * .28 ); vec3 tint = mix( vec3( .78, .93, .95 ), vec3( 1.26, 1.2, 1.5 ), dry );
        col *= mix( vec3( 1. ), tint, a.r ) * mix( vec3( 1. ), vec3( 1.02, .87, .62 ), b.r ); col *= 1. + ( ( mid.r - .5 ) * .34 + ( fine.g - .5 ) * .22 ) * ( 1. - .25 * ( b.b + b.a ) );
        // ıslak kum ve su altı
        float swash = .32 + .16 * sin( uTime * .55 + ( big.r + mid.r ) * 9. ), wet = smoothstep( swash + .28, swash - .12, vJfW.y ) * ( 1. - b.b * .5 ); col *= mix( vec3( 1. ), vec3( .6, .58, .56 ), wet );
        jfRough = mix( jfNr.w, .24, wet * .85 );
        if ( vJfW.y < 0. ) { vec4 w1 = texture2D( uMacro, q * .16 + uTime * vec2( .012, .007 ) ), w2 = texture2D( uMacro, q * .13 - uTime * vec2( .009, .011 ) ); float ca = 1. - abs( w1.g - w2.a ) * 3.2; col *= 1. + smoothstep( .55, 1., ca ) * .9 * smoothstep( 0., -.4, vJfW.y ) * smoothstep( -5., -1., vJfW.y ); }
        diffuseColor.rgb *= col;
      }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n')
      .replace(/\/\/ jf-normal[\s\S]*?#ifdef JF_GLASS/, `{ float k = 1.15 * smoothstep( 90., 12., length( vViewPosition ) ) + .25; normal = normalize( ( viewMatrix * vec4( normalize( jfWN + vec3( jfNr.x, 0., jfNr.y ) * k * jfWN.y ), 0. ) ).xyz ); }
      #ifdef JF_GLASS`);
    s.vertexShader = s.vertexShader.replace('varying vec3 vJfW;', 'varying vec3 vJfW; varying vec3 vJfN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvJfN = normal;');
  };
  return mat;
}

/**
 * Oynanan alanın dışındaki tepeler: sınır köşelerinden dışa doğru halkalar. İlk halka sınırla birebir, sonrası seyrekleşir ve yükselir.
 * Oyuncu buraya giremez; amaç dünyanın kenarını gizlemek. ink verilirse (telefon) ağ kurulmaz, dizileri döner (lite-terrain.js terrainMesh).
 */
function outskirts(hm, material, lod, ink = null) {
  const { x0, x1, z0, z1 } = BOUNDS, ring = [], D = [-1, 0, 7, 18, 36, 66, 110, 170, 250, 350, 480], P = [], C = [], I = [], Y = (x, z) => hm.data[Math.round((z - z0) / CELL) * hm.nx + Math.round((x - x0) / CELL)];
  const fan = (x, z, a0, a1) => { for (let k = 1; k < 8; k++) { const a = a0 + (a1 - a0) * k / 8; ring.push([x, z, Math.cos(a), Math.sin(a)]); } };
  for (let z = z1; z >= z0; z -= CELL) ring.push([x0, z, -1, 0]); fan(x0, z0, Math.PI, Math.PI * 1.5);
  for (let x = x0; x <= x1; x += CELL) ring.push([x, z0, 0, -1]); fan(x1, z0, -Math.PI / 2, 0);
  for (let z = z0; z <= z1; z += CELL) ring.push([x1, z, 1, 0]);
  const M = ring.length, hill = (x, z) => { const inland = smooth(150, 20, z), r = fbm2(x * 0.006 + 40, z * 0.006 + 9, 4), s = fbm2(x * 0.02, z * 0.02, 3); return baseHeight(Math.max(-430, Math.min(430, x)), Math.max(-620, z)) * 0.8 + inland * ((r - 0.32) * 120 + (s - 0.5) * 22) + 10 * inland; };
  for (const d of D) for (const [x, z, dx, dz] of ring) { const e = Math.max(d, 0), px = x + dx * e, pz = z + dz * e, t = smooth(0, 200, d) * smooth(190, 110, pz); P.push(px, d < 0 ? Y(x, z) - 6 : d ? Math.max(Y(x, z) * (1 - t) + hill(px, pz) * t, -60 + 74 * smooth(130, 20, pz) * smooth(0, 60, d)) : Y(x, z), pz); // iç vadiler deniz kotuna inip ortaya köpüklü gölcük çıkarmasın
     // ilk halka: uzak ağla arada boşluk kalmasın diye etek
    C.push(1, 1, 1); }
  // Dışa doğru köşe adımı 1 → 8: iç sıra ince ağla dikişsiz, dış sıralar ucuz
  const L = M - 1, weave = (rows, step, i0, i1) => {
    const I = []; for (let r = 0; r < rows.length - 1; r++) {
      const k = rows[r] * M, n = rows[r + 1] * M, s0 = step[r], s1 = step[r + 1];
      for (let i = i0; i < i1; i += s1) {
        const e = Math.min(i1, i + s1), a = Math.min(e, i + s0); for (let m = k; m < n; m += M) if (m === k || i === i0) I.push(m + i, k + a, (i === i0 ? m + M : n) + i); // dilimin kıyısında atlanan sıraların köşelerine de uğranır
        for (let q = a; q < e; q += s0) I.push(k + q, k + Math.min(e, q + s0), n + i);
        for (let m = k; m < n; m += M) if (m === k || e === i1) I.push(m + e, (e === i1 ? m + M : n) + e, n + i);
      }
    } return I;
  };
  // Dört dilim; kesim yerleri en seyrek adımın (8) katı. Sınırına yaklaşılan dilim ayrıntılı, ötekiler seyrek dizinle çizilir; kıyı köşeleri ortak olduğundan iki kademe arasında yarık açılmaz.
  const N = 4, cut = Array.from({ length: N + 1 }, (_, s) => (s === N ? L : Math.round(L * s / N / 8) * 8)), parts = (rows, step) => Array.from({ length: N }, (_, s) => weave(rows, step, cut[s], cut[s + 1]));
  const near = parts(D.map((_, k) => k), [1, 1, 2, 4, 4, 4, 4, 8, 8, 8, 8]), rest = parts([0, 1, 3, 5, 7, 10], [4, 4, 8, 8, 8, 8]); for (const p of near) I.push(...p);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const A = g.attributes.normal, at = (i, j) => hm.data[Math.max(0, Math.min(hm.nz - 1, j)) * hm.nx + Math.max(0, Math.min(hm.nx - 1, i))]; // sınırdaki normal içerideki ağla aynı olsun: dikiş görünmesin
  ring.forEach(([x, z], k) => { const i = (x - x0) / CELL, j = (z - z0) / CELL, m = at(i, j), nx = ledge(at(i - 1, j), m, at(i + 1, j)), nz = ledge(at(i, j - 1), m, at(i, j + 1)), l = Math.hypot(nx, 2 * CELL, nz); for (const o of [k, k + M]) A.setXYZ(o, nx / l, 2 * CELL / l, nz / l); });
  const root = new THREE.Group(), pos = g.attributes.position.array;
  const boxOf = p => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of p) b.expandByPoint(v.fromArray(pos, i * 3)); return b; };
  if (ink) {
    const all = [], add = p => { const o = all.length; for (const i of p) all.push(i); return [o, p.length]; }, blocks = near.map(p => { const b = boxOf(p); return { b: [...b.min.toArray(), ...b.max.toArray()], at: [0, 45], run: [add(p)] }; }); blocks.forEach((q, s) => q.run.push(add(rest[s])));
    const n4 = new Int8Array(pos.length / 3 * 4); for (let i = 0; i < n4.length / 4; i++) for (let k = 0; k < 3; k++) n4[i * 4 + k] = Math.round(A.array[i * 3 + k] * 127); return { position: pos, normal: n4, ...outsidePaint(P, A.array, ink), index: new (pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(all), blocks, shade: null };
  }
  for (let s = 0; s < N; s++) {
    const p = near[s].concat(rest[s]), n = near[s].length;
    const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(p); const b = boxOf(p); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(q, material); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'cevre-tepeler'; root.add(mesh); lod.add(mesh, [[0, n], [n, p.length - n]], { steps: [0, 45] });
  }
  return root;
}
