/**
 * Birlikte sürerken uzaktaki sürücü: bisikleti ve giysisiyle TEK ağ, tek çizim, en çok TARGET üçgen. Ağ oyunun kendi en sade modelinden (lod 1) türetilir: kadro, kask, giysi biçimi
 * onundur, boyası ve deseni küçük tuvallerden okunup üçgenlere yazılır (doku yok). Duruş aynı pose kodundandır: bike.update ile rider.update kemikleri yazar, burada çizilen ağa taşınır.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, MeshStandardMaterial, Sphere, Vector3 } from 'three';
import { WAIT, finish } from '../core/slice.js';
import { DEFAULT_LOADOUT, worn } from '../data/catalog.js';
import { createBike } from './bike.js';
import { DESIGN } from './bike-art.js';
import { BONE } from './bike-spec.js';
import { SCALE as BIKE_SCALE } from './builder.js';
import { paintJersey } from './gear/forma.js';
import { SLOTS } from './gear/index.js';
import { Lights, WORLD } from './lite-light.js';
import { FAR_BONES, isLite, liteFar } from './lite-model.js';
import { liverySteps } from './livery.js';
import { pack } from './packs.js';
import { createRider } from './rider.js';
import { SCALE } from './rider-build.js';
import { B, BONE_COUNT, SIDE_N } from './rider-rig.js';
import { simplify } from './simplify.js';

export const TARGET = 2900, LOW = 1900, TINY = 1000, CROWDED = [760, 340]; // düşük ayarda sahnenin bütün bütçesi 140 bin üçgendir. CROWDED: kalabalığın ortak ağının iki düzeyi (far-crowd.js)
const NB = Object.keys(BONE).length, CORE = B.clav, ARM = B.f0a - B.clav, CLOTH = 24, ART = 96; // ARM: bir yanın parmaksız kemik sayısı; CLOTH, ART: örneklenen tuvaller (px): küçük, çünkü her örnek çevresinin ortalaması olsun
/** Sürücü kemiği -> uzak ağın kemiği. Parmaklar ele katılır. */
const TO = Array.from({ length: BONE_COUNT }, (_, i) => { if (i < CORE) return NB + i; const s = i >= CORE + SIDE_N ? 1 : 0, k = i - CORE - s * SIDE_N; return NB + CORE + s * ARM + (k < ARM ? k : B.hand - CORE); }), FROM = TO.flatMap((to, i) => (TO.indexOf(to) === i ? [i] : []));
const oct = (a, b, o) => { let z = 1 - Math.abs(a) - Math.abs(b); const t = Math.max(-z, 0); a += a >= 0 ? -t : t; b += b >= 0 ? -t : t; const l = Math.hypot(a, b, z) || 1; o[0] = a / l; o[1] = b / l; o[2] = z / l; return o; };

/** Küçük tuval -> okunabilir nokta dizisi { w, h, d }. big: çizildiği kat (küçültülürken ortalaması alınır). Tuval yoksa (testler) null. */
function* pixels(w, h, big, paint) {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'), q = document.createElement('canvas'), o = { willReadFrequently: true }; c.width = w * big; c.height = h * big; q.width = w; q.height = h; const g = c.getContext('2d', o), k = q.getContext('2d', o); yield* paint(g, w * big, h * big);
  k.imageSmoothingQuality = 'high'; for (let s = big; s > 2; s /= 2) { g.globalCompositeOperation = 'copy'; g.drawImage(c, 0, 0, w * s, h * s, 0, 0, w * s / 2, h * s / 2); big = s / 2; } k.drawImage(c, 0, 0, w * big, h * big, 0, 0, w, h); return { w, h, d: k.getImageData(0, 0, w, h).data };
}
const read = ({ w, h, d }, u, v) => (Math.min(h - 1, Math.max(0, Math.floor((1 - v) * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(u * w)))) * 4;
const masks = new Map(), _c = new Color(), lin = Array.from({ length: 256 }, (_, i) => { const s = i / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
/** Kadronun boya deseni (livery.js), bisiklet başına bir kez: R ikinci renk, G yazı, B yumuşak geçiş. */
function* livery(id, o) {
  if (masks.has(id)) return masks.get(id); const t = yield* liverySteps(o, DESIGN[id] || DESIGN.firtina, { tire: '', rimText: '', forkText: 'X 1', forkLen: 0.55 }, 0.125); let m = null;
  if (t) { const c = t.image; m = yield* pixels(c.width, c.height, 1, function* (g) { g.drawImage(c, 0, 0); }); t.dispose(); } masks.set(id, m); return m;
}

/** Bisikletin ve sürücünün lod 1 ağından ortak bir üçgen çorbası çıkarır, sadeleştirir, boyar. Üreteç (core/slice.js); dönüş BufferGeometry. toneOf(malzeme, uzak kemik, renk): üçgen kalabalıkta kişinin hangi rengini alır (far-crowd.js), [sıra, koyuluk]. */
function* build(loadout, bike, rider, targets, toneOf = null) {
  const parts = [bike.group.children[0], rider.group.children[0]].map(m => m.geometry), P = [], N = [], U = [], S = [], W = [], A = [], grp = [], heavy = [], I = [], tint = [], seen = new Map(), n3 = [0, 0, 0];
  for (const [q, geo] of parts.entries()) {
    const a = geo.attributes, p = a.position.array, n = a.normal.array, m = a.aMix.array, uv = (a.uv || a.aUv).array, idx = geo.index.array, main = geo.userData.main, scale = (q ? SCALE : BIKE_SCALE) / 32767, to = new Int32Array(p.length / 4).fill(-1);
    const add = v => { // aynı yerdeki köşeler birleşir: dikiş yerinden açılmasın
      let b0, b1 = 0, w = 1; if (q) { const s = a.skinIndex.array, k = a.skinWeight.array, j = v * 4; b0 = TO[s[j]]; w = k[j]; let w1 = 0; for (let i = 1; i < 4; i++) { const b = TO[s[j + i]], x = k[j + i]; if (b === b0) w += x; else if (x > w1) { b1 = b; w1 = x; } } w = w / (w + w1 || 1); if (w1 === 0) b1 = b0; } else b0 = b1 = m[v * 4 + 2] < NB ? m[v * 4 + 2] : 0;
      const j = v * 4, key = (q ? 'r' : b0) + ',' + Math.round(p[j] / 20) + ',' + Math.round(p[j + 1] / 20) + ',' + Math.round(p[j + 2] / 20); oct(n[v * 2] / 32767, n[v * 2 + 1] / 32767, n3); let k = seen.get(key);
      if (k === undefined) { k = grp.length; seen.set(key, k); P.push(p[j] * scale, p[j + 1] * scale, p[j + 2] * scale); N.push(0, 0, 0); S.push(b0, b1, w); A.push(m[j + 1]); grp.push(q ? 99 : b0); heavy.push(q ? (b0 === TO[B.head] ? 5 : 1.6) : 1); } for (let i = 0; i < 3; i++) N[k * 3 + i] += n3[i]; return k;
    };
    for (let i = 0; i < main; i += 3) { for (let j = 0; j < 3; j++) { const v = idx[i + j]; if (to[v] < 0) to[v] = add(v); I.push(to[v]); } const v = idx[i], w = idx[i + 1], x = idx[i + 2]; tint.push(q * 256 + m[v * 4]); U.push((uv[v * 2] + uv[w * 2] + uv[x * 2]) / 196605, (uv[v * 2 + 1] + uv[w * 2 + 1] + uv[x * 2 + 1]) / 196605, n[v * 2] + n[w * 2] + n[x * 2]); if (i % 2400 === 2397) yield; }
  } yield;
  const idx = Uint32Array.from(I), pos = Float32Array.from(P), levels = yield* simplify({ P: pos, I: idx, group: grp, tint, heavy, targets }); yield;

  // Boya: her üçgene bir renk. Malzemesi kendisinin, deseni küçük tuvalden
  const paint = bike.group.children[0].material.uniforms2.uPal.value.image, art = yield* livery(worn(loadout, 'bike').id, bike.spec); yield; const { g, J, Pn, list, names, spec } = rider.info;
  const cloth = [yield* pixels(CLOTH, CLOTH, 4, function* (c, w, h) { const m = pack('forma').meta[J]; if (m) paintJersey(c, g.jersey, w, h, m); yield; }), yield* pixels(CLOTH, CLOTH, 4, function* (c, w, h) { SLOTS.pantolon.paint(c, g.pants, w, h, pack('pantolon').meta[Pn], g); yield; })]; yield;
  const kit = yield* pixels(ART, ART, 2, function* (c, w, h) { for (const { slot, item, g } of list) { const m = SLOTS[slot]; if (!m.paint || !m.box || !m.parts(item, g).length) continue; const [x, y, l, k] = m.box; c.save(); c.translate(x * w, (1 - y - k) * h); c.beginPath(); c.rect(0, 0, l * w, k * h); c.clip(); m.paint(c, item, l * w, k * h, pack(m.pack).meta, g); c.restore(); yield; c.getImageData(0, 0, 1, 1); yield; } }); yield; // tuval çizimi biriktirir, okununca yapar: her takım kendi adımında bitsin
  const row = (r, i) => (r * paint.width + i) * 4, look = names.map(n => { const s = spec(n); _c.set(s.kind === 6 ? (n.endsWith('hair') ? '#2b1c13' : '#4a3a30') : s.color || '#888'); return { n, kind: s.kind || 0, c: [_c.r, _c.g, _c.b], rough: s.rough ?? 0.5, metal: s.metal || 0, coat: s.coat || 0 }; }), rgb = [0, 0, 0], surf = [0.5, 0, 0];
  const mats = bike.mats, NONE = [0, 0]; let own = false; // own: kadronun ikinci rengi
  function shade(t) {
    own = false;
    const q = tint[t] >> 8, i = tint[t] & 255, u = U[t * 3], v = U[t * 3 + 1];
    if (!q) {
      const d = paint.data, k0 = row(0, i), k1 = row(1, i); for (let j = 0; j < 3; j++) rgb[j] = d[k0 + j]; surf[0] = d[k0 + 3]; surf[1] = d[k1]; surf[2] = d[k1 + 1];
      if (d[k1 + 2] === 1 && art) { const k = read(art, u + (U[t * 3 + 2] < 0 ? 0.5 : 0), v), D = art.d, s = Math.max(D[k + 2], D[k]) / 255, w = D[k + 1] / 255; own = s > 0.5 || w > 0.5; for (let j = 0; j < 3; j++) { const x = rgb[j] + (d[row(2, i) + j] - rgb[j]) * s; rgb[j] = x + (d[row(3, i) + j] - x) * w; } } return;
    }
    const m = look[i], x = m.n.startsWith('forma') ? 0 : m.n.startsWith('pantolon') ? 1 : -1; surf[0] = m.rough; surf[1] = m.metal; surf[2] = m.coat; for (let j = 0; j < 3; j++) rgb[j] = m.c[j];
    if (x >= 0 && cloth[x]) { const k = read(cloth[x], u * 2 - x, v); for (let j = 0; j < 3; j++) rgb[j] = lin[cloth[x].d[k + j]] + 0.016; } else if ((m.kind === 1 || m.kind === 2) && kit) { const k = read(kit, u, v), a = kit.d[k + 3] / 255; for (let j = 0; j < 3; j++) rgb[j] = rgb[j] * (1 - a) + lin[kit.d[k + j]] * a; }
  }
  const out = new Map(), at = [], col = [], sur = [], F = new Uint16Array(levels.reduce((a, l) => a + l.left.length * 3, 0)), byte = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
  let f = -1; for (const { left, I } of levels) for (const t of left) { f++; shade(t); const [tone, dim] = toneOf ? toneOf(tint[t] >> 8 ? look[tint[t] & 255].n : own ? 'paintB' : mats[tint[t] & 255], S[I[t * 3] * 3], rgb) : NONE, c = [...rgb.map(v => byte(Math.sqrt(v))), byte(surf[0])], s = [byte(surf[1]), byte(surf[2]), tone, byte(dim / 2)], k = c.map(v => v >> 3).join() + '|' + tone + '|' + (s[3] >> 4); for (let j = 0; j < 3; j++) { const v = I[t * 3 + j], key = v + '|' + k; let o = out.get(key); if (o === undefined) { o = at.length; out.set(key, o); at.push(v); col.push(...c); sur.push(...s); } F[f * 3 + j] = o; } if (f % 500 === 499) yield; }
  const n = at.length, p = new Float32Array(n * 3), nor = new Int16Array(n * 2), skin = new Uint8Array(n * 4); at.forEach((v, i) => {
    for (let j = 0; j < 3; j++) p[i * 3 + j] = pos[v * 3 + j]; let [x, y, z] = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; }
    nor[i * 2] = x * 32767; nor[i * 2 + 1] = y * 32767; skin[i * 4] = S[v * 3]; skin[i * 4 + 1] = S[v * 3 + 1]; skin[i * 4 + 2] = Math.round(S[v * 3 + 2] * 255); skin[i * 4 + 3] = A[v];
  });
  const geo = new BufferGeometry(), put = (name, a, s, norm) => geo.setAttribute(name, new BufferAttribute(a, s, norm)); put('position', p, 3, false); put('normal', nor, 2, true); put('aColor', new Uint8Array(col), 4, true); put('aSurf', new Uint8Array(sur), 4, true); put('aSkin', skin, 4, false); geo.setIndex(new BufferAttribute(F, 1)); geo.userData.levels = levels.map(l => l.left.length * 3); return geo;
}

/** Masaüstünün (high) uzak malzemesi: aynı ağ, üç boyutlu dünyanın kendi ışıkları. */
function deskFar(bone, root, show) {
  const m = new MeshStandardMaterial({ side: 2, transparent: true, forceSinglePass: true }); m.onBeforeCompile = s => {
    s.uniforms.uBone = bone; s.uniforms.uRoot = root; s.uniforms.uShow = show; const O = 'vec3 octN(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aColor, aSurf, aSkin; uniform vec4 uBone[${FAR_BONES * 3}], uRoot[6]; varying vec4 vC; varying vec3 vS; ${O}`)
      .replace('#include <beginnormal_vertex>', 'int bi = int(aSkin.x) * 3, bj = int(aSkin.y) * 3; float bw = aSkin.z / 255.; vec4 bx = mix(uBone[bj], uBone[bi], bw), by = mix(uBone[bj + 1], uBone[bi + 1], bw), bz = mix(uBone[bj + 2], uBone[bi + 2], bw); vec3 on = octN(normal.xy), oq = vec3(dot(bx.xyz, on), dot(by.xyz, on), dot(bz.xyz, on)); int br = bi < 51 ? 0 : 3; vec3 objectNormal = vec3(dot(uRoot[br].xyz, oq), dot(uRoot[br + 1].xyz, oq), dot(uRoot[br + 2].xyz, oq));')
      .replace('#include <begin_vertex>', 'vec4 op = vec4(position, 1.); op.xyz = vec3(dot(bx, op), dot(by, op), dot(bz, op)); vec3 transformed = vec3(dot(uRoot[br], op), dot(uRoot[br + 1], op), dot(uRoot[br + 2], op)); vC = vec4(aColor.rgb * aColor.rgb, aColor.a); vS = vec3(aSurf.xy, .35 + .65 * aSkin.w / 255.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying vec3 vS; uniform float uShow;').replace('#include <map_fragment>', 'diffuseColor = vec4(vC.rgb, uShow);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vC.a, .2, vS.y * .6);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.x;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vS.z; reflectedLight.indirectSpecular *= vS.z;');
  }; m.customProgramCacheKey = () => 'uzak-surucu'; return m;
}

const _e = new Matrix4().elements, row3 = (o, i, m, k) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[i * 12 + r * 4 + c] = m[k + c * 4 + r]; };
/** Çiftin duruşu -> uzak ağın kemikleri, kemik başına 3x4 satır. */
export function bonesOf({ bike, rider }, o) { const G = bike.bones, R = rider.rig.skeleton.boneMatrices; for (let i = 0; i < NB; i++) row3(o, i, G[i].elements, 0); for (let i = 0; i < FROM.length; i++) row3(o, TO[FROM[i]], R, FROM[i] * 16); }
/**
 * { mesh, bike, rider, dressing(loadout), stand(), pose(), place(vf, body), show(k), dispose() }. bike ve rider sahnede değildir: yalnız duruşu hesaplarlar.
 * dressing üreteçtir: ağ tezgâhta (bench) kurulur ya da raftan (shelf) alınır, bitince kemiklerle birlikte tek adımda değişir; o ana dek eski ağ kendi kemikleriyle durur. vf bisikletin, body sürücünün dünya matrisi (Matrix4).
 * toneOf: verilirse ağ kalabalığın ortak ağının iki sade düzeyini de taşır (far-crowd.js).
 * plain: başlangıç donanımıyla kurulmuş başka bir uzak sürücü (dressed). Verilirse stand() onun ağını ödünç alır: yeni gelen, kendi giysisi hazırlanana dek de sürücü olarak görünür.
 */
/** Kurulmuş ağlar, giysiye göre: şehirde aynı kişi gider gelir, iki kişi aynı giyinir; ağ ikinci kez kurulmaz. Kimsenin giymediği en eskisi KEEP aşılınca silinir. */
const KEEP = 32; export const shelf = new Map(); // anahtar -> { geo, n: kaç kişide }
const keyOf = (l, quality) => (quality.level === 'low' ? 'a' : 'b') + JSON.stringify(l);
function shelve(key, geo) { const s = { geo, n: 0 }; shelf.set(key, s); for (const [k, q] of shelf) { if (shelf.size <= KEEP) break; if (!q.n && q !== s) { q.geo.dispose(); shelf.delete(k); } } return s; }
let bench = null, taken = null; // taken: tezgâhtaki iş; iki kişi aynı anda kurulursa (oda sayfasının resmi ile yoldaki sürücü) ikinci bekler, yoksa birinin giysisi ötekine geçer
export function createFarRider({ quality, plain = null, light = WORLD, toneOf = null }) {
  let bike = createBike(DEFAULT_LOADOUT, { lod: 1, lazy: true }), rider = createRider(DEFAULT_LOADOUT, { lod: 1, lazy: true }), held = null; const lights = isLite(quality.level) ? new Lights(light, 0.9) : null, bone = lights ? null : { value: new Float32Array(FAR_BONES * 12) }, root = lights ? null : { value: new Float32Array(24) }, shown = lights ? null : { value: 1 }, mat = lights ? liteFar(lights) : deskFar(bone, root, shown), U = lights ? mat.uniforms.uBone.value : bone.value, T = lights ? mat.uniforms.uRoot.value : root.value, show = lights ? mat.uniforms.uShow : shown;
  const mesh = new Mesh(new BufferGeometry(), mat); mesh.name = 'uzak-surucu'; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.castShadow = false; mesh.receiveShadow = !lights; mesh.renderOrder = 3; const ball = mesh.boundingSphere = new Sphere(new Vector3(), 1.6); let part = 0, dressed = false, at = _e;
  function wear(geo, s) { if (s) s.n++; if (held) held.n--; held = s; mesh.geometry = geo; dressed = true; }
  /** Tezgâhta giydirilen çift onun olur, eskisi tezgâha geçer: ağ da kemikler de tek adımda, beklemeden değişir. */
  function swap(geo, s) { const b = bench; bench = { bike, rider }; bike = b.bike; rider = b.rider; wear(geo, s); }
  const plainly = l => !!plain && Object.keys(DEFAULT_LOADOUT).every(k => l[k] === DEFAULT_LOADOUT[k]);
  const range = () => { const g = mesh.geometry, [a, b] = g.userData.levels; if (part) g.setDrawRange(a, b); else g.setDrawRange(0, a); };
  mesh.onBeforeRender = (r, s, camera) => { range(); lights?.aim(r, camera, at); }; // ödünç ağ ortaktır: herkes çizilmeden önce kendi düzeyini seçer
  return {
    mesh, get bike() { return bike; }, get rider() { return rider; }, get dressed() { return dressed; }, get tris() { return dressed ? mesh.geometry.userData.levels[0] / 3 : 0; },
    /** Ağı hazır mı (kurmadan, yalnız kemikler giydirilerek değişir). */
    ready: l => plainly(l) || shelf.has(keyOf(l, quality)),
    /** hold(): doğru döndükçe son adım bekler (savrulan beden eski iskeletindedir). */
    *dressing(l, hold = null) {
      const me = {}; while (taken) yield WAIT; taken = me; try { bench ||= { bike: createBike(DEFAULT_LOADOUT, { lod: 1, lazy: true }), rider: createRider(DEFAULT_LOADOUT, { lod: 1, lazy: true }) }; yield;
      yield* bench.bike.dressing(l); yield; yield* bench.rider.dressing(l); yield; const key = keyOf(l, quality), own = plainly(l); let s = own ? null : shelf.get(key); if (!own && !s) { const geo = yield* build(l, bench.bike, bench.rider, [quality.level === 'low' ? LOW : TARGET, TINY, ...(toneOf ? CROWDED : [])], toneOf); s = shelf.get(key) || shelve(key, geo); yield; } if (s) { s.n++; shelf.delete(key); shelf.set(key, s); } try { while (hold?.()) yield WAIT; swap(own ? plain.mesh.geometry : s.geo, s); } finally { if (s) s.n--; } } finally { if (taken === me) taken = null; }
    },
    /** Hemen, tek adımda (8 ms): bekleyebilen, dressing(DEFAULT_LOADOUT) ile karelere yayar. */
    stand() { if (plain) { finish(bike.dressing(DEFAULT_LOADOUT)); finish(rider.dressing(DEFAULT_LOADOUT)); wear(plain.mesh.geometry, null); } },
    /** Hesaplanan duruşu ağa yazar. from: duruşu başka bir çift hesapladıysa (tam model) o. */
    pose(from = this) { bonesOf(from, U); }, /** Hazır kemik satırları (bonesOf'un yazdığı biçimde). */ bones: U,
    /** Her karede: bisikletin ve bedenin dünyadaki yeri. bikeless: bisikletinin yeri bilinmiyor, çizilmez. doll: savrulan bedenin yeri (o zaman kemikleri dünyadadır, body birimdir). */
    place(vf, body, bikeless = false, doll = null) { if (bikeless) T.fill(0, 0, 12); else row3(T, 0, vf.elements, 0); row3(T, 1, body.elements, 0); at = doll ? vf.elements : body.elements; if (doll) { ball.center.set((at[12] + doll.x) / 2, (at[13] + doll.y) / 2, (at[14] + doll.z) / 2); ball.radius = 1.8 + Math.hypot(at[12] - doll.x, at[13] - doll.y, at[14] - doll.z) / 2; } else { ball.center.set(at[12], at[13] + 0.9, at[14]); ball.radius = 1.6; } },
    /** Ekranda küçücük kalınca daha da sade düzey (aynı köşeler, başka sıra). */
    tiny(yes) { part = yes ? 1 : 0; },
    show(k) { show.value = k; mat.depthWrite = k > 0.05; },
    dispose() { mesh.removeFromParent(); if (held) held.n--; held = null; mat.dispose(); bike.dispose(); rider.dispose(); },
  };
}
