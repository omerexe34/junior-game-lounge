import { clamp, sat, smooth, wrap } from '../core/math.js';
import { mountainField } from '../world/mountain-field.js';
import { isRoad } from '../world/mountain-mesh.js';
import { STAIRS } from '../world/town-plan.js';

/**
 * Yardımın bildiği hatlar: merdiven eksenleri, transfer kalkışları ve dağ yolları.
 * Hepsi aynı arayüzle okunur: s hat boyunca metre, u yana uzaklık (+ sol), at(s) nokta ve yön.
 */
const RUN = 14, STEP = 0.35;

/** Kasaba hattı: birkaç köşeli kırık çizgi. pts: [[x, y, z], ...] */
function polyline(kind, pts, half, extra) {
  const n = pts.length, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n);
  let cx = 0, cz = 0, r = 0; pts.forEach((p, i) => { X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2]; S[i] = i ? S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]) : 0; cx += p[0] / n; cz += p[2] / n; });
  for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[2] - cz));
  return {
    kind, len: S[n - 1], cx, cz, r: r + half + 4, half: () => half, curv: () => 0, ...extra,
    nearest(x, z, o) {
      let best = 1e9; for (let i = 1; i < n; i++) {
        const ax = X[i - 1], az = Z[i - 1], dx = X[i] - ax, dz = Z[i] - az, l = Math.hypot(dx, dz) || 1e-6, k = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1), d = Math.hypot(ax + dx * k - x, az + dz * k - z);
        if (d < best) { best = d; o.s = S[i - 1] + l * k; o.u = ((x - ax) * dz - (z - az) * dx) / l; o.d = d; }
      } return o;
    },
    at(s, o) {
      s = clamp(s, 0, S[n - 1]); let i = 1; while (i < n - 1 && S[i] < s) i++; const l = Math.max(1e-6, S[i] - S[i - 1]), k = (s - S[i - 1]) / l;
      o.tx = (X[i] - X[i - 1]) / l; o.tz = (Z[i] - Z[i - 1]) / l; o.x = X[i - 1] + (X[i] - X[i - 1]) * k; o.z = Z[i - 1] + (Z[i] - Z[i - 1]) * k; return o;
    },
    y: s => { let i = 1; while (i < n - 1 && S[i] < s) i++; const k = sat((s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1])); return Y[i - 1] + (Y[i] - Y[i - 1]) * k; },
  };
}

/** Merdivenin ekseni: üstten 6 m yaklaşma, kollar, alttan 4 m çıkış. */
function stairLine(st) {
  const s = Math.sin(st.yaw || 0), c = Math.cos(st.yaw || 0), b = st.bottom, pts = [[st.x - s * 6, st.y, st.z - c * 6], [st.x, st.y, st.z]];
  for (const p of st._parts) { if (p.kind !== 'flight') continue; const ps = Math.sin(p.yaw) * p.len / 2, pc = Math.cos(p.yaw) * p.len / 2; pts.push([p.x - ps, p.yTop, p.z - pc], [p.x + ps, p.yBot, p.z + pc]); }
  pts.push([b.x, b.y, b.z], [b.x + Math.sin(b.yaw) * 4, b.y, b.z + Math.cos(b.yaw) * 4]);
  return polyline('stairs', pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]) > 0.05), st.w / 2, { prio: 1, id: st.id });
}

/** Transferin kalkış ekseni: dudağı bulur, geriye doğru sürülebilen yaklaşma yolunu ölçer. */
function transferLine(t, ground) {
  const f = t.from, sx = Math.sin(f.yaw), sz = Math.cos(f.yaw), c = {}, at = (d, y) => ground.height(f.x + sx * d, f.z + sz * d, y);
  // Dudak: zeminin kaçtığı ya da (masa tipi atlayışta) eğimin birden döndüğü yer
  let y = at(0, f.y + 0.6), lip = 0; for (let d = 0.1; d < f.d / 2 + 1.6; d += 0.1) {
    const h = at(d, y + 0.35), next = at(d + 0.4, h + 0.4); if (h < y - 0.3) break;
    lip = d; y = h; if (d > 0.3 && h - next < 0.3 && 2 * h - at(d - 0.4, h + 0.4) - next > 0.13) break;
  }
  const lipY = y, slope = clamp((lipY - at(lip - 0.7, lipY + 0.3)) / 0.7, -0.3, 1.2); let back = lip; y = lipY;
  for (let d = lip - 0.25; d > lip - RUN; d -= 0.25) { const h = at(d, y + STEP); if (Math.abs(h - y) > STEP) break; ground.collide(f.x + sx * d, f.z + sz * d, 0.4, h + 0.35, h + 1.4, c); if (c.hit) break; y = h; back = d; }
  const pts = [[f.x + sx * back, y, f.z + sz * back], [f.x + sx * lip, lipY, f.z + sz * lip]]; if (lip - back < 1) pts[0] = [f.x + sx * (lip - 1), lipY, f.z + sz * (lip - 1)];
  const far = Math.max(4, (t.to.x - pts[1][0]) * sx + (t.to.z - pts[1][2]) * sz), lipS = Math.hypot(pts[1][0] - pts[0][0], pts[1][2] - pts[0][2]); // dudaktan sonrası: nişan hep iniş yerine
  pts.push([pts[1][0] * 0.4 + t.to.x * 0.6 + sx * far * 0.1, t.to.y, pts[1][2] * 0.4 + t.to.z * 0.6 + sz * far * 0.1]);
  return polyline('transfer', pts, Math.max(0.6, f.w / 2 - 0.5), { prio: 1.15, id: t.id, t, lipS, lipX: f.x + sx * lip, lipZ: f.z + sz * lip, lipY, slope, dirX: sx, dirZ: sz });
}

const trailLine = T => {
  const X = T.index.xs, Z = T.index.zs; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < X.length; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const gap = T.parts.filter(p => p.kind === 'none').map(p => [p.s0, p.s1]), skip = gap.length ? s => { for (const g of gap) if (s > g[0] && s < g[1]) return true; return false; } : null;
  return {
    kind: isRoad(T) ? 'road' : 'trail', T, id: T.id, len: T.length, closed: T.path.closed, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 + 6, prio: isRoad(T) ? 0.75 : 1,
    half: s => T.half(s), curv: s => T.curv(s), nearest: (x, z, o) => T.index.nearest(x, z, o, skip), at: (s, o) => T.path.at(s, o), y: s => T.y(s),
  };
};

const made = new WeakMap();
/** Dünyanın bütün hatları. Bir kez kurulur; yardım ve yol gösterme aynı diziyi paylaşır. */
export function linesOf(world, ground) {
  if (!world?.transfers?.length) return []; let L = made.get(world);
  if (!L) made.set(world, L = [...STAIRS.map(stairLine), ...world.transfers.map(t => transferLine(t, ground)), ...mountainField().trails.map(trailLine)]); return L;
}

/**
 * Sürücünün o an izlediği hattı seçer. find(dt) her karede çağrılır; taramayı karelere böler.
 * cur: seçilen hat ya da null; s, u: üstündeki yer; w: 0..1 ne kadar ona gidiyor; way: yolda 1 ileri, -1 geri.
 */
export function createLines({ ground, world, player: P }) {
  const lines = linesOf(world, ground);
  const q = {}, o = {}, S = { lines, cur: null, s: 0, u: 0, w: 0, way: 1, transfers: lines.filter(l => l.kind === 'transfer'), trails: lines.filter(l => l.T), find, look }; let i = 0, best = null, bestW = 0;

  /** Hattın o an ne kadar çektiği: yöne ve yana uzaklığa bağlı. Bulduklarını q'ya yazar. */
  function pull(L) {
    const x = P.pos.x, z = P.pos.z; if ((x - L.cx) ** 2 + (z - L.cz) ** 2 > L.r * L.r || !L.nearest(x, z, q)) return 0;
    const half = L.half(q.s), side = 1 - smooth(half + 0.8, half + 3.2, Math.abs(q.u)); if (side <= 0 || Math.abs(L.y(q.s) - P.pos.y) > (L.T ? 4 : 2.4)) return 0;
    if (!L.closed && q.s > (L.lipS ?? L.len - 1.45) - 0.05) return 0;
    q.way = 1; L.at(q.s + 0.5, o); let e = wrap(Math.atan2(o.tx, o.tz) - P.yaw); if (L.kind === 'road' && Math.abs(e) > Math.PI / 2) { q.way = -1; e = wrap(e + Math.PI); }
    L.at(q.s + q.way * 4, o); const a = wrap(Math.atan2(o.x - P.pos.x, o.z - P.pos.z) - P.yaw), far = Math.min(Math.abs(e), Math.abs(a) + 0.15);
    return side * (1 - smooth(0.62, 0.95, far)) * (1 - smooth(1.1, 1.4, Math.abs(e)));
  }
  function find() {
    if (S.cur) { const w = pull(S.cur); if (w > 0.02) { S.w = w; S.s = q.s; S.u = q.u; S.way = q.way; } else { S.cur = null; S.w = 0; } }
    for (let k = 0; k < 16 && lines.length; k++) { // tur 8 karede biter
      if (i >= lines.length) { i = 0; if (best && best !== S.cur && bestW > (S.cur ? S.w * S.cur.prio + 0.2 : 0.15)) { const w = pull(best); if (w > 0.1) { S.cur = best; S.w = w; S.s = q.s; S.u = q.u; S.way = q.way; } } best = null; bestW = 0; return S; }
      const L = lines[i++], w = pull(L) * L.prio; if (w > bestW) { bestW = w; best = L; }
    } return S;
  }
  /** d metre ilerideki nokta ve yön (gidiş yönünde). */
  function look(d, out) { S.cur.at(S.s + S.way * d, out); if (S.way < 0) { out.tx = -out.tx; out.tz = -out.tz; } return out; }
  return S;
}
