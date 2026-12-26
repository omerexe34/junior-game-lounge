import * as THREE from 'three';
import { clamp, lerp, noise2, rng, smooth } from '../core/math.js';
import { lineU } from './mountain-skin.js';
/** Hatların pürüzü ve kıyısı: kaya bahçesi, kök halısı, viraj kütükleri, parkur bandı, yön tahtaları, iri taşlar. Üstünden geçilen her şey çizildiği gibi çarpışır. */
const grey = (v, w = 0) => [v * (1 + w), v, v * (1 - w * 1.4)];
/** (s, u) → dünya. */
const at = (T, o, s, u) => { T.path.at(s, o); return [o.x + o.tz * u, o.z - o.tx * u]; };

/**
 * Kaya bahçesi: toprağa oturmuş yassı taşlar. Binilen çizginin üstündekiler alçak ve düzdür, yanlara doğru yükselir: geçilecek yer taşların arasından okunur.
 * Taş: üstü düz (hafif eğik) altıgen-yedigen, çevresi toprağa inen pah. Teker pahı tırmanır, dik basamak yoktur.
 */
export function stones({ batch, ground }, T, p) {
  const R = rng(Math.floor(p.s0) * 7 + 5), o = {}, V = [], C = [], I = [], U = [], S = [], SI = [];
  for (let s = p.s0 + 0.35; s < p.s1 - 0.35; s += 0.56) {
    const hw = T.half(s) - 0.05, n = Math.max(3, Math.round(hw * 2 / 0.72)), row = Math.round(s / 0.56) & 1;
    for (let k = 0; k < n; k++) {
      const u0 = lerp(-hw, hw, (k + (row ? 0.72 : 0.28)) / n) + R.range(-0.14, 0.14), s0 = s + R.range(-0.16, 0.16), a = Math.abs(u0 - lineU(T, s) - Math.sin(s * 0.42) * 0.35), side = smooth(0.35, 1.15, a), skip = R() < 0.1 + 0.1 * (1 - side), r = R.range(0.3, 0.44) * lerp(0.95, 1.12, side), h = lerp(R.range(0.025, 0.06), R.range(0.08, 0.2), side) * smooth(0, 1.5, Math.min(s - p.s0, p.s1 - s) + 0.5);
      const turn = R() * 6.28, m = 6 + (R() < 0.5 ? 1 : 0), tilt = R.range(-0.05, 0.05), tilt2 = R.range(-0.05, 0.05), v = R.range(0.72, 1.12) * lerp(1.16, 0.92, side), w = R.range(-0.02, 0.05), long = R.range(1, 1.4); if (skip) continue;
      const top = [], low = []; for (let q = 0; q < m; q++) { const b = turn + (q + R.range(-0.24, 0.24)) / m * 6.283, e = r * R.range(0.84, 1.1), cu = Math.cos(b), cs = Math.sin(b); for (const [f, L, y] of [[lerp(0.8, 0.7, side), top, h], [1.06, low, -0.07]]) { const du = cu * e * f * long, ds = cs * e * f, ss = clamp(s0 + ds, p.s0 + 0.02, p.s1 - 0.02), uu = u0 + du, [x, z] = at(T, o, ss, uu); L.push([x, T.surf(ss, clamp(uu, -T.half(ss), T.half(ss))) + y + (L === top ? (du * tilt + ds * tilt2) : 0), z]); } }
      const face = (P, c) => { const b = V.length / 3; for (const q of P) { V.push(...q); C.push(...c); U.push(q[0], q[2]); } for (let q = 1; q + 1 < P.length; q++) I.push(b, b + q, b + q + 1); }, fw = lerp(0.62, 0.7, R());
      const sb = S.length / 3; for (const q of top) S.push(...q); for (const q of low) S.push(...q);
      face(top.slice().reverse(), grey(v, w)); for (let q = 1; q + 1 < m; q++) SI.push(sb, sb + q + 1, sb + q);
      for (let q = 0; q < m; q++) { const d = (q + 1) % m, b = V.length / 3; for (const [P, l] of [[top[q], 0.94], [top[d], 0.94], [low[d], 0.42], [low[q], 0.42]]) { V.push(...P); C.push(...grey(v * l * (0.9 + fw * 0.15), w)); U.push(P[0], P[2] + P[1]); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); SI.push(sb + q, sb + d, sb + m + d, sb + q, sb + m + d, sb + m + q); }
    }
  }
  if (!I.length) return; batch.surface(V, I, U, 'rock', '#fff', C); ground.addSurface(S, SI, 'rock', T.id);
}

const BALL = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
/** Yamaçtaki kaya: 80 üçgen, köşeli. Teker çıkamaz (silindir). */
export function boulder({ batch, ground }, x, y, z, s, r, tint = [1, 0.97, 0.9], solid = true) {
  const sd = r() * 99, hx = r.range(0.85, 1.3), hy = r.range(0.6, 0.95), hz = r.range(0.85, 1.2), c = Math.cos(sd), d = Math.sin(sd), V = [], C = [], I = [], U = [];
  for (let i = 0; i < BALL.length; i += 9) {
    if (Math.max(BALL[i + 1], BALL[i + 4], BALL[i + 7]) < -0.45) continue; const b = V.length / 3; // toprağın altında kalan yüz çizilmez
    for (let q = i; q < i + 9; q += 3) { const k = 0.76 + noise2(BALL[q] * 1.9 + sd, BALL[q + 1] * 1.7 + BALL[q + 2] * 2.3 + sd) * 0.46, a = BALL[q] * k * hx * s, e = BALL[q + 2] * k * hz * s, f = BALL[q + 1], w = 0.62 + 0.4 * smooth(-0.3, 0.5, f); V.push(x + a * c + e * d, y + s * 0.16 + f * k * hy * s, z - a * d + e * c); C.push(tint[0] * w, tint[1] * w, tint[2] * w); U.push(a, e); } I.push(b, b + 1, b + 2);
  }
  batch.surface(V, I, U, 'rock', '#fff', C); if (solid) ground.addCylinder({ x, z, r: s * 0.86, y0: y - 1, y1: y + s * (hy * 0.8 + 0.12), mat: 'rock', noTop: true, tag: 'kaya' });
}

/** Kök halısını salan çamların yeri; nature.js ağacı buraya diker. Şeridin 2,6 m dışındadır. */
export function rootTrees(trails) {
  const L = [], o = {}; for (const T of trails) for (const p of T.parts) if (p.kind === 'root') { const R = rng(Math.floor(p.s0) + 5); let sg = 1; for (let s = p.s0 + 2; s < p.s1 - 1; s += 4.4, sg = -sg) { const q = s + R.range(-0.6, 0.6), [x, z] = at(T, o, q, sg * (T.half(q) + 2.7 + R.range(0, 0.4))); L.push({ x, z, s: q, sg, T, size: R.range(0.95, 1.2) }); } } return L;
}
/**
 * Kökler gerçek bir çamın dibinden çıkar, incelerek ve çatallanarak patikayı çapraz keser, yer yer toprağa dalar. Çarpışma aynı çizginin iki yüzlü sırtıdır, yalnız şeridin üstünde.
 */
export function roots({ batch, ground }, T, p, trees) {
  const R = rng(Math.floor(p.s0) + 77), near = {}, V = [], C = [], U = [], I = [], P = [], J = [];
  const yAt = (x, z) => { const q = T.index.nearest(x, z, near), hw = q && T.half(q.s); return q && Math.abs(q.u) < hw && q.s > 0.1 && q.s < T.length - 0.1 ? [T.surf(q.s, q.u), 1] : [ground.height(x, z, (q ? T.y(q.s) : ground.terrainY(x, z)) + 2.5), 0]; };
  const grow = (x, z, a, r, len, depth) => {
    const st = 0.34, n = Math.ceil(len / st), sd = R() * 60, L = []; let fork = depth ? Math.floor(n * R.range(0.28, 0.5)) : -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, [y, on] = yAt(x, z), rr = r * (1 - t * 0.78) * (0.86 + noise2(i * 0.8, sd) * 0.3), up = smooth(1, 0.8, t) * clamp(1.25 - 1.5 * smooth(0.55, 0.85, noise2(i * 0.42 + 9, sd + 3)), -0.6, 1); L.push([x, y, z, a, rr, up, on]);
      if (i === fork) grow(x, z, a + (R() < 0.5 ? -1 : 1) * R.range(0.45, 0.8), rr * 0.75, len * (1 - t) * R.range(0.7, 1), depth - 1);
      a += (noise2(i * 0.5 + sd, 2.2) - 0.5) * 0.62; x += Math.sin(a) * st; z += Math.cos(a) * st;
    }
    const v0 = R.range(0.8, 1.1), M = 5, CUT = [[-1.12, -0.34], [-0.74, 0.5], [0, 0.98], [0.74, 0.5], [1.12, -0.34]], LIT = [0.34, 0.8, 1.22, 0.86, 0.34], b0 = V.length / 3, c0 = P.length / 3;
    L.forEach(([x, y, z, a, r, up, on], i) => {
      const lx = Math.cos(a), lz = -Math.sin(a); CUT.forEach(([e, h], k) => { V.push(x + lx * e * r, y + r * h * up * (on ? 1 : 0.72) - (up < 0.3 ? 0.03 : 0) - (k % 4 ? 0 : 0.02), z + lz * e * r); const l = LIT[k] * v0 * (on ? 0.8 : 0.62); C.push(l * 0.96, l * 0.82, l * 0.72); U.push(i * 0.34, 0.1 + e * 0.045); });
      const h = on ? Math.max(0, Math.min(0.105, r * 0.98 * up)) : 0; for (const [e, q] of [[-1.5, -0.04], [0, h || -0.04], [1.5, -0.04]]) P.push(x + lx * e * r, y + q, z + lz * e * r);
      if (i) { for (let k = 0; k + 1 < M; k++) { const f = b0 + (i - 1) * M + k, g = f + M; I.push(f, g, g + 1, f, g + 1, f + 1); } if (on && L[i - 1][6]) for (let k = 0; k < 2; k++) { const f = c0 + (i - 1) * 3 + k, g = f + 3; J.push(f, g, g + 1, f, g + 1, f + 1); } }
    });
  };
  for (const e of trees) {
    if (e.T !== T || e.s < p.s0 || e.s > p.s1) continue; const o = T.path.at(e.s), back = Math.atan2(-o.tz * e.sg, o.tx * e.sg); // ağaçtan patikaya
    for (const [da, l, r] of [[-0.95, 4.8, 0.13], [-0.45, 6.4, 0.16], [0, 6.8, 0.18], [0.45, 6.2, 0.15], [0.95, 5, 0.13], [2.6, 1.6, 0.16], [-2.4, 1.5, 0.15]]) { const a = back + da + R.range(-0.12, 0.12); grow(e.x + Math.sin(a) * 0.16, e.z + Math.cos(a) * 0.16, a, r * R.range(0.85, 1.15), l * R.range(0.85, 1.1), l > 3 ? 1 : 0); }
  }
  if (!I.length) return; batch.surface(V, I, U, 'plank', '#fff', C); if (J.length) ground.addSurface(P, J, 'wood');
}

/** Viraj duvarının tepesi: kütük ya da kalas sırası ve kazıkları. every: kaçıncı virajlar. */
export function rims(W, T, kind) {
  const o = {}; T.path.corners.forEach((c, i) => {
    if (kind.skip?.(i) || c.s1 - c.s0 < 6) return; const sg = -c.side, a = c.s0 + 1, b = c.s1 - 1, n = Math.max(2, Math.round((b - a) / 1.9)), P = [];
    for (let k = 0; k <= n; k++) { const s = lerp(a, b, k / n), hw = T.half(s), [x, z] = at(T, o, s, sg * (hw + 0.1)); P.push([x, T.surf(s, sg * hw) - 0.02 - 0.25 * smooth(1.2, 0, Math.min(k, n - k)), z]); }
    for (let k = 0; k < n; k++) { const v = 0.9 + noise2(k * 3.1, i * 7) * 0.3, col = '#' + [v * 176, v * 142, v * 106].map(q => Math.min(255, Math.round(q)).toString(16).padStart(2, '0')).join('');
      if (kind.plank) for (const h of [0.02, -0.17]) W.beam([P[k][0], P[k][1] + h, P[k][2]], [P[k + 1][0], P[k + 1][1] + h, P[k + 1][2]], 0.06, 0.17, 'plank', '#e9dcc4', false);
      else W.log(P[k], P[k + 1], 0.1 + noise2(k, i) * 0.03, 'bark', col, 5);
      const q = P[k]; W.beam([q[0], q[1] - 0.7, q[2]], [q[0], q[1] + 0.16, q[2]], 0.09, 0.09, 'wood', '#d9c3a0');
    }
  });
}

/** Parkur bandı: kazıklar arasında kırmızı beyaz şerit, hattın iki yanında. Başka bir hat ya da yol yakından geçiyorsa kesilir. */
export function tape(W, ground, T, others, { from = 12, to = T.length - 14, gap = 4.4, sides = [-1, 1], colors = ['#f4f1e8', '#d8261c'] } = {}) {
  const o = {}, near = {}, b = W.b; for (const sg of sides) {
    let last = null; for (let s = from; s <= to; s += gap) {
      const hw = T.half(s), [x, z] = at(T, o, s, sg * (hw + 0.95)), clash = others.some(q => q !== T && q.index.nearest(x, z, near) && near.d < q.half(near.s) + 1) || T.partAt(s).deck; if (clash) { last = null; continue; }
      const y = Math.max(ground.height(x, z, T.y(s) + 2.6), T.surf(s, sg * hw) - 1.2), P = [x, y, z]; W.beam([x, y - 0.3, z], [x, y + 0.86, z], 0.045, 0.045, 'paint', '#e9e4d6');
      if (last) for (let k = 0; k < 4; k++) { const q = t => { const d = Math.sin(Math.PI * t) * 0.09, f = [0, 1, 2].map(i => lerp(last[i], P[i], t)); f[1] += 0.74 - d; return f; }, A = q(k / 4), B = q((k + 1) / 4), up = v => [v[0], v[1] + 0.085, v[2]]; b.quad(A, B, up(B), up(A), 'paint', colors[k & 1]); b.quad(B, A, up(A), up(B), 'paint', colors[k & 1]); }
      last = P;
    }
  }
}

/** Sert virajın dışında yön tahtası: hattın renginde küçük levha, üstünde iki ok ucu. */
export function arrows(W, ground, T, color) {
  const o = {}; for (const c of T.path.corners) {
    if ((c.s1 - c.s0) / c.r < 0.9) continue; const s = c.s0 + (c.s1 - c.s0) * 0.42, sg = -c.side, [x, z] = at(T, o, s, sg * (T.half(s) + 1.15)), y = ground.height(x, z, T.y(s) + 3), e = T.path.at(Math.max(0, c.s0 - 9)), dx = e.x - x, dz = e.z - z, l = Math.hypot(dx, dz), f = [dx / l, dz / l], r = [f[1], -f[0]]; // f: gelen sürücüye bakan yön, r: tahtanın sağı (sürücünün solu)
    const Q = (u, h, d = 0) => [x + r[0] * u + f[0] * d, y + 0.55 + h, z + r[1] * u + f[1] * d], quad = (a, b2, c2, d, col) => W.b.quad(a, b2, c2, d, 'paint', col);
    W.beam([x, y - 0.3, z], [x, y + 1.02, z], 0.07, 0.07, 'wood'); quad(Q(-0.46, 0, 0.05), Q(0.46, 0, 0.05), Q(0.46, 0.46, 0.05), Q(-0.46, 0.46, 0.05), color); W.b.quad(Q(0.46, 0, 0.045), Q(-0.46, 0, 0.045), Q(-0.46, 0.46, 0.045), Q(0.46, 0.46, 0.045), 'plank', '#d9c3a0');
    const way = -c.side; // sola dönüşte ok sürücünün soluna: tahtanın sağına
    for (const g of [-0.2, 0.12]) for (const v of [0, 1]) { const w = -way, a = [g * w - 0.04, 0.23], tip = [g * w + 0.16 * w, 0.23], y1 = v ? 0.4 : 0.06, A = Q(g * w - 0.05 * w, y1, 0.056), B = Q(g * w + 0.07 * w, y1, 0.056), C = Q(tip[0] + 0.04 * w, 0.23, 0.056), D = Q(tip[0] - 0.08 * w, 0.23, 0.056); void a; (w > 0) !== !!v ? quad(A, B, C, D, '#fff8e6') : quad(D, C, B, A, '#fff8e6'); }
  }
}

/** Slalom kapıları: her dönüşün iç kenarında iki kazık, aralarında hattın renginde gergi bez. */
export function gates(W, ground, T, color) {
  const o = {}; for (const c of T.path.corners) {
    const P = [-0.85, 0.75].map(d => { const s = (c.s0 + c.s1) / 2 + d, [x, z] = at(T, o, s, c.side * (T.half(s) + 0.3)); return [x, Math.max(ground.height(x, z, T.y(s) + 2.5), T.surf(s, c.side * T.half(s)) - 0.5), z]; }), up = (q, h) => [q[0], q[1] + h, q[2]];
    for (const q of P) W.log(up(q, -0.3), up(q, 1.95), 0.04, 'paint', color, 5); const Q = [up(P[0], 0.62), up(P[1], 0.86), up(P[1], 1.86), up(P[0], 1.86)]; W.b.quad(...Q, 'paint', color); W.b.quad(Q[1], Q[0], Q[3], Q[2], 'paint', color);
    const S = [1.16, 1.42].map(h => [up(P[0], h), up(P[1], h)]), e = [(P[1][2] - P[0][2]), -(P[1][0] - P[0][0])].map(v => v * 0.012); for (const k of [1, -1]) { const m = q => [q[0] + e[0] * k, q[1], q[2] + e[1] * k], A = [m(S[0][0]), m(S[0][1]), m(S[1][1]), m(S[1][0])]; W.b.quad(...A, 'paint', '#fbf6e8'); W.b.quad(A[1], A[0], A[3], A[2], 'paint', '#fbf6e8'); }
  }
}

/** Hat boyunca iri taşlar: atlayış ve viraj çıkışından uzakta, şeridin yarım metre dışında. Kaya bahçelerinin iki yanında sıktır. */
export function shores(ctx, T, trails, { step = 7, chance = 0.4, tint } = {}) {
  const R = rng(T.length * 13 | 0), o = {}, near = {}; for (let s = 6; s < T.length - 8; s += step * R.range(0.3, 0.5)) for (const sg of [-1, 1]) {
    const p = T.partAt(s), garden = p.kind === 'rock', q = R(), size = garden ? R.range(0.4, 0.85) : R.range(0.22, 0.6), far = R.range(0.35, garden ? 0.7 : 1.6); if (q > (garden ? 0.8 : chance * 0.45)) continue;
    if (T.jumpAt(s) || p.deck || (T.jumpAt(s + 8) && !garden) || Math.abs(T.curv(s - 10)) > 0.03 && !garden) continue; const [x, z] = at(T, o, s, sg * (T.half(s) + 0.55 + size + far)); if (trails.some(t => t !== T && t.index.nearest(x, z, near) && near.d < t.half(near.s) + 1.2 + size)) continue;
    boulder(ctx, x, ctx.ground.height(x, z, T.y(s) + 3), z, size, R, tint);
  }
}

/** Ocaktan biçilmiş solgun taş blok: köşeleri hafif kaçık, uzun yüzlerinde matkap yivleri. v: parlaklık (doku koyudur, 1'in üstü açar). */
function sawn(batch, { x, z, w, d, y0, y1, yaw }, v) {
  const V = [], C = [], I = [], U = [], c = Math.cos(yaw), s = Math.sin(yaw), a = w / 2, b = d / 2, P = (u, y, t) => [x + u * c + t * s, y, z - u * s + t * c];
  const quad = (Q, l, uv) => { const n = V.length / 3; Q.forEach((q, i) => { V.push(...q); const e = l * (i < 2 ? 0.8 : 1); C.push(v * e, v * e * 0.94, v * e * 0.8); U.push(...uv[i]); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (const [p, q, l] of [[[-a, b], [a, b], 0.92], [[a, b], [a, -b], 1], [[a, -b], [-a, -b], 0.86], [[-a, -b], [-a, b], 0.95]]) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), at = t => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)], f = (t, y, o = 0) => { const [u, e] = at(t), k = 1 + o; return P(u * (u * u === a * a ? k : 1), y, e * (e * e === b * b ? k : 1)); }; quad([f(0, y0), f(1, y0), f(1, y1), f(0, y1)], l, [[0, y0], [L, y0], [L, y1], [0, y1]]);
    if (L > 1.4) for (let t = 0.12; t < 0.95; t += 0.19) quad([f(t, y0, 0.012), f(t + 0.022, y0, 0.012), f(t + 0.022, y1 - 0.02, 0.012), f(t, y1 - 0.02, 0.012)], 0.55, [[0, 0], [0.05, 0], [0.05, 1], [0, 1]]);
  }
  quad([P(-a, y1, b), P(a, y1, b), P(a, y1, -b), P(-a, y1, -b)], 1.12, [[0, 0], [w, 0], [w, d], [0, d]]); batch.surface(V, I, U, 'rock', '#fff', C);
}

/**
 * İkiz slalomun ocağı ve yarış süsü: iki dış yanda biçilmiş solgun taş bloklar ile kırıkları, dönüşlerin dışında balya, hattın üstünden geçen flama sıraları.
 * W, E: batıdaki ve doğudaki hat. Taşların çarpışması vardır, hepsi şeridin en az 2 m dışındadır.
 */
export function quarryDress({ batch, ground, kit }, W, a, b, trails) {
  const R = rng(808), o = {}, near = {}, free = (x, z, r) => trails.every(t => !t.index.nearest(x, z, near) || near.d > t.half(near.s) + r), yAt = (x, z) => ground.terrainY(x, z);
  for (const [T, sg] of [[a, -1], [b, 1]]) {
    for (let s = 9; s < T.length - 4; s += R.range(4.6, 8.5)) {
      T.path.at(s, o); const out = T.half(s) + R.range(3.2, 4.6), u = sg * out, [x, z] = [o.x + o.tz * u, o.z - o.tx * u], yaw = Math.atan2(o.tx, o.tz) + R.range(-0.22, 0.22), n = R() < 0.4 ? 2 : 1; if (!free(x, z, 2.6)) continue;
      let y = yAt(x, z) - 0.3; for (let i = 0; i < n; i++) { const h = R.range(0.7, 0.95), q = { x: x + sg * i * 0.18, z: z + R.range(-0.2, 0.2), w: R.range(1, 1.25), d: R.range(1.5, 2.3) - i * 0.4, y0: y, y1: y + h + (i ? 0 : 0.2), yaw: yaw + i * R.range(-0.3, 0.3) }; sawn(batch, q, R.range(1.32, 1.5)); ground.addBox({ ...q, mat: 'stone' }); y = q.y1; }
      for (let i = 0; i < 2; i++) { const c = s + R.range(1.4, 3), d = sg * (out + R.range(-0.9, 1.2)); T.path.at(c, o); const X = o.x + o.tz * d, Z = o.z - o.tx * d; if (free(X, Z, 1.9)) boulder({ batch: W.b, ground }, X, yAt(X, Z) - 0.08, Z, R.range(0.22, 0.55), R, [1.5, 1.4, 1.16]); }
    }
    for (const c of T.path.corners) if (-c.side === sg) for (let i = 0; i < 5; i++) { const s = (c.s0 + c.s1) / 2 - 2.6 + i * 1.3; T.path.at(s, o); const u = sg * (T.half(s) + 1.75), x = o.x + o.tz * u, z = o.z - o.tx * u; if (free(x, z, 1.4)) kit.hay({ x, y: ground.height(x, z, T.y(s) + 2) - 0.03, z, yaw: Math.atan2(o.tx, o.tz) + Math.PI / 2 }); }
  }
  for (const s of [14, 58, 100, 141]) { // iki hattın üstünden geçen flamalar
    const end = (T, sg) => { T.path.at(s, o); const u = sg * (T.half(s) + 1.5), x = o.x + o.tz * u, z = o.z - o.tx * u, y = yAt(x, z); W.post(x, z, y - 0.4, y + 5.2, 0.1); return [x, y + 5.1, z]; }; kit.bunting({ from: end(a, -1), to: end(b, 1), sag: 0.7 });
  }
}
