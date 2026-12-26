import { STAIRS, layoutStair } from './town-plan.js';
import { STEP } from './textures.js';
import { KARO, TILE, blend, dressOf, on, rgb, slices } from './town-dress.js';
/**
 * Merdivenlerin örülmesi: basamaklar, sahanlıklar, yan duvarlar, babalar. Renk ve desen town-dress.js'ten gelir, ölçü town-plan.js'ten.
 * Her parça hem çizilir (batch) hem çarpışır (ground); ikisi aynı sayılardan üretilir.
 *
 * Telefonda her kol üç kez örülür (batch.band): 'tam' yakında her basamağı burnuyla ve bütün boyasıyla, 'orta' ikişer basamak, 'uzak' üçer basamak dokusuz boyayla. Seyreğin üst yüzü hep grubun en
 * alçak basamağındadır: asıl yüzeyin üstüne çıkmaz, yakındaki basamağa gölge düşürmez.
 */
const PI = Math.PI, BURUN = 0.032, HEP = 0.004; // burun şeridinin eni; alnın komşu yüzlere girme payı (üst yüz dilimli olduğu için kenarı ancak böyle deliksiz kapanır)
const bare = () => null;

export function createStairs({ batch, ground, kit, R, frame, slopedWall, newel, bentWall, T, CIK, BABA, YOL }) {
  /** Dörtgen: a, b, c, d dışarıdan bakınca saat yönünün tersi. l, r: sol ve sağ kenarın doğrusal rengi. */
  const face = (a, b, c, d, mat, uv, l, r = l) => batch.quad(a, b, c, d, mat, '#fff', uv, false, [...l, ...r, ...r, ...l]);
  /** Düz üst yüz: kenarında ayrı renkte şerit, ortasında döşeme. */
  function deck(P, a, b, y, [mat, color, edge], e = 0.26) {
    const q = (x0, x1, z0, z1, m, c) => face(P(x0, y, z1), P(x1, y, z1), P(x1, y, z0), P(x0, y, z0), m, [x0, -z1, x1, -z1, x1, -z0, x0, -z0], on(m, c));
    q(-a, a, -b, e - b, 'slab', edge); q(-a, a, b - e, b, 'slab', edge); q(-a, e - a, e - b, b - e, 'slab', edge); q(a - e, a, e - b, b - e, 'slab', edge); q(e - a, a - e, e - b, b - e, mat, color);
  }

  /** Bir merdiven kolu. first: kolun ilk basamağının merdiven içindeki sırası, total: merdivenin basamak sayısı. open(taraf): o yan açık mı. */
  function flight(p, d, first, total, open) {
    const P = frame(p.x, p.z, p.yaw), a = p.w / 2, n = p.steps, y0 = p.base - 0.6, high = total * p.rise, L = j => p.yTop - j * p.rise, Z = j => (j < 0 ? -p.len / 2 : (j + 1) * p.run - p.len / 2); // j. basamağın kotu ve ön kenarı
    const q = j => ({ j: first + j, n: total, t: (first + j) / Math.max(1, total - 1), a, h: high }), [b0, b1] = STEP.burun, [r0, r1] = STEP.boya;
    /** kat: bir arada çizilen basamak. */
    const kol = kat => {
      const far = kat > 2, B = [0], paint = far && d.far ? d.far : d.paint; for (let j = (n - 1) % kat || kat; j < n; j += kat) B.push(j); // alınların durduğu basamaklar: kolun başı ve sonu hep yerindedir
      B.forEach((j, m) => {
        const e = B[m + 1] ?? n, yT = L(j), yB = L(e), z = Z(j), u = far ? 0 : R() * 2.4, k = far ? 1 : 0.97 + R() * 0.06, mid = q((j + e - 1) >> 1);
        if (paint.tile) for (let i = j; i < (far ? j + 1 : e); i++) { // sırlı karo: her alın dokunun bir sırası
          const r = paint.tile(first + (far ? mid.j - first : i)), tint = rgb(paint.tint); if (far) { face(P(-a, yB - HEP, z), P(a, yB - HEP, z), P(a, yT + HEP, z), P(-a, yT + HEP, z), 'paint', [0, 0, 1, 0, 1, 1, 0, 1], KARO[r].map((v, c) => v * tint[c])); continue; }
          const lo = L(i + 1) - HEP, hi = L(i) + HEP, s = HEP / p.rise; face(P(-a, lo, z), P(a, lo, z), P(a, hi, z), P(-a, hi, z), 'glaze', [-a, (r - s) * TILE, a, (r - s) * TILE, a, (r + 1 + s) * TILE, -a, (r + 1 + s) * TILE], tint.map(v => v * 1.12 * k));
        } else for (const [x0, x1, c] of slices(paint, a, mid, (total - first - (j + e) / 2) * p.rise)) face(P(x0, yB - HEP, z), P(x1, yB - HEP, z), P(x1, yT + HEP, z), P(x0, yT + HEP, z), far ? 'paint' : 'step', [u + x0, r0, u + x1, r0, u + x1, r1, u + x0, r1], far ? rgb(c) : on('boya', c, k));
        if (e < n) { // sonraki basamağın üstü (kolunki eşik taşıdır). Uzakta desen yalnız alındadır: üst yüz ortasının tek rengini taşır. Düşük ayarda burun ayrı şerit değil, dokunun kendi açık çizgisidir
          const f = Z(e), g = q(e); if (far) { const c = rgb((d.top && slices(d.top, a, g).find(p => p[1] > 0.01)?.[2]) || d.stone); face(P(-a, yB, f), P(a, yB, f), P(a, yB, z), P(-a, yB, z), 'paint', [0, 0, 1, 0, 1, 1, 0, 1], c); }
          else for (const [x0, x1, c0, c1] of slices(d.top || bare, a, g)) { const ust = d.sett && !c0 ? 'dolgu' : 'ust', t0 = STEP[kit.lite && ust === 'ust' ? 'burun' : ust][0], t1 = STEP[ust][1], tone = c => on(ust, c || d.stone, k); face(P(x0, yB, f), P(x1, yB, f), P(x1, yB, z), P(x0, yB, z), 'step', [u + x0, t0, u + x1, t0, u + x1, t1, u + x0, t1], tone(c0), tone(c1)); }
        }
        if (kat === 1 && !kit.lite) for (const [x0, x1, c0, c1] of slices(d.top || bare, a, q(j))) { const tone = c => on('burun', c ? blend(c, d.nose, d.shine ?? 0.45) : d.nose, k); face(P(x0, yT + 0.003, z), P(x1, yT + 0.003, z), P(x1, yT + 0.003, z - BURUN), P(x0, yT + 0.003, z - BURUN), 'step', [u + x0, b0, u + x1, b0, u + x1, b1, u + x0, b1], tone(c0), tone(c1)); } // burun: altındaki boyanın açık tonu
        for (const h of [1, -1]) if (open(h > 0 ? 'L' : 'R')) { const back = Z(m ? B[m - 1] : -1), A = P(h * a, y0, h > 0 ? z : back), C = P(h * a, y0, h > 0 ? back : z); batch.quad(A, C, [C[0], yT, C[2]], [A[0], yT, A[2]], d.wall[0], d.wall[1]); }
      });
    };
    ground.addStairs({ x: p.x, z: p.z, w: p.w, d: p.len, y0, yLow: p.yBot, yHigh: p.yTop, steps: n, yaw: p.yaw + PI, mat: 'stone', tag: YOL });
    if (batch.bands) { for (const [band, kat] of [['uzak', kit.lite ? 4 : 3], ['orta', 2], ['tam', 1]]) { batch.band = band; kol(kat); } batch.band = null; } else kol(1);
    // Eşik: her kolun başında, bütün genişlikte açık şerit. Üstten gelen sürücü merdivenin nerede başladığını basamağı görmeden okur. Arkaya 2 cm yükselir ki sahanlık taşıyla aynı düzleme düşmesin
    const on0 = Z(0), ark = -p.len / 2 - (first ? 0.12 : 0.22), h = p.yTop + 0.02; batch.quad(P(-a, p.yTop, on0), P(a, p.yTop, on0), P(a, h, ark), P(-a, h, ark), 'marble', d.sill || '#fff6e4', [-a, on0, a, on0, a, ark, -a, ark]);
  }

  function stair(s) {
    const d = dressOf(s), parts = layoutStair(s), total = parts.reduce((n, p) => n + (p.steps || 0), 0), [wm, wc] = d.wall, trim = { mat: wm, color: wc, cap: d.cap };
    // cik: yan duvar basamağın 2 cm içine girer; uçurum boyunca inen kolda (bare) yukarıdaki korkulukla da aynı düzleme düşmesin
    const cik = s.bare ? 2 * CIK : CIK, open = (i, side) => s.slot || s.bare === side || (s.open || []).some(o => o[0] === i && o[1] === side), duz = (i, q) => { const p = parts[i]; return !p || (!p.turn && !open(i, q)); }; // komşu parçanın o yanında da duvar var mı (yoksa baba var)
    let first = 0; parts.forEach((p, i) => {
      const y0 = p.base - 0.6, P = p.kind !== 'fan' ? frame(p.x, p.z, p.yaw) : null, a = p.w / 2, off = a + T / 2 - cik;
      if (p.kind === 'flight') {
        flight(p, d, first, total, q => !s.slot && open(i, q)); first += p.steps;
        if (i === 0 && !s.slot) { const [l, r] = ['L', 'R'].map(q => (open(i, q) ? a : a - cik)), b = -p.len / 2; batch.quad(P(l, y0, b), P(-r, y0, b), P(-r, p.yTop, b), P(l, p.yTop, b), wm, wc); } // yan duvarların ucuna binmez
        for (const e of [1, -1]) { const q = e > 0 ? 'L' : 'R'; if (!open(i, q)) { const c = P(e * off, 0, 0); slopedWall({ x: c[0], z: c[2], yaw: p.yaw, w: T, d: p.len, y0, ya: p.yTop + 0.5, yb: p.yBot + 0.5, ...trim, alin: [!duz(i - 1, q), !duz(i + 1, q)] }); } }
      } else if (p.kind === 'land') {
        ground.addBox({ x: p.x, z: p.z, w: p.w, d: p.len, y0, y1: p.y, yaw: p.yaw, mat: 'stone', tag: YOL }); deck(P, a, p.len / 2, p.y, d.land);
        const sides = p.turn ? [p.turn > 0 ? 'R' : 'L', 'F'] : i === parts.length - 1 ? ['L', 'R', 'F'] : ['L', 'R'], h = p.y + 0.5, b = p.len / 2; // son sahanlık dam terasıdır, önü de gövdedir
        for (const q of sides) if (open(i, q)) { // duvarsız yanda sahanlığın gövdesi görünür
          if (s.slot) continue; const [A, B] = { L: [[a, b], [a, -b]], R: [[-a, -b], [-a, b]], F: [[-a, b], [a, b]] }[q]; batch.quad(P(A[0], y0, A[1]), P(B[0], y0, B[1]), P(B[0], p.y, B[1]), P(A[0], p.y, A[1]), wm, wc);
        } else {
          const c = q === 'F' ? P(0, 0, p.len / 2 + T / 2 - cik) : P((q === 'L' ? 1 : -1) * off, 0, p.turn ? T / 2 : 0);
          slopedWall({ x: c[0], z: c[2], yaw: p.yaw + (q === 'F' ? PI / 2 : 0), w: T, d: q === 'F' ? p.w : p.len + (p.turn ? T : 0), y0, ya: h, yb: h, ...trim, alin: p.turn ? [true, true] : [!duz(i - 1, q), !duz(i + 1, q)] });
        }
      } else {
        // Yelpaze: giriş ve çıkış kirişleri arasında, dış yanı yay olan çokgen
        const C = Math.cos, N = Math.sin, corner = (w, sd, q) => [p.x + N(w) * p.c * q + C(w) * sd * p.w / 2, p.z + C(w) * p.c * q - N(w) * sd * p.w / 2], out = p.yaw1 > p.yaw ? -1 : 1;
        const chain = sd => { const A = corner(p.yaw, sd, -1), B = corner(p.yaw1, sd, 1), pts = [A]; if (sd === out) { const a0 = Math.atan2(A[0] - p.x, A[1] - p.z); let a1 = Math.atan2(B[0] - p.x, B[1] - p.z); while (a1 - a0 > PI) a1 -= 2 * PI; while (a0 - a1 > PI) a1 += 2 * PI; for (let j = 1; j < 6; j++) { const g = a0 + (a1 - a0) * j / 6; pts.push([p.x + N(g) * p.r, p.z + C(g) * p.r]); } } pts.push(B); return pts; };
        const Lc = chain(1), Rc = chain(-1), poly = [...Rc, ...Lc.reverse()], pos = [p.x, p.y, p.z], uv = [p.x, p.z], idx = [], [mat, color] = d.land, tone = on(mat, color), tones = [...tone];
        for (const q of poly) { pos.push(q[0], p.y, q[1]); uv.push(q[0], q[1]); tones.push(...tone); } for (let j = 0; j < poly.length; j++) idx.push(0, j + 1, (j + 1) % poly.length + 1);
        ground.addSurface(pos, idx, 'stone', YOL); batch.surface(pos, idx, uv, mat, '#fff', tones); ground.addCylinder({ x: p.x, z: p.z, r: p.c * 0.96, y0, y1: p.y - 0.002, mat: 'stone', tag: YOL });
        for (const [ch, sd] of [[Lc.reverse(), 1], [Rc, -1]]) bentWall(ch, [p.yaw, p.yaw1].map(w => [C(w) * sd, -N(w) * sd]), y0, p.y + 0.5, wm, wc, d.cap);
      }
    });
    if (s.slot) return; // yarığın duvarları kendi babalarını taşır
    const f = parts[0], l = parts[parts.length - 1], A = frame(f.x, f.z, f.yaw), B = frame(l.x, l.z, l.yaw), o = s.w / 2 + T / 2 - cik, post = d.newel || wc; // baba duvarı ortalar ve sarar
    for (const e of [1, -1]) {
      const q = e > 0 ? 'L' : 'R';
      if (l.kind !== 'land' && !open(parts.length - 1, q)) { const c = B(e * o, 0, l.len / 2 + 0.2); newel(c[0], c[2], l.base - 0.5, l.yBot, l.yaw, 0.95, post, d.cap); }
      if (!open(0, q)) { const c = A(e * o, 0, (BABA - f.len) / 2 - 2 * CIK); newel(c[0], c[2], f.yTop - 1, f.yTop, f.yaw, 0.95, post, d.cap); }
    }
  }
  return () => STAIRS.forEach(stair);
}
