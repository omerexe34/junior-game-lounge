// Tam dünya ve bezleri. Bezler dünyanın pişirme kaydından okunur (world/pismis.js keep): paketlere giren liste budur. Kayıt, pismis.js yüklenmeden açılmalıdır, bu yüzden ayrı dosyadadır.
const kayit = globalThis.__pisir = {}, { W } = await import('../dev/harita/macka.mjs'); delete globalThis.__pisir;
export const ground = W.ground, world = { ...W.world, bezler: ['veri-kasaba', 'veri-dag', 'veri-macka'].flatMap(k => kayit[k].bezler) };

// Pankart sürerken okunuyor mu: gerçek hatlarda metre metre, kovalama kamerasının yerinden (3,8 m geride, 2,1 m yukarıda, 2400x1080) bezin 21 noktasına ışın
const { LINES } = await import('../src/world/town-plan.js'), { LINES: DAG } = await import('../src/world/mountain-lines.js'), { PARK } = await import('../src/world/mountain-park-plan.js'), { AXIS } = await import('../src/world/macka-plan.js'), { SPECIAL } = await import('../src/world/town-data.js');
const F = 540 / Math.tan(35 * Math.PI / 180), duz = pts => pts.slice(1).flatMap(([X, Z], i) => { const [a, b] = pts[i], L = Math.hypot(X - a, Z - b), fx = (X - a) / (L || 1), fz = (Z - b) / (L || 1); return Array.from({ length: Math.ceil(L) }, (_, q) => [a + fx * q, ground.height(a + fx * q, b + fz * q, 400), b + fz * q, fx, fz, 0]); });
/** Atlayışta sürücü yerde değil havadadır: dudaktan sonra düşen eğri. */
const ucus = (T, s) => { const y = T.y(s); return T.jumps.reduce((m, j) => { const d = s - (j.sL ?? 1e9); return d > 0 && d < 30 && j.v ? Math.max(m, j.lipY + d * j.tan - 7 * (d / j.v) ** 2 * (1 + j.tan ** 2)) : m; }, y); };
const dukkan = SPECIAL.find(q => q.id === 'dukkan'), kapi = [dukkan.x, dukkan.z + dukkan.d / 2 + 2];
/** [ad, [x, y, z, yön x, yön z, iniş eğimi]...]: şehrin hatları, Maçka, dükkâna sapan yol, dağ ve park. */
export const yollar = [...LINES.map(l => [l.id, duz(l.pts)]), ['macka', duz([[AXIS, -20], [AXIS, 184]])], ['dukkan', duz([[3.6, kapi[1] + 12], [-7, kapi[1] + 12], kapi])],
  ...Object.entries({ ...DAG, ...PARK }).map(([k, T]) => [k, Array.from({ length: Math.floor(T.length) }, (_, s) => { const o = T.path.at(s); return [o.x, ucus(T, s), o.z, o.tx, o.tz, Math.max(-0.2, Math.min(0.6, (T.y(Math.max(0, s - 3)) - T.y(Math.min(T.length, s + 3))) / 6))]; })])];
const acik = (e, q) => { const l = Math.hypot(...q); if (ground.ray(...e, q[0] / l, q[1] / l, q[2] / l, l, 0.02) < l - 0.2) return false; for (let t = 1; t < l - 0.4; t += 0.4) if (ground.terrainY(e[0] + q[0] * t / l, e[2] + q[2] * t / l) > e[1] + q[1] * t / l) return false; return true; };
/** Pankartın en az %90'ının açık, ekranda ve en az 110 piksel uzunluğunda kaldığı en uzun yol: { hat, metre, piksel, x, z }. */
export function okunur(b) {
  const P = []; for (let i = 0; i < 7; i++) if (b.a) for (const v of [0.2, 0.5, 0.8]) { const u = 0.04 + 0.92 * i / 6; P.push([b.a[0] + (b.b[0] - b.a[0]) * u, b.a[1] + (b.b[1] - b.a[1]) * u - b.h * v, b.a[2] + (b.b[2] - b.a[2]) * u]); } else P.push([b.at[0] + Math.cos(b.yaw) * 0.3, b.at[1] + b.h * (0.36 + i / 12), b.at[2] - Math.sin(b.yaw) * 0.3]);
  const m = P[P.length >> 1], n = b.a ? [b.a[2] - b.b[2], b.b[0] - b.a[0]] : [Math.sin(b.yaw), Math.cos(b.yaw)], nl = Math.hypot(...n), en = { hat: '', metre: 0, piksel: 0 };
  for (const [hat, E] of yollar) { let c = 0; for (const [x, y, z, fx, fz, egim] of E) {
    const e = [x - fx * 3.8, y + 2.1, z - fz * 3.8], dx = m[0] - e[0], dz = m[2] - e[2], d = Math.hypot(dx, dz); let ok = 0, sol = 1e9, sag = -1e9;
    if (d > 4 && d < 60 && Math.abs(dx * n[0] + dz * n[1]) > 0.3 * d * nl) for (const p of P) { const q = p.map((v, i) => v - e[i]), on = q[0] * fx + q[2] * fz, X = (q[2] * fx - q[0] * fz) / on * F; if (on < 1 || Math.abs(X) > 1190 || Math.abs(q[1] / on + 0.12 + egim / 2) * F > 530 || !acik(e, q)) continue; ok++; sol = Math.min(sol, X); sag = Math.max(sag, X); }
    const piksel = b.a ? sag - sol : b.h / 2 * F / d; c = ok >= P.length * 0.9 && piksel >= 110 ? c + 1 : 0; if (c > en.metre) Object.assign(en, { hat, metre: c, piksel: Math.round(piksel), x: Math.round(x), z: Math.round(z) });
  } } return en;
}
