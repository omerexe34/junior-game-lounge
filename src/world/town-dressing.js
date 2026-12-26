import { rng } from '../core/math.js';
import { LEVEL, LINES, PATCHES, ROAD, STAIRS, levelAt, roadDist } from './town-plan.js';
import { FINALE } from './town-data.js';
import { planGardens } from './town-houses.js';
/**
 * Kasabanın süsü: hat boyunu iki yandan ve yukarıdan çerçeveleyen çiçek, ağaç ve ip; bir de meydanların döşemesi.
 * pave() eşyalardan önce, dress() bütün eşyalardan sonra çalışır ve kendi rastgele akışını kullanır: burada bir şey eklenip çıkınca
 * eski eşyaların hiçbirinin yeri oynamaz.
 * Katı olan her şey hatların, merdivenlerin ve transfer koridorlarının kenarından en az GERI kadar uzaktır. Çiçek, çamaşır ve ip
 * çarpışmasızdır; sokağın üstünden geçen ip en az ALTI kadar yüksektedir, takip kamerasının görüşünü kesmez.
 */
const PI = Math.PI, GERI = 2, ALTI = 4.4, TAS = '#efe4cf', TUGLA = '#c98a5a', CICEK = ['#c72a78', '#d8408c', '#c72a78', '#e0662c', '#c72a78', '#e86aa6'];
/** Zeminin düz kotu: teras içindeki sekiler (garaj önü) kendi kotundadır. */
const floorAt = (x, z) => PATCHES.find(p => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1)?.y ?? LEVEL[levelAt(x, z)];

/** Hattın metrede bir örneği, köşeleri yuvarlanmış: { x, z, tx, tz } (t: gidiş yönü). */
const TRAILS = LINES.map(({ pts }) => {
  const P = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], n = Math.max(1, Math.round(Math.hypot(c - a, d - b))); for (let k = 1; k <= n; k++) P.push([a + (c - a) * k / n, b + (d - b) * k / n]); }
  const S = P.map((_, i) => { const m = Math.min(3, i, P.length - 1 - i); let x = 0, z = 0; for (let k = -m; k <= m; k++) { x += P[i + k][0]; z += P[i + k][1]; } return [x / (2 * m + 1), z / (2 * m + 1)]; });
  return S.map(([x, z], i) => { const [a, b] = S[Math.max(0, i - 1)], [c, d] = S[Math.min(S.length - 1, i + 1)], l = Math.hypot(c - a, d - b) || 1; return { x, z, tx: (c - a) / l, tz: (d - b) / l }; });
});
/** Hatların doğru parçaları, düz dizide: x, z, boy vektörü, 1/boy², yarı en, hattın sırası. Binlerce kez sorulur. */
const SEGS = Float64Array.from(LINES.flatMap(({ pts, w }, j) => pts.slice(1).flatMap(([c, d], i) => { const [a, b] = pts[i], vx = c - a, vz = d - b; return [a, b, vx, vz, 1 / (vx * vx + vz * vz || 1), w, j]; })));
/** (x, z) bir hattın yolunda mı? j numaralı hat sayılmaz. */
function onOther(j, x, z, r) {
  for (let i = 0; i < SEGS.length; i += 7) { if (SEGS[i + 6] === j) continue; const px = x - SEGS[i], pz = z - SEGS[i + 1], vx = SEGS[i + 2], vz = SEGS[i + 3], t = Math.max(0, Math.min(1, (px * vx + pz * vz) * SEGS[i + 4])), a = px - vx * t, b = pz - vz * t, w = SEGS[i + 5] + r; if (a * a + b * b < w * w) return true; }
  return false;
}

// ---------------------------------------------------------------------------------------------- meydan döşemesi
/**
 * Meydanlar: kenarda açık taş bordür, içinde bölmeler, ortada meydanın kendi işareti. Puan yıldızı (markers.js) işaretin ortasına boyanır.
 * step: bölme aralığı (m); rings: bölmelerin girmediği daireler [x, z, r].
 */
const SQUARES = [
  { x0: -11.4, z0: -110.8, x1: 29.4, z1: -102.7, step: 6.8, rings: [[21, -106.8, 3.2]] },
  { x0: -21.4, z0: 101.4, x1: 28.4, z1: 113.3, step: 5.9, rings: [[13.5, 107.5, 4.1], [-13.4, 107.3, 4.7]] },
  { x0: -21.4, z0: 18.4, x1: -8.6, z1: 29.6, step: 0, rings: [] },
];

/** Meydan işaretlerinin yeri ve yarıçapı; üstüne başka boya (seksek) gelmez. */
const WHEEL = [21, -106.8, 2.85], SUN = [0, -18.9, 4], DIAL = [-13.4, 107.3, 4.4], ROSE = [0, 169.6, 3.2];
export const onMosaic = (x, z, r = 0) => [WHEEL, SUN, DIAL, ROSE].some(([a, b, q]) => Math.hypot(x - a, z - b) < q + r);

/** Evler ve duvarlar örüldükten sonra, eşyalardan önce çağrılır: şeritler merdivene, tarha, yola ve çimene gelince kesilir. */
export function pave({ batch, ground }) {
  const LIFT = 0.012, PARCA = 8, lay = (P, I, color) => { const U = []; for (let i = 0; i < P.length; i += 3) U.push(P[i], P[i + 2]); ground.addCover(P, I); batch.surface(P, I, U, 'marble', color); };
  const quad = (y, a, b, c, d, color) => lay([a, b, c, d].flatMap(p => [p[0], y, p[1]]), [0, 1, 2, 0, 2, 3], color);
  /** Düz parke mi? Merdiven, duvar ve ev yukarıdan bakınca zeminden yüksektir. */
  const clear = (x, z, y) => ground.matFn(x, z) === 'cobble' && roadDist(x, z) > 0.4 && Math.abs(ground.height(x, z, y + 4) - y) < 0.02;
  /** İki nokta arasında w enli şerit; skip(x, z) doğruysa orada kesilir. Boyu PARCA'yı geçmeyen dörtgenlerden dizilir: uzun üçgen, içinde durduğu karonun kutusunu büyütür ve uzaktaki karolar da en ayrıntılı hâliyle çizilirdi. */
  function band(x0, z0, x1, z1, w, color, skip = () => false) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.4), tx = (x1 - x0) / L, tz = (z1 - z0) / L, ox = tz * w / 2, oz = -tx * w / 2, y = floorAt((x0 + x1) / 2, (z0 + z1) / 2), at = i => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n];
    for (let i = 0, a = -1; i <= n + 1; i++) {
      const [x, z] = at(i), ok = i <= n && !skip(x, z) && [-1, 1].every(e => clear(x + ox * e, z + oz * e, y)); if (ok && a < 0) a = i; if (ok || a < 0) continue;
      if (i - 1 - a > 2) for (let m = Math.ceil((i - 1 - a) * L / n / PARCA), k = 0; k < m; k++) { const [p, q] = at(a + (i - 1 - a) * k / m), [r, s] = at(a + (i - 1 - a) * (k + 1) / m); quad(y + LIFT, [p + ox, q + oz], [p - ox, q - oz], [r - ox, s - oz], [r + ox, s + oz], color); } a = -1;
    }
  }
  function ring(x, z, r0, r1, color, seg = 40) { const y = floorAt(x, z) + LIFT + 0.004, P = [], I = []; for (let i = 0; i <= seg; i++) { const a = i / seg * 2 * PI; for (const r of [r0, r1]) P.push(x + Math.sin(a) * r, y, z + Math.cos(a) * r); if (i) { const b = i * 2; I.push(b - 2, b - 1, b + 1, b - 2, b + 1, b); } } lay(P, I, color); }
  /** Merkezden dışa n ışın: r0'da a0, r1'de a1 yarı enli. */
  function rays(x, z, n, r0, r1, a0, a1, color, turn = 0) { const y = floorAt(x, z) + LIFT + 0.004, P = [], I = []; for (let i = 0; i < n; i++) { const a = turn + i / n * 2 * PI, s = Math.sin(a), c = Math.cos(a), b = i * 4; for (const [r, q] of [[r0, a0], [r1, a1], [r1, -a1], [r0, -a0]]) P.push(x + s * r + c * q, y, z + c * r - s * q); I.push(b, b + 3, b + 2); if (a1) I.push(b, b + 2, b + 1); } lay(P, I, color); }

  // Yol taşı: hattın iki kıyısında açık renk ince şerit, gözü bir sonraki merdivene götürür. Merdivende, yolda, çimende, meydanda ve hatların kavşağında kesilir.
  TRAILS.forEach((T, j) => {
    const square = (x, z) => SQUARES.some(s => x > s.x0 - 0.6 && x < s.x1 + 0.6 && z > s.z0 - 0.6 && z < s.z1 + 0.6), o0 = LINES[j].w + 0.32, o1 = o0 + 0.26;
    for (const e of [1, -1]) {
      let run = [], y = 0; const at = (t, o) => [t.x + t.tz * o * e, t.z - t.tx * o * e];
      for (let i = 0; i <= T.length; i++) {
        const t = T[i], [a, b] = t ? at(t, o0) : [0, 0], [c, d] = t ? at(t, o1) : [0, 0], g = t ? floorAt(a, b) : 0, ok = t && !square(a, b) && !onOther(j, a, b, 0.2) && !onMosaic(a, b, 0.4) && clear(a, b, g) && clear(c, d, g);
        if (ok && (!run.length || g === y)) { run.push(t); y = g; continue; }
        if (run.length > 3) for (let k = 0; k < run.length - 1; k += PARCA) { // düz giderken ara köşe konmaz
          const piece = run.slice(k, run.length - k - PARCA < 3 ? undefined : k + PARCA + 1), P = [], I = [], [p, r] = e > 0 ? [o1, o0] : [o0, o1]; let was = null;
          piece.forEach((q, i) => { if (i && i < piece.length - 1 && was.tx * q.tx + was.tz * q.tz > 0.9995) return; was = q; const n = P.length / 3; for (const w of [p, r]) { const [u, v] = at(q, w); P.push(u, y + LIFT, v); } if (n) I.push(n - 2, n - 1, n + 1, n - 2, n + 1, n); }); lay(P, I, TAS); if (piece.length > PARCA + 1) break;
        }
        run = ok ? [t] : []; y = g;
      }
    }
  });
  for (const s of SQUARES) {
    const inside = (x, z) => s.rings.some(([a, b, r]) => Math.hypot(x - a, z - b) < r), w = 0.42; band(s.x0, s.z0, s.x1, s.z0, w, TAS); band(s.x0, s.z1, s.x1, s.z1, w, TAS); band(s.x0, s.z0, s.x0, s.z1, w, TAS); band(s.x1, s.z0, s.x1, s.z1, w, TAS); if (!s.step) continue;
    const nx = Math.round((s.x1 - s.x0) / s.step), nz = Math.round((s.z1 - s.z0) / s.step); for (let i = 1; i < nx; i++) { const x = s.x0 + (s.x1 - s.x0) * i / nx; band(x, s.z0, x, s.z1, 0.24, TAS, inside); } for (let i = 1; i < nz; i++) { const z = s.z0 + (s.z1 - s.z0) * i / nz; band(s.x0, z, s.x1, z, 0.24, TAS, inside); }
  }
  // Garaj önü: bisiklet tekerleği
  { const [x, z, r] = WHEEL; ring(x, z, r - 0.35, r, TUGLA); ring(x, z, r - 0.57, r - 0.45, TAS); ring(x, z, 0, 0.34, TUGLA, 16); rays(x, z, 16, 0.34, r - 0.57, 0.045, 0.045, TAS); }
  // Lantern Hill: iki merdiven arasındaki sahanlıkta güneş
  { const [x, z, r] = SUN; ring(x, z, r - 0.4, r, TUGLA, 44); ring(x, z, 1.75, 1.95, TAS); rays(x, z, 12, 2.1, r - 0.6, 0.24, 0, TAS); rays(x, z, 12, 2.1, r - 1.1, 0.14, 0, TUGLA, PI / 12); }
  // Clock Square: kulenin eteği ve saat kadranı
  ring(13.5, 107.5, 3.4, 3.9, TUGLA); { const [x, z, r] = DIAL; ring(x, z, r - 0.4, r, TUGLA, 44); ring(x, z, 1.75, 1.95, TAS); rays(x, z, 12, 2.7, r - 0.7, 0.11, 0.11, TAS); rays(x, z, 4, 2.3, r - 0.7, 0.2, 0.2, TUGLA); }
  // Kordon: iki açık şeridin arasında dalga, hattın sonunda rüzgâr gülü
  const zig = 3.2; band(-60, 165.9, 112, 165.9, 0.35, TAS); band(-60, 174.7, 112, 174.7, 0.35, TAS);
  for (let x = -57.6; x < 108; x += zig * 2) { if (Math.abs(x) < 9) continue; const lane = (a, b) => onOther(-1, a, b, 0.7); band(x, 171.2, x + zig, 173.4, 0.36, TUGLA, lane); band(x + zig, 173.4, x + zig * 2, 171.2, 0.36, TUGLA, lane); }
  { const [x, z, r] = ROSE; ring(x, z, r - 0.25, r, TUGLA, 40); rays(x, z, 4, 0, r - 0.3, 0.5, 0, TAS); rays(x, z, 4, 0, r - 1.1, 0.42, 0, TUGLA, PI / 4); }
}

// ---------------------------------------------------------------------------------------------- çiçek, ağaç, ip
/** Yol boyunun ağacı, terasa göre: rıhtımda zaten palmiye var. */
const AVENUE = [null, 'olive', 'oleander', 'lemon', 'oleander', 'olive', 'cypress', 'cypress', 'olive', 'olive', 'olive'], AGAC = { olive: 0.86, oleander: 1.05, lemon: 1.15, cypress: 0.78 };

/** Hat boyunun sırası, terasa göre (rıhtım 0 ... Skygate 10). */
const VERGE = [
  ['ag', 'tekne', 'kasa', 'masa'], ['lemon', 'kasa', 'oleander', 'tekne', 'masa'], ['oleander', 'masa', 'lemon', 'saksi'], ['lemon', 'masa', 'oleander', 'tekne', 'olive', 'saksi'],
  ['olive', 'saksi', 'oleander', 'masa'], ['olive', 'oleander', 'kasa', 'olive', 'tekne'], ['lemon', 'oleander', 'bank', 'olive', 'saksi'], ['olive', 'oleander', 'tekne', 'olive', 'bank'],
  ['lemon', 'masa', 'oleander', 'saksi', 'bank'], ['olive', 'tekne', 'oleander', 'masa', 'saksi'], ['oleander', 'olive', 'saksi', 'bank', 'tekne'],
];

/** Bütün eşya yerleştikten sonra: put, near, take decorate()'in yer defteridir (town-decor.js). */
export function dress({ batch, ground, kit }, { put, near, take }, houses) {
  const R = rng(6143), GARDENS = planGardens(), y = (x, z, top) => ground.height(x, z, top);
  /** Bahçe duvarının dışında, terasın düz kotunda mı? */
  const street = (x, z, r) => { const g = floorAt(x, z); return !GARDENS.some(q => Math.abs(x - q.x) < q.w / 2 + r && Math.abs(z - q.z) < q.d / 2 + r) && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => Math.abs(y(x + a, z + b, g + 2) - g) < 0.06); };
  /** Sokağa eşya: hatlardan GERI kadar uzakta, bahçe ve kapı önünde değil. spare: düşük ayarda yalnız yeri ayrılır, konmaz; öteki eşyalar her ayarda aynı yerde kalır (kasabalıların yolları: town-walks.js). */
  let spare = false; const nothing = () => {}, place = (r, x, z, fn) => !near(x, z, r) && street(x, z, r) && put(r, x, z, spare && kit.lite ? nothing : fn, { lane: GERI, top: floorAt(x, z) + 1 }); // sokağın kotu: iki metredeki tentenin üstü değil

  FINALE.run.forEach(([c, d], i, R) => { if (!i) return; const [a, b] = R[i - 1], n = Math.ceil(Math.hypot(c - a, d - b)); for (let k = 0; k <= n; k++) take(a + (c - a) * k / n, b + (d - b) * k / n, 2.2); }); // denize uçulan son düzlük boş kalır
  crowns(); jars(); avenue(); across(); climbers(); verge(); quay();

  /** Merdiven başında korkuluğun sokağa bakan yüzünü ve üstünü saran begonvil: yaklaşan sürücünün iki yanında renkli iki kanat. */
  function crowns() {
    STAIRS.forEach((s, n) => {
      if (s.yaw || s.w < 5) return; const color = CICEK[n % CICEK.length];
      for (const e of [1, -1]) {
        const at = k => s.x + e * (s.w / 2 + 1.25 + k * 0.6), wall = x => { const h = y(x, s.z - 0.16, s.y + 1.3) - s.y; return h > 0.4 && h < 1.2 ? h : 0; }; let m = 0; while (m < (kit.lite ? 4 : 6) && wall(at(m)) && !near(at(m), s.z - 0.5, 0.25)) m++;
        if (m > 2) kit.bougainvillea({ x: (at(0) + at(m - 1)) / 2, y: s.y, z: s.z - 0.36, yaw: PI, w: (m - 1) * 0.6 + 0.8, h: wall(at(0)) + 0.3, color, seed: n * 2 + (e > 0) });
      }
    });
  }
  /** Merdiven babalarının üstünde sardunya: her merdivenin iki ucu uzaktan seçilir. Babanın üstündedir, yolu daraltmaz; çarpışması yoktur. */
  function jars() {
    const top = (x, z, h, n) => { if (Math.abs(y(x, z, h + 0.5) - h) < 0.06) kit.put(n % 3 ? 'saksi' : 'teneke', { x, y: h - 0.01, z, yaw: n, s: n % 3 ? 0.78 : 1 }, n % 2 ? '#d8352f' : '#e2557f'); };
    STAIRS.forEach((s, n) => {
      if (s.w < 5 || s.twin) return; const b = s.bottom, w = s.w / 2 + 0.15, c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), C = Math.cos(b.yaw), Q = Math.sin(b.yaw), l = s._parts[s._parts.length - 1].w / 2 + 0.15;
      for (const e of [1, -1]) { top(s.x + c * e * w + q * 0.21, s.z - q * e * w + c * 0.21, s.y + 0.95, n); top(b.x + C * e * l + Q * 0.2, b.z - Q * e * l + C * 0.2, b.y + 0.95, n); }
    });
  }
  /** Ağaç dibi: taş çerçeve içinde toprak. */
  function pit(x, z, gy, r = 0.62) { batch.box({ x, z, w: r * 2 + 0.24, d: r * 2 + 0.24, y0: gy, y1: gy + 0.012, mat: false, top: 'marble', topColor: TAS }); batch.box({ x, z, w: r * 2, d: r * 2, y0: gy, y1: gy + 0.022, mat: false, top: 'dirt', topColor: '#ffffff' }); }
  function tree(kind, x, z) { const yaw = R() * 6.28, scale = AGAC[kind] * R.range(0.92, 1.08); return place(1, x, z, (a, b, c) => { pit(a, c, b); kit.tree({ kind, x: a, y: b, z: c, yaw, scale, seed: Math.round(a * 3 + c) }); }); }
  /** Yol boyunca iki yanda ağaç sırası. */
  function avenue() {
    let s = 5, n = 0; for (let i = 1; i < ROAD.length; i++) {
      const a = ROAD[i - 1], b = ROAD[i], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l; s += l; if (s < 11) continue; s = 0; n++;
      for (const e of [1, -1]) { const x = b.x + tz * 5.1 * e, z = b.z - tx * 5.1 * e, kind = AVENUE[levelAt(x, z)]; spare = e > 0 === n % 2 > 0; if (kind) tree(kind, x, z); }
    }
  }
  /**
   * Hat boyu: merdivenler arasındaki düzde iki yana sırayla ağaç, çiçek, masa, kasa. Yanından bir şeyler geçen sürücü hızını da duyar.
   * VERGE: terasa göre sıra. Düşük ayarda her ikinciden biri konmaz.
   */
  function verge() {
    TRAILS.forEach((T, j) => {
      const n = [j, j + 2], next = [2, 6];
      T.forEach((t, i) => [1, -1].forEach((e, q) => {
        if (i < next[q] || ground.matFn(t.x, t.z) !== 'cobble' || Math.abs(y(t.x, t.z) - floorAt(t.x, t.z)) > 0.05) return;
        const L = VERGE[levelAt(t.x, t.z)], what = L[n[q] % L.length]; spare = n[q] % 2 > 0;
        for (let o = LINES[j].w + GERI + 0.9; o < 8.5; o += 0.8) { const x = t.x + t.tz * o * e, z = t.z - t.tx * o * e; if (levelAt(x, z) !== levelAt(t.x, t.z) || !scene(what, x, z, Math.atan2(-t.tz * e, t.tx * e))) continue; n[q]++; next[q] = i + R.range(7, 10); return; }
        next[q] = i + 2.5;
      }));
    });
  }
  /** Tek bir köşe. yaw: hatta bakan yön. */
  function scene(what, x, z, yaw) {
    if (AGAC[what]) return tree(what, x, z); const at = (a, b) => [x + Math.cos(yaw) * a + Math.sin(yaw) * b, z - Math.sin(yaw) * a + Math.cos(yaw) * b];
    if (what === 'saksi') return place(0.8, x, z, (_, g) => [[-0.42, 0, 1.25], [0.3, 0.2, 1], [0.12, -0.42, 1.1]].forEach(([a, b, s], i) => { const [u, v] = at(a, b); kit.pot({ x: u, y: g, z: v, s, kind: i === 1 ? 'teneke' : 'saksi', color: CICEK[(i * 2 + Math.round(x)) % 5 | 0], seed: i + 1 }); }));
    if (what === 'masa') return place(1.35, x, z, (_, g) => kit.cafeTable({ x, y: g, z, yaw: yaw + 0.4, umbrella: ['#c8502b', '#1747a6', '#e0a526', '#2f6350'][Math.abs(Math.round(x + z)) % 4] }));
    if (what === 'kasa') return place(1, x, z, (_, g) => { const [a, b] = at(-0.5, 0.1), [c, d] = at(0.16, 0), [u, v] = at(0.75, -0.15); kit.crate({ x: a, y: g, z: b, yaw: yaw + 0.15, fruit: '#f0a22c' }); kit.crate({ x: a, y: g + 0.27, z: b, yaw: yaw - 0.1, fruit: '#d8352f' }); kit.crate({ x: c, y: g, z: d, yaw: yaw - 0.05, fruit: '#6da33a' }); kit.barrel({ x: u, y: g, z: v }); });
    if (what === 'ag') return place(1.3, x, z, (_, g) => { const [a, b] = at(1.1, 0.2); kit.net({ x, y: g, z, yaw }); kit.crate({ x: a, y: g, z: b, yaw: yaw + 0.3, fruit: 0 }); });
    if (what === 'bank') return place(0.95, x, z, (_, g) => kit.bench({ x, y: g, z, yaw }));
    return place(0.8, x, z, (_, g) => kit.planter({ x, y: g, z, yaw, w: 1.5, color: CICEK[Math.abs(Math.round(x * 3 + z)) % 5] })); // tekne saksı
  }
  /** Karşılıklı evlerin arasında, sokağın üstünde ip: dar arada çamaşır, genişinde flama. */
  function across() {
    const wall = h => h.y + (h.floors > 1 ? 5.2 : 0), done = [], all = houses.filter(h => h.floors > 1);
    for (const h of all) for (const o of all) {
      if (o === h || Math.abs(o.y - h.y) > 0.3) continue;
      for (const ax of [0, 1]) { // 0: x boyunca, 1: z boyunca
        const [p, q, w, d] = ax ? ['z', 'x', 'd', 'w'] : ['x', 'z', 'w', 'd'], gap = o[p] - o[w] / 2 - h[p] - h[w] / 2, lo = Math.max(h[q] - h[d] / 2, o[q] - o[d] / 2) + 0.5, hi = Math.min(h[q] + h[d] / 2, o[q] + o[d] / 2) - 0.5; if (gap < 3.4 || gap > 15 || hi < lo) continue;
        const c = lo + (hi - lo) * R.range(0.25, 0.75), yy = wall(h), A = h[p] + h[w] / 2, B = o[p] - o[w] / 2, P = v => (ax ? [c, v] : [v, c]); let open = true; for (let v = A + 0.4; v < B - 0.3; v += 0.7) if (y(...P(v), yy + 0.6) > yy - ALTI) open = false;
        const [mx, mz] = P((A + B) / 2); if (!open || done.some(([a, b]) => Math.hypot(a - mx, b - mz) < 7)) continue; done.push([mx, mz]);
        const from = [P(A)[0], yy, P(A)[1]], to = [P(B)[0], yy, P(B)[1]]; gap < 8.5 ? kit.laundry({ from, to, seed: done.length * 7 }) : kit.bunting({ from, to, light: true });
      }
    }
  }
  /** Kordon'da lambadan lambaya flama; hatların geldiği aralık ve liman merdiveninin denize bakan önü boş kalır. */
  function quay() {
    const z = 166.6, g = LEVEL[0]; for (let x = -46; x < 98; x += 16) { let open = near(x, z, 0) && near(x + 16, z, 0); for (let a = x; a <= x + 16; a++) if (onOther(-1, a, z, 1.5) || Math.abs(a) < 5) open = false; if (open) kit.bunting({ from: [x, g + 3.5, z], to: [x + 16, g + 3.5, z], sag: 0.3, light: true }); }
  }
  /** Hattan görünen ev köşelerine tırmanan begonvil: kapıya ve vitrine uzak, komşusundan en az 18 m ötede. */
  function climbers() {
    const spots = []; for (const h of houses) {
      if (h.flat || h.id) continue; const n = [Math.round(Math.sin(h.yaw || 0)), Math.round(Math.cos(h.yaw || 0))], t = h.yaw ? -1 : 1, boya = h.mural && { front: [0, t], left: [t, 0], right: [-t, 0] }[h.mural.face]; // boya: resimli yüz, sarmaşık onu örtmez
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if ((h.shop && a === n[0] && b === n[1]) || (boya && a === boya[0] && b === boya[1])) continue; const face = a ? h.w / 2 : h.d / 2, half = (a ? h.d : h.w) / 2 - 0.75;
        for (const e of [1, -1]) {
          const x = h.x + a * (face + 0.02) + b * e * half, z = h.z + b * (face + 0.02) - a * e * half; let best = 0; // hattaki sürücü bu duvarı ne kadar uzun ve karşıdan görüyor?
          for (const T of TRAILS) for (let i = 0; i < T.length; i += 2) { const t = T[i], vx = t.x - x, vz = t.z - z, q = vx * vx + vz * vz; if (q < 16 || q > 256) continue; const D = Math.sqrt(q), seen = (vx * a + vz * b) / D, ahead = -(vx * t.tx + vz * t.tz) / D; if (seen > 0.3 && ahead > 0.6) best += seen * ahead * (1 - D / 18); }
          if (best > 0.6 && !near(x + a * 0.5, z + b * 0.5, 0.3)) spots.push({ best, x, z, yaw: Math.atan2(a, b), h });
        }
      }
    }
    spots.sort((p, q) => q.best - p.best); const done = []; for (const s of spots) if (done.length < 18 && !done.some(d => Math.hypot(d.x - s.x, d.z - s.z) < 18)) { done.push(s); take(s.x, s.z, 0.3); kit.bougainvillea({ x: s.x, y: s.h.y, z: s.z, yaw: s.yaw, w: 2, h: s.h.floors > 1 ? 4.6 : 2.7, color: CICEK[done.length % 5], seed: done.length + 40 }); }
  }
}
