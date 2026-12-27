import { ROADS } from '../world/town-plan.js';
import { MACKA_KAPI, MACKA_ROADS } from '../world/macka-plan.js';
import { linesOf } from './assist-lines.js';

/**
 * Yol ağı: araba yolu, sokaklar, merdivenler, dağ yolları, transferler ve bunların arasındaki düz geçişler.
 * Her iş dilimlenir: build(n) ve step(n) kare başına az sayıda örnek alır, çalışırken nesne üretmez.
 *
 * Arama hedeften geriye doğrudur (yönlü Dijkstra): sonuç bütün düğümler için geçerlidir, oyuncu yoldan çıksa da yeniden aranmaz.
 */
const GAP = 12, REACH = 30, WILD = 16, SUMMIT_Z = -480, FOREST_Z = -135, NEIGHBOURS = 7;
const HALF = 0.45, UP = 0.55, DOWN = 1.3, BODY = 0.6, FOOT = 0.6, HEAD = 1.4, WATER = 0.3, LOW = 0.32; // UP: bu kadar basamağa zıplanır; LOW ile FOOT arasındaki alçak duvarın üstünden de zıplanır
const BEHIND = 8; // m: geri dönmek, öndeki yola göre bu kadar (iki katı) uzun sayılır
const OPEN = { x0: -200, x1: 128, z0: -128, z1: 196, step: 15, clear: 12 };
// Zemin çarpanı: yol ve patika varken çimenden götürmez
const MAT = { grass: 1.9, gravel: 1.4, sand: 1.9, rock: 1.7, dirt: 1.3 };
const PLANK = [[9, 1.9, 196.5], [8.6, 1.9, 190.5], [7.2, 1.9, 187.6], [7.2, 2.6, 182.4], [8, 2.6, 177.5]].map(([x, y, z]) => ({ x, y, z })); // dubadan iskeleye dönen kalas
const CLIMB = 5, STAIR_UP = 16, SHUTTLE = 160, RIDE_UP = 18, LEAP = 40, SIDEWAYS = 14, FAR = 1e9;

export function createNet({ ground, world }) {
  const lines = linesOf(world, ground), N = [], pairs = [], edges = []; // düğüm: {x, y, z, L: hat ya da null, s, g: çizgi sırası}
  const c = {}, h = {}, o = {}, entry = new Map(); let g = 0, bridge = 0; // entry: hattın ilk düğümü {a} ve varsa onun gerisindeki {b}

  /* ---- Düğümler ---- */
  const node = (x, y, z, L = null, s = 0) => N.push({ x, y, z, L, s, g }) - 1;
  /** via: aradaki yol bir hattı izliyorsa o hat, servisse 'servis'. ab, ba: iki yönün bedeli. */
  const link = (a, b, ab, ba, via) => edges.push({ a, b, ab, ba, via });

  /** Merdiven, dağ yolu, servis yolu: ekseni boyunca düğüm. up: yalnız çıkışta kullanılan yol. */
  function track(L, up0 = false) {
    const stairs = L.kind === 'stairs', n = Math.max(1, Math.round(L.len / (stairs ? 9 : GAP))), oneWay = !!L.up || L.kind === 'trail' && L.y(0) - L.y(L.len) > 12; let was = -1; g++;
    for (let i = 0; i <= n; i++) {
      const s = stairs ? 2 + (L.len - 3) * i / n : L.len * i / n; L.at(s, o); const k = node(o.x, L.y(s), o.z, L, s), p = N[was]; if (!i) entry.set(L, { a: k, b: -1 });
      if (p) {
        const len = s - p.s, up = N[k].y - p.y, fwd = len * (L.kind === 'road' ? 1 : 0.85) + Math.max(0, up) * CLIMB;
        link(was, k, up0 ? FAR : fwd, oneWay ? FAR : len * 1.1 + Math.max(0, -up) * (stairs ? STAIR_UP : CLIMB) + (stairs ? 10 : 0), L);
      } was = k;
    }
  }
  /** Transfer: yaklaşma, pist başı ve iniş yeri. Damların çoğuna yalnız bir önceki transferle çıkılır. */
  function leap(L) {
    const t = L.t, back = 9; g++; L.at(0.4, o); const a = node(o.x, L.y(0.4), o.z, L, 0.4), tx = o.tx, tz = o.tz; let y = L.y(0.4), d = 0; // pistin başı damın kenarıdır: bir adım içeriden
    for (let q = HALF; q <= back; q += HALF) { const x = o.x - tx * q, z = o.z - tz * q, e = ground.height(x, z, y + 0.75, h); if (e < y - 0.5) break; ground.collide(x, z, BODY, e + FOOT, e + HEAD, c); if (c.hit) break; y = e; d = q; }
    const b = d > 2 ? node(o.x - tx * d, y, o.z - tz * d) : -1; if (b >= 0) link(b, a, d, FAR, null); entry.set(L, { a, b });
    g++; link(a, node(t.to.x, t.to.y, t.to.z), LEAP + Math.hypot(t.to.x - o.x, t.to.z - o.z), FAR, L);
  }
  /** Serbest çizgi: uzun kenarlar bölünür; geçilebilirliğini build() ölçer. */
  function street(pts, dense) {
    let was = -1; g++; for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(l / GAP));
      if (i && dense && i < pts.length - 1 && Math.hypot(b.x - N[was].x, b.z - N[was].z) < GAP * 0.8) continue; // sık örnekli yol: seyrelt
      for (let q = i ? 1 : n; q <= n; q++) { const f = q / n, k = node(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f); if (was >= 0) pairs.push([was, k]); was = k; }
    }
  }
  if (lines.length) {
    for (const L of lines) if (L.kind === 'transfer') leap(L); else if (L.len >= 8) { track(L); if (L.up) track(L.up, true); }
    for (const r of [...ROADS, ...MACKA_ROADS]) street(r.pts, true); street(PLANK, false); street(MACKA_KAPI, false); for (const w of world.walkPaths || []) street(w.points || w, false);
    const stops = (world.shuttleStops || []).map(s => { g++; return node(s.x, s.y, s.z); });
    // Servis yalnız yukarı çıkarır: aşağısı zaten sürülür
    stops.forEach((a, i) => { N[a].stop = world.shuttleStops[i]; for (const b of stops) if (N[b].y - N[a].y > RIDE_UP) link(a, b, SHUTTLE, FAR, 'servis'); });
    fill(); for (const q of world.yards || []) yard(q); neighbours();
  }

  /** Duvarlı avlu: kapının içi, önü ve duvarın köşeleri. İçeri giren çıkışı, çıkan da duvarın çevresini bulur. */
  function yard(q) {
    const open = (x, z) => { ground.collide(x, z, BODY + 0.1, q.y + FOOT, q.y + HEAD, c); return !c.hit && Math.abs(ground.height(x, z, q.y + 0.8) - q.y) < 0.4; }, z = q.z + q.out * ([2.2, 1.6].find(d => open(q.x, q.z + q.out * d)) || 1.2);
    g++; const b = node(q.x, q.y, z); pairs.push([node(q.x, q.y, q.z - q.out * 1.9), b]); const z2 = q.back - q.out * 1.4;
    for (const x of [q.x0 - 1.4, q.x1 + 1.4]) if (open(x, z)) { g++; const e = node(x, q.y, z); pairs.push([b, e]); if (open(x, z2)) { g++; pairs.push([e, node(x, q.y, z2)]); } }
  }

  /** Çizgisi olmayan açıklıklar (kumsal, bahçe, meydan kenarı): yakınında düğüm yoksa seyrek düğüm. */
  function fill() {
    // Yolların yakını dolu sayılır: düğümler gezilip çevrelerindeki ızgara noktaları işaretlenir
    const nz = Math.floor((OPEN.z1 - OPEN.z0) / OPEN.step) + 1, near = new Map(), reach = Math.ceil(OPEN.clear / OPEN.step); // ızgara noktası → yakınındaki düğümlerin kotları
    for (const n of N) { const i = Math.round((n.x - OPEN.x0) / OPEN.step), j = Math.round((n.z - OPEN.z0) / OPEN.step); for (let p = i - reach; p <= i + reach; p++) for (let q = j - reach; q <= j + reach; q++) if (q >= 0 && q < nz && (OPEN.x0 + p * OPEN.step - n.x) ** 2 + (OPEN.z0 + q * OPEN.step - n.z) ** 2 < OPEN.clear ** 2) { const k = p * nz + q; if (near.has(k)) near.get(k).push(n.y); else near.set(k, [n.y]); } }
    for (let i = 0, x = OPEN.x0; x <= OPEN.x1; i++, x += OPEN.step) for (let j = 0, z = OPEN.z0; z <= OPEN.z1; j++, z += OPEN.step) {
      const y = ground.height(x, z, ground.terrainY(x, z) + 0.7), L = near.get(i * nz + j); if (L && L.some(v => Math.abs(v - y) < 3)) continue; // alttaki terasın yolu üsttekini doldurmaz
      if (y < 0.8 || Math.abs(ground.height(x + 1.5, z, y + 0.9) - y) + Math.abs(ground.height(x, z + 1.5, y + 0.9) - y) > 1.4) continue;
      ground.collide(x, z, 1, y + 0.4, y + HEAD, c); if (!c.hit) { g++; node(x, y, z); }
    }
  }

  /** Farklı çizgilerin yakın düğümleri: her komşu çizginin yalnız en yakın düğümü denenir. */
  function neighbours() {
    const cell = new Map(), key = (i, j) => i * 4096 + j, at = v => Math.floor(v / REACH) + 1024, seen = new Set(); for (const p of pairs) seen.add(p[0] * 65536 + p[1]);
    N.forEach((a, i) => { const k = key(at(a.x), at(a.z)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
    const bestJ = new Int32Array(g + 1), bestD = new Float32Array(g + 1).fill(FAR), hit = [];
    N.forEach((a, i) => {
      const R = a.z < FOREST_Z && a.z > SUMMIT_Z ? WILD : REACH, ci = at(a.x), cj = at(a.z); hit.length = 0;
      for (let u = ci - 1; u <= ci + 1; u++) for (let v = cj - 1; v <= cj + 1; v++) for (const j of cell.get(key(u, v)) || []) {
        const b = N[j]; if (a.g === b.g) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > R || Math.abs(a.y - b.y) > 1.6 + d * 0.12) continue;
        if (bestD[b.g] === FAR) hit.push(b.g); if (d < bestD[b.g]) { bestD[b.g] = d; bestJ[b.g] = j; }
      }
      hit.sort((p, q) => bestD[p] - bestD[q]);
      hit.forEach((q, n) => { const j = bestJ[q], lo = Math.min(i, j), hi = Math.max(i, j), k = lo * 65536 + hi; if (n < NEIGHBOURS && !seen.has(k)) { seen.add(k); pairs.push([lo, hi]); } bestD[q] = FAR; });
    });
  }

  /* ---- Düz geçiş ölçümü ---- */
  const W = { on: false, i: 0, n: 0, x: 0, y: 0, z: 0, dx: 0, dz: 0, ab: 0, ba: 0, y1: 0, low: 0 }; // low: üstünden zıplanan alçak duvar sayısı; çapraz gelen aşamaz, köşe oradan kesilmez
  function aim(x, y, z, x1, y1, z1) {
    const d = Math.hypot(x1 - x, z1 - z); W.n = Math.max(1, Math.ceil(d / HALF)); W.i = 0; W.x = x; W.z = z; W.dx = (x1 - x) / W.n; W.dz = (z1 - z) / W.n; W.y = y; W.y1 = y1; W.ab = W.ba = W.low = 0; W.on = true;
  }
  /** En çok `left` örnek ilerletir, kalan hakkı döner. Bitince W.on kapanır; W.ab ve W.ba iki yönün bedelidir (FAR: geçilmez). */
  function probe(left) {
    const st = Math.hypot(W.dx, W.dz);
    while (left > 0 && W.i < W.n && !(W.ab >= FAR && W.ba >= FAR)) {
      left--; W.i++; W.x += W.dx; W.z += W.dz; let y = ground.height(W.x, W.z, W.y + 0.5, h);
      if (y < W.y - DOWN && Math.abs(ground.height(W.x + W.dx, W.z + W.dz, W.y + 0.5) - W.y) < 0.6) y = W.y; // damla teras arasındaki karış kadar boşluk
      const d = y - W.y, k = st * (MAT[h.mat] || 1); W.y = y;
      const up = h.solid?.kind === 2 ? STAIR_UP : Math.abs(d) > 0.3 ? CLIMB * 3 : CLIMB; W.ab += k + Math.max(0, d) * up; W.ba += k + Math.max(0, -d) * up; if (y < WATER) W.ab = W.ba = FAR;
      if (d > UP) { W.ab = FAR; if (d > DOWN) W.ba = FAR; } else if (d < -UP) { W.ba = FAR; if (d < -DOWN) W.ab = FAR; }
      if (!(W.i & 1) || W.i === W.n) { ground.collide(W.x, W.z, W.i > W.n - 2 ? 0.3 : BODY, y + FOOT, y + HEAD, c); if (c.hit) W.ab = W.ba = FAR; else { ground.collide(W.x, W.z, 0.3, y + LOW, y + FOOT, c); if (c.hit) W.low++; } }
    }
    if (W.i >= W.n || W.ab >= FAR && W.ba >= FAR) { if (Math.abs(W.y - W.y1) > 1.2) W.ab = W.ba = FAR; W.on = false; } return left;
  }

  /* ---- Çizge: kurulum bitince sabit dizilere geçer ---- */
  let head, next, to, back, via, D, hop, hopVia, heap, pos, size = 0, ready = false; const total = pairs.length;
  function freeze() {
    const m = edges.length * 2; let e = 0; head = new Int32Array(N.length).fill(-1); next = new Int32Array(m); to = new Int16Array(m); back = new Float32Array(m); via = new Array(m).fill(null);
    const put = (a, b, cost, v) => { to[e] = b; back[e] = cost; via[e] = v; next[e] = head[a]; head[a] = e++; }; // geriye arama: b'den a'ya
    for (const q of edges) { if (q.ab < FAR) put(q.b, q.a, q.ab, q.via); if (q.ba < FAR) put(q.a, q.b, q.ba, q.via); }
    D = new Float32Array(N.length).fill(FAR); hop = new Int16Array(N.length).fill(-1); hopVia = new Array(N.length).fill(null); heap = new Int16Array(N.length); pos = new Int16Array(N.length); ready = true;
  }
  /** Ağı kurar; en çok n örnek işler. Bittiyse true. */
  function build(n = 60) {
    while (!ready && n > 0) {
      if (!W.on) { if (bridge >= total) { freeze(); break; } const a = N[pairs[bridge][0]], b = N[pairs[bridge][1]]; aim(a.x, a.y, a.z, b.x, b.y, b.z); }
      n = probe(n); if (!W.on) { const p = pairs[bridge++]; if (W.ab < FAR || W.ba < FAR) link(p[0], p[1], W.ab, W.ba, null); }
    } return ready;
  }

  /* ---- Arama ---- */
  const swap = (i, j) => { const a = heap[i], b = heap[j]; heap[i] = b; heap[j] = a; pos[b] = i; pos[a] = j; };
  function rise(i) { while (i > 0) { const p = (i - 1) >> 1; if (D[heap[p]] <= D[heap[i]]) break; swap(i, p); i = p; } }
  function sink(i) { for (;;) { let m = i; const l = 2 * i + 1; if (l < size && D[heap[l]] < D[heap[m]]) m = l; if (l + 1 < size && D[heap[l + 1]] < D[heap[m]]) m = l + 1; if (m === i) return; swap(i, m); i = m; } }
  function relax(v, d, from, line) { if (d >= D[v] || v === gate && from !== -3) return; D[v] = d; hop[v] = from; hopVia[v] = line; if (pos[v] < 0) { pos[v] = size; heap[size++] = v; } rise(pos[v]); }

  const T = { x: 0, y: 0, z: 0, line: null, ride: true, loose: false }, near = new Int16Array(12), rank = new Float32Array(12); let nNear = 0, stage = 0, at = 0, seeds = 0, gate = -1; // gate: hedef pistin başı, ondan sonrası hep pisttir
  /** Yeni hedef: aramayı baştan başlatır; bitene kadar step() çağrılır. line: hedef bu hattın başıdır. ride: servise binilebilir. */
  function goal(x, y, z, line = null, ride = true) { T.x = x; T.y = y; T.z = z; T.line = line; T.ride = ride; T.loose = false; stage = 1; W.on = false; }
  /** Noktaya en uygun 12 düğüm (near, nNear). far: düğümün kalan bedelini de sayar. */
  function around(x, y, z, R, far, yaw = null) {
    const fx = yaw == null ? 0 : Math.sin(yaw) * BEHIND, fz = yaw == null ? 0 : Math.cos(yaw) * BEHIND; nNear = 0; for (let i = 0; i < N.length; i++) {
      const q = N[i], dy = Math.abs(q.y - y), flat = Math.hypot(q.x - x, q.z - z); if (flat > R || dy > 2 + flat * 0.2 || far && D[i] >= FAR) continue;
      const d = far ? flat * 1.25 + D[i] - (fx * (q.x - x) + fz * (q.z - z)) / (flat + 2) : flat + dy * 3; if (nNear === near.length && rank[nNear - 1] <= d) continue; let k = nNear < near.length ? nNear++ : nNear - 1;
      while (k > 0 && rank[k - 1] > d) { rank[k] = rank[k - 1]; near[k] = near[k - 1]; k--; } rank[k] = d; near[k] = i;
    } return nNear;
  }
  /** Hiçbir düğüm hedefi düz görmüyorsa en yakınına kadar götürür. */
  function fallback() { let b = FAR, best = -1; for (let i = 0; i < N.length; i++) { const q = N[i], d = Math.hypot(q.x - T.x, q.z - T.z) + Math.abs(q.y - T.y) * 4; if (d < b) { b = d; best = i; } } T.loose = true; if (best >= 0) relax(best, 0, -2, null); }
  /** Aramayı ilerletir. Bittiyse true: cost, hop ve via okunabilir. */
  function step(n = 60) {
    if (!ready) return false; if (!stage) return true;
    if (stage === 1) { D.fill(FAR); hop.fill(-1); hopVia.fill(null); pos.fill(-1); size = at = seeds = 0; around(T.x, T.y, T.z, 34, false); stage = 2;
      const e = T.line && entry.get(T.line); gate = e ? e.a : -1; if (e) { relax(e.a, e.b < 0 ? 0 : SIDEWAYS, -3, null); if (e.b >= 0) relax(e.b, 1, e.a, null); seeds = 1; at = nNear; } return false; // piste yandan değil geriden girilir
    }
    if (stage === 2) {
      while (n > 0 && at < nNear) { const v = near[at], q = N[v]; if (!W.on) aim(q.x, q.y, q.z, T.x, T.y, T.z); n = probe(n); if (!W.on) { at++; if (W.ab < FAR) { relax(v, W.ab, -1, null); if (++seeds >= 5) at = nNear; } } }
      if (at >= nNear) { if (!seeds) fallback(); stage = 3; } return false;
    }
    for (let k = 0; k < n && size; k++) { const v = heap[0]; if (--size) { heap[0] = heap[size]; pos[heap[0]] = 0; sink(0); } pos[v] = -2; for (let e = head[v]; e >= 0; e = next[e]) if (pos[to[e]] !== -2 && (T.ride || via[e] !== 'servis')) relax(to[e], D[v] + back[e], v, via[e]); }
    if (!size) stage = 0; return !stage;
  }

  return {
    lines, nodes: N, edges, build, goal, step, around, aim, probe, probed: W, near, target: T, FAR,
    get nNear() { return nNear; }, get ready() { return ready; }, get busy() { return stage > 0; }, get progress() { return total ? bridge / total : 1; },
    /** Düğümden hedefe kalan bedel; ulaşılamıyorsa FAR. */
    cost: i => D[i], /** Sonraki düğüm; -1: buradan düz hedefe, -2: yol burada biter, -3: hedef hattı buradan başlar. */ hop: i => hop[i], via: i => hopVia[i],
  };
}
