import { clamp, sat, smooth, wrap } from '../core/math.js';
import { mountainField } from '../world/mountain-field.js';
import { isRoad } from '../world/mountain-mesh.js';
import { ALL_STAIRS as STAIRS } from '../world/macka-plan.js';

/**
 * Yardımın bildiği hatlar: merdiven eksenleri, transfer kalkışları ve dağ yolları.
 * Hepsi aynı arayüzle okunur: s hat boyunca metre, u yana uzaklık (+ sol), at(s) nokta ve yön.
 */
const RUN = 14, STEP = 0.35, ASTRAY = 0.8, FORK = 1.15;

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

/** Merdivenin ekseni: üstten 6 m yaklaşma, kollar, alttan 4 m çıkış. Ortasında sokağın üstünden uçuran bir rampa varsa (roll) hat onun yanındaki boş şeritten iner. */
function stairLine(st) {
  const s = Math.sin(st.yaw || 0), c = Math.cos(st.yaw || 0), b = st.bottom, r = st.roll || 0, pts = [[st.x - s * 6, st.y, st.z - c * 6], [st.x, st.y, st.z]];
  for (const p of st._parts) { if (p.kind !== 'flight') continue; const ps = Math.sin(p.yaw) * p.len / 2, pc = Math.cos(p.yaw) * p.len / 2; pts.push([p.x - ps, p.yTop, p.z - pc], [p.x + ps, p.yBot, p.z + pc]); }
  pts.push([b.x, b.y, b.z], [b.x + Math.sin(b.yaw) * 4, b.y, b.z + Math.cos(b.yaw) * 4]); if (r) for (const p of pts) { p[0] += c * r; p[2] -= s * r; }
  return polyline('stairs', pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]) > 0.05), r ? st.w / 2 - Math.abs(r) + 0.5 : st.w / 2, { prio: 1, id: st.id });
}

/** Dudağı bir merdivenin sahanlığında olan, merdivenden yana kırılarak yapılan kalkış mı? -> { st, p: sahanlığa inen kol, ax, az: kolun dibi, tx, tz: iniş yönü, side: dudak hangi yanda (+ sol), axis } ya da null */
function offLanding(x, y, z, sx, sz) {
  for (const st of STAIRS) for (let i = 1; i < st._parts.length; i++) {
    const p = st._parts[i - 1], tx = Math.sin(p.yaw), tz = Math.cos(p.yaw), ax = p.x + tx * p.len / 2, az = p.z + tz * p.len / 2; if (p.kind !== 'flight' || st._parts[i].kind === 'flight' || Math.abs(p.yBot - y) > 0.4 || Math.hypot(x - ax, z - az) > 6) continue;
    const u = (x - ax) * tz - (z - az) * tx, side = Math.sign(u), turn = sx * tz - sz * tx; if (Math.abs(u) < st.w / 2 + 1.2 && turn * side > 0.4 && tx * sx + tz * sz > 0.4) return { st, p, ax, az, tx, tz, side, axis: p.yaw };
  } return null;
}
/**
 * Sahanlıktan yana kırılan kalkışın yolu: merdivene uzak yanından girer, basamakları çapraz inip dudağa az bir dönüşle varır
 * (eksenden inip sahanlıkta 45° dönmeye yer yok). -> dudağa kadar olan noktalar
 */
function across(L, x, y, z, sx, sz, ground) {
    const { st, p, ax, az, tx, tz, side } = L, far = (st.w / 2 - 1) * side, bx = x - sx, bz = z - sz, cx = ax - tx * p.len - tz * far, cz = az - tz * p.len + tx * far, way = Math.atan2(bx - cx, bz - cz), hit = {}; let best = null;
    for (const k of [1, 0.7, 0.4, 0.1]) { // merdivenin üstü: çaprazın uzantısından başlayıp en geniş girişi arar
      const w = p.yaw + wrap(way - p.yaw) * k, dx = Math.sin(w), dz = Math.cos(w); let h = p.yTop, d = 0.5, back = 0;
      for (; d <= 7; d += 0.5) { const px = cx - dx * d, pz = cz - dz * d, n = ground.height(px, pz, h + 0.5); if (Math.abs(n - h) > STEP) break; ground.collide(px, pz, d < 1.5 ? 0.7 : 1.1, n + 0.35, n + 1.4, hit); if (hit.hit) break; h = n; back = d; }
      if (!best || back > best.back + 0.9) best = { back, h, dx, dz };
    }
    const { back, h, dx, dz } = best, r = p.len / Math.cos(way - p.yaw); return [[cx - dx * back, h, cz - dz * back], [cx, p.yTop, cz], [cx + Math.sin(way) * r, p.yBot, cz + Math.cos(way) * r], [bx, y, bz]];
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
  const X = f.x + sx * lip, Z = f.z + sz * lip, far = Math.max(4, (t.to.x - X) * sx + (t.to.z - Z) * sz), off = offLanding(X, lipY, Z, sx, sz), bent = off && lip - back < 7; if (bent) pts.splice(0, 1, ...across(off, X, lipY, Z, sx, sz, ground));
  let lipS = 0; for (let i = 1; i < pts.length; i++) lipS += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
  pts.push([X * 0.4 + t.to.x * 0.6 + sx * far * 0.1, t.to.y, Z * 0.4 + t.to.z * 0.6 + sz * far * 0.1]); // dudaktan sonrası: nişan hep iniş yerine
  return polyline('transfer', pts, Math.max(0.6, f.w / 2 - 0.5), { prio: 1.15, id: t.id, t, lipS, lipX: X, lipZ: Z, lipY, slope, dirX: sx, dirZ: sz, side: bent ? off.side : 0, off });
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
/** Dünyanın bütün hatları. Bir kez kurulur; yardım ve yol gösterme aynı diziyi paylaşır. up: üst ağzının ortasında rampa duran merdivenden çıkanın yolu; inen rampadan uçar, çıkan onun arkasına toslar. */
export function linesOf(world, ground) {
  if (!world?.transfers?.length) return []; let L = made.get(world);
  if (!L) {
    const T = world.transfers.map(t => transferLine(t, ground)); made.set(world, L = [...STAIRS.map(st => { const l = stairLine(st), k = T.find(t => !st.roll && Math.hypot(t.lipX - st.x, t.lipZ - st.z) < 1.2); if (k) l.up = stairLine({ ...st, roll: k.t.from.w / 2 + 1.2 }); return l; }), ...T, ...mountainField().trails.map(trailLine)]);
  } return L;
}

/** Merdivenden çapraz inilen kalkışın başlangıcı: merdivenin üstü, yüzü dudağa ({x, y, z, yaw}). Kalkış öyle değilse null. */
export function stairRun(world, ground, id) {
  const L = linesOf(world, ground).find(l => l.kind === 'transfer' && l.id === id); if (!L?.side) return null; const o = {}; L.at(0.6, o); return { x: o.x, y: L.y(0.6), z: o.z, yaw: Math.atan2(o.tx, o.tz) };
}

/**
 * Sürücünün o an izlediği hattı seçer. find(dt) her karede çağrılır; taramayı karelere böler.
 * Merdivenin üstündeki rampaya düz gelen onu seçmiş sayılır: transfer hattı merdivenin eksenini kolay geçer.
 * cur: seçilen hat ya da null; s, u: üstündeki yer; w: 0..1 ne kadar ona gidiyor; way: yolda 1 ileri, -1 geri.
 * want: oyuncunun peşinde olduğu transferin kimliği, stick: çubuğu (+ sol), road: izlediği yer oklarının yönü ya da null, lead: okların yolunun d metre ilerisini veren fonksiyon ya da null, fork: oklar patikadan ayrılabilir (yarışta ayrılmaz) (yardım her karede yazar).
 */
export function createLines({ ground, world, player: P }) {
  const all = linesOf(world, ground), lines = all.filter(l => !l.t?.feat); // üçlü (feat) sürücünün kendi işidir: yardım ne hizalar ne kaldırır
  const q = {}, o = {}, S = { lines, cur: null, s: 0, u: 0, w: 0, way: 1, transfers: all.filter(l => l.kind === 'transfer'), trails: lines.filter(l => l.T), want: '', stick: 0, road: null, lead: null, fork: false, find, look }; let i = 0, best = null, bestW = 0, px = 1e9, pz = 0;
  /** Okların yolu bu transferin iniş yerinden geçmiyor: sokağın üstünden uçan, döneceği sokağı da geçer. */
  const astray = (L, s) => { if (!L.t || !S.lead || S.want === L.id) return false; const p = S.lead(L.lipS - s + Math.hypot(L.t.to.x - L.lipX, L.t.to.z - L.lipZ)); return !!p && Math.hypot(p.x - L.t.to.x, p.z - L.t.to.z) > 8; };
  /** Merdivenden kırılan kalkışa ancak isteyen çekilir: transferi görev edinen, oku o yana giden, çubuğu ya da burnu o yana kıran. Öbür herkes merdivenden iner. */
  const prio = (L, s) => { const f = L.off; return astray(L, s) ? 0.3 : !f || S.cur === L && s > L.lipS - 1.5 ? L.prio : S.want === L.id || S.stick * f.side > 0.3 || wrap(P.yaw - f.axis) * f.side > 0.21 || S.road != null && wrap(S.road - f.axis) * f.side > 0.21 ? 1.35 : 0.5; };

  /** Hattın o an ne kadar çektiği: yöne ve yana uzaklığa bağlı. Bulduklarını q'ya yazar. */
  function pull(L) {
    const x = P.pos.x, z = P.pos.z; if ((x - L.cx) ** 2 + (z - L.cz) ** 2 > L.r * L.r || !L.nearest(x, z, q)) return 0;
    const half = L.half(q.s), side = 1 - smooth(half + 0.8, half + 3.2, Math.abs(q.u)); if (side <= 0 || Math.abs(L.y(q.s) - P.pos.y) > (L.T ? 4 : 2.4)) return 0;
    if (!L.closed && q.s > (L.lipS ?? L.len - 1.45) - 0.05) return 0;
    q.way = 1; L.at(q.s + 0.5, o); let e = wrap(Math.atan2(o.tx, o.tz) - P.yaw); if (L.kind === 'road' && Math.abs(e) > Math.PI / 2) { q.way = -1; e = wrap(e + Math.PI); }
    if (S.road != null && Math.abs(wrap(P.yaw + e - S.road)) > (!L.T ? ASTRAY : S.fork ? FORK : 9)) return 0; // okları izleyeni başka yana giden merdiven ya da patika kapmasın
    L.at(q.s + q.way * 4, o); const a = wrap(Math.atan2(o.x - P.pos.x, o.z - P.pos.z) - P.yaw), far = Math.min(Math.abs(e), Math.abs(a) + 0.15);
    return side * (1 - smooth(0.62, 0.95, far)) * (1 - smooth(1.1, 1.4, Math.abs(e)));
  }
  function find() {
    const moved = Math.abs(P.pos.x - px) + Math.abs(P.pos.z - pz) > 3; px = P.pos.x; pz = P.pos.z; if (moved) { S.cur = best = null; S.w = bestW = i = 0; } // yeni yere kondu: bütün hatlara hemen bakılır
    if (S.cur) { const w = pull(S.cur); if (w > 0.02) { S.w = w; S.s = q.s; S.u = q.u; S.way = q.way; } else { S.cur = null; S.w = 0; } } const now = S.cur ? S.w * prio(S.cur, S.s) : 0;
    for (let k = moved ? -lines.length : 0; k < 40 && lines.length; k++) { // tur 5 karede biter: hattı bilmeden geçen her kare, rampanın üstünde harcanan bir zıplayıştır
      if (i >= lines.length) { i = 0; if (best && best !== S.cur && bestW > (S.cur ? now + (best.t ? 0.06 : 0.2) : 0.15)) { const w = pull(best); if (w > 0.1) { S.cur = best; S.w = w; S.s = q.s; S.u = q.u; S.way = q.way; } } best = null; bestW = 0; return S; }
      const L = lines[i++]; let w = pull(L); if (w) w *= prio(L, q.s); if (w > bestW) { bestW = w; best = L; }
    } return S;
  }
  /** d metre ilerideki nokta ve yön (gidiş yönünde). */
  function look(d, out) { S.cur.at(S.s + S.way * d, out); if (S.way < 0) { out.tx = -out.tx; out.tz = -out.tz; } return out; }
  return S;
}
