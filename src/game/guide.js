import { sat, wrap } from '../core/math.js';
import { createNet } from './guide-net.js';
import { createPaint } from './guide-paint.js';
import { t } from '../i18n/index.js';

/**
 * Yol gösterme: etkin hedefe (görev, öğretici adımı, haritadan konan işaret ya da öneri) giden yolu yere boyalı oklarla çizer.
 * Oklar dünyada sabittir: oyuncu ilerledikçe arkadakiler söner, önden yenileri doğar. Oyuncu yoldan çıkarsa yeni yol bulunur.
 * Bütün iş dilimlidir (kare başına ~100 zemin örneği), çalışırken nesne üretmez. scene verilmezse görselsiz çalışır (testler).
 */
const MARKS = 44, WAYS = 96, SHOW = 72, WORK = 90, NET = 500; // en çok ok, ara nokta, gösterilen uzunluk (m), kare başına örnek (NET: yol ağı kurulurken, ~0,2 ms)
const STREET = 4.2, TRAIL = 7, TIGHT = 2.7, ROUND = 2; // ok aralığı (TIGHT: geri dönüş yayı); köşe yuvarlama payı (m)
const ARC = [[7, 4], [5, 2.6]], NAG = 6; // geri dönüş yayı: kaç metre önde başlar, yarıçapı; önerinin tersine bu kadar (sn) giden oyuncu artık çevrilmez
const LEAD = 11, JOIN = 42, STRAY = 6.5, LOST = 0.45; // üstteki okun yolda baktığı uzaklık; yola katılma yarıçapı; yoldan bu kadar (m, sn) uzaklaşınca yeniden bulunur
const HEED = { on: 0.5, gain: 9, near: 3, drift: 0.5, quit: 1.2 }; // öneriyi izleme isteği 0..1 (on: yardım bundan sonra karışır): yolun near metre yakınında gain metre ilerleyen izliyordur; açılınca saniyede drift, yoldan çıkınca ya da sırtını dönünce quit azalır; geri dönüş yayı oyuncunun önünden başladığı için sayılmaz
const IDLE = 9, HINT_R = 130; // hedefsizken bu kadar duran oyuncuya en yakın eğlenceli hat gösterilir
const CUT = 0, BEND = 1, EXIT = 2, BENDS = [0.85, 0.6, 0.35]; // köşe bu oranlarda içeri çekilerek denenir
const NONE = 0, SEARCH = 1, ENTER = 2, SHOWN = 3, SULK = 4; // SULK: buradan yol yok, birazdan yine dene

export function createGuide({ scene = null, player: P, ground, world, missions, store, bus = null }) {
  const net = createNet({ ground, world }), paint = scene ? createPaint(scene, MARKS) : null, lines = net.lines, W = net.probed;
  const fun = lines.filter(L => L.kind === 'stairs' || L.kind === 'transfer' || L.kind === 'trail'), trails = lines.filter(L => L.kind === 'trail');
  // Ara noktalar: x, y, z, başlangıçtan uzaklık, gap (bu noktaya gelen parça havada geçilir: ok çizilmez)
  const wx = new Float32Array(WAYS), wy = new Float32Array(WAYS), wz = new Float32Array(WAYS), ws = new Float32Array(WAYS), gap = new Uint8Array(WAYS); let nw = 0;
  const M = { x: new Float32Array(MARKS), y: new Float32Array(MARKS), z: new Float32Array(MARKS), yaw: new Float32Array(MARKS), s: new Float32Array(MARKS), live: new Uint8Array(MARKS) };
  const h = {}, h2 = {}, c = {}, o = {}, a = { x: 0, y: 0, z: 0, gap: 0 }, b = { x: 0, y: 0, z: 0, gap: 0 }, m = { x: 0, y: 0, z: 0, gap: 0 }, R = { state: NONE, soft: false, marks: 0, length: 0, stop: null, target: null };
  let clock = 0, state = NONE, node = -1, ended = false, prog = 0, nextS = 0, fromX = 0, fromY = 0, fromZ = 0, away = 0, wait = 0, idle = 0, cand = 0, pass = 0, slot = 0, step = STREET, arc = 0, nag = 0, said = false, fresh = false, test = CUT, bend = 0, kx = 0, ky = 0, kz = 0;
  let route = null, leg = 0, ext = 0; // yarış: kapılar, yolun vardığı kapı, uzatma evresi (0 yok, 1 arama, 2 katılma)
  const T = { on: false, x: 0, y: 0, z: 0, i: 0, ride: true }, mark = { ref: null, x: 0, z: 0, done: true };

  /* ---- Hedef ---- */
  const flat = (x, z) => Math.hypot(x - P.pos.x, z - P.pos.z);
  const want = { x: 0, y: 0, z: 0, i: 0, ride: true, soft: false, on: false, route: null };
  const aimAt = (q, ride, soft) => { want.on = true; want.x = q.x; want.y = q.y; want.z = q.z; want.ride = ride; want.soft = soft; };
  /** İşaret bulunduğu yere konduysa yol gösterilmez; haritadan uzağa konduysa varana kadar gösterilir. */
  function flagged(q) {
    if (!q) { mark.ref = null; return false; } if (q !== mark.ref || q.x !== mark.x || q.z !== mark.z) { mark.ref = q; mark.x = q.x; mark.z = q.z; mark.done = flat(q.x, q.z) < 12; }
    if (!mark.done && flat(q.x, q.z) < 7) mark.done = true; return !mark.done;
  }
  function choose(marker) {
    const level = store?.data.settings.assist, H = missions?.hud?.(), run = missions?.active, has = H && H.x != null; want.on = false; want.route = null; want.i = 0;
    if (run && has) { const r = missions.route?.(); if (r) { want.route = r.points; want.i = r.i; } return aimAt(H, false, false); } if (flagged(marker)) return aimAt(marker, true, false); if (H && H.kind === 'tutorial' && has) return aimAt(H, true, false); // haritaya konan işaret oyuncunun kendi isteğidir, öğreticiden önce gelir
    if (has && H.kind === 'goal' && level !== 'pro' && (level === 'kolay' || idle > IDLE || T.on && state !== NONE)) return aimAt(H, true, true);
    if (!H && level !== 'pro' && idle > IDLE) { const L = T.on ? null : nearestFun(); if (L) { L.at(0, o); o.y = L.y(0); aimAt(o, false, true); } else if (T.on) want.on = true; }
  }
  /** Oyuncunun hizasında ya da aşağısında başlayan en yakın hat. */
  function nearestFun() {
    let best = null, bd = HINT_R; for (let i = 0; i < fun.length; i++) { fun[i].at(0, o); const dy = fun[i].y(0) - P.pos.y, d = flat(o.x, o.z) + Math.max(0, dy) * 8; if (d > 6 && d < bd) { bd = d; best = fun[i]; } } return best;
  }
  /** Hedef bir transferin dudağı ya da merdivenin başıysa o hat: yol piste geriden girer. */
  function lineAt(x, y, z) {
    for (let i = 0; i < fun.length; i++) { const L = fun[i]; if (L.kind === 'transfer') { if (Math.hypot(L.t.from.x - x, L.t.from.z - z) < 1.2 && Math.abs(L.t.from.y - y) < 2) return L; } else if (L.kind === 'stairs') { L.at(5, o); if (Math.hypot(o.x - x, o.z - z) < 2.6 && Math.abs(L.y(5) - y) < 1) return L; } }
    return null;
  }

  /* ---- Yol: ara noktalar ---- */
  function push(x, y, z, air = 0) {
    if (nw >= WAYS) { const cut = WAYS >> 1; for (const A of [wx, wy, wz, ws, gap]) A.copyWithin(0, cut, nw); nw -= cut; }
    const l = nw ? Math.hypot(x - wx[nw - 1], z - wz[nw - 1]) : 0; if (nw && l < 0.4) return; wx[nw] = x; wy[nw] = y; wz[nw] = z; ws[nw] = nw ? ws[nw - 1] + l : 0; gap[nw] = air; nw++;
  }
  const end = () => (nw ? ws[nw - 1] : 0);
  /** Yolun s'inci metresindeki ham nokta. */
  function poly(s, q) {
    let i = 1; while (i < nw - 1 && ws[i] < s) i++; const l = Math.max(1e-4, ws[i] - ws[i - 1]), k = sat((s - ws[i - 1]) / l);
    q.x = wx[i - 1] + (wx[i] - wx[i - 1]) * k; q.y = wy[i - 1] + (wy[i] - wy[i - 1]) * k; q.z = wz[i - 1] + (wz[i] - wz[i - 1]) * k; q.gap = gap[i]; return q;
  }
  /** Köşeleri yuvarlatılmış nokta. */
  function smoothAt(s, q) { poly(s, q); const g = q.gap; poly(Math.max(0, s - ROUND), a); poly(Math.min(end(), s + ROUND), b); q.x = (q.x * 2 + a.x + b.x) / 4; q.z = (q.z * 2 + a.z + b.z) / 4; q.gap = g | a.gap; return q; }
  /** Hattı izleyen ara noktalar. */
  function follow(L, s0, s1) {
    const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 3)); for (let i = 1; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; L.at(s, o); push(o.x, L.y(s), o.z); }
  }
  /** Yolu bir parça uzatır; budget: zemin örneği hakkı. */
  function grow(budget) {
    while (budget > 0 && !ended && end() - prog < SHOW + 6) {
      if (W.on) { budget = net.probe(budget); if (!W.on) measured(W.ab < net.FAR); continue; }
      const nx = net.hop(node), L = net.via(node), q = net.nodes[node];
      if (fresh) { fresh = false; if (!straight()) arrive(); } // düğüme giden düz parça: önce kestirme ara
      else if (nx === -1) { push(net.target.x, net.target.y, net.target.z); ended = true; }
      else if (nx === -2) ended = true;
      else if (nx === -3) { const E = net.target.line; follow(E, Math.max(0, q.s), E.lipS ?? E.len); ended = true; }
      else if (L === 'servis') { ended = true; R.stop = net.nodes[nx].stop; if (board !== q.stop) { board = q.stop; near = 1e9; waited = false; } }
      else if (L) { const e = net.nodes[nx]; if (L.kind === 'transfer') { follow(L, 0, L.lipS); push(e.x, e.y, e.z, 1); } else follow(L, q.s, e.s); node = nx; step = L.T ? TRAIL : STREET; }
      else { node = nx; fresh = true; step = STREET; }
    }
  }
  /** Ölçüm bitti: kestirme (CUT) ya da köşe yontma (BEND, EXIT) için sonucu işler. */
  function measured(ok) {
    if (test === CUT) { if (ok && W.ab < net.cost(node) + legs(node) - net.cost(cand) + 1) { node = cand; if (straight()) return; } arrive(); }
    else if (!ok || W.low) { if (++bend < BENDS.length) shave(); else arrive(true); } // köşe, korkuluğun üstünden kesilmez
    else if (test === BEND) { const e = net.nodes[net.hop(node)]; test = EXIT; net.aim(kx, ky, kz, e.x, e.y, e.z); }
    else { push(kx, ky, kz); node = net.hop(node); fresh = true; }
  }
  const legs = v => Math.hypot(net.nodes[v].x - wx[nw - 1], net.nodes[v].z - wz[nw - 1]);
  /** Sıradaki düğümü atlayıp ondan sonrakine düz gidilebilir mi? Ölçümü başlatır. */
  function straight() {
    const nx = net.hop(node); if (nx < 0 || net.via(node)) return false; const q = net.nodes[nx], e = nw - 1; if (Math.hypot(q.x - wx[e], q.z - wz[e]) > 30) return false;
    cand = nx; test = CUT; net.aim(wx[e], wy[e], wz[e], q.x, q.y, q.z); return true;
  }
  /** Düğümü yola ekler. Keskin köşeyse önce içeriden dönülebilir mi diye bakar. */
  function arrive(plain = false) {
    const q = net.nodes[node], nx = net.hop(node); if (!plain && nx >= 0 && !net.via(node)) {
      const e = net.nodes[nx], ax = q.x - wx[nw - 1], az = q.z - wz[nw - 1], bx = e.x - q.x, bz = e.z - q.z, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la > 3 && lb > 3 && ax * bx + az * bz < 0.8 * la * lb) { bend = 0; return shave(); }
    } push(q.x, q.y, q.z);
  }
  /** Köşeyi, iki komşusunu birleştiren doğruya doğru çeker ve oradan geçilebiliyor mu diye ölçer. */
  function shave() {
    const q = net.nodes[node], e = net.nodes[net.hop(node)], x0 = wx[nw - 1], z0 = wz[nw - 1], dx = e.x - x0, dz = e.z - z0, k = Math.min(0.8, Math.max(0.2, ((q.x - x0) * dx + (q.z - z0) * dz) / (dx * dx + dz * dz || 1))), f = BENDS[bend];
    kx = q.x + (x0 + dx * k - q.x) * f; kz = q.z + (z0 + dz * k - q.z) * f; ky = ground.height(kx, kz, q.y + 0.6); test = BEND; net.aim(x0, wy[nw - 1], z0, kx, ky, kz);
  }

  /* ---- Oklar ---- */
  function wipe() { for (let i = 0; i < MARKS; i++) if (M.live[i]) drop(i); }
  function drop(i) { M.live[i] = 0; R.marks--; paint?.kill(i, clock); }
  /** Bir sonraki oku yere oturtur. false: yol henüz oraya uzanmadı. */
  function lay() {
    if (nextS > prog + SHOW || !(ended && !(route && leg < route.length - 1) ? nextS <= end() - 0.6 : nextS + ROUND + 1.5 < end())) return false; const s = nextS; nextS += s < arc ? TIGHT : step; smoothAt(s, m);
    // Yükseklik önceki noktadan yürünerek bulunur: dam altı, köprü ve teras karışmaz
    const n = Math.max(1, Math.ceil(Math.hypot(m.x - fromX, m.z - fromZ) / 0.5)); let y = fromY; if (m.gap) { fromX = m.x; fromY = m.y; fromZ = m.z; return true; }
    for (let i = 1; i <= n; i++) { const k = i / n; y = ground.height(fromX + (m.x - fromX) * k, fromZ + (m.z - fromZ) * k, y + 0.6, h); } fromX = m.x; fromY = y; fromZ = m.z;
    if (Math.abs(y - m.y) > 2.2) { fromY = m.y; return true; } if (s < 1.5 || y < 0.3) return true;
    ground.collide(m.x, m.z, 0.3, y + 0.35, y + 1.2, c); if (c.hit) return true;
    const px = m.x, pz = m.z; poly(Math.max(0, s - 1.3), a); poly(Math.min(end(), s + 1.3), b); let fx = b.x - a.x, fz = b.z - a.z; const l = Math.hypot(fx, fz); if (l < 0.2) return true; fx /= l; fz /= l;
    let up = 0, side = 0, lift = 0.05; const S = h.solid;
    if (S && S.kind === 2) { const f = (S.yHigh - S.yLow) / (2 * S.hd), lz = (px - S.x) * S.s + (pz - S.z) * S.c; y = S.yLow + f * (lz + S.hd) + S.rise; up = f * (fx * S.s + fz * S.c); side = f * (fz * S.s - fx * S.c); lift = 0.07; }
    else { up = (ground.height(px + fx * 0.5, pz + fz * 0.5, y + 0.5, h2) - ground.height(px - fx * 0.5, pz - fz * 0.5, y + 0.5, h2)); side = (ground.height(px + fz * 0.5, pz - fx * 0.5, y + 0.4, h2) - ground.height(px - fz * 0.5, pz + fx * 0.5, y + 0.4, h2)); if (Math.abs(up) > 0.9) up = 0; if (Math.abs(side) > 0.7) side = 0; }
    let i = -1; for (let k = 0; k < MARKS; k++) { const q = (slot + k) % MARKS; if (!M.live[q]) { i = q; break; } } if (i < 0) return false; slot = (i + 1) % MARKS;
    M.x[i] = px; M.y[i] = y; M.z[i] = pz; M.yaw[i] = Math.atan2(fx, fz); M.s[i] = s; M.live[i] = 1; R.marks++;
    const nl = 1 / Math.hypot(1, up, side); paint?.put(i, px, y + lift, pz, fx, up, fz, (-up * fx - side * fz) * nl, nl, (-up * fz + side * fx) * nl, clock, s); return true;
  }

  /* ---- Oyuncunun yeri ---- */
  /** Yolun başı oyuncudan başlar; arkasını dönmüşse önce önünde bir dönüş çizer. */
  function begin(x, z) {
    nw = 0; prog = 0; ended = false; R.stop = null; said = false; W.on = false; const p = P.pos; push(p.x, p.y, p.z); fromX = p.x; fromY = p.y; fromZ = p.z; nextS = STREET; step = STREET; wipe();
    const e = wrap(Math.atan2(x - p.x, z - p.z) - P.yaw); arc = 0; if (Math.abs(e) < 1.3 || Math.hypot(x - p.x, z - p.z) < 7 || R.soft && nag > NAG) return;
    // Yay kameranın gördüğü yerde, yeterince önde başlar; dar sokakta küçülür
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), g = Math.sign(e), lx = fz * g, lz = -fx * g, at = (f, l) => push(p.x + fx * f + lx * l, p.y, p.z + fz * f + lz * l), free = (f, l) => open(p.x + fx * f + lx * l, p.z + fz * f + lz * l);
    for (const [d, r] of ARC) if (free(d, 0) && free(d + r, r) && free(d, 2 * r)) {
      at(d, 0); at(d + r * 0.72, r * 0.3); at(d + r, r); at(d + r * 0.72, r * 1.7); at(d, r * 2); arc = end() + 2; nextS = d * 0.6; return;
    }
  }
  const open = (x, z) => { const y = ground.height(x, z, P.pos.y + 0.8, h2); if (Math.abs(y - P.pos.y) > 0.7) return false; ground.collide(x, z, 0.6, y + 0.4, y + 1.4, c); return !c.hit; };
  /** Yol boyunca ilerleme ve yoldan uzaklık. */
  function track() {
    const x = P.pos.x, z = P.pos.z; let bd = 1e9, bs = prog; for (let i = 1; i < nw && ws[i - 1] < prog + 26; i++) {
      if (ws[i] < prog - 4) continue; const dx = wx[i] - wx[i - 1], dz = wz[i] - wz[i - 1], l2 = dx * dx + dz * dz, k = sat(((x - wx[i - 1]) * dx + (z - wz[i - 1]) * dz) / (l2 || 1)), dy = Math.abs(wy[i - 1] + (wy[i] - wy[i - 1]) * k - P.pos.y), d = Math.hypot(wx[i - 1] + dx * k - x, wz[i - 1] + dz * k - z) + dy * 0.8 + Math.max(0, dy - 1.2) * 2; // setin altından yürüyen, üstündeki yolda sayılmaz
      if (d < bd - 0.05) { bd = d; bs = ws[i - 1] + (ws[i] - ws[i - 1]) * k; }
    } prog = Math.max(prog, bs); return bd;
  }
  /** Yol arkada mı kaldı: oyuncu yayı ya da sapağı geçip gidiyor. */
  function backwards(d) {
    if (d < 2 || P.speed < 1.5 || end() - prog < 5) return false; poly(prog + 4, a); const x = a.x - P.pos.x, z = a.z - P.pos.z; return x * Math.sin(P.yaw) + z * Math.cos(P.yaw) < -0.35 * Math.hypot(x, z);
  }
  /** Bir noktadan yola katılma: kalan yolu en kısa olan, arada engel bulunmayan düğüm. 0 sürüyor, 1 bulundu (node), -1 yok. */
  function join(x, y, z, yaw, budget) {
    if (cand < 0) { net.around(x, y, z, JOIN, pass === 0, yaw); cand = 0; W.on = false; }
    while (budget > 0) {
      if (W.on) { budget = net.probe(budget); if (W.on) return 0; if (W.ab < net.FAR) { node = net.near[cand]; return 1; } cand++; }
      if (cand >= net.nNear) { cand = -1; return ++pass < 2 ? 0 : -1; }
      const q = net.nodes[net.near[cand]]; if (net.cost(net.near[cand]) >= net.FAR) { cand++; continue; } net.aim(x, y, z, q.x, q.y, q.z);
    } return 0;
  }
  const ready = () => { cand = -1; pass = 0; W.on = false; };
  function enter(budget) {
    const p = P.pos, r = join(p.x, p.y, p.z, P.yaw, budget); if (!r) return;
    if (r > 0) { const q = net.nodes[node]; begin(q.x, q.z); fresh = true; state = SHOWN; away = 0; } else { state = SULK; wait = 1.6; wipe(); }
  }
  /** Hedefe yol aramaya başlar. Yarış patikadaysa aramaya gerek yok: yol patikanın kendisidir. */
  function seek() {
    ext = 0; leg = T.i; const p = P.pos, L = route && same(p, T, 4); if (!L) { net.goal(T.x, T.y, T.z, lineAt(T.x, T.y, T.z), T.ride); state = SEARCH; return; }
    const s0 = Math.min(s1, sa + 5); L.at(s0, o); begin(o.x, o.z); follow(L, s0 - 1, s1); push(T.x, T.y, T.z); ended = true; step = TRAIL; state = SHOWN; away = 0;
  }
  const rejoin = () => { if (route && (ext || leg !== T.i)) seek(); else { state = ENTER; ready(); } };
  let off = 0, heed = 0; // yoldan uzaklık (m); öneriyi izleme isteği
  let sa = 0, s1 = 0, board = null, near = 1e9, waited = false; // board: binilecek durak, waited: orada bir kez beklendi
  /** a noktasından b noktasına aynı patikadan inilebiliyorsa o hat (sa, s1: yerleri). */
  function same(a, b, wide) {
    const on = (L, q, w) => { const r = L.nearest(q.x, q.z, o); return r && Math.abs(r.u) < L.half(r.s) + w && Math.abs(L.y(r.s) - q.y) < 4; };
    for (let i = 0; i < trails.length; i++) { const L = trails[i]; if (!on(L, b, 3)) continue; s1 = o.s; if (on(L, a, wide) && o.s < s1) { sa = o.s; return L; } } return null;
  }
  /** Yarışta yol sıradaki kapıda bitmez, ondan sonrakine uzar. */
  function extend(budget) {
    const q = route[leg + 1], e = nw - 1; if (ext === 0) {
      const L = same(route[leg], q, 3); if (L) { follow(L, sa, s1); push(q.x, q.y, q.z); step = TRAIL; leg++; return; } net.goal(q.x, q.y, q.z, null, false); ext = 1;
    }
    if (ext === 1) { if (net.step(budget)) { ext = 2; ready(); } return; }
    const r = join(wx[e], wy[e], wz[e], null, budget); if (!r) return; ext = 0; leg++; if (r > 0) { ended = false; fresh = true; step = STREET; } else push(q.x, q.y, q.z);
  }

  /** Yolun biraz ilerisi ({x, z}, hedefi tx, tz): üstteki ok da yerdeki oklarla aynı yöne baksın. Yol yoksa ya da bitiyorsa null. */
  const next = { x: 0, z: 0, tx: 0, tz: 0 };
  function way() {
    if (state !== SHOWN || nw < 2 || end() - prog < LEAD + 2) return null; poly(prog + LEAD, a); next.x = a.x; next.z = a.z; next.tx = T.x; next.tz = T.z; return next;
  }
  /** Yardımın izleyeceği nokta: yolun d metre ilerisi ({x, z}, turn: oradan sonraki kıvrım). Yol yokken, yoldan uzakta, yolun sonunda ya da öneriyi izlemeden gezene null. */
  const heel = { x: 0, z: 0, turn: 0 };
  function lead(d) {
    if (state !== SHOWN || heed <= HEED.on || !T.on || nw < 2 || off > STRAY || end() - prog < 3) return null; const s = Math.min(end(), prog + d); smoothAt(s, m); if (m.gap) return null; heel.x = m.x; heel.z = m.z; poly(s, a); poly(Math.min(end(), s + 4), b);
    const fx = b.x - a.x, fz = b.z - a.z; heel.turn = Math.hypot(fx, fz) < 0.5 ? 0 : Math.abs(wrap(Math.atan2(fx, fz) - P.yaw)); return heel;
  }
  /** Yol servise çıkıyorsa durağa yanaşma hızı (m/s), durakta bir kez 0 (orada bekle). Öbür zaman 99. */
  function pace() {
    if (!board || !T.on) return 99; const d = flat(board.x, board.z); if (d > 24) { waited = false; near = 1e9; } if (!R.stop || waited || d > 14 || Math.abs(board.y - P.pos.y) > 3) return 99;
    if (d < 2.4 || near < 4.2 && d > near + 0.4) { waited = true; return 0; } near = Math.min(near, d); return Math.max(1.6, (d - 1.5) * 0.8);
  }

  function stop() { T.on = false; route = null; state = NONE; W.on = false; wipe(); }
  function update(dt, marker = null) {
    clock += dt; idle = Math.abs(P.speed) < 1 && P.mode === 'ride' ? idle + dt : 0; if (paint) { const U = paint.uniforms; U.uT.value = clock; U.uP.value.copy(P.pos); U.uLight.value = 1 - 0.45 * (world?.env?.nightFactor || 0); U.uA.value += ((R.soft ? 0.8 : 1) - U.uA.value) * Math.min(1, dt * 4); paint.mesh.visible = R.marks > 0 || t < 1; }
    if (!lines.length || !net.build(NET)) return; missions?.setShuttle?.(R.stop && T.on && flat(board.x, board.z) < 9 ? R.stop : null);
    choose(marker); if (!want.on) { if (T.on) stop(); return; }
    // Yarışta sıradaki kapıya geçildi: yol zaten oradan geçiyor
    if (want.route && want.route === route && T.on && state === SHOWN && want.i > T.i && want.i <= leg) { T.i = want.i; T.x = want.x; T.y = want.y; T.z = want.z; }
    if (!T.on || Math.hypot(want.x - T.x, want.z - T.z) > 1.5 || Math.abs(want.y - T.y) > 2 || want.ride !== T.ride || want.route !== route) {
      if (!T.on || Math.hypot(want.x - T.x, want.z - T.z) > 60) wipe(); T.on = true; nag = 0; T.x = want.x; T.y = want.y; T.z = want.z; T.ride = want.ride; T.i = want.i; route = want.route; heed = 0; seek();
    }
    R.soft = want.soft; if (P.mode === 'crash') return;
    if (state === SEARCH) { if (net.step(WORK)) { state = ENTER; ready(); } return; } if (state === SULK) { if ((wait -= dt) <= 0) rejoin(); return; }
    if (state === ENTER) { if (!P.airborne) enter(WORK); return; }
    const was = prog, d = off = track(), back = backwards(d); heed = R.soft ? sat(heed + (d < HEED.near && prog > arc ? (prog - was) / HEED.gain : 0) - dt * (d > STRAY || back ? HEED.quit : d > HEED.near ? HEED.drift : 0)) : 1; nag = back ? nag + dt : d < 3 ? 0 : nag; away = (d > STRAY || back) && !P.airborne ? away + dt : 0; if (away > LOST) { heed = 0; return rejoin(); }
    if (P.ahead && P.ahead.w < 0.3 && d < (route ? 14 : 4) && end() - prog > 6) { poly(Math.min(end(), prog + 6 + Math.max(0, P.speed) * 0.8), a); P.ahead.yaw = Math.atan2(a.x - P.pos.x, a.z - P.pos.z); P.ahead.w = 0.6; } // kamera yolun döndüğü yere bakar
    if (route && ended && leg < route.length - 1 && end() - prog < SHOW) extend(WORK); else grow(WORK); for (let k = 0; k < 2 && lay(); k++); for (let i = 0; i < MARKS; i++) if (M.live[i] && M.s[i] < prog - 0.5) drop(i);
    if (R.stop && !said && end() - prog < 9) { said = true; bus?.emit('toast', { text: t('Take the shuttle'), sub: t('The way up is steep'), kind: 'info' }); }
  }
  return {
    update, net, marks: M, way, pace, lead,
    /** Yol ağını azar azar kurar (başlık ekranında): oyuncu Oyna deyince oklar hazır olsun. */
    prepare: () => !lines.length || net.build(NET),
    /** Bütün okları siler; sonraki karede yeniden kurulur. */
    clear() { stop(); paint?.wipe(); },
    /** Durum (testler ve hata ayıklama): state, marks, soft, stop. */
    get state() { R.state = state; R.length = end() - prog; R.target = T.on ? T : null; return R; },
  };
}
