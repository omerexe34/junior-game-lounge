import * as THREE from 'three';
import cover from '../../assets/duvar.webp';
import { picture } from '../core/crate.js';
import { onceTexture } from '../core/release.js';
import { muralDesk, muralLite } from './lite-mural.js';
import { phonePath } from './materials.js';
import { ATLAS, YER } from './mural-atlas.js';
import { keep } from './pismis.js';
import { STEP } from './textures.js';
import { PIERS, murals, planHouses } from './town-houses.js';
import { STAIRS, cliffs, layoutStair } from './town-plan.js';
/**
 * Sokak sanatı şenliği: evlerin boş yan duvarlarındaki, set duvarlarındaki resimler ve Büyük Merdiven'in alınlarına boyanmış resim.
 * Bütün şehrin resimleri tek ağ, tek malzeme, tek çizimdir (lite-mural.js). Resmin kendisi assets/duvar.webp atlasındadır, onu tools/resim.mjs boyar.
 * Bir resim şehirde yalnız bir kez görünür: her duvarın resmi bir olaydır, yer tarif ederken adıyla söylenir.
 */

/** Resimlerin huyu. uzar: iki yana kendi zeminiyle en çok bu kadar sürer (kendi enine oranla), kirp: yanlardan en çok bu kadarı kesilir, renk: yan yana gelmemesi gereken renk ailesi, serbest: zeminsiz, duvarın rengi üstünde. */
const HUY = {
  dalga: { uzar: 0.4, kirp: 0.06, renk: 'sari' }, balina: { uzar: 0.3, kirp: 0.02, renk: 'gece' }, kedi: { uzar: 0.6, kirp: 0.03, renk: 'yesil' }, ahtapot: { uzar: 0.35, kirp: 0.02, renk: 'yesil' },
  eller: { uzar: 0, kirp: 0.2, renk: 'sicak' }, bitki: { uzar: 0.02, kirp: 0.2, renk: 'orman' }, dagel: { uzar: 0.6, kirp: 0.04, renk: 'sari' }, gunes: { uzar: 0.35, kirp: 0.03, renk: 'mavi' },
  kuslar: { serbest: true, renk: 'acik' }, limon: { uzar: 0.35, kirp: 0.02, renk: 'mavi' }, migfer: { uzar: 0.3, kirp: 0.03, renk: 'sicak' },
  ride: { uzar: 0.1, renk: 'pembe' }, up: { uzar: 0.1, kirp: 0.02, renk: 'acik' }, fener: { uzar: 0.1, renk: 'gece' }, balik: { uzar: 0.1, kirp: 0.02, renk: 'sicak' }, ucan: { uzar: 0.1, kirp: 0.03, renk: 'mavi' }, karo: { renk: 'acik' },
};
const PAY = 0.32; // resmin tırtıklı dış kenarının eni (m)

/** Set duvarlarının önü açık parçaları: ev, merdiven, dolgu ayağı durmayan yerler. Üst silme ile kaide arası boyanır. */
function setler() {
  const out = [], evler = planHouses(); for (const e of cliffs(5)) {
    if (e.yLow < 2) continue; const eksen = e.axis, lo = eksen ? e.z0 : e.x0, hi = eksen ? e.z1 : e.x1, n = e.nx + e.nz, onu = n > 0 ? [e.c - 0.2, e.c + 2.6] : [e.c - 2.6, e.c + 0.2], cut = [];
    const kes = (x, z, w, d, y0, y1) => { if (y0 > e.y - 0.8 || y1 < e.yLow + 0.8) return; const [a, p, b, q] = eksen ? [z, d, x, w] : [x, w, z, d]; if (b + q / 2 > onu[0] && b - q / 2 < onu[1]) cut.push([a - p / 2 - 0.3, a + p / 2 + 0.3]); };
    for (const s of STAIRS) for (const p of layoutStair(s)) { const c = Math.abs(Math.cos(p.yaw)), k = Math.abs(Math.sin(p.yaw)), w = p.r ? p.r * 2 : p.w + 0.7, l = p.r ? p.r * 2 : p.len; kes(p.x, p.z, c * w + k * l, k * w + c * l, p.yBot ?? p.y, (p.yTop ?? p.y) + 0.5); }
    for (const h of evler) kes(h.x, h.z, h.w, h.d, h.y, h.y + h.floors * 3); for (const p of PIERS) kes(p.x, p.z, p.w, p.d, p.y0, p.y1);
    cut.sort((a, b) => a[0] - b[0]); let p = lo; for (const [a, b] of [...cut, [hi, hi]]) { if (a - p > 4) out.push(duvar(e, p + 0.3, Math.min(a, hi) - 0.3)); p = Math.max(p, b); }
  } return out;
}
/** Set duvarının [a, b] parçası. o: dışarıdan bakınca sol alt köşe, r: sağa, t: yukarı. u0, v0: duvar dokusunun o köşedeki yeri (town-masonry.js face ile aynı kural). */
function duvar(e, a, b) {
  const y0 = e.yLow + 0.55, sol = e.nz > 0 || e.nx < 0 ? a : b; return { o: [e.axis ? e.c : sol, y0, e.axis ? sol : e.c], r: [e.nz, 0, -e.nx], t: [0, 1, 0], n: [e.nx, 0, e.nz], w: b - a, h: e.y - 0.75 - y0, u0: e.nx > 0 ? 2 * e.z1 - b : sol, v0: y0, kat: 'stoneWall', deger: 0 };
}
/** Evlerin resme ayrılmış yan duvarları; en çok görülenden başlar. */
const evDuvari = m => ({ o: [m.x - m.nz * m.w / 2, m.y0, m.z + m.nx * m.w / 2], r: [m.nz, 0, -m.nx], t: [0, 1, 0], n: [m.nx, 0, m.nz], w: m.w, h: m.h, u0: -m.w / 2, v0: m.y0 - m.house.y, kat: m.house.wall, deger: 0 });

/** Resmin duvardaki yeri: { sol, alt, boy, X0, X1, Y0, Y1 } metre; uymuyorsa null. ceza: ne kadar uzatıldı ya da kesildi. */
function yerlestir(ad, w, h) {
  const { uzar = 0, kirp = 0, serbest } = HUY[ad], [, , pw, ph] = YER[ad], A = pw / ph; let boy = h, en = A * h;
  if (serbest) { boy = Math.min(h, w / A); en = boy * A; return { sol: (w - en) / 2, alt: (h - boy) / 2, boy, X0: (w - en) / 2, X1: (w + en) / 2, Y0: (h - boy) / 2, Y1: (h + boy) / 2, kenar: 0, ceza: Math.abs(Math.log(A * h / w)) * 0.7 }; }
  if (en * (1 - 2 * kirp) > w) { boy = w / (A * (1 - 2 * kirp)); en = A * boy; } const X = Math.min(w, en * (1 + uzar)), X0 = (w - X) / 2; return { sol: (w - en) / 2, alt: 0, boy, X0, X1: X0 + X, Y0: 0, Y1: boy, kenar: PAY, ceza: Math.abs(Math.log(en / w)) + (1 - boy / h) * 1.6 };
}

/** Hangi resim hangi duvarda. Önce en değerli duvar, ona en iyi oturan resim; aynı renk ailesinden iki resim yan yana gelmez. */
export function planMurals() {
  const D = [...murals().map((m, i) => ({ ...evDuvari(m), deger: 40 - i })), ...setler().map(s => ({ ...s, deger: Math.min(30, s.w * s.h * 0.22) }))].sort((a, b) => b.deger - a.deger), bos = new Set(Object.keys(HUY)), out = [], orta = s => [s.o[0] + s.r[0] * s.w / 2, s.o[2] + s.r[2] * s.w / 2];
  for (const s of D) {
    let en = 0.62, sec = null; const [x, z] = orta(s); if (out.some(q => Math.hypot(q.x - x, q.z - z) < 16)) continue;
    for (const ad of bos) { const y = yerlestir(ad, s.w, s.h), c = y.ceza + (out.some(q => HUY[q.ad].renk === HUY[ad].renk && Math.hypot(q.x - x, q.z - z) < 55) ? 0.5 : 0); if (c < en) { en = c; sec = { ad, ...y, s, x, z }; } }
    if (sec) { bos.delete(sec.ad); out.push(sec); }
  } return out;
}

// ---------------------------------------------------------------- ağ
class Ag {
  constructor(layers) { Object.assign(this, { layers, position: [], normal: [], art: [], uv: [], info: [], index: [] }); }
  /** s duvarına resim levhası: [X0..X1] x [Y0..Y1] boyanır; resmin sol alt köşesi (sol, alt), boyu boy. Dışında kalan yerde resmin kenar rengi sürer. */
  levha(s, ad, { sol, alt, boy, X0, X1, Y0, Y1, kenar = 0, yas = 0.4, ayna = false }) {
    const [px, py, pw, ph] = YER[ad], en = boy * pw / ph, bol = (a, b, ...ara) => { const p = [a, ...ara.filter(v => v > a + 0.01 && v < b - 0.01), b].sort((x, y) => x - y), out = [p[0]]; for (let i = 1; i < p.length; i++) { const n = Math.ceil((p[i] - p[i - 1]) / 4.5); for (let k = 1; k <= n; k++) out.push(p[i - 1] + (p[i] - p[i - 1]) * k / n); } return out.filter((v, i) => !i || v - out[i - 1] > 1e-3); };
    const xs = bol(X0, X1, X0 + kenar, X1 - kenar, sol, sol + en), ys = bol(Y0, Y1, Y0 + kenar, Y1 - kenar, alt, alt + boy), o = this.position.length / 3, U = X => { const u = Math.min(1, Math.max(0, (X - sol) / en)); return (px + 0.5 + (ayna ? 1 - u : u) * (pw - 1)) / ATLAS[0]; }, V = Y => (py + 0.5 + (1 - Math.min(1, Math.max(0, (Y - alt) / boy))) * (ph - 1)) / ATLAS[1];
    for (const Y of ys) for (const X of xs) { const e = kenar ? Math.min(1, Math.min(X - X0, X1 - X, Y - Y0, Y1 - Y) / kenar) : 1; this.kose(s, X, Y, U(X), V(Y), e, yas, 0.86 + 0.14 * Math.min(1, (s.v0 + Y - (s.kat === 'stoneWall' ? s.o[1] : 0)) / 2.6)); }
    this.ag(o, xs.length, ys.length);
  }
  kose(s, X, Y, u, v, e, yas, ton) { for (let i = 0; i < 3; i++) this.position.push(s.o[i] + s.r[i] * X + s.t[i] * Y + s.n[i] * 0.012); this.normal.push(...s.n.map(q => Math.round(q * 127)), 1); this.art.push(u, v); this.uv.push(s.u0 + X, s.v0 + Y); this.info.push(Math.round(Math.max(0, e) * 255), Math.round(yas * 255), Math.round(ton * 255), this.layers[s.kat]); }
  ag(o, nx, ny) { for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = o + j * nx + i, d = a + nx; this.index.push(a, a + 1, d + 1, a, d + 1, d); } }
  bitir() { return { position: new Float32Array(this.position), normal: new Int8Array(this.normal), art: new Float32Array(this.art), uv: new Float32Array(this.uv), info: new Uint8Array(this.info), index: new Uint16Array(this.index) }; }
}

/** Büyük Merdiven'in alnı: üstten step. basamağın [x0, x1] parçası (0..1, denizden bakınca soldan sağa) resmin neresini taşır. Dönen [u0, v0, u1, v1] atlastadır, v0 üst kenar. */
export function gradePicture(step, steps, x0 = 0, x1 = 1) { const [x, y, w, h] = YER.buyuk; return [(x + 0.5 + x0 * (w - 1)) / ATLAS[0], (y + h * step / steps) / ATLAS[1], (x + 0.5 + x1 * (w - 1)) / ATLAS[0], (y + h * (step + 1) / steps) / ATLAS[1]]; }
/** Resmin sırası basamağın alnıdır: aşağıdan ve denizden bakınca alınlar üst üste gelir, resim tamamlanır. */
function buyukMerdiven(G) {
  const kol = layoutStair(STAIRS.find(s => s.id === 'c1')).filter(p => p.kind === 'flight'), toplam = kol.reduce((n, p) => n + p.steps, 0), N = 8, [r0, r1] = STEP[0].riser; let i = 0;
  for (const p of kol) for (let j = 0; j < p.steps; j++, i++) {
    const c = Math.cos(p.yaw), n = Math.sin(p.yaw), w = p.w - 0.04, z = -p.len / 2 + (j + 1) * p.run, y = p.yTop - (j + 1) * p.rise, o = G.position.length / 3, s = { o: [p.x - c * w / 2 + n * z, y, p.z + n * w / 2 + c * z], r: [c, 0, -n], t: [0, 1, 0], n: [n, 0, c], u0: -w / 2, v0: r0, kat: 'step' };
    for (const k of [1, 0]) for (let q = 0; q <= N; q++) { const [u, v0, , v1] = gradePicture(i, toplam, q / N); G.kose(s, w * q / N, (1 - k) * p.rise, u, k ? v1 : v0, 1, 0.3, 1); G.uv[G.uv.length - 1] = k ? r0 : r1; }
    G.ag(o, N + 1, 2);
  }
}

function resimAtlasi(level) {
  const t = new THREE.Texture(); t.flipY = false; t.name = 'duvar resimleri'; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = level === 'low' ? 2 : 4; t.premultiplyAlpha = false; t.ready = Promise.resolve(); // renk önceden alfayla çarpılı gelir: süzme kenara koyu çizgi bulaştırmaz
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return t; const o = { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', ...(level === 'low' && { resizeWidth: ATLAS[0] / 2, resizeHeight: ATLAS[1] / 2, resizeQuality: 'high' }) };
  t.ready = picture(cover).then(b => createImageBitmap(b, o)).then(b => { t.image = b; t.needsUpdate = true; }, e => { console.warn('duvar resimleri açılamadı:', e.message); t.bozuk = true; }); return onceTexture(t);
}

/** Resimleri sahneye koyar. hot: pişmiş dünya (pismis.js). Dönen ready: atlas çözüldü; ilk çizimden önce beklenir. */
export function createMurals({ scene, mats, quality }, hot = null) {
  let d = hot?.duvar; if (!d) { const G = new Ag(mats.uber.userData.layers); buyukMerdiven(G); for (const q of planMurals()) G.levha(q.s, q.ad, q); d = keep('duvar', G.bitir()); }
  const g = new THREE.BufferGeometry(), art = resimAtlasi(quality.level), at = (ad, a, n, unit) => g.setAttribute(ad, new THREE.BufferAttribute(a, n, !!unit)); at('position', d.position, 3); at('normal', d.normal, 4, true); at('art', d.art, 2); at('uv', d.uv, 2); at('info', d.info, 4, true); g.setIndex(new THREE.BufferAttribute(d.index, 1));
  if (!phonePath()) { const c = new Uint8Array(d.info.length).fill(208); for (let i = 3; i < c.length; i += 4) c[i] = d.info[i]; at('color', c, 4, true); } // masaüstünün duvar malzemesi katmanı köşe renginden okur
  const mesh = new THREE.Mesh(g, phonePath() ? muralLite(mats.uber, art) : muralDesk(mats.uber, art)); mesh.name = 'resim'; mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.matrixAutoUpdate = false; scene.add(mesh); // saydamların ilki: öteki saydamlar (çiçek gölgesi, cam) onun üstüne gelir
  return { mesh, ready: art.ready.then(() => { if (art.bozuk) mesh.visible = false; }) };
}
