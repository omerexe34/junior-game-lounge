import * as THREE from 'three';
import cover from '../../assets/duvar.webp';
import { picture } from '../core/crate.js';
import { onceTexture } from '../core/release.js';
import { TON, muralDesk, muralLite } from './lite-mural.js';
import { phonePath } from './materials.js';
import { ATLAS, YER } from './mural-atlas.js';
import { golgede, gradePicture, planAll } from './mural-plan.js';
import { keep } from './pismis.js';
import { STEP } from './textures.js';
import { STAIRS, layoutStair } from './town-plan.js';
/**
 * Duvar resimlerinin çizimi: evlerin yan duvarları, set duvarları, afişler, şablonlar ve Büyük Merdiven'in alınlarındaki dev resim. Yerleri mural-plan.js seçer.
 * Bütün şehrin resimleri tek ağ, tek malzeme, tek çizimdir (lite-mural.js). Resmin kendisi assets/duvar.webp atlasındadır, onu tools/resim.mjs boyar.
 */
export { gradePicture };

// ---------------------------------------------------------------- ağ
/** İnen sürücü hep evlerin gölgede kalan kuzey yüzünü görür: oradaki resim bu kadar açık boyanır ki sönük durmasın. */
const GOLGE = 1.2;
class Ag {
  constructor(layers) { Object.assign(this, { layers, position: [], normal: [], art: [], uv: [], info: [], index: [] }); }
  /**
   * s duvarına resim levhası: [X0..X1] x [Y0..Y1] boyanır; resmin sol alt köşesi (sol, alt), boyu boy. Dışında kalan yerde resmin kenar rengi sürer. dis: tırtıklı kenarın ölçüldüğü dikdörtgen (karoda bütün örgü).
   * goz: şeritteki kaçıncı küçük resim. Dörtgenler 4,5 m'den büyük olmaz: ışık ve sis köşede hesaplanır.
   */
  levha(s, ad, { sol, alt, boy, X0, X1, Y0, Y1, kenar = 0, yas = 0.4, ayna = false, goz = 0, dis = [X0, X1, Y0, Y1] }) {
    let [px, py, pw, ph] = YER[ad]; if (goz) { pw /= 10; px += pw * (goz - 1); } const en = boy * pw / ph, bol = (a, b, ...ara) => { const p = [a, ...ara.filter(v => v > a + 0.01 && v < b - 0.01), b].sort((x, y) => x - y), out = [a]; for (let i = 1; i < p.length; i++) { const n = Math.ceil((p[i] - p[i - 1]) / 4.5); for (let k = 1; k <= n; k++) if (p[i] - p[i - 1] > 1e-3) out.push(p[i - 1] + (p[i] - p[i - 1]) * k / n); } return out; };
    const [d0, d1, d2, d3] = dis, xs = bol(X0, X1, d0 + kenar, d1 - kenar, sol, sol + en), ys = bol(Y0, Y1, d2 + kenar, d3 - kenar, alt, alt + boy), o = this.position.length / 3, tut = v => Math.min(1, Math.max(0, v)), U = X => { const u = tut((X - sol) / en); return (px + 0.5 + (ayna ? 1 - u : u) * (pw - 1)) / ATLAS[0]; }, V = Y => (py + 0.5 + (1 - tut((Y - alt) / boy)) * (ph - 1)) / ATLAS[1];
    for (const Y of ys) for (const X of xs) this.kose(s, X, Y, U(X), V(Y), kenar ? tut(Math.min(X - d0, d1 - X, Y - d2, d3 - Y) / kenar) : 1, yas, 0.88 + 0.12 * Math.min(1, Y / 2.4)); this.ag(o, xs.length, ys.length);
  }
  /** Planın bir satırı. Karo yan yana ve üst üste yinelenir, her ikincisi aynalanır ki örgü tekdüze durmasın. */
  resim(q) { if (!q.karo) return this.levha(q.s, q.ad, q); const dis = [q.X0, q.X1, q.Y0, q.Y1], b = q.boy; for (let j = 0, y = q.Y0; y < q.Y1 - 0.01; j++, y += b) for (let i = 0, x = q.X0; x < q.X1 - 0.01; i++, x += b) this.levha(q.s, q.ad, { ...q, sol: x, alt: y, X0: x, X1: Math.min(q.X1, x + b), Y0: y, Y1: Math.min(q.Y1, y + b), ayna: (i + j) % 2 > 0, dis }); }
  kose(s, X, Y, u, v, e, yas, ton) { const p = [0, 1, 2].map(i => s.o[i] + s.r[i] * X + (i === 1 ? Y : 0) + s.n[i] * 0.012); this.position.push(...p); this.normal.push(...s.n.map(q => Math.round(q * 127)), 1); this.art.push(u, v); this.uv.push(s.u0 + X, s.v0 + p[1] - s.o[1]); this.info.push(...[e, yas, ton * TON * (golgede(s) ? GOLGE : 1)].map(q => Math.round(Math.min(1, q) * 255)), this.layers[s.kat]); }
  ag(o, nx, ny) { for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = o + j * nx + i, d = a + nx; this.index.push(a, a + 1, d + 1, a, d + 1, d); } }
  bitir() { return { position: new Float32Array(this.position), normal: new Int8Array(this.normal), art: new Float32Array(this.art), uv: new Float32Array(this.uv), info: new Uint8Array(this.info), index: new Uint16Array(this.index) }; }
}

/** Resmin sırası basamağın alnıdır: aşağıdan ve denizden bakınca alınlar üst üste gelir, resim tamamlanır. */
function buyukMerdiven(G) {
  const kol = layoutStair(STAIRS.find(s => s.id === 'c1')).filter(p => p.kind === 'flight'), toplam = kol.reduce((n, p) => n + p.steps, 0), N = 8, [r0, r1] = STEP.boya; let i = 0;
  for (const p of kol) for (let j = 0; j < p.steps; j++, i++) {
    const c = Math.cos(p.yaw), n = Math.sin(p.yaw), w = p.w - 0.04, z = -p.len / 2 + (j + 1) * p.run, y = p.yTop - (j + 1) * p.rise, o = G.position.length / 3, s = { o: [p.x - c * w / 2 + n * z, y, p.z + n * w / 2 + c * z], r: [c, 0, -n], n: [n, 0, c], u0: -w / 2, v0: r0, kat: 'step' };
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
export function createMurals({ scene, mats, quality, ground }, hot = null) {
  let d = hot?.duvar; if (!d) { const G = new Ag(mats.uber.userData.layers); buyukMerdiven(G); for (const q of planAll(ground)) G.resim(q); d = keep('duvar', G.bitir()); }
  const g = new THREE.BufferGeometry(), art = resimAtlasi(quality.level), at = (ad, a, n, unit) => g.setAttribute(ad, new THREE.BufferAttribute(a, n, !!unit)); at('position', d.position, 3); at('normal', d.normal, 4, true); at('art', d.art, 2); at('uv', d.uv, 2); at('info', d.info, 4, true); g.setIndex(new THREE.BufferAttribute(d.index, 1));
  if (!phonePath()) { const c = new Uint8Array(d.info.length).fill(208); for (let i = 3; i < c.length; i += 4) c[i] = d.info[i]; at('color', c, 4, true); } // masaüstünün duvar malzemesi katmanı köşe renginden okur
  const mesh = new THREE.Mesh(g, phonePath() ? muralLite(mats.uber, art) : muralDesk(mats.uber, art)); mesh.name = 'resim'; mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.matrixAutoUpdate = false; scene.add(mesh); // saydamların ilki: öteki saydamlar (çiçek gölgesi, cam) onun üstüne gelir
  return { mesh, ready: art.ready.then(() => { if (art.bozuk) mesh.visible = false; }) };
}
