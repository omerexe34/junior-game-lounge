import { clamp, lerp, noise2, smooth } from '../core/math.js';
import { fringe, grassTone, isCut, lookOf, skin } from './mountain-skin.js';
/** Hat şeritlerinin ağı. Aynı üçgenler hem batch.surface'a (positions) hem ground.addSurface'a (solid) gider. */
const MAT = { trail: ['trail', 'trail'], floor: ['dirt', 'dirt'], table: ['trail', 'trail'], root: ['trail', 'trail'], plank: ['plank', 'wood'], roof: ['roofTile', 'tile'], rock: ['trail', 'trail'] }; // rock: taşların arasındaki toprak; taşlar mountain-rough.js'te
const ROAD = { road: 1, parkYol: 1, parkGiris: 1, parkDonus: 1, zeytinYol: 1, bagYolu: 1 };
export const isRoad = T => !!ROAD[T.id];
const COLS = [-1, -0.7, -0.36, 0, 0.36, 0.7, 1], ROADC = [-1, -0.62, 0, 0.62, 1];
/** Ana yüzey (eteksiz). out: {pos, rows, cols, mat, phys} */
export function mainMesh(T, p) {
  const road = isRoad(T), cols = road ? ROADC : COLS, R = T.rows(p), n = cols.length, pos = new Float64Array(R.length * n * 3), o = {}, flat = T.isFlat(p.kind), hws = [];
  for (let i = 0; i < R.length; i++) {
    const s = R[i], hw = T.half(s), y = T.y(s); T.path.at(s, o); hws.push(hw);
    for (let k = 0; k < n; k++) { const u = cols[k] * hw, a = (i * n + k) * 3; pos[a] = o.x + o.tz * u; pos[a + 2] = o.z - o.tx * u; pos[a + 1] = y + T.cross(s, u, hw, flat); }
  }
  const [mat, phys] = road ? ['gravel', 'gravel'] : MAT[p.kind]; return { T, p, pos, rows: R, hws, n, cols, mat, phys };
}
/** Dizin üretimi: u artışı SOLA, s artışı ileri; yüz yukarı baksın. */
const quadIdx = (I, a, b, c, d) => I.push(a, b, c, a, c, d);
/** Kenardan (ex, ey, ez) dışa inen etek: zeminin az üstünde biten şevin eni ve yüksekliği, sonra zemine giren son karışınki. */
function hem(ex, ey, ez, ox, oz, s, sg, terrain) {
  const at = q => terrain(ex + ox * q, ez + oz * q); let w = 0.9;
  // Şev araziye sığ açıyla girerse 2 m'lik arazi üçgenleri kenarı testere gibi keser: şev zeminin az üstünde biter, son karış dik iner
  for (let q = 0; q < 4; q++) w = clamp((ey - at(w)) * 0.95 + 0.3, 0.5, 3.8);
  const y = Math.min(Math.max(at(w) + 0.07, 2 * (at(w * 0.5) + 0.05) - ey) + noise2(s * 0.8, sg * 5) * 0.05, ey + 0.08); return [w, y, w + 0.32, Math.min(at(w + 0.32), y) - 0.3];
}
/** Bir hattın (etekleri dahil) a noktasındaki yüksekliği; hat orada yoksa -sonsuz. a: index.nearest sonucu. */
function deckY(T, a, terrain) {
  if (!a || (!T.path.closed && (a.s < 0.02 || a.s > T.length - 0.02))) return -Infinity; const p = T.partAt(a.s), hw = T.half(a.s), d = a.d - hw, { s } = a; if (p.kind === 'none' || p.deck || d > 4.1) return -Infinity; if (d <= 0) return T.surf(s, a.u);
  const sg = Math.sign(a.u), o = T.path.at(s), y = T.surf(s, sg * hw), h = hem(o.x + o.tz * sg * hw, y, o.z - o.tx * sg * hw, o.tz * sg, -o.tx * sg, s, sg, terrain); return d < h[0] ? lerp(y, h[1], d / h[0]) : d < h[2] ? lerp(h[1], h[3], (d - h[0]) / 0.32) : -Infinity;
}
/**
 * Parçanın ucu. 0: komşu şeride bitişik. 1: açık (baş, son ve yol geçişi için kesildiği yer), yere akan burun ister. Ötekiler havada kesilmiştir, dik yüz ister:
 * 2: önü boş (köprü), 3: önünde kütük ya da taş yüz var (yol üstü boşluğu da böyledir), 4: masa dudağındaki birkaç santimlik basamak.
 */
const endOf = (T, p, dir) => {
  if (T.isFlat(p.kind) || T.path.closed) return 0; const q = T.parts[T.parts.indexOf(p) + dir], s = dir < 0 ? p.s0 + 1e-4 : p.s1 - 1e-4, step = T.y(s) - T.y(s + dir * 3e-4);
  if (!q || (q.kind === 'none' && q.jump?.type !== 'road')) return 1; return T.isFlat(q.kind) ? 2 : q.kind === 'none' || step > 0.15 ? 3 : step > 0.005 ? 4 : 0;
};
const NOSE = [[0.3, 0.12], [0.64, 0.6], [1, 1]], BURY = 0.12; // uç burnunun ek satırları [boyun katı, ışığın zemine karışma payı]; gömme (m)
/**
 * Ağı eteklerle, açık uçlarda yere akan burunla ve ~42 m'lik parçalarla son hâline getirir. terrain(x,z): arazinin son yüksekliği; trails: burnun oturabileceği öbür hatlar.
 * Etek ve burun zemine yaklaştıkça zeminin ışığını alır (g.soft: köşe başına zemin normali ve payı). g.solid: fiziğin köşeleri (bkz. seal).
 */
export function finishMesh(m, terrain, trails = [], mats = null) {
  const { T, p, pos, n, cols, mat, phys } = m, R = m.rows, flat = T.isFlat(p.kind), dirt = !flat && !isRoad(T) && mat === 'trail', side = dirt ? lookOf(T).cut : null, o = {}, out = [], CH = 40, ends = [-1, 1].map(dir => endOf(T, p, dir)), [e0, e1] = ends.map(e => (e ? NOSE.length : 0)), rows = new Float64Array(R.length + e0 + e1);
  const full = flat ? n : n + 4, V = new Float64Array(rows.length * full * 3), C = new Float32Array(rows.length * full * 3), U = new Float32Array(rows.length * full * 2), Z = new Float32Array(rows.length * full * 4);
  const put = (i, k, x, y, z, u, s, c, w = 0) => { const q = i * full + k, a = q * 3; V[a] = x; V[a + 1] = y; V[a + 2] = z; C[a] = c[0]; C[a + 1] = c[1]; C[a + 2] = c[2]; U[q * 2] = u; U[q * 2 + 1] = s; if (w) { const gx = (terrain(x - 1, z) - terrain(x + 1, z)) / 2, gz = (terrain(x, z - 1) - terrain(x, z + 1)) / 2, l = Math.hypot(gx, 1, gz); Z[q * 4] = gx / l; Z[q * 4 + 1] = 1 / l; Z[q * 4 + 2] = gz / l; Z[q * 4 + 3] = w; } };
  for (let i = 0; i < R.length; i++) {
    const s = rows[i + e0] = R[i], hw = m.hws[i]; T.path.at(s, o); const lx = o.tz, lz = -o.tx, off = flat ? 0 : 2;
    for (let k = 0; k < n; k++) { const a = (i * n + k) * 3; const c = dirt ? skin(T, p, s, cols[k] * hw, hw) : shade(T, p, s, cols[k], hw); put(i + e0, k + off, pos[a], pos[a + 1], pos[a + 2], dirt ? c[3] : cols[k] * hw, s, c); }
    if (!flat) for (const sg of [-1, 1]) {
      const e = (i * n + (sg < 0 ? 0 : n - 1)) * 3, ex = pos[e], ez = pos[e + 2], h = hem(ex, pos[e + 1], ez, lx * sg, lz * sg, s, sg, terrain);
      put(i + e0, sg < 0 ? 1 : full - 2, ex + lx * sg * h[0], h[1], ez + lz * sg * h[0], sg * (hw + h[0]), s, side || [0.91, 0.87, 0.83], 0.6); put(i + e0, sg < 0 ? 0 : full - 1, ex + lx * sg * h[2], h[3], ez + lz * sg * h[2], sg * (hw + h[2]), s, side ? side.map(v => v * 0.85) : [0.8, 0.75, 0.7], 1); // şev aşağı indikçe yanındaki gevşek toprağın rengine döner
    }
  }
  for (const dir of [-1, 1]) {
    if (ends[dir < 0 ? 0 : 1] !== 1) continue; const r = dir < 0 ? e0 : e0 + R.length - 1, s = rows[r], near = {}; T.path.at(s, o); const dx = o.tx * dir, dz = o.tz * dir, g = Math.min(0, T.slope(s) * dir), by = trails.filter(q => q !== T && q.index.nearest(o.x, o.z, near)?.d < 9);
    const floor = (x, z) => { let y = terrain(x, z); for (const q of by) y = Math.max(y, deckY(q, q.index.nearest(x, z, near), terrain)); return y; };
    const road = by.some(q => isRoad(q) && q.index.nearest(o.x, o.z, near).d < q.half(near.s) + 2.4), L = clamp((road ? 0.35 : 0.9) + 1.1 * (T.y(s) - floor(o.x + dx * 1.2, o.z + dz * 1.2)), road ? 0.6 : 1.1, 2.7), W = m.hws[r - e0] + 3; // yola inen burun kısa kesilir, yolun ortası açık kalır
    NOSE.forEach(([t, w], j) => { const i = r + dir * (j + 1), e = smooth(0, 1, t); rows[i] = s + dir * L * t; for (let k = 0; k < full; k++) {
      const q = r * full + k, a = q * 3, w0 = m.hws[r - e0], u = k < 2 ? -w0 - 2 + k : k > full - 3 ? w0 + k - full + 3 : cols[k - 2] * w0, f = L * t * Math.sqrt(1 - 0.75 * Math.min(1, (u / W) ** 2)) * (0.85 + 0.3 * noise2(u * 1.3 + s, 3)), x = V[a] + dx * f, z = V[a + 2] + dz * f, c = v => lerp(v, 1, t * 0.8);
      put(i, k, x, lerp(V[a + 1] + g * f, floor(x, z) - BURY, k < 2 || k > full - 3 ? 1 : e), z, U[q * 2], s + dir * f, side ? [C[a], C[a + 1], C[a + 2]] : [c(C[a]), c(C[a + 1]), c(C[a + 2])], Math.max(w, Z[q * 4 + 3]));
    } });
  }
  const solid = flat ? V : seal(T, ends, rows, full, V, C, U, Z, terrain);
  for (let a = 0; a < rows.length - 1;) {
    const lo = e0 ? e0 + 1 : 0, hi = rows.length - 1 - (e1 ? e1 + 1 : 0), green = r => dirt && r >= lo && r + 1 <= hi && !isCut(T, p, rows[r]) && !isCut(T, p, rows[r + 1]), g0 = green(a);
    let b = a + 1; while (b < rows.length - 1 && (b < lo || b > hi || rows[b] - rows[a] < CH && green(b) === g0)) b++; // uç satırları tek parçada kalır: alansız yüzün köşesi normalsizdir
    if (!dirt && rows[rows.length - 1] - rows[b] < 8) b = rows.length - 1;
    const h = b - a + 1, P = V.slice(a * full * 3, (b + 1) * full * 3), I = [];
    for (let i = 0; i < h - 1; i++) for (let k = 0; k < full - 1; k++) {
      const q = i * full + k, side = k < (full - 1) / 2; if (a + i < e0 ? side : a + i >= rows.length - 1 - e1 && !side) I.push(q, q + full, q + 1, q + full, q + full + 1, q + 1); else quadIdx(I, q, q + full, q + full + 1, q + 1); // ucun iki yanı bakışık bölünür, yoksa etek çizgisi tırtıklı çıkar
    }
    const g = { positions: Array.from(P), solid: solid.slice(a * full * 3, (b + 1) * full * 3), indices: I, uvs: Array.from(U.slice(a * full * 2, (b + 1) * full * 2)), colors: Array.from(C.slice(a * full * 3, (b + 1) * full * 3)), soft: Z.slice(a * full * 4, (b + 1) * full * 4), mat, phys };
    g.far = farGrid(P, h, full, flat); if (g0) g.skins = verge(T, g, h, full, m, a - e0, mats, r => (r >= lo && r <= hi && !green(Math.min(r, rows.length - 2)) ? V.subarray(r * full * 3, (r + 1) * full * 3) : null), a); out.push(g); a = b;
  }
  return out;
}
/**
 * Ot kenarlı parçanın çizimi: ortada toprak, iki yanında şeridin üstüne sarkan ot. Otun dokusu şevin kendi üstünde ölçülür, dik yanda uzamaz. Fizik g'nin kendi ızgarasında kalır; burada aynı yüzey yalnız başka yerden bölünür.
 * Dönen: batch.surface'a girecek ağlar. r0: parçanın ilk satırının m.rows içindeki sırası.
 */
function verge(T, g, h, full, m, r0, mats, beyond, a0) {
  const P = g.positions.slice(), I = [], n = full - 4, lerpTo = (A, w, i, j, t) => { for (let q = 0; q < w; q++) A[i * w + q] = lerp(A[i * w + q], A[j * w + q], t); }, out = [], keep = farRows(P, h, [0, 2, full >> 1, full - 3, full - 1], full), U = g.uvs.slice(), C = g.colors.slice(), end = i => (i === 0 || i === h - 1 ? 0 : 1);
  for (const sg of [-1, 1]) {
    const V = [], Q = [], K = [], Z = [], J = [], F = [];
    for (let i = 0; i < h; i++) {
      const s = m.rows[r0 + i], hw = m.hws[r0 + i], e = i * full + (sg < 0 ? 2 : full - 3), inn = e - sg, f = end(i) * fringe(T, s, sg, hw) + 0.03, t = f / (hw * 0.3), at = [0, 1, 2].map(q => lerp(P[e * 3 + q], P[inn * 3 + q], t));
      let run = 0, bx = at[0], by = at[1], bz = at[2]; for (const [k, v] of [[-1, 0.7], [0, 0.88], [1, 1], [2, 1]]) { const c = e + sg * k, x = k < 0 ? at[0] : P[c * 3], y = k < 0 ? at[1] : P[c * 3 + 1], z = k < 0 ? at[2] : P[c * 3 + 2], w = grassTone(mats, x, z), dry = smooth(0.42, 0.75, noise2(s * 0.11 + sg * 17, 4.4)), l = v * (0.72 + noise2(s * 0.9, sg * 6 + k * 1.7) * 0.5); run += Math.hypot(x - bx, y - by, z - bz); bx = x; by = y; bz = z; V.push(x, y, z); Q.push(s, sg * run); K.push(w[0] * l * (1 + dry * 0.1), w[1] * l, w[2] * l * (1 - dry * 0.2));  for (let q = 0; q < 4; q++) Z.push(k > 0 ? g.soft[c * 4 + q] : 0); }
      if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k, b = a + 4; sg > 0 ? quadIdx(J, a, b, b + 1, a + 1) : quadIdx(J, a + 1, b + 1, b, a); }
      lerpTo(P, 3, e, inn, t); lerpTo(U, 2, e, inn, t); lerpTo(C, 3, e, inn, t);
    }
    for (const dir of [-1, 1]) { // otun kesik kile dayandığı yer: üç satırda sivrilerek biter, şevin üstünde düz bir dikiş kalmaz
      let was = (dir < 0 ? 0 : h - 1) * 4, end = a0 + (dir < 0 ? 0 : h - 1); for (let j = 1; j < 4; j++) {
        const X = beyond(end + dir * j); if (!X) break; const now = V.length / 3; for (const w of [j * 0.667, Math.max(1, j * 0.667), 2]) { const c0 = w < 1 ? 0 : 1, t = w - c0, A = (sg < 0 ? 2 - c0 : full - 3 + c0) * 3, B = A + sg * 3, x = lerp(X[A], X[B], t), y = lerp(X[A + 1], X[B + 1], t) + 0.035 * (2 - w), z = lerp(X[A + 2], X[B + 2], t), G = grassTone(mats, x, z), l = 0.94; V.push(x, y, z); K.push(G[0] * l, G[1] * l, G[2] * l); Q.push(m.rows[Math.min(m.rows.length - 1, Math.max(0, r0 + (dir < 0 ? -j : h - 1 + j)))], sg * w); Z.push(0, 0, 0, 0); }
        for (let k = 0; k < 2; k++) { const a = was + (j === 1 ? k + 1 : k), b = now + k; sg * dir > 0 ? quadIdx(J, a, b, b + 1, a + 1) : quadIdx(J, a + 1, b + 1, b, a); } was = now;
      }
    }
    for (let r = 0; r + 1 < keep.length; r++) { const a = keep[r] * 4, b = keep[r + 1] * 4; for (const [k, l] of [[0, 1], [1, 3]]) sg > 0 ? quadIdx(F, a + k, b + k, b + l, a + l) : quadIdx(F, a + l, b + l, b + k, a + k); }
    out.push({ positions: V, indices: J, uvs: Q, colors: K, far: F, soft: Z, mat: 'grass' });
  }
  // toprağın köşeleri: yalnız kullanılan sütunlar
  const D = { positions: [], uvs: [], colors: [] }, F = []; for (let i = 0; i < h; i++) for (let k = 2; k < full - 2; k++) { const v = i * full + k; for (let q = 0; q < 3; q++) { D.positions.push(P[v * 3 + q]); D.colors.push(C[v * 3 + q]); } D.uvs.push(U[v * 2], U[v * 2 + 1]); }
  for (let i = 0; i + 1 < h; i++) for (let k = 0; k + 1 < n; k++) { const q = i * n + k; quadIdx(I, q, q + n, q + n + 1, q + 1); }
  for (let r = 0; r + 1 < keep.length; r++) for (const [k, l] of [[0, n >> 1], [n >> 1, n - 1]]) { const a = keep[r] * n, b = keep[r + 1] * n; quadIdx(F, a + k, b + k, b + l, a + l); }
  out.push({ ...D, indices: I, far: F, soft: null, mat: 'trail' }); return out;
}
/**
 * Çizilen ağın altı boş kenarlarını zemine indirir; yoksa şerit kâğıt gibi havada durur, altından gök görünür. Havada kesilen uçta ızgara üç satır daha sürer: ucun kendisi (köşe keskin kalsın diye ikinci kez),
 * yüzün üstü, zeminin altı. Ayrı parça olmadığından ne ekranda ne güneş haritasında yeni çizim doğar. Dönen: fiziğin köşeleri; orada bu satırlar uca yapışıktır (alansız), etekler de yerindedir.
 */
function seal(T, ends, rows, full, V, C, U, Z, terrain) {
  const E = NOSE.length, o = {}, cuts = ends.map((kind, i) => ({ kind, dir: i * 2 - 1, r: i ? rows.length - 1 - E : E })).filter(e => e.kind > 1);
  for (const { dir, r } of cuts) for (let j = 1; j <= E; j++) { rows[r + dir * j] = rows[r]; for (const [A, w] of [[V, 3], [C, 3], [U, 2], [Z, 4]]) A.copyWithin((r + dir * j) * full * w, r * full * w, (r + 1) * full * w); }
  const solid = V.slice();
  for (const { kind, dir, r } of cuts) {
    const a = r * full * 3, b = a + (full - 1) * 3, s = rows[r], g = (T.y(s) - T.y(s - dir * 0.3)) / 0.3, f = dir * (kind === 3 ? -0.14 : 0.06); let low = Infinity; T.path.at(s, o); // g: uca doğru tırmanış. f: kütük yüzün 14 cm gerisinden iner, kütüklerin arası toprakla dolmaz
    for (let t = 0; t <= 1; t += 0.025) low = Math.min(low, terrain(lerp(V[a], V[b], t), lerp(V[a + 2], V[b + 2], t)) - 0.15);
    for (let k = 0; k < full; k++) for (let j = 1; j <= E; j++) { // zeminin altında bile satırlar üst üste binmez: yakın ağda yüzü olmayan köşenin normali de olmaz, uzak ağ ona basınca duvar simsiyah çıkar
      const q = a + k * 3, v = q + dir * j * full * 3, i = v / 3, h = V[q + 1], y = Math.min(h - 0.3, low); if (j > 1) { V[v] += o.tx * f; V[v + 1] = j > 2 ? y : Math.max(y + 0.1, h - 0.15 - 0.5 * Math.max(0, g)); V[v + 2] += o.tz * f; }
      if (kind === 4) { // masa dudağı şeridin ışığını ve dokusunu alır, çizgi görünmez
        const c = a + Math.max(k - 1, 0) * 3, e = a + Math.min(k + 1, full - 1) * 3, X = V[e] - V[c], Y = V[e + 1] - V[c + 1], W = V[e + 2] - V[c + 2], n = [g * dir * W - o.tz * Y, o.tz * X - o.tx * W, o.tx * Y - g * dir * X], l = Math.hypot(...n);
        for (let d = 0; d < 3; d++) Z[i * 4 + d] = lerp(n[d] / l, Z[i * 4 + d], Z[i * 4 + 3]); Z[i * 4 + 3] = 1;
      } else { const w = j > 2 ? 0.85 : 1; U[i * 2] = V[v] * o.tz - V[v + 2] * o.tx; U[i * 2 + 1] = V[v + 1]; Z[i * 4 + 3] = 0; C[v] = w; C[v + 1] = w * 0.985; C[v + 2] = w * 0.96; }
    }
  }
  for (const k of [0, full - 1]) for (let r = 0; r < rows.length - 1; r++) { // yarma kıyısında iki satırın arası havada kalır: eteğin dış kenarı orada zeminin altına iner
    const a = (r * full + k) * 3, b = a + full * 3; let d = 0; for (let t = 0.125; t < 1; t += 0.25) d = Math.max(d, lerp(V[a + 1], V[b + 1], t) - terrain(lerp(V[a], V[b], t), lerp(V[a + 2], V[b + 2], t)));
    if (d > 0.02) for (const v of [a, b]) { V[v + 1] -= d + 0.3; U[v / 3 * 2] += (k ? 1 : -1) * (d + 0.3); Z[v / 3 * 4 + 3] = 0; }
  }
  return solid;
}
/** Uzak sürüm: aynı köşelerden seyrek ızgara. Kenar, eksen ve etek sütunları kalır; hattın biçimini 0.3 m içinde tutan satırlar seçilir. */
function farRows(P, h, cols, full) {
  const keep = [0], off = (i, a, b) => { let m = 0; for (const c of cols) { const q = (i * full + c) * 3, u = (a * full + c) * 3, v = (b * full + c) * 3, t = (i - a) / (b - a); m = Math.max(m, Math.hypot(P[q] - P[u] - (P[v] - P[u]) * t, (P[q + 1] - P[u + 1] - (P[v + 1] - P[u + 1]) * t) * 1.6, P[q + 2] - P[u + 2] - (P[v + 2] - P[u + 2]) * t)); } return m; };
  for (let a = 0; a < h - 1;) { let b = a + 1; while (b + 1 < h && b - a < 24) { let ok = true; for (let i = a + 1; i <= b && ok; i++) ok = off(i, a, b + 1) < 0.3; if (!ok) break; b++; } keep.push(b); a = b; } return keep;
}
function farGrid(P, h, full, flat) {
  const cols = flat ? [0, full >> 1, full - 1] : [0, 2, full >> 1, full - 3, full - 1], keep = farRows(P, h, cols, full), I = [];
  for (let r = 0; r < keep.length - 1; r++) for (let k = 0; k < cols.length - 1; k++) { const a = keep[r] * full, b = keep[r + 1] * full; quadIdx(I, a + cols[k], b + cols[k], b + cols[k + 1], a + cols[k + 1]); } return I;
}
function shade(T, p, s, q, hw) {
  if (p.kind === 'plank' || p.kind === 'roof') { const v = 0.9 + noise2(Math.floor(s / 0.6) * 1.7, 3) * 0.2; return [v, v * 0.98, v * 0.95]; }
  if (isRoad(T)) { const w = Math.abs(Math.abs(q * hw) - Math.min(1.25, hw * 0.5)), v = 1 - 0.13 * smooth(0.75, 0.2, w) + (noise2(s * 0.3, q * 2) - 0.5) * 0.14; return [v, v * 0.98, v * 0.94]; }
  const v = 1.04 - 0.2 * smooth(0.62, 0.08, Math.abs(q)) + (noise2(s * 0.45, q * 1.6 + 9) - 0.5) * 0.24; return p.kind === 'floor' ? [v, v, v] : [v, v * 0.985, v * 0.96];
}
