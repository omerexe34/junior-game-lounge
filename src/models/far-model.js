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
import { B, BONE_COUNT, Rig, SIDE_N } from './rider-rig.js';
import { openWorker } from '../core/worker.js';
import { boil } from './far-soup.js';
import code from './far-worker.js?isci';

export const TARGET = 2900, LOW = 1900, TINY = 1000, CROWDED = [760, 340]; // düşük ayarda sahnenin bütün bütçesi 140 bin üçgendir. CROWDED: kalabalığın ortak ağının iki düzeyi (far-crowd.js)
const RING = [18, 10, 10, 7], LEFT = [34 * 18 + 20, 150, 150, 80], WHEEL = [[0, 0, 0, 1], [0.028, 0.02, 0.85, 0.53], [0.018, 0.056, 1, 0], [0.013, 0.078, 0.5, -0.87]]; // kendi kurulan teker: düzey başına kaç dilim ve tekerle aktarmaya ayrılan üçgen; kesiti [x, dış çevreden içeri, normal x, normal r]
const EXTRA = 40000; // sonradan eklenen köşelerin geçici sırası
const NEAR_TONE = 0.16; // bir köşede harmanlanan renklerin en büyük farkı (karekök kodlu)
const THIN = 255; // saydam köşenin türü (aSurf.z); saydamlığı aSurf.w'dedir. Öteki türler kalabalığın renk sırasıdır (toneOf)
const NB = Object.keys(BONE).length, CORE = B.clav, ARM = B.f0a - B.clav, CLOTH = 24, ART = 96; // ARM: bir yanın parmaksız kemik sayısı; CLOTH, ART: örneklenen tuvaller (px): küçük, çünkü her örnek çevresinin ortalaması olsun
/** Sürücü kemiği -> uzak ağın kemiği. Parmaklar ele katılır. */
const TO = Array.from({ length: BONE_COUNT }, (_, i) => { if (i < CORE) return NB + i; const s = i >= CORE + SIDE_N ? 1 : 0, k = i - CORE - s * SIDE_N; return NB + CORE + s * ARM + (k < ARM ? k : B.hand - CORE); }), FROM = TO.flatMap((to, i) => (TO.indexOf(to) === i ? [i] : []));
/** Parmakların tutamacı kavramış hâli, el dururken: uzak ağda parmak kemiği yoktur, eller kapalı yumruk olarak pişer. */
let grip = null; const fist = () => { if (!grip) { grip = new Rig(); for (const s of [0, 1]) grip.hand(s, [0.88, 0.96, 0.96, 1], 0.9); } return grip.skeleton.boneMatrices; };
let helper = null; /** Ağır sadeleştirme ayrı çekirdekte yapılsın: odaya girilince bir kez. İşçi açılamazsa iş burada, karelere bölünür. */ export function hireFar() { if (code) helper ||= openWorker(code); }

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
  const parts = [bike.group.children[0], rider.group.children[0]].map((m, q) => { const { geometry: g } = m, a = g.attributes; return { p: a.position.array, n: a.normal.array, m: a.aMix.array, uv: (a.uv || a.aUv).array, idx: g.index.array, main: g.userData.main, scale: (q ? SCALE : BIKE_SCALE) / 32767, ...(q && { bone: a.skinIndex.array, weight: a.skinWeight.array }) }; });
  /** Tekerler, disk, ruble ve aynakol dişlisi sadeleşmeye girmez (tel tel dağılıyorlardı): yalnız yerleri okunur, yerlerine aşağıda yuvarlakları kurulur. */
  const kit0 = {}, mat = n => bike.mats.indexOf(n), ring = mat('ring'), wheels = [BONE.wheelF, BONE.wheelR], o = bike.spec; {
    const { p, m, idx, main, scale } = parts[0], keep = new Uint32Array(main); let n = 0;
    const round = v => { const j = v * 4, b = m[j + 2]; if (!(wheels.includes(b) || b === BONE.crank && m[j] === ring)) return false; const c = b === BONE.wheelF ? o.axleF : b === BONE.wheelR ? o.axleR : o.bb, k = kit0[b + bike.mats[m[j]]] ||= { x0: 1, x1: -1, r: 0 }, x = p[j] * scale; k.x0 = Math.min(k.x0, x); k.x1 = Math.max(k.x1, x); k.r = Math.max(k.r, Math.hypot(p[j + 1] * scale - c[0], p[j + 2] * scale - c[1])); return true; };
    for (let i = 0; i < main; i += 3) if (!(round(idx[i]) | round(idx[i + 1]) | round(idx[i + 2]))) { keep[n++] = idx[i]; keep[n++] = idx[i + 1]; keep[n++] = idx[i + 2]; } parts[0].idx = keep.slice(0, n); parts[0].main = n;
  } yield;
  const work = { parts, targets: targets.map((n, i) => n - LEFT[i]), to: TO, head: TO[B.head], bikeBones: NB, hand: Float32Array.from(fist()), core: CORE, side: SIDE_N, arm: ARM };
  let soup = null; if (helper) { let done = false; helper.run('ag', work).then(v => { soup = v; done = true; }); while (!done) yield WAIT; } soup ||= yield* boil(work); yield; const { pos, N, U, S, A, tint, levels } = soup;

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
  // Yuvarlak parçalar: lastik ve jant tornası, telleri okutan yarı saydam disk, göbek, fren diski, ruble, aynakol dişlisi, zincirin iki kolu. X: köşeler, E: düzey başına üçgenler (saydamlar sonda: arkalarındaki önce çizilmiş olsun)
  const X = [], E = RING.map(() => []), tone = (n, k = 1) => { const i = Math.max(0, mat(n)), d = paint.data; return [0, 1, 2].map(j => d[row(0, i) + j] * k).concat(d[row(0, i) + 3], d[row(1, i)], d[row(1, i) + 1]); }, vert = (x, y, z, n, b, c, ao = 1, thin = 0) => X.push({ p: [x, y, z], n, b, c, ao, thin }) - 1, turnOf = (k, n) => [Math.sin(k / n * 2 * Math.PI), Math.cos(k / n * 2 * Math.PI)];
  /** Yelpaze: ortası (x0, c), çevresi (x1, r yarıçapında). thin: saydamlık. */
  const fan = (out, n, [y, z], b, x0, x1, r, c0, c1, thin = 0) => { const side = Math.sign(x0) || 1, m = vert(x0, y, z, [side, 0, 0], b, c0, 0.8, thin), k0 = X.length; for (let k = 0; k < n; k++) { const [s, c] = turnOf(k, n); vert(x1, y + s * r, z + c * r, [side * 0.9, s * 0.4, c * 0.4], b, c1, 1, thin); } for (let k = 0; k < n; k++) out.push(m, k0 + k, k0 + (k + 1) % n); };
  const lathe = (out, n, [y, z], b, R, rows, c, ao) => { const k0 = X.length, w = rows.length; for (let k = 0; k < n; k++) { const [s, q] = turnOf(k, n); rows.forEach(([x, d, nx, nr], i) => vert(x, y + s * (R - d), z + q * (R - d), [nx, s * nr, q * nr], b, c, ao[i])); } for (let k = 0; k < n; k++) for (let i = 0; i + 1 < w; i++) { const a = k0 + k * w + i, e = k0 + (k + 1) % n * w + i; out.push(a, e, a + 1, a + 1, e, e + 1); } };
  const thin = RING.map(() => []), black = tone(mat('tread') < 0 ? 'rubber' : 'tread', 1.15), rimC = tone('rim'), steel = tone('steel', 0.7), haze = tone('steel', 0.16), flip = ([x, d, a, b]) => [-x, d, -a, b];
  for (const [b, c, R] of [[BONE.wheelF, o.axleF, o.R], [BONE.wheelR, o.axleR, o.Rr]]) for (const [l, n] of RING.entries()) {
    if (l >= targets.length) break;
    const [top, side, bead, bed] = WHEEL; if (l) lathe(E[l], n, c, b, R, l > 2 ? [bead, top, flip(bead)] : [bead, top, flip(bead), bead], black, [0.7, 1, 0.7, 0.7]); else { lathe(E[l], n, c, b, R, [bead, side, top, flip(side), flip(bead)], black, [0.6, 1, 1, 1, 0.6]); lathe(E[l], n, c, b, R, [flip(bead), flip(bed), bed, bead], rimC, [0.8, 0.7, 0.7, 0.8]); }
    if (l > 1) fan(E[l], n, c, b, 0, 0, R - 0.03, haze, haze); else fan(thin[l], n, c, b, 0, 0, R - 0.07, steel, steel, l ? 0.8 : 0.72); if (l) continue; const disc = kit0[b + 'rotor'], cogs = kit0[b + 'cassette'];
    lathe(E[l], 6, c, b, 0.02, [[-0.032, 0, -0.6, 0.8], [0.032, 0, 0.6, 0.8]], tone(mat('gobek') < 0 ? 'ano' : 'gobek'), [1, 1]); if (disc) fan(thin[l], 10, c, b, (disc.x0 + disc.x1) / 2, (disc.x0 + disc.x1) / 2, disc.r, steel, tone('rotor'), 0.35); if (cogs) fan(E[l], 10, c, b, cogs.x0, cogs.x1, cogs.r, tone('cassette', 0.5), tone('cassette'));
  }
  const cog = kit0[BONE.crank + 'ring'], rear = o.fs ? (o.axleOn === 'arm' ? BONE.arm : BONE.stay) : BONE.frame; if (cog) {
    const x = (cog.x0 + cog.x1) / 2, link = tone(mat('chain') < 0 ? 'steel' : 'chain', 0.8), band = (p, a, q, b) => { const k = [[p, a, -1], [p, a, 1], [q, b, -1], [q, b, 1]].map(([v, g, e]) => vert(x, v[0] + e * 0.005, v[1], [-1, 0, 0], g, link)); E[0].push(k[0], k[1], k[2], k[2], k[1], k[3]); }; fan(E[0], 12, o.bb, BONE.crank, x, x, cog.r, tone('ring', 0.35), tone('ring'));
    band([o.bb[0] + o.ringR, o.bb[1]], BONE.frame, [o.axleR[0] + o.cogR, o.axleR[1]], rear); band([o.bb[0] - o.ringR, o.bb[1]], BONE.frame, o.single ? [o.axleR[0] - o.cogR, o.axleR[1]] : [o.jock1[0] - o.jockR, o.jock1[1]], rear);
  } E.length = targets.length; E.forEach((e, l) => e.push(...thin[l])); yield;
  // Köşe rengi: köşeye değen, aynı malzemeden ve birbirine yakın renkli üçgenlerin alanla ağırlıklı ortalaması. Boya yüzeyde yumuşak akar; renk sınırı (yazı, dikiş, iki malzeme) keskin kalır.
  const at = [], F = new Uint16Array(levels.reduce((a, l, i) => a + l.left.length * 3 + E[i].length, 0)), byte = v => Math.round(Math.max(0, Math.min(1, v)) * 255), bins = new Map(), G = []; let f = -1, done = 0;
  const wide = (I, t) => { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-9; };
  for (const [l, { left, I }] of levels.entries()) {
    const order = left.map(t => [wide(I, t), t, ++f]).sort((a, b) => b[0] - a[0]); yield; // büyük üçgenler rengi belirler
    for (const [w, t, k] of order) {
      shade(t); const [cast, dim] = toneOf ? toneOf(tint[t] >> 8 ? look[tint[t] & 255].n : own ? 'paintB' : mats[tint[t] & 255], S[I[t * 3] * 3], rgb) : NONE, c = rgb.map(v => Math.sqrt(Math.max(0, v))); for (let j = 0; j < 3; j++) {
        const v = I[t * 3 + j], key = (v * 512 + tint[t]) * 512 + cast * 2 + own; let L = bins.get(key); if (!L) bins.set(key, L = []); let g = L.find(g => Math.max(Math.abs(g.c[0] / g.w - c[0]), Math.abs(g.c[1] / g.w - c[1]), Math.abs(g.c[2] / g.w - c[2])) < NEAR_TONE); if (!g) { g = { i: at.length, c: [0, 0, 0], s: [surf[0], surf[1], surf[2], cast, 0], w: 0 }; at.push(v); G.push(g); L.push(g); }
        for (let e = 0; e < 3; e++) g.c[e] += c[e] * w; g.s[4] += dim * w; g.w += w; F[k * 3 + j] = g.i;
      } if (++done % 400 === 0) yield;
    } for (let e = 0; e < E[l].length; e += 3) { f++; for (let j = 0; j < 3; j++) F[f * 3 + j] = EXTRA + E[l][e + j]; } // sırası aşağıda, kaç köşe olduğu bilinince kayar
  }
  const col = G.flatMap(g => [...g.c.map(v => byte(v / g.w)), byte(g.s[0])]), sur = G.flatMap(g => [byte(g.s[1]), byte(g.s[2]), g.s[3], byte(g.s[4] / g.w / 2)]); yield;
  const n0 = at.length, n = n0 + X.length, p = new Float32Array(n * 3), nor = new Int16Array(n * 2), skin = new Uint8Array(n * 4); for (let i = 0; i < F.length; i++) if (F[i] >= EXTRA) F[i] += n0 - EXTRA;
  const face = (i, x, y, z) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; } nor[i * 2] = x * 32767; nor[i * 2 + 1] = y * 32767; };
  at.forEach((v, i) => { for (let j = 0; j < 3; j++) p[i * 3 + j] = pos[v * 3 + j]; face(i, N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); skin[i * 4] = S[v * 3]; skin[i * 4 + 1] = S[v * 3 + 1]; skin[i * 4 + 2] = Math.round(S[v * 3 + 2] * 255); skin[i * 4 + 3] = A[v]; });
  X.forEach((q, k) => { const i = n0 + k; p.set(q.p, i * 3); face(i, ...q.n); skin[i * 4] = skin[i * 4 + 1] = q.b; skin[i * 4 + 2] = 255; skin[i * 4 + 3] = q.ao * 255; col.push(...q.c.slice(0, 3).map(v => byte(Math.sqrt(Math.max(0, v)))), byte(q.c[3])); sur.push(byte(q.c[4]), byte(q.c[5]), q.thin ? THIN : 0, byte(q.thin)); });
  const geo = new BufferGeometry(), put = (name, a, s, norm) => geo.setAttribute(name, new BufferAttribute(a, s, norm)); put('position', p, 3, false); put('normal', nor, 2, true); put('aColor', new Uint8Array(col), 4, true); put('aSurf', new Uint8Array(sur), 4, true); put('aSkin', skin, 4, false); geo.setIndex(new BufferAttribute(F, 1)); geo.userData.levels = levels.map((l, i) => l.left.length * 3 + E[i].length); return geo;
}

/** Masaüstünün (high) uzak malzemesi: aynı ağ, üç boyutlu dünyanın kendi ışıkları. */
function deskFar(bone, root, show) {
  const m = new MeshStandardMaterial({ side: 2, transparent: true, forceSinglePass: true }); m.onBeforeCompile = s => {
    s.uniforms.uBone = bone; s.uniforms.uRoot = root; s.uniforms.uShow = show; const O = 'vec3 octN(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.); v.x += v.x >= 0. ? -t : t; v.y += v.y >= 0. ? -t : t; return normalize(v); }';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aColor, aSurf, aSkin; uniform vec4 uBone[${FAR_BONES * 3}], uRoot[6]; varying vec4 vC; varying vec3 vS; varying float vThin; ${O}`)
      .replace('#include <beginnormal_vertex>', 'int bi = int(aSkin.x) * 3, bj = int(aSkin.y) * 3; float bw = aSkin.z / 255.; vec4 bx = mix(uBone[bj], uBone[bi], bw), by = mix(uBone[bj + 1], uBone[bi + 1], bw), bz = mix(uBone[bj + 2], uBone[bi + 2], bw); vec3 on = octN(normal.xy), oq = vec3(dot(bx.xyz, on), dot(by.xyz, on), dot(bz.xyz, on)); int br = bi < 51 ? 0 : 3; vec3 objectNormal = vec3(dot(uRoot[br].xyz, oq), dot(uRoot[br + 1].xyz, oq), dot(uRoot[br + 2].xyz, oq));')
      .replace('#include <begin_vertex>', 'vec4 op = vec4(position, 1.); op.xyz = vec3(dot(bx, op), dot(by, op), dot(bz, op)); vec3 transformed = vec3(dot(uRoot[br], op), dot(uRoot[br + 1], op), dot(uRoot[br + 2], op)); vC = vec4(aColor.rgb * aColor.rgb, aColor.a); vS = vec3(aSurf.xy, .35 + .65 * aSkin.w / 255.); vThin = aSurf.z > .99 ? 1. - aSurf.w : 1.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying vec3 vS; varying float vThin; uniform float uShow;').replace('#include <map_fragment>', 'diffuseColor = vec4(vC.rgb, uShow * vThin);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vC.a, .2, vS.y * .6);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.x;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vS.z; reflectedLight.indirectSpecular *= vS.z;');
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
