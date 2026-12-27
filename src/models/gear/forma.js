/**
 * Forma boyası. Kılavuz çizgileri META'dadır (tools/models/gear/forma.py, raylar): k0, orta, k1 = [ölçü, u, v] dizileri; ölçü gövdede yükseklik, kolda omuzdan uzaklıktır (m).
 * Desen her panoda aynı ölçüden geçer, bu yüzden yan dikişte ve kol altında buluşur. e0, e1: kol evi yayı (ölçü koltuk altına uzaklık). Desenler: plain, raglan, stripe, fade, block, logo, atak, cevron.
 */
import { rng } from '../../core/math.js';
import { dark, grain, inkOn, line, mix, poly, word } from './boya.js';

const SPLIT = 0.613; // atlasta gövde panolarının bittiği yer (yukarıdan)
const vivid = c => { const n = parseInt(c.slice(1), 16), q = [n >> 16, (n >> 8) & 255, n & 255], m = Math.max(...q); return (m - Math.min(...q)) / m > 0.5; };
/** Çizgide verilen ölçünün noktası; uçların ötesine aynı doğrultuda uzar. */
const at = (R, q) => { let i = 1; while (i < R.length - 1 && R[i][0] < q) i++; const a = R[i - 1], b = R[i], t = (q - a[0]) / (b[0] - a[0] || 1); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const toward = (a, b, d) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [a[0] + x / l * d, a[1] + y / l * d]; };

/** Panoyu piksele çevirir. m: metrenin pikseli, len: orta çizginin boyu (m). */
function panel(p, W, H, along) {
  const px = R => R.map(([q, u, v]) => [q, u * W, (1 - v) * H]), r = { m: p.k * W, along, orta: px(p.orta), k: [px(p.k0), px(p.k1)], e: [px(p.e0), px(p.e1)] }; r.end = r.orta.at(along ? -1 : 0)[0]; r.edge = r.k.map(R => R.at(along ? -1 : 0)[0]);
  const a = at(r.orta, along ? 0 : r.orta.at(-1)[0]), b = at(r.orta, r.end); r.o = a; r.a = Math.atan2(b[1] - a[1], b[0] - a[0]) - (along ? 0 : Math.PI / 2); r.len = Math.hypot(b[0] - a[0], b[1] - a[1]) / r.m; return r;
}
/** Panoyu boydan boya geçen yay: iki kenarda a ve c, ortada b ölçüsünden. */
function row(p, a, b = a, c = a) { const A = at(p.k[0], a), B = at(p.orta, b), C = at(p.k[1], c), R = []; for (let s = -0.1; s < 1.11; s += 0.1) { const x = (1 - s) * (1 - 2 * s), y = 4 * s * (1 - s), z = s * (2 * s - 1); R.push([A[0] * x + B[0] * y + C[0] * z, A[1] * x + B[1] * y + C[1] * z]); } return R; }
/** Kenardan içeri d metre: orta çizgiye doğru. */
const inset = (p, i, q, d) => toward(at(p.k[i], q), at(p.orta, q), d * p.m);

/**
 * Kıvrımlar: kırışık haritasına eklenen yumuşak oluklar (xy eğim, z gölge). Yontulan ağdaki kırışıklar 6 m arkadan görünmeyecek kadar ince: sırt boyalı plastik gibi dururdu.
 * Sürüşte kumaş omuzdan gerilir, koltuk altından bele çekilir, belde yığılır. n: haritanın 2B bağlamı; [başı, ortası, sonu, yarı en, derinlik], metre, yaka ortasından; x iki yana aynalanır.
 */
const FOLDS = [[[0.16, 0.18], [0.12, 0.27], [0.05, 0.33], 0.03, 0.8], [[0.18, 0.25], [0.15, 0.35], [0.07, 0.44], 0.032, 1], [[0.20, 0.29], [0.19, 0.41], [0.15, 0.52], 0.03, 0.9], [[0.07, 0.10], [0.10, 0.16], [0.10, 0.25], 0.03, 0.55], [[0.18, 0.46], [0.09, 0.49], [-0.03, 0.47], 0.02, 0.8], [[0.12, 0.40], [0.05, 0.43], [-0.05, 0.415], 0.017, 0.6]];
export function foldJersey(n, W, H, P) {
  const r = rng(12); for (const [p, x0] of [[panel(P.on, W, H), 0], [panel(P.sirt, W, H), 0.5]]) {
    n.save(); n.beginPath(); n.rect(x0 * W, 0, W / 2, SPLIT * H); n.clip(); n.translate(...p.o); n.rotate(p.a); n.scale(p.m, p.m);
    for (const [A, B, C, w, k] of FOLDS) for (const e of [1, -1]) {
      const j = () => r.range(-0.026, 0.026), g = k * r.range(0.35, 1.1), q = [A, B, C].map(([x, y]) => [x * e + j(), y + j()]), L = Array.from({ length: 15 }, (_, i) => { const t = i / 14, u = 1 - t; return [0, 1].map(c => q[0][c] * u * u + 2 * q[1][c] * u * t + q[2][c] * t * t); }), dx = q[2][0] - q[0][0], dy = q[2][1] - q[0][1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
      const band = (o0, o1, c, a) => { n.globalAlpha = a; n.fillStyle = c; n.beginPath(); const at = (i, o) => { const f = Math.sin(Math.PI * i / 14) ** 0.7 * w * o; return [L[i][0] + nx * f, L[i][1] + ny * f]; }; for (let i = 0; i < 15; i++) n.lineTo(...at(i, o0)); for (let i = 14; i >= 0; i--) n.lineTo(...at(i, o1)); n.fill(); };
      for (const s of [1, -1]) { const c = `rgb(${128 - s * nx * 84},${128 + s * ny * 84},255)`; for (const o of [1.4, 1.1, 0.8, 0.5]) band(0, s * o, c, 0.2 * g); } // oluğa inen iki yamaç: eğim eksene döner
      n.globalCompositeOperation = 'multiply'; for (const o of [0.9, 0.6, 0.3]) band(-o, o, 'rgb(255,255,208)', 0.4 * g); n.globalCompositeOperation = 'source-over'; n.globalAlpha = 1;
    } n.restore();
  }
}

/** g: bölgeye taşınmış 2B bağlam; W, H: bölgenin pikselleri; P: META'daki panolar. */
export function paintJersey(g, item, W, H, P) {
  const [a, b] = item.colors, ink = inkOn(a), paper = '#fbf7ee', long = item.sleeve === 'long', print = d => (Array.isArray(item.print) ? item.print : [item.print || d, 'BIKES']), no = item.no || '34', pat = item.pattern, dash = p => [p.m * 0.004, p.m * 0.0026];
  const on = panel(P.on, W, H), sirt = panel(P.sirt, W, H), kol = [panel(P.kolL, W, H, true), panel(P.kolR, W, H, true)];
  g.fillStyle = a; g.fillRect(0, 0, W, H); grain(g, 0, 0, W, H, { a: 0.26 }); g.save();
  // her çizim kendi panosunun karesinde kırpılır
  const inside = (x, y0, y1, fn) => { g.save(); g.beginPath(); g.rect(x * W, y0 * H, W / 2, (y1 - y0) * H); g.clip(); fn(); g.restore(); };
  const torso = fn => { inside(0, 0, SPLIT, () => fn(on, true)); inside(0.5, 0, SPLIT, () => fn(sirt, false)); }, sleeve = fn => kol.forEach((p, i) => inside(i / 2, SPLIT, 0.982, () => fn(p, i ? -1 : 1)));
  /** Metre ölçekli yerel çizim: gövdede başlangıç yaka ortası, y aşağı; kolda başlangıç omuz, x bileğe. */
  const local = (p, fn) => { g.save(); g.translate(...p.o); g.rotate(p.a); g.scale(p.m, p.m); fn(p.len); g.restore(); };
  /** İki ölçü arasındaki kuşak. Ölçü tek sayıdır ya da [sol kenar, orta, sağ kenar]. */
  const strip = (p, lo, hi, c) => poly(g, [...row(p, ...[lo].flat()), ...row(p, ...[hi].flat()).reverse()], c), hem = (p, d) => [p.edge[0] + d, p.end + d, p.edge[1] + d];
  const seam = (p, pts, w, c, o) => line(g, pts, p.m * w, c, o);
  const loud = vivid(b), trim = loud ? b : mix(a, b, 0.3); let collar = b; // düz tişörtte canlı ikinci renk biyedir, ötekilerde aynı rengin tonu
  if (pat === 'plain') {
    collar = loud ? b : a; sleeve(p => strip(p, p.end - 0.022, p.end + 0.03, trim));
    torso((p, front) => local(p, () => { // göğüste küçük, sırtta büyük baskı
      const k = front ? 1 : 1.45, y = front ? 0.165 : 0.225; g.strokeStyle = b; g.lineWidth = 0.004 * k; g.beginPath(); g.ellipse(0, y, 0.105 * k, 0.072 * k, 0, 0, 7); g.stroke(); word(g, print('COAST')[0], 0, y - 0.010 * k, 0.052 * k, { fill: b, max: 0.18 * k }); word(g, print('COAST')[1], 0, y + 0.039 * k, 0.018 * k, { fill: b, set: 'text', max: 0.13 * k });
    }));
  } else if (pat === 'raglan') { // kolun rengi koltuk altından yakaya tırmanır, sınırında açık biye: arkadan bakınca omuzlar koyu, sırt parlak
    sleeve(p => { strip(p, -0.3, p.end + 0.05, b); strip(p, p.end - 0.052, p.end - 0.036, paper); });
    torso((p, front) => {
      const [x, y] = front ? [0.080, -0.058] : [0.060, -0.020], c = Math.cos(p.a), s = Math.sin(p.a); // çizginin yakaya değdiği yer (yaka ortasından, m)
      local(p, () => { for (const i of [0, 1]) {
        const e = at(p.e[i], 0), X = (e[0] - p.o[0]) / p.m, Y = (e[1] - p.o[1]) / p.m, A = [X * c + Y * s, Y * c - X * s], k = Math.sign(A[0]), M = [(A[0] + x * k) / 2 - 0.018 * k, (A[1] + y) / 2 + 0.020]; // M: çizgi göğse doğru hafif bombelidir
        const L = Array.from({ length: 13 }, (_, n) => { const t = n / 12, u = 1 - t; return [u * u * A[0] + 2 * u * t * M[0] + t * t * x * k, u * u * A[1] + 2 * u * t * M[1] + t * t * y]; });
        poly(g, [...L, [x * k, -0.2], [0.4 * k, -0.2], [0.4 * k, A[1]]], b); line(g, L, 0.0085, paper);
      } });
      strip(p, hem(p, -0.03), hem(p, 0.03), b); strip(p, hem(p, 0.036), hem(p, 0.043), paper); if (front) local(p, () => word(g, print('STEPDOWN')[0], 0.004, 0.116, 0.046, { skew: 0.16, fill: b, max: 0.185 }));
    });
  } else if (pat === 'stripe') { // çizgiler altta eteğe koşut, göğüste yatay
    torso((p, front) => { const y = s => hem(p, 0).map(h => h + (1.4 - h) * s); for (let i = 0; i < 10; i++) strip(p, y(0.023 + i * 0.096), y(0.064 + i * 0.096), b); if (front) local(p, () => word(g, print('LAGOON')[0], 0.085, 0.045, 0.014, { fill: b, set: 'text', max: 0.08 })); });
    sleeve(p => { for (let s = 0.03; s < p.end; s += 0.05) strip(p, s, s + 0.021, b); });
  } else if (pat === 'fade') {
    const fade = (p, q0, q1, stops) => { const q = g.createLinearGradient(...at(p.orta, q0), ...at(p.orta, q1)); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    torso(p => { fade(p, 1.36, 0.92, [[0, a], [0.3, a], [1, b]]); local(p, L => { const r = rng(3); for (let i = 0; i < 110; i++) { const x = -0.34 + r() * 0.68, y = 0.16 + r() * (L - 0.1), w = 0.012 + r() * 0.085, h = 0.003 + r() * 0.011; g.globalAlpha = 0.14 + r() * 0.3; poly(g, [[x, y], [x + w, y - w * 0.32], [x + w + h, y - w * 0.32], [x + h, y + h * 0.3]], r() < 0.55 ? b : '#f4fbf7'); } g.globalAlpha = 1; }); });
    sleeve(p => { fade(p, p.end * 0.18, p.end * 0.95, [[0, a], [1, b]]); local(p, L => { const r = rng(8); for (let i = 0; i < 46; i++) { const x = 0.06 + r() * L, y = -0.22 + r() * 0.44, w = 0.02 + r() * 0.06; g.globalAlpha = 0.16 + r() * 0.26; poly(g, [[x, y], [x + w, y - 0.014], [x + w, y - 0.009], [x, y + 0.006]], r() < 0.5 ? b : '#f4fbf7'); } g.globalAlpha = 1; }); });
    torso((p, front) => { if (front) local(p, () => word(g, print('STEPDOWN')[0], 0, 0.125, 0.056, { skew: 0.16, fill: paper, stroke: b, lw: 0.009, max: 0.26 })); });
  } else if (pat === 'block') { // gövdeyi eğik saran tek sınır: solda alçak, sağda yüksek
    const y = d => [0.985 + d, 1.045 + d, 1.105 + d]; torso((p, front) => { strip(p, 0.7, y(0), b); strip(p, y(0.014), y(0.030), '#f3eee2'); if (front) local(p, () => word(g, print('EMBER')[0], 0, 0.12, 0.062, { skew: 0.16, fill: '#f3eee2', max: 0.26 })); });
    sleeve(p => { const L = p.end; strip(p, L * 0.36, L + 0.05, b); strip(p, L * 0.33, L * 0.36, '#f3eee2'); strip(p, L * 0.84, L * 0.88, a); });
  } else if (pat === 'logo') { // yan pano etekten koltuk altına çıkar, kolun altından bileğe iner; yanında ince biye
    const w = 0.052; // qs: kenar ölçüleri (son nokta kol evinde), d: panonun qs başındaki genişliği
    const side = (p, qs, d) => [0, 1].forEach(i => { const edge = o => [...qs.slice(0, -1).map((q, n) => inset(p, i, q, o + d + (w - d) * n / (qs.length - 1))), at(p.e[i], w + o)]; poly(g, [...qs.map(q => inset(p, i, q, -0.03)), ...p.e[i].filter(e => e[0] < w).map(e => e.slice(1)), ...edge(0).reverse()], b); line(g, edge(0.0095), p.m * 0.0032, b); });
    torso(p => side(p, [p.edge[0] - 0.02, 0.95, 1.02, 1.1, 1.18, 1.24, 1.3], w)); sleeve(p => { const L = p.end; side(p, [L * 0.6, L * 0.5, L * 0.4, L * 0.3, 0.12, 0.085], 0.034); strip(p, L * 0.5, L * 0.54, b); strip(p, L * 0.58, L + 0.05, b); });
    torso((p, front) => { if (front) local(p, () => { word(g, print('STEPDOWN')[0], 0, 0.115, 0.056, { skew: 0.16, fill: ink, max: 0.255 }); g.fillStyle = '#d9532c'; g.fillRect(-0.1, 0.15, 0.2, 0.0065); word(g, 'FREERIDE', 0, 0.173, 0.02, { fill: ink, set: 'text', max: 0.18 }); }); });
  }
  else if (pat === 'atak') { // yarış takımı: omuzdan bele inen üç eğik kama, yanlarda petek dokusu, kolda çift kuşak
    const c = item.accent || mix(b, a, 0.35), wedge = (x0, x1, w, col) => poly(g, [[x0, -0.12], [x0 + w, -0.12], [x1 + w, 0.7], [x1, 0.7]], col);
    torso((p, front) => local(p, L => { const s = front ? 1 : -1; for (const e of [1, -1]) { wedge(e * 0.155 * 1 - (e < 0 ? 0.3 : 0), e * 0.085 - (e < 0 ? 0.3 : 0), 0.3, b); wedge(e * 0.143 - 0.004, e * 0.073 - 0.004, 0.008, c); }
      g.save(); g.globalAlpha = 0.5; g.strokeStyle = mix(b, inkOn(b), 0.28); g.lineWidth = 0.0016; for (let r = 0; r < 34; r++) for (const e of [1, -1]) for (let k = 0; k < 5; k++) { const y = 0.02 + r * 0.0165, x = e * (0.172 - y * 0.085 + k * 0.019 + (r % 2) * 0.0095); g.beginPath(); for (let q = 0; q < 7; q++) g.lineTo(x + Math.sin(q * 1.0472) * 0.0092, y + Math.cos(q * 1.0472) * 0.0092); g.stroke(); } g.restore();
      poly(g, [[-0.3, L - 0.115 - s * 0.02], [0.3, L - 0.115 + s * 0.02], [0.3, L - 0.085 + s * 0.02], [-0.3, L - 0.085 - s * 0.02]], c); if (front) { word(g, print('ROX')[0], 0, 0.118, 0.060, { skew: 0.16, fill: ink, max: 0.20 }); word(g, 'ATTACK', 0, 0.166, 0.017, { fill: ink, set: 'text', max: 0.16 }); } }));
    sleeve(p => { const L = p.end; strip(p, L * 0.40, L + 0.05, b); strip(p, L * 0.33, L * 0.375, c); strip(p, -0.3, 0.035, b); strip(p, L * 0.72, L * 0.745, c); });
  } else if (pat === 'cevron') { // göğsü ve sırtı kesen kalın V, altı ince V'lerle söner
    const vee = (y, w, col, al = 1) => { g.globalAlpha = al; poly(g, [[-0.34, y - 0.10], [0, y + 0.06], [0.34, y - 0.10], [0.34, y - 0.10 + w], [0, y + 0.06 + w], [-0.34, y - 0.10 + w]], col); g.globalAlpha = 1; };
    torso((p, front) => local(p, () => { const y = front ? 0.215 : 0.40; vee(y, 0.8, b); vee(y - 0.026, 0.013, paper); for (let i = 0; i < 7; i++) vee(y + 0.045 + i * 0.034, 0.020 - i * 0.0024, a, 0.95 - i * 0.12); if (front) word(g, print('99%')[0], 0, 0.120, 0.064, { skew: 0.14, fill: ink, max: 0.2 }); }));
    sleeve(p => { const L = p.end; strip(p, [L * 0.50, L * 0.62, L * 0.50], L + 0.05, b); strip(p, [L * 0.455, L * 0.575, L * 0.455], [L * 0.475, L * 0.595, L * 0.475], paper); for (let i = 0; i < 3; i++) strip(p, [L * (0.56 + i * 0.06), L * (0.68 + i * 0.06), L * (0.56 + i * 0.06)], [L * (0.585 + i * 0.056), L * (0.705 + i * 0.056), L * (0.585 + i * 0.056)], a); });
  }
  if (pat !== 'plain' && pat !== 'stripe') torso((p, front) => { // sırt: isim ve numara
    if (front) return; const two = pat === 'raglan', under = pat === 'atak' || pat === 'cevron' ? mix(a, inkOn(ink), 0.7) : pat === 'fade' ? b : pat === 'block' ? '#17181a' : two ? paper : a, f = pat === 'logo' || pat === 'atak' || pat === 'cevron' ? ink : two ? b : paper, n = print('STEPDOWN')[0]; local(p, () => { word(g, n === 'KOR' ? 'STEPDOWN' : n, 0, 0.115, 0.046, { skew: 0.16, fill: f, stroke: under, lw: 0.008, max: 0.27 }); word(g, no, 0, 0.29, 0.205, { skew: 0.08, fill: f, stroke: under, lw: 0.014, max: 0.3 }); });
  });
  // manşet, dikiş izleri, fitilli yaka şeridi
  const shade = dark(a, 0.55), join = (p, i, top) => [...p.k[i].filter(q => q[0] < top).map(q => q.slice(1)), ...p.e[i].map(q => q.slice(1)), ...p.k[i].filter(q => q[0] > 1.4).map(q => q.slice(1))];
  if (long) sleeve(p => strip(p, p.end - 0.024, p.end + 0.03, pat === 'plain' ? a : b));
  torso(p => { for (const d of [0.02, 0.0165]) seam(p, row(p, ...hem(p, d)), 0.0012, ink, { dash: dash(p), a: 0.5 }); for (const i of [0, 1]) seam(p, join(p, i, 1.28), 0.003, shade, { a: 0.34 }); });
  sleeve(p => { seam(p, row(p, p.end - (long ? 0.027 : 0.02)), 0.0012, ink, { dash: dash(p), a: 0.5 }); for (const i of [0, 1]) { seam(p, p.k[i].map(q => q.slice(1)), 0.003, shade, { a: 0.34 }); seam(p, p.e[i].map(q => q.slice(1)), 0.003, shade, { a: 0.34 }); } });
  g.restore(); if (!long) { g.fillStyle = dark(pat === 'raglan' ? b : a, 0.16); g.fillRect(W * 0.36, H * 0.67, W * 0.14, H * 0.3); } // kısa kolun astarı (forma.py ASTAR)
  g.fillStyle = collar; g.fillRect(0, H * 0.984, W, H * 0.016 + 1); g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = 0; x < W; x += W / 205) g.fillRect(x, H * 0.984, W / 410, H * 0.016 + 1);
}
