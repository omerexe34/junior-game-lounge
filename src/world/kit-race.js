import { ayak, lev } from './kit-sculpt.js';
import { POSES } from './crowd-looks.js';
import { parkPerson } from './park-people.js';
/**
 * Kasabanın yarışı ve sokağın üstü: seyirci, fotoğrafçı, bariyer, saman balyası, minder, çadır, şişme tak, kâğıt fener, açık şemsiye. Yeri ve düzeni town-race.js ile town-overhead.js'tedir;
 * insanlar hazır modeldir (park-people.js), bezler (başlık, pano, şerit, yelken) burada değil, oyun tarafında çizilir (game/race-cloth.js). Taban y=0, ön +z. Kademeler elle yontulmuştur ve 24'ün katı üçgendir (swarm.js parçası).
 */
const KOYU = '#23292b', CELIK = '#aeb4b6';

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
  ...Object.fromEntries(POSES.map((k, i) => ['seyirci' + i, P((S, far) => parkPerson(S, i, +far), 130, 14, { far2: true, shadow: false })])), fotografci: P((S, far) => parkPerson(S, -1, +far), 110, 12, { far2: true }), bariyer: TEK(bariyer, 90), balya: P(balya, 110, 16), minder: TEK(minder, 110), cadir: TEK(cadir, 240),
  sismeTak: P(sismeTak, 420, 30, { far2: true }), kagitFener: P(kagitFener, 190, 16, { shadow: false }), asiliSemsiye: P(asiliSemsiye, 200, 20), sarmasikDal: P(sarmasikDal, 120, 18, { shadow: false }),
};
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
    const n = Math.floor(l / 0.66); K.seat(-l / 2 + 0.45 + (n - 1) * 0.33, Y, Z - 0.18, { n, gap: 0.66, on: 0.24, tip: 'tribun' });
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
