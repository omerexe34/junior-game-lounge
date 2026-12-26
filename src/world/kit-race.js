import { ayak, lev } from './kit-sculpt.js';
/**
 * Kasabanın yarışı ve sokağın üstü: seyirci, fotoğrafçı, bariyer, saman balyası, minder, çadır, şişme tak, kâğıt fener, açık şemsiye. Yeri ve düzeni town-race.js ile town-overhead.js'tedir;
 * bezler (başlık, pano, şerit, yelken) burada değil, oyun tarafında çizilir (game/race-cloth.js). Taban y=0, ön +z. Kademeler elle yontulmuştur ve 24'ün katı üçgendir (swarm.js parçası).
 */
const KOYU = '#23292b', CELIK = '#aeb4b6', TINT = { tint: 1, gloss: 0.08 };

/** Kişiler. kol: iki kolun [omuz, dirsek, el] noktaları (sol +x; sağı verilmezse solun aynasıdır); esya: elindeki. */
const KISI = [
  { pant: '#31435e', sac: '#2c1d14', ten: '#d9a27c', kol: [[[0.19, 1.37, 0], [0.27, 1.12, 0.12], [0.03, 1.22, 0.33]]] }, // alkışlıyor
  { pant: '#c9b48a', sac: '#6b4426', ten: '#e0ae88', kol: [[[0.19, 1.38, 0], [0.4, 1.58, 0.05], [0.36, 1.9, 0.1]]], sapka: '#c8302a' }, // iki kolu havada
  { pant: '#2b2f38', sac: '#1d1512', ten: '#b77f58', kol: [[[0.18, 1.37, 0], [0.25, 1.2, 0.2], [0.05, 1.56, 0.34]]], esya: 'telefon' }, // telefonla çekiyor
  { pant: '#4a3d58', sac: '#d8b26a', ten: '#e6b896', kol: [[[0.19, 1.38, 0], [0.33, 1.66, 0.04], [0.27, 1.95, 0.08]], [[-0.19, 1.37, 0], [-0.33, 1.14, -0.06], [-0.17, 0.98, 0.1]]], esya: 'flama' }, // flama sallıyor
  { pant: '#6b7a4a', sac: '#3a2417', ten: '#8a5a3c', kol: [[[0.19, 1.37, 0], [0.38, 1.14, -0.04], [0.16, 0.98, 0.08]]], sapka: '#f0e4c4', genis: true }, // eli belinde, hasır şapkalı
  { pant: '#3f6b86', sac: '#8a4a22', ten: '#e3b08c', kol: [[[0.19, 1.38, 0], [0.36, 1.6, 0.06], [0.42, 1.88, 0.12]]], boy: 0.72 }, // çocuk
  { pant: '#31435e', sac: '#2c1d14', ten: '#c98f6b', kol: [[[0.19, 1.37, 0], [0.27, 1.12, 0.12], [0.03, 1.22, 0.33]]], otur: true }, // tribünde alkışlıyor
  { pant: '#8a7a5c', sac: '#54321d', ten: '#e0ae88', kol: [[[0.19, 1.38, 0], [0.36, 1.62, 0.05], [0.3, 1.94, 0.1]]], otur: true, sapka: '#1747a6' }, // tribünde kolları havada
];
/** Seyirci: yakın 144, orta 72, uzak 48 üçgen. Gövde hafifçe, eller belirgin salınır (rüzgârla aynı dalga): kalabalık donmuş durmaz. */
function kisi(S, far, { pant, sac, ten, kol, sapka, genis, esya, otur, boy = 1 }) {
  const dy = otur ? -0.42 : 0, sade = far === 2, n = sade || (far && otur) ? 4 : far ? 5 : 6, at = (z = 0, a = 1, b = 1) => S.at(0, dy * boy, z * boy, 0, 0, 0, a * boy, boy, b * boy), P = p => [p[0] * boy, (p[1] + dy) * boy, p[2] * boy];
  const levha = (a, d, w0, w1) => lev(S, [a[0] - w0, a[1], a[2]], [a[0] + w0, a[1], a[2]], [d[0] + w1, d[1], d[2]], [d[0] - w1, d[1], d[2]]);
  for (const e of [-1, 1]) { // bacaklar
    S.brush(pant, { gloss: 0.06 }).at(); const x = e * 0.09 * boy;
    if (otur) { const a = [e * 0.1 * boy, 0.48 * boy, 0.02], d = [e * 0.11 * boy, 0.49 * boy, 0.42 * boy], f = [d[0], 0.02, 0.44 * boy]; if (far) { levha(a, d, 0.06, 0.055); if (!sade) levha(f, d, 0.045, 0.055); } else S.beam(...a, ...d, 0.13, 0.13, false).beam(...d, ...f, 0.1, 0.1, false); continue; }
    if (far) { ayak(S, x, 0, 0, 0.92 * boy, 0.13 * boy, e); continue; }
    S.at(x, 0, 0, 0, 0, 0, boy).lathe([[0.052, 0.05], [0.085, 0.9]], 4); S.brush('#e9e6df').box(-0.045, 0.045, 0, 0.075, -0.07, 0.13, 'bk');
  }
  S.brush('#ffffff', { ...TINT, sway: 0.012 }); at(0, 1.2, 0.74).grad(0.82, 1).lathe(sade ? [[0.15, 0.85], [0.2, 1.37], [0.07, 1.5]] : [[0.15, 0.85], [0.178, 1.36], [0.055, 1.5]], n).grad(); // gövde
  S.brush(ten, { gloss: 0.1, sway: 0.018 }); at(0.012).lathe(sade ? [[0, 1.47], [0.112, 1.58], [0.115, 1.67]] : far ? [[0, 1.46], [0.09, 1.56], [0.094, 1.68]] : [[0, 1.46], [0.086, 1.56], [0.092, 1.66], [0, 1.76]], far ? n : 6); // baş
  S.brush(sapka || sac, { gloss: 0.1, sway: 0.018 }); at(sapka ? 0.004 : -0.016).lathe(sade ? [[genis ? 0.24 : 0.128, 1.65], [0, 1.82]] : genis ? [[0.22, 1.66], [0.1, 1.71], [0, 1.8]] : [[0.106, 1.62], [0.098, 1.72], [0, 1.8]], n); // saç ya da şapka
  for (const e of [0, 1]) {
    const [a, d, b] = (kol[e] || kol[0].map(p => [-p[0], p[1], p[2]])).map(P), w = 0.05 * boy; S.at();
    if (sade) { S.brush(ten, { sway: 0.05 }).tri3([a[0], a[1] + w, a[2]], [a[0], a[1] - 0.1, a[2]], b).tri3(b, [a[0], a[1] - 0.1, a[2]], [a[0], a[1] + w, a[2]]); continue; }
    if (far) { S.brush('#ffffff', { ...TINT, sway: 0.02 }); lev(S, [a[0], a[1] - w, a[2]], [d[0], d[1] - w, d[2]], [d[0], d[1] + w, d[2]], [a[0], a[1] + w, a[2]]); S.brush(ten, { sway: 0.045 }).tri3([d[0], d[1] - w, d[2]], b, [d[0], d[1] + w, d[2]]).tri3([d[0], d[1] + w, d[2]], b, [d[0], d[1] - w, d[2]]); continue; }
    S.brush('#ffffff', { ...TINT, sway: 0.02 }).beam(...a, ...d, 0.075 * boy, 0.075 * boy, false); S.brush(ten, { gloss: 0.1, sway: 0.045 }).beam(...d, ...b, 0.06 * boy, 0.06 * boy, true);
  }
  S.at(); if (esya === 'telefon' && !far) S.brush('#15181b', { gloss: 0.8, sway: 0.045 }).box(-0.085, 0.085, 1.54, 1.63, 0.34, 0.355);
  if (esya === 'flama') { const [x, y, z] = P(kol[0][2]), h = far ? 0.46 : 0.62; if (!far) { S.brush('#ffffff', { gloss: 0.2, sway: 0.06 }); lev(S, [x - 0.012, y - 0.1, z], [x + 0.012, y - 0.1, z], [x + 0.012, y + h, z], [x - 0.012, y + h, z]); } S.brush('#ffb21c', { sway: 0.2 }); const A = [x, y + h, z], B = [x, y + h - 0.38, z], C = [x + 0.62, y + h - 0.19, z]; S.tri3(B, C, A).tri3(A, C, B); }
}
/** Fotoğrafçı: tek dizinin üstünde, uzun beyaz mercekle. Turuncu basın yeleği. */
function fotografci(S, far) {
  const pant = '#2e333b', yelek = '#ff7a1a', ten = '#d9a27c', kol = e => [[e * 0.19, 0.96, 0.02], [e * 0.24, 0.74, 0.2], [e * 0.05, 0.98, 0.36]];
  if (far) {
    S.at().brush(pant); lev(S, [-0.17, 0.04, 0.2], [0.17, 0.04, 0.26], [0.14, 0.52, -0.06], [-0.14, 0.52, -0.06]); S.brush(yelek).at(0, 0.44, -0.1, 0, 0.2, 0, 1.15, 1, 0.8).lathe([[0.17, 0], [0.18, 0.42], [0, 0.62]], 3); S.brush('#1d1512').at(0, 0, 0.06).lathe([[0, 1], [0.11, 1.15], [0, 1.3]], 3).brush('#ece8df', { gloss: 0.5 }).at(0, 1.08, 0.3, 0, Math.PI / 2).lathe([[0.05, 0], [0.075, 0.36]], 3); return;
  }
  S.at().brush(pant, { gloss: 0.06 }).beam(0.1, 0.5, -0.08, 0.14, 0.52, 0.3, 0.14, 0.14, false).beam(0.14, 0.52, 0.3, 0.14, 0.05, 0.27, 0.1, 0.1, false).beam(-0.1, 0.48, -0.08, -0.13, 0.08, 0.12, 0.14, 0.14, false).beam(-0.13, 0.08, 0.12, -0.13, 0.07, -0.32, 0.1, 0.1, false);
  S.brush(yelek, { gloss: 0.1 }).at(0, 0.44, -0.1, 0, 0.2, 0, 1.15, 1, 0.78).lathe([[0.155, 0], [0.18, 0.42], [0.06, 0.6]], 6); S.brush('#f4f1e8').at(0, 0.44, -0.1, 0, 0.2).rect(-0.09, 0.09, 0.2, 0.34, 0.142); S.brush(ten).at(0, 0, 0.07).lathe([[0, 1], [0.086, 1.09], [0.092, 1.19], [0, 1.29]], 6); S.brush('#1d1512').at(0, 0, 0.056).lathe([[0.104, 1.15], [0.1, 1.24], [0, 1.32]], 6);
  S.at(); for (const e of [1, -1]) { const [a, d, b] = kol(e); S.brush('#5a6470').beam(...a, ...d, 0.075, 0.075, false).brush(ten).beam(...d, ...b, 0.06, 0.06, false); }
  S.brush('#17191c', { gloss: 0.5 }).box(-0.08, 0.08, 1.03, 1.15, 0.2, 0.31); S.at(0, 1.08, 0.31, 0, Math.PI / 2).brush('#f1ede4', { gloss: 0.5 }).lathe([[0.045, 0], [0.05, 0.18], [0.062, 0.3]], 8).brush('#17191c').lathe([[0.066, 0.3], [0.07, 0.42]], 8, { cap1: true }); S.at().contact(0.3, 0.75);
}

/** Çelik bariyer, 2.3 x 1.05 m; panosu bezdir. */
function bariyer(S) { S.at().brush(CELIK, { gloss: 0.6 }).beam(-1.15, 1.04, 0, 1.15, 1.04, 0, 0.045, 0.045, false); for (const x of [-1.1, 1.1]) { ayak(S, x, 0, 0.04, 1.04, 0.045, x); lev(S, [x - 0.03, 0.05, 0.3], [x + 0.03, 0.05, 0.3], [x + 0.03, 0.05, -0.3], [x - 0.03, 0.05, -0.3]); } }
/** Saman balyası, 1 m: iki sicimli. */
function balya(S, far) {
  S.at(0, 0, 0, Math.PI / 2).brush('#c9a865', { gloss: 0.02 }); if (far) { S.at().grad(0.72, 1).box(-0.5, 0.5, 0, 0.45, -0.24, 0.24, 'b'); return; }
  const p = [[-0.2, 0], [0.2, 0], [0.25, 0.06], [0.25, 0.4], [0.2, 0.46], [-0.2, 0.46], [-0.25, 0.4], [-0.25, 0.06]]; S.extrude(p, -0.5, 0.5); S.at(); for (let i = 0; i < 15; i++) { const a = -0.47 + (i * 0.37 % 0.72), l = 0.16 + (i * 0.13 % 0.16), h = 0.075 + (i * 0.083 % 0.32), z = -0.2 + (i * 0.071 % 0.38), w = 0.011 + (i % 3) * 0.006; S.brush(i % 2 ? '#e6cf92' : '#a07c3c', { gloss: 0 }).rect(a, a + l, h, h + w, 0.252).quad([a, 0.462, z + w], [a + l, 0.462, z + w], [a + l, 0.462, z - w], [a, 0.462, z - w]).quad([a + l, h, -0.252], [a, h, -0.252], [a, h + w, -0.252], [a + l, h + w, -0.252]); } S.brush('#8f6a2c', { gloss: 0.05 }).at(); for (const x of [-0.24, 0.24]) { S.rect(x - 0.02, x + 0.02, 0.04, 0.42, 0.254).quad([x - 0.02, 0.464, 0.22], [x + 0.02, 0.464, 0.22], [x + 0.02, 0.464, -0.22], [x - 0.02, 0.464, -0.22]).quad([x + 0.02, 0.04, -0.254], [x - 0.02, 0.04, -0.254], [x - 0.02, 0.42, -0.254], [x + 0.02, 0.42, -0.254]); } S.contact(0.2, 0.7);
}
/** Koruma minderi: köşeye, direğe, duvar ucuna dayanır. Boyanır; ortasında beyaz kuşak. */
function minder(S) { S.at(0, 0, 0, Math.PI / 2).brush('#ffffff', { tint: 1, gloss: 0.3 }).extrude([[-0.26, 0], [0.26, 0], [0.28, 0.5], [0.2, 0.98], [-0.2, 0.98], [-0.28, 0.5]], -0.75, 0.75); S.at().brush('#f6efe0', { gloss: 0.3 }); for (const f of [1, -1]) { const q = [[-0.75, 0.4, 0.284 * f], [0.75, 0.4, 0.284 * f], [0.75, 0.6, 0.27 * f], [-0.75, 0.6, 0.27 * f]]; S.quad(...(f > 0 ? q : q.reverse())); } }
/** Takım çadırı 3 x 3 m: boyanan örtü, altında örtülü masa. */
function cadir(S) {
  const a = 1.5, y = 2.2, h = 3.15, C = [[-a, a], [a, a], [a, -a], [-a, -a]]; S.at(); for (let i = 0; i < 4; i++) { const [x0, z0] = C[i], [x1, z1] = C[(i + 1) % 4], m = i % 2 ? 0.9 : 1; S.brush('#ffffff', { tint: 1, gloss: 0.12 }).tri3([x0, y, z0], [x1, y, z1], [0, h, 0], null, m).tri3([x1, y, z1], [x0, y, z0], [0, h, 0], null, 0.62).quad([x0, y - 0.28, z0], [x1, y - 0.28, z1], [x1, y, z1], [x0, y, z0], null, 0.92 * m); S.brush(CELIK, { gloss: 0.6 }); ayak(S, x0 * 0.98, z0 * 0.98, 0, y, 0.05, x0 * z0); }
  S.brush('#f4f1e8').grad(0.7, 1).box(-0.95, 0.95, 0, 0.78, -0.75, -0.1, 'b').grad();
}
/** Şişme tak: çerçeve ±5.2 m, altı 5.3 m boş. Şişkin dilimler ve dikişler halka halka; gövde boyanır, dilimlerin üçte biri krem. */
export const TAK = { x: 5.2, r: 0.55, y: 5.95 };
function sismeTak(S, far) {
  const { x: X, r, y: Y } = TAK, path = [[-X, 0], [-X, 1.5], [-X, 3], [-X, 4.3], [-X * 0.86, 5.45], [-X * 0.62, Y], [-X * 0.2, Y + 0.06], [X * 0.2, Y + 0.06], [X * 0.62, Y], [X * 0.86, 5.45], [X, 4.3], [X, 3], [X, 1.5], [X, 0]], n = far === 2 ? 5 : far ? 6 : 10, dilim = far ? [0, 1] : [0, 0.12, 0.5, 0.88, 1], boy = far ? [0.97, 0.97] : [0.86, 0.98, 1.03, 0.98, 0.86];
  for (let i = 0; i < path.length - 1; i++) { const [a, b] = [path[i], path[i + 1]], beyaz = i === 6 || i === 1 || i === 11; S.at().brush('#ffffff', { tint: beyaz ? 0 : 1, gloss: 0.42 }); if (beyaz) S.brush('#f6efe0', { gloss: 0.42 }); S.tube(dilim.map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0]), boy.map(k => k * r), n, false); }
}

// ---- Sokağın üstü
/** Kâğıt fener: y=0 ip, aşağı sarkar. Boyanır, gece kendi rengiyle yanar (glow .85: kit-mesh.js). */
function kagitFener(S, far) {
  S.at().brush('#ffffff', { tint: 1, gloss: 0.1, glow: 0.85, sway: 0.03 }); if (far) { S.lathe([[0.1, -0.52], [0.27, -0.3], [0.1, -0.08]], 5); S.brush(KOYU, { sway: 0.03 }); lev(S, [-0.02, -0.72, 0], [0.02, -0.72, 0], [0.02, 0, 0], [-0.02, 0, 0]); return; }
  S.lathe([[0.1, -0.52], [0.22, -0.44], [0.27, -0.3], [0.22, -0.16], [0.1, -0.08]], 7); S.brush(KOYU, { gloss: 0.3, sway: 0.03 }).lathe([[0.105, -0.09], [0.075, -0.03]], 5).lathe([[0.075, -0.57], [0.105, -0.51]], 5); S.brush('#ffb21c', { sway: 0.05 }); lev(S, [-0.025, -0.78, 0], [0.025, -0.78, 0], [0.012, -0.57, 0], [-0.012, -0.57, 0]);
}
/** Açık şemsiye, tepesinden asılı: y=0 ip. İki yüzü de görünür; altından bakınca güneş geçirir. */
function asiliSemsiye(S, far) {
  const n = far ? 6 : 8, r = 0.56, P = (i, q, y) => [Math.sin(i / n * 6.283185) * q, y, Math.cos(i / n * 6.283185) * q];
  for (let i = 0; i < n; i++) { const k = i % 2 ? 0.93 : 1.04, a = P(i, r, -0.34), b = P(i + 1, r, -0.34), c = [0, -0.05, 0]; S.at().brush('#ffffff', { tint: 1, gloss: 0.15, sway: 0.03 }); if (far) { S.tri3(a, b, c, null, k).tri3(b, a, c, null, k * 0.95); continue; } const d = P(i, r * 0.62, -0.14), e = P(i + 1, r * 0.62, -0.14); S.quad(a, b, e, d, null, k).tri3(d, e, c, null, k).tri3(b, a, [0, -0.1, 0], null, k * 0.95); }
  S.brush('#6b4a30', { sway: 0.03 }); if (!far) S.quad([-0.014, -0.78, 0], [0.014, -0.78, 0], [0.014, 0, 0], [-0.014, 0, 0]).quad([0.014, -0.78, 0], [-0.014, -0.78, 0], [-0.014, 0, 0], [0.014, 0, 0]);
}

/** İpe sarılı sarmaşık, 0.8 m: yaprak kümeleri ve bir ampul (gece yanar). */
function sarmasikDal(S, far) {
  const r = [[-0.34, 0.02, 0.07, '#4d7a35'], [-0.12, -0.05, -0.06, '#5f8c3d'], [0.1, 0.02, 0.06, '#45702f'], [0.32, -0.06, -0.05, '#699642']]; for (const [x, y, z, c] of far ? r.slice(1, 3) : r) { S.at(x, y, z, x * 9, 0.5, 0.3).brush(c, { gloss: 0.15, sway: 0.03 }); const k = far ? 0.3 : 0.2; lev(S, [-k, -0.17, 0], [k, -0.17, 0], [k * 0.8, 0.13, 0.05], [-k * 0.8, 0.13, 0.05]); if (!far) S.quad([-0.14, -0.1, 0.12], [0.15, -0.24, 0.1], [0.17, 0.02, -0.12], [-0.12, 0.08, -0.1]).quad([-0.12, 0.08, -0.1], [0.17, 0.02, -0.12], [0.15, -0.24, 0.1], [-0.14, -0.1, 0.12]); }
  S.at(0.02, -0.2, 0).brush('#ffe2a8', { gloss: 0.6, glow: 1, sway: 0.03 }).lathe([[0, -0.07], [0.055, 0], [0, 0.07]], far ? 4 : 5);
}

const P = (build, d, lod, o = {}) => ({ build, d, lod, far: true, keep: true, ...o }), TEK = (build, d) => ({ build, d, keep: true });
export const YARIS = {
  ...Object.fromEntries(KISI.map((k, i) => ['seyirci' + i, P((S, far) => kisi(S, far, k), 130, 14, { far2: true, shadow: false })])), fotografci: P(fotografci, 90, 14), bariyer: TEK(bariyer, 90), balya: P(balya, 110, 16), minder: TEK(minder, 110), cadir: TEK(cadir, 240),
  sismeTak: P(sismeTak, 420, 30, { far2: true }), kagitFener: P(kagitFener, 190, 16, { shadow: false }), asiliSemsiye: P(asiliSemsiye, 200, 20), sarmasikDal: P(sarmasikDal, 120, 18, { shadow: false }),
};
/** Seyirci türlerinin sayıları: ayakta duranlar ve tribünde oturanlar. */
export const AYAKTA = KISI.flatMap((k, i) => (k.otur ? [] : [i])), OTURAN = KISI.flatMap((k, i) => (k.otur ? [i] : []));

// ---- Marangoz işi yapılar (kit.js carve): çizim batch'e, çarpışma K'ya
/** Başlangıç takı: iki boyalı ahşap kule, aralarında kafes kiriş; başlık bezi kirişe gerilir. -z'den girilir. w: kulelerin arası (iç açıklık), top: kirişin altı. */
export function startGate(S, K, { w = 9, top = 3.45, colors: [mavi, beyaz, sari] = ['#1747a6', '#f6efe0', '#ffb21c'] }) {
  const a = 0.5, H = top + 1.35, X = w / 2 + a, t = 0.065;
  for (const s of [1, -1]) S.within(s * X, 0, 0, 0, () => {
    S.use('paint').brush(beyaz); for (const x of [-a, a]) for (const z of [-a, a]) S.box(x - t, x + t, -0.4, H, z - t, z + t, 'tb');
    const L = [1.2, (1.2 + top) / 2, top + 0.05, H - 0.08]; S.brush(mavi); for (const y of L) { for (const z of [-a, a]) S.box(-a - 0.1, a + 0.1, y - 0.075, y + 0.075, z + (z > 0 ? t : -t - 0.035), z + (z > 0 ? t + 0.035 : -t), z > 0 ? 'k' : 'f'); for (const x of [-a, a]) S.box(x + (x > 0 ? t : -t - 0.035), x + (x > 0 ? t + 0.035 : -t), y - 0.075, y + 0.075, -a, a, x > 0 ? 'rfk' : 'lfk'); }
    S.brush(beyaz); for (let i = 0; i < L.length - 1; i++) for (const e of [1, -1]) { const y0 = L[i] + 0.06, y1 = L[i + 1] - 0.06, q = i % 2 ? -1 : 1; lev(S, [-a * q, y0, e * (a + 0.02)], [(-a + 0.14) * q, y0, e * (a + 0.02)], [a * q, y1, e * (a + 0.02)], [(a - 0.14) * q, y1, e * (a + 0.02)]); lev(S, [e * (a + 0.02), y0, -a * q], [e * (a + 0.02), y0, (-a + 0.14) * q], [e * (a + 0.02), y1, a * q], [e * (a + 0.02), y1, (a - 0.14) * q]); }
    S.use('paint'); for (const [q, x0, z0, ry] of [[0, 0, a + t, 0], [1, 0, -a - t, Math.PI], [2, a + t, 0, Math.PI / 2], [3, -a - t, 0, -Math.PI / 2]]) S.within(x0, 0, z0, ry, () => { S.brush(mavi).rect(-a - t, a + t, 0.02, 1.13, 0.012); S.brush(beyaz); for (let i = 0; i < 3; i++) { const u = -a + 0.02 + i * 0.36; S.quad([u, 0.1, 0.018], [u + 0.17, 0.1, 0.018], [u + 0.3, 1.05, 0.018], [u + 0.13, 1.05, 0.018]); } }); // eğik çizgili etek levhası
    S.brush(sari).box(-a - 0.16, a + 0.16, H, H + 0.09, -a - 0.16, a + 0.16); S.use('fx').brush('#c99a35', { gloss: 0.9 }).at(0, H + 3.05, 0).blob(0.07, 0.07, 0.07, { detail: 0 }).at().brush('#f4f1e8', { gloss: 0.6 }).cyl(0.045, 0.028, H, H + 3, 6); K.solid(s * X, 0, 2 * a + 0.2, 2 * a + 0.2, -0.4, H, 'wood', 0, 0, true); // K gövdenin çerçevesindedir, within onu kaydırmaz
  });
  S.at().use('paint').brush(beyaz); for (const z of [-0.2, 0.2]) for (const y of [top + 0.06, top + 1.24]) S.box(-w / 2, w / 2, y - 0.06, y + 0.06, z - 0.05, z + 0.05, 'lr');
  S.brush(mavi); const n = Math.round(w / 1.1); for (let i = 0; i < n; i++) { const x0 = -w / 2 + w * i / n, x1 = x0 + w / n, q = i % 2; lev(S, [x0, q ? top + 1.24 : top + 0.06, 0], [x0 + 0.12, q ? top + 1.24 : top + 0.06, 0], [x1, q ? top + 0.06 : top + 1.24, 0], [x1 - 0.12, q ? top + 0.06 : top + 1.24, 0]); }
  S.use('paint'); const kat = [0.32, 0.62, 0.92, 1.22, 0.92, 0.62, 0.32], u = 0.62; kat.forEach((h, i) => { S.brush(i % 2 ? sari : i === 3 ? '#e8402c' : mavi).box((i - 3.5) * u, (i - 2.5) * u, top + 1.3, top + 1.3 + h * 0.85, -0.09, 0.09, 'b'); }); // tepesinde şehrin basamakları
  return { top: H, header: [w / 2 - 0.05, top + 1.18, 1.08], pole: H + 2.9 };
}
/** Tribün: +z piste bakar, sıralar arkaya doğru yükselir. l: boy, rows: sıra. Dönen: oturma yerleri [x, y, z]. */
export function grandstand(S, K, { l = 9, rows = 3, colors: [a, b] = ['#173a6b', '#ffb21c'] }) {
  const D = 0.78, seats = [], y = i => 0.42 + i * 0.4, z = i => -i * D; S.at();
  for (let i = 0; i < rows; i++) {
    const Y = y(i), Z = z(i); S.use('paint').brush(i % 2 ? b : a).rect(-l / 2, l / 2, i ? y(i - 1) : 0, Y, Z + 0.02); S.use('plank').brush('#f0dcb8').box(-l / 2, l / 2, Y - 0.04, Y, Z - D, Z + 0.06, 'kb'); K.solid(0, Z - D / 2 + 0.03, l, D + 0.06, 0, Y, 'wood');
    for (let k = 0; k < Math.floor(l / 0.66); k++) seats.push([-l / 2 + 0.45 + k * 0.66, Y, Z - 0.3]);
  }
  const Y = y(rows - 1), Z = z(rows - 1) - D, h = 1; S.use('wood').brush('#f6efe0'); for (let x = -l / 2; x <= l / 2 + 0.01; x += l / 4) S.box(x - 0.05, x + 0.05, 0, Y + h, Z - 0.1, Z, 'b'); S.brush(b).box(-l / 2 - 0.05, l / 2 + 0.05, Y + h - 0.05, Y + h + 0.05, Z - 0.12, Z + 0.02); K.solid(0, Z - 0.05, l + 0.1, 0.12, 0, Y + h, 'wood', 0, 0, true);
  S.use('paint').brush(a); for (const e of [1, -1]) for (let i = 0; i < rows; i++) { const x = e * l / 2, q = [[x, 0, z(i) + 0.02], [x, 0, z(i) - D], [x, y(i), z(i) - D], [x, y(i), z(i) + 0.02]]; S.quad(...(e > 0 ? q : q.reverse())); } // yan yüzler
  return { seats, back: [Z - 0.13, Y + h - 0.06, l] };
}
/** Kürsü: 2 - 1 - 3. */
export function podium(S, K, { colors: [a, b] = ['#173a6b', '#ffb21c'] } = {}) {
  const N = { 1: [[-0.05, 0.05, 0, 0.42]], 2: [[-0.13, 0.13, 0.34, 0.42], [0.05, 0.13, 0.2, 0.34], [-0.13, 0.13, 0.17, 0.25], [-0.13, -0.05, 0.08, 0.17], [-0.13, 0.13, 0, 0.08]], 3: [[-0.13, 0.13, 0.34, 0.42], [0.05, 0.13, 0.08, 0.34], [-0.08, 0.05, 0.17, 0.25], [-0.13, 0.13, 0, 0.08]] };
  for (const [x, h, n] of [[1.05, 0.55, 2], [0, 0.85, 1], [-1.05, 0.35, 3]]) { S.at().use('paint').brush(n === 1 ? b : a).box(x - 0.52, x + 0.52, 0, h, -0.4, 0.4, 'b'); S.brush(n === 1 ? a : '#f6efe0'); const k = Math.min(1, h / 0.62), y = h / 2 - 0.21 * k; for (const [x0, x1, y0, y1] of N[n]) S.at(x, y, 0.408, 0, 0, 0, k).rect(x0, x1, y0, y1); K.solid(x, 0, 1.04, 0.8, 0, h, 'wood'); }
}
