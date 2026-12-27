/**
 * Kalabalık: açık şehirde öteki sürücülerin en yakın birkaçı dışında HEPSİ ortak ağlarla çizilir. Beş biçim vardır (SHAPES: sert kuyruk, enduro, iniş bisikleti; tam ya da yarım kask), her biçim tek çizimdir; uzaktakiler için bisiklet başına bir sade düzey, o da tek çizim (far-model.js, 800 ve 400 üçgen).
 * Kişiyi ayıran biçimi ve renkleridir: kadro, çatal, kask, forma, pantolon, ayakkabı, eldiven (tonesOf). Kendi ağı kurulmaz, beklenmez: yirmi kişi birden gelse de kare başına düşen iş renk hesabıdır.
 * Kişi başına bir doku satırı (lite-model.js CROWD): kemikler, köklerin yeri, görünme payı, renkler. Kemikler biçimin bisikletinindir: duruşu hesaplayan çift de onu giyer (game/others.js).
 */
import { Color, DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NearestFilter, RGBAFormat, Sphere, Vector3, DynamicDrawUsage } from 'three';
import { DEFAULT_LOADOUT, worn } from '../data/catalog.js';
import { Lights, WORLD } from './lite-light.js';
import { BONE } from './bike-spec.js';
import { lowersOf } from './paint.js';
import { B } from './rider-rig.js';
import { CROWD, isLite, liteCrowd } from './lite-model.js';

/** Kişinin renkleri: üçgenin hangisini alacağı ortak ağ kurulurken bir kez yazılır. */
const T = { paint: 1, accent: 2, lowers: 3, rim: 4, shell: 5, shellB: 6, jersey: 7, jerseyB: 8, pants: 9, pantsB: 10, shoe: 11, hand: 12, strap: 13, arm: 14, leg: 15 };
const NB = Object.keys(BONE).length; // bisikletin kemik sayısı: uzak ağda sürücününkiler ondan sonra gelir (far-model.js)
const SKIN = '#b98666', BLACK = '#17181a', _c = new Color(), lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 + 0.004, lin = h => { _c.set(h || '#888'); return [_c.r, _c.g, _c.b]; }, near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Donanımdan on altı renk (doğrusal, dörder sayı). */
export function tonesOf(l, o = new Float32Array(CROWD.tones * 4)) {
  const g = s => worn(l, s), bike = g('bike'), fork = g('fork'), helmet = g('helmet'), jersey = g('jersey'), pants = g('pants'), shoes = g('shoes'), gloves = g('gloves'), goggles = g('goggles'), pads = g('pads'), base = g('paint').color || bike.colors.frame, accent = g('paint2').color || bike.colors.accent, two = (i, k = 0, d = BLACK) => i?.colors?.[k] || i?.colors?.[0] || d, put = (k, h) => { const c = lin(h); o[k * 4] = c[0]; o[k * 4 + 1] = c[1]; o[k * 4 + 2] = c[2]; o[k * 4 + 3] = 1; };
  put(T.paint, base); put(T.accent, accent); put(T.lowers, lowersOf(bike, base, accent, fork)); put(T.rim, g('rims').color || '#1b1c1e'); put(T.shell, helmet.style === 'none' && !helmet.colors ? '#2b1c13' : two(helmet)); put(T.shellB, two(helmet, 1)); put(T.jersey, two(jersey)); put(T.jerseyB, two(jersey, 1)); put(T.pants, two(pants)); put(T.pantsB, two(pants, 1));
  put(T.shoe, two(shoes)); put(T.hand, gloves.style === 'none' ? SKIN : two(gloves)); put(T.strap, goggles.style === 'none' ? two(helmet) : goggles.strap?.[0] || goggles.frame || BLACK); put(T.arm, jersey.sleeve === 'short' ? SKIN : two(jersey)); put(T.leg, pants.style !== 'short' ? two(pants) : pads?.style && pads.style !== 'none' ? two(pads) : SKIN); return o;
}
/** Ortak ağların donanımı. form: hangi bisiklet, uzaktayken yalnız o ayrılır (kaskın biçimi 22 metrede okunmaz). */
export const SHAPES = [[0, {}], [0, { helmet: 'he_mahalle' }], [1, { bike: 'poyraz' }], [1, { bike: 'poyraz', helmet: 'he_mahalle' }], [2, { bike: 'firtina' }]].map(([form, o]) => ({ form, wear: { ...DEFAULT_LOADOUT, ...o } })), FORMS = 3;
/** Kişinin donanımına en yakın biçim. */
export function shapeOf(l) { const { geo } = worn(l, 'bike'); return geo.fork === 'dual' ? 4 : (geo.travelR ? 2 : 0) + (worn(l, 'helmet').style === 'full' ? 0 : 1); }
/** Ortak ağın üçgeni kişinin hangi rengini alır: [sıra, koyuluk]. name: malzemesi, bone: uzak kemik, c: başlangıç donanımındaki rengi (doğrusal). */
const plainOf = l => { const h = worn(l, 'helmet').colors.map(lin), j = worn(l, 'jersey').colors.map(lin), p = worn(l, 'pants').colors.map(lin); return { h, j, p }; }, BIKE = { paint: T.paint, weld: T.paint, paintB: T.accent, lowers: T.lowers, rim: T.rim }, OUT = [0, 0];
export function toner(loadout = DEFAULT_LOADOUT) { const plain = plainOf(loadout); return function toneOf(name, bone, c) {
  const pick = (k, a, b) => { const second = near(c, b) < near(c, a); OUT[0] = second ? k + 1 : k; OUT[1] = Math.min(1.35, Math.max(0.45, lum(c) / lum(second ? b : a))); return OUT; }, flat = k => { OUT[0] = k; OUT[1] = 1; return OUT; };
  if (bone < NB) return flat(bone === BONE.lowers && name === 'paintB' ? T.lowers : BIKE[name] || 0); // çatalın yazısı tek üçgende koca bir leke olur: bacağın renginde kalır
   const [kit, part] = name.split(':'), k = bone < NB + B.clav ? -1 : (bone - NB - B.clav) % (B.f0a - B.clav);
  if (kit === 'forma') return pick(T.jersey, ...plain.j); if (kit === 'pantolon') return pick(T.pants, ...plain.p); if (kit.startsWith('kask') && /^(shell|plate)/.test(part) && part !== 'shellC') return pick(T.shell, ...plain.h); if (kit === 'gozluk' && part === 'plate') return flat(T.strap); if (kit === 'ayak' && /^(leather|knitB|knit)$/.test(part)) return flat(k === 10 ? T.leg : T.shoe);
  if (kit === 'ten' && part === 'skin') { if (k === 6) return flat(T.hand); if (k >= 2 && k <= 5) return flat(T.arm); if (k >= 8 && k <= 11) return flat(T.leg); } return flat(0);
}; }

/** Masaüstünün (high) kalabalık malzemesi: aynı satırlar, üç boyutlu dünyanın kendi ışıkları. */
function deskCrowd(map) {
  const m = new MeshStandardMaterial({ side: 2, transparent: true, forceSinglePass: true }); m.onBeforeCompile = s => {
    s.uniforms.uCrowd = { value: map }; const O = 'vec3 octN(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aColor, aSurf, aSkin; attribute float aRow; uniform highp sampler2D uCrowd; varying vec4 vC; varying vec3 vS; varying float vShow; ${O} vec4 crow(int x) { return texelFetch(uCrowd, ivec2(x, int(aRow + .5)), 0); }`)
      .replace('#include <beginnormal_vertex>', `int bi = int(aSkin.x) * 3, bj = int(aSkin.y) * 3, br = bi < ${NB * 3} ? ${CROWD.root} : ${CROWD.root + 3}, bt = int(aSurf.z * 255. + .5); float bw = aSkin.z / 255.; vec4 bx = mix(crow(bj), crow(bi), bw), by = mix(crow(bj + 1), crow(bi + 1), bw), bz = mix(crow(bj + 2), crow(bi + 2), bw), ra = crow(br), rb = crow(br + 1), rc = crow(br + 2); vec3 on = octN(normal.xy), oq = vec3(dot(bx.xyz, on), dot(by.xyz, on), dot(bz.xyz, on)); vec3 objectNormal = vec3(dot(ra.xyz, oq), dot(rb.xyz, oq), dot(rc.xyz, oq));`)
      .replace('#include <begin_vertex>', `vec4 op = vec4(position, 1.); op.xyz = vec3(dot(bx, op), dot(by, op), dot(bz, op)); vec3 transformed = vec3(dot(ra, op), dot(rb, op), dot(rc, op)); vC = vec4(bt > 0 ? min(crow(${CROWD.tone} + bt).rgb * (aSurf.w * 1.9922), 1.) : aColor.rgb * aColor.rgb, aColor.a); vS = vec3(aSurf.xy, .35 + .65 * aSkin.w / 255.); vShow = crow(${CROWD.show}).x;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying vec3 vS; varying float vShow;').replace('#include <map_fragment>', 'diffuseColor = vec4(vC.rgb, vShow);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vC.a, .2, vS.y * .6);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.x;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vS.z; reflectedLight.indirectSpecular *= vS.z;');
  }; m.customProgramCacheKey = () => 'kalabalik'; return m;
}

const W4 = CROWD.width * 4, put3 = (o, at, m) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[at + r * 4 + c] = m[c * 4 + r]; };
/**
 * { meshes, start(k, geo), has(k), begin(), put(…), end() }. geo: k. biçimin toner ile kurulmuş uzak ağı (levels[2], levels[3]). Her karede begin, ekrandaki her kişi için put, sonra end. Kurulmamış biçim yerine ilki çizilmez: has(k) sorulur.
 * put: bones uzak ağın kemik satırları (far-model.js bonesOf), tones tonesOf'un yazdığı, vf ve body bisikletle bedenin dünya matrisi, k biçim, far sade düzey. Kameranın görmediğini yazmamak çağıranın işidir. Dönen: yer var mıydı.
 */
export function createFarCrowd({ quality, seats, light = WORLD }) {
  const near = SHAPES.length, data = new Float32Array(W4 * seats), map = new DataTexture(data, CROWD.width, seats, RGBAFormat, FloatType); map.minFilter = map.magFilter = NearestFilter; map.generateMipmaps = false; map.needsUpdate = true;
  const lights = isLite(quality.level) ? new Lights(light, 0.9) : null, mat = lights ? liteCrowd(lights, map) : deskCrowd(map), rows = Array.from({ length: near + FORMS }, () => new InstancedBufferAttribute(new Float32Array(seats), 1).setUsage(DynamicDrawUsage)), n = rows.map(() => 0), has = rows.map(() => false); let row = 0;
  const meshes = rows.map(() => { const m = new Mesh(new InstancedBufferGeometry(), mat); m.name = 'kalabalik'; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = !lights; m.renderOrder = 3; m.raycast = () => {}; if (lights) m.onBeforeRender = (r, s, camera) => lights.aim(r, camera, camera.matrixWorld.elements); return m; });
  const dress = (i, geo, from, count) => { const g = meshes[i].geometry; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setAttribute('aRow', rows[i]); g.setIndex(geo.index); g.setDrawRange(from, count); g.instanceCount = 0; g.boundingSphere = new Sphere(new Vector3(), 1e4); has[i] = true; };
  return {
    meshes, map, get count() { return row; }, get tris() { return meshes.reduce((t, m, i) => t + (m.visible ? n[i] * m.geometry.drawRange.count / 3 : 0), 0); }, has: k => has[k] && has[near + SHAPES[k].form],
    start(k, geo) { const L = geo.userData.levels, from = L[0] + L[1], f = near + SHAPES[k].form; dress(k, geo, from, L[2]); if (!has[f]) dress(f, geo, from + L[2], L[3]); },
    begin() { row = 0; n.fill(0); },
    put(bones, tones, vf, body, bikeless, show, k, far) {
      if (row >= seats) return false; const o = row * W4, r = o + CROWD.root * 4, i = far ? near + SHAPES[k].form : k; data.set(bones, o); if (bikeless) data.fill(0, r, r + 12); else put3(data, r, vf.elements); put3(data, r + 12, body.elements); data[o + CROWD.show * 4] = show; data.set(tones, o + CROWD.tone * 4); rows[i].array[n[i]++] = row++; return true;
    },
    end() {
      if (row) map.needsUpdate = true; for (let i = 0; i < meshes.length; i++) { const m = meshes[i], a = rows[i]; if (n[i]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i]); a.needsUpdate = true; } if (m.geometry.instanceCount !== n[i]) m.geometry.instanceCount = n[i]; m.visible = n[i] > 0; }
    },
    dispose() { for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); } map.dispose(); mat.dispose(); },
  };
}
