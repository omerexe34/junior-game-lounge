import { rng, clamp, damp, dampAngle, sat, wrap, TAU } from '../core/math.js';
import { posePerson, BONES, stride } from './life-people.js';
import { hide } from './life-rig.js';
/** Birlikte yürüyenler: ilki yolu seçer, ikincisi yanından gelir. */
const PAIRS = [['turist', 'turistK'], ['teyze', 'kiz'], ['yerel', 'yerelK'], ['uzunboy', 'gencK2'], ['amca', 'hanim'], ['bey', 'memur'], ['kayikci', 'komsu']], BESIDE = 0.88;
/** Dururken kollarını nasıl tutar (crowd-pose.js ACTS); boş: yanında. */
const IDLE = { cocuk: ['', '', 'bel'], genc: ['cep', 'kavus', 'bel', ''], teyze: ['kavus', 'bel', ''], amca: ['arka', 'bel', 'kavus', 'cep'], dede: ['arka', ''], turist: ['bel', 'siper', 'siper', ''], esnaf: ['', 'bel'] };
/**
 * Yayaların aklı. Rotada yürür, durur, sohbet eder; bisikletin yolunu kestirir ve hep kenara kaçar.
 * Konum ground.collide ile duvardan, ground.height ile zeminden geçer; 0.55 m'den fazla düşülen yere adım atılmaz.
 * Yakındaki yaya her karede düşünür ve poz alır; uzaktaki saniyede 12-20 kez (adımlar geçen süreyle ölçeklenir).
 */
const FAR = 92, RAD = 0.27, SAFE = 0.95, GAP = 0.7; // GAP: iki yaya yan yana geçerken merkezleri arası
const line = p => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)); return { p, s, L: s[s.length - 1] }; };
const flat = (x, z) => Math.sqrt(x * x + z * z);

export function createWalkers({ ground, paths, D, mesh, sound, discs, say, sight, disc0 = 0 }) {
  const r = rng(2024), lines = paths.map(line).filter(l => l.L > 4), col = {}, info = {}, at = { x: 0, y: 0, z: 0, dx: 0, dz: 1 }, near = { x: 0, z: 0, ex: 0, ez: 0 };
  /** Karenin ortak verisi: sürücü, hızı, kamera. */
  const now = { P: null, traffic: null, vx: 0, vz: 0, sp: 0, riding: false, cx: 0, cz: 0, turn: 0 };
  /** Rota üzerindeki nokta ve yön. */
  function along(l, s) {
    let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; const a = l.p[i - 1], b = l.p[i], d = l.s[i] - l.s[i - 1] || 1, t = clamp((s - l.s[i - 1]) / d, 0, 1);
    at.x = a.x + (b.x - a.x) * t; at.y = a.y + (b.y - a.y) * t; at.z = a.z + (b.z - a.z) * t; at.dx = (b.x - a.x) / d; at.dz = (b.z - a.z) / d; return at;
  }
  const W = !lines.length ? [] : D.map((d, i) => ({
    d, id: i, l: lines[i % lines.length], s: r() * lines[i % lines.length].L, dir: r.chance(0.5) ? 1 : -1, lat: r.range(-0.35, 0.35), x: 0, y: 0, z: 0, gy: 0, yaw: 0, v: 0, vx: 0, vz: 0, mode: 'walk', timer: r.range(4, 25), hopT: 0, hopD: 0.42,
    mate: null, cool: 0, cheer: 0, turnT: 0, honked: 0, stuck: 0, greet: r.range(2, 10), face: null, pace: d.speed * r.range(0.92, 1.1), rest: r.range(0.3, 1), mat: '', act: 0, actK: '', after: 0, scared: false, lead: 0, chatT: -1, lane: 0, px: 0, pz: 0, pm: 0,
    walk: 0, run: 0, hop: 0, arm: '', armK: 0, q: 0.7, idle: '', talk: 0, fear: 0, joy: 0, look: 0, nod: 0, phase: r() * TAU, t: r() * 90, hopY: 0,
    pal: null, boss: null, side: 0, near: 0, oops: false, calm: false, aside: 1e9, apart: 0, stair: false, // pal: yanında gelen, boss: yanında gittiği; near: söz sürücü geçince söylenecek; aside: kenarda yürüdüğü süre; apart: eşinden ayrı yürüdüğü süre
    wait: r() * 0.08, beat: 0, lod: 1, away: false, gone: false, // wait: son düşünmeden beri geçen süre, beat: düşünme aralığı, gone: kadro azaltıldı
  }));
  function put(w) {
    if (w.boss && !w.boss.gone) { const b = w.boss; w.l = b.l; w.s = b.s; w.dir = b.dir; w.lat = b.lane + BESIDE * w.side; }
    const a = along(w.l, w.s); w.x = a.x - a.dz * w.lat; w.z = a.z + a.dx * w.lat; ground.collide(w.x, w.z, RAD, a.y + 0.5, a.y + 1.6, col); if (col.hit) { w.x = a.x; w.z = a.z; }
    w.y = w.gy = ground.height(w.x, w.z, a.y + 0.6); w.yaw = Math.atan2(a.dx * w.dir, a.dz * w.dir); w.v = w.vx = w.vz = 0; w.mode = 'walk'; w.mate = null; w.hopT = 0; w.stuck = 0; w.face = null; w.hopY = 0; w.lane = w.lat;
  }
  for (const [a, b] of PAIRS) { const p = W.find(w => w.d.type === a), q = W.find(w => w.d.type === b); if (!p || !q) continue; p.pal = q; q.boss = p; q.side = p.id & 1 ? 1 : -1; p.pace = Math.min(p.pace, q.pace); }
  W.forEach(put); for (const w of W) if (w.boss) put(w);
  const mate = w => w.pal || w.boss;
  /** Eşi yanında mı? Uzağa düşen, eşi çekilen kendi başına yürür. */
  const together = w => { const m = mate(w); return !!m && !m.gone && w.apart <= 0 && m.apart <= 0 && m.l === w.l && Math.abs(m.y - w.y) < 2 && flat(m.x - w.x, m.z - w.z) < 9; };
  function meet(a, b, time) { a.mode = b.mode = 'chat'; a.mate = b; b.mate = a; a.timer = b.timer = time; a.chatT = b.id; b.chatT = a.id; a.lead = 1; b.lead = 0; a.idle = r.pick(IDLE[a.d.voice]); b.idle = r.pick(IDLE[b.d.voice]); }

  /** Duvara ve boşluğa saygılı adım. Dönüş: ilerleyebildi mi. */
  function move(w, dx, dz) {
    ground.collide(w.x + dx, w.z + dz, RAD, w.y + 0.45, w.y + 1.6, col); const nx = col.x, nz = col.z, h = ground.height(nx, nz, w.y + 0.62, info); if (h < w.y - 0.55 || h < 0.55) return false;
    const ok = flat(nx - w.x - dx, nz - w.z - dz) < 0.04 + flat(dx, dz) * 0.5; w.x = nx; w.z = nz; w.gy = h; w.mat = info.mat; w.stair = info.solid?.kind === 2; return ok;
  }
  /** (nx,nz) yönünde d metre açık mı? */
  function free(w, nx, nz, d) {
    for (let k = 0.5; k <= d + 0.01; k += 0.5) {
      const x = w.x + nx * k, z = w.z + nz * k; ground.collide(x, z, RAD, w.y + 0.45, w.y + 1.6, col); if (col.hit && col.depth > 0.05) return k - 0.5;
      const h = ground.height(x, z, w.y + 0.8); if (Math.abs(h - w.y) > 0.6 || h < 0.55) return k - 0.5;
    } return d;
  }
  /** Bisikletin kapladığı doğru parçasına (iki teker arası) en yakın nokta. */
  function bikeGap(P, w) {
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), h = P.mode === 'walk' ? 0 : 0.62, k = clamp((w.x - P.pos.x) * fx + (w.z - P.pos.z) * fz, -h, h); near.x = P.pos.x + fx * k; near.z = P.pos.z + fz * k;
    const dx = w.x - near.x, dz = w.z - near.z, d = flat(dx, dz); near.ex = d > 1e-3 ? dx / d : fz; near.ez = d > 1e-3 ? dz / d : -fx; return d;
  }
  /** (x,z)'nin d metre yakınında v'den yavaş biri duruyor ya da oraya sıçramış mı? */
  function taken(w, x, z, d, v) { for (const o of W) { const t = o.mode === 'hop' ? o.hopD - o.hopT : 0; if (o !== w && !o.gone && o.v < v && Math.abs(o.y - w.y) < 1 && flat(o.x + o.vx * t - x, o.z + o.vz * t - z) < d) return true; } return false; }
  /** Yolun ortasına göre enine yeri (m). */
  const across = w => { const a = along(w.l, w.s); return (w.z - a.z) * a.dx - (w.x - a.x) * a.dz; };
  /** Kenara sıçrar (calm: yavaş gelenin önünden adımlayarak çekilir); ineceği yer doluysa aynı kenarda bir iki adım öteye. */
  function jump(w, nx, nz, dist, scared, calm = false) {
    let q = 0; for (let k = 0; k < 5; k++) { const e = (k & 1 ? 0.6 : -0.6) * Math.ceil(k / 2), x = nx * dist - nz * e, z = nz * dist + nx * e, m = flat(x, z); if (!taken(w, w.x + x, w.z + z, 0.6, 9) && (!k || free(w, x / m, z / m, m) >= m)) { q = e; break; } }
    w.mode = 'hop'; w.hopT = w.v = 0; w.hopD = calm ? 0.62 : 0.42; w.vx = (nx * dist - nz * q) / w.hopD; w.vz = (nz * dist + nx * q) / w.hopD; w.calm = calm; w.scared = scared; w.mate = null; w.beat = 0; if (scared) sound('pat', w.x, w.y, w.z, 0.8);
  }
  /** Bisiklet üstüne geliyorsa en açık yana kaç: yavaş gelenden iki adımla çekilir, hızlıdan sıçrar, burnunun dibinde ama yandan geçecekse olduğu yerde büzülür. */
  function dodge(w, P) {
    const { vx, vz, sp } = now, ux = vx / sp, uz = vz / sp, rx = w.x - P.pos.x, rz = w.z - P.pos.z, front = rx * ux + rz * uz, side = rx * uz - rz * ux;
    if (front < -0.4 || front > sp * 1.05 + 1.2 || Math.abs(side) > 1.45 || P.pos.y > w.y + 2.3 || P.pos.y < w.y - 2.5) return false;
    if (Math.abs(side) > 1.05 && front < 3) { if (w.act <= 0 || w.actK !== 'fear') { w.act = 0.7; w.actK = 'fear'; w.face = P.pos; } w.v *= 0.8; return true; }
    let home = side >= 0 ? 1 : -1; const calm = sp < 4.5 && front > 1.6; if (w.stair && Math.abs(side) < 0.7) { const a = along(w.l, w.s), q = (w.z - a.z) * a.dx - (w.x - a.x) * a.dz, out = (-ux * home * a.dx - uz * home * a.dz) * q; if (Math.abs(q) > 0.15 && out < 0) home = -home; } // merdivenin ortasına değil duvarına
    const need = 1.75 - side * home, a = free(w, uz * home, -ux * home, need); let s = home;
    if (a < need * 0.7 && front > 1) { const back = 1.75 + side * home, b = free(w, -uz * s, ux * s, back); if (b >= back * 0.8) { jump(w, -uz * s, ux * s, back, !calm, calm); return true; } if (b > a + 1) s = -s; }
    jump(w, uz * s, -ux * s, Math.max(0.5, s === home ? a : 1), !calm, calm); return true;
  }
  /** Kesin kural: bisiklet hiçbir yayanın içine giremez; yaya çevredeki en yakın boş yere sıyrılır. */
  function clear(w, P) {
    if (P.pos.y > w.y + 1.75 || P.pos.y < w.y - 1.6) return; const min = P.mode === 'walk' ? 0.62 : SAFE; if (bikeGap(P, w) >= min) return; const a0 = Math.atan2(near.ex, near.ez), nx = near.x, nz = near.z;
    for (let k = 0; k < 9; k++) {
      const a = a0 + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.62, tx = nx + Math.sin(a) * min, tz = nz + Math.cos(a) * min; ground.collide(tx, tz, RAD * 0.9, w.y + 0.45, w.y + 1.6, col); if (col.hit) continue;
      const h = ground.height(tx, tz, w.y + 0.9); if (Math.abs(h - w.y) > 0.8 || h < 0.55) continue; const m = flat(tx - w.x, tz - w.z), q = k < 2 ? 1 : Math.min(1, 14 * w.dt / Math.max(m, 1e-3));
      w.x += (tx - w.x) * q; w.z += (tz - w.z) * q; w.gy = ground.height(w.x, w.z, w.y + 0.9); return;
    }
  }
  /** Uzakta kalanı, oyuncunun yakınında ama gözden ırak bir rotaya taşır: kasaba hep dolu görünür. */
  function recycle(w, P, cam) {
    if (w.boss && !w.boss.gone) { if (!w.boss.away && !w.boss.lod) { put(w); w.beat = 0; } return; }
    for (let n = 0; n < 5; n++) {
      const l = r.pick(lines), s = r() * l.L, a = along(l, s), d = flat(a.x - P.pos.x, a.z - P.pos.z); if (d < 26 || d > 74 || Math.abs(a.y - P.pos.y) > 16) continue;
      const e = cam.matrixWorld.elements, vx = a.x - e[12], vz = a.z - e[14], dc = flat(vx, vz); if ((vx * -e[8] + vz * -e[10]) / dc > 0.45 && dc < 60) continue;
      let crowd = 0; for (const o of W) if (o !== w && flat(o.x - a.x, o.z - a.z) < 9) crowd++; if (crowd > 1) continue; w.l = l; w.s = s; w.dir = r.chance(0.5) ? 1 : -1; put(w); w.beat = 0; if (w.pal && !w.pal.gone && !w.pal.lod) { put(w.pal); w.pal.beat = 0; } return;
    }
  }
  const nearest = (cars, w) => { let b = null, m = 9; for (const c of cars) { const d = flat(c.x - w.x, c.z - w.z); if (d < m) { m = d; b = c; } } return b; };
  /** Korna yiyen yaya yoldan çekilir. */
  function makeWay(w) {
    const c = nearest(now.traffic.cars, w); if (!c) return; const s = (w.x - c.x) * c.c - (w.z - c.z) * c.sn >= 0 ? 1 : -1; w.honked = 0;
    if (free(w, c.c * s, -c.sn * s, 1) >= 1) jump(w, c.c * s, -c.sn * s, 1.6, false); else jump(w, -c.c * s, c.sn * s, 2.4, false);
  }

  const to = { x: 0, z: 0, room: 9, bend: 0 }; // yürüyüş yönü; önündekine göre hız sınırı ve kırılma (sağ artı)
  /** Hemen önünde biri varken adımını kısar, burnunun dibindekinden öteye kırılır. */
  function front(w) {
    const sx = Math.sin(w.yaw), sz = Math.cos(w.yaw); let room = 9, bend = 0;
    for (const o of W) {
      const rx = o.x - w.x, rz = o.z - w.z, k = rx * sx + rz * sz, side = rx * sz - rz * sx; if (o === w || o.gone || o === w.boss || k > 3 || k < Math.abs(side) * 0.6 || Math.abs(side) > 0.5 || Math.abs(o.y - w.y) > 1) continue;
      room = Math.min(room, Math.max(0, (k - 0.55) * 2.5 + Math.max(0, (Math.sin(o.yaw) * sx + Math.cos(o.yaw) * sz) * o.v))); bend += (side < 0 ? -3 : 3) * Math.max(0, 0.65 - flat(k, side));
    } to.room = room; to.bend = bend;
  }
  const spot = new Float64Array(11), ahead = new Float64Array(11); // karşılaşacakları: yolun enine yeri, oraya kalan yol
  const fits = (q, n) => { for (let i = 0; i < n; i++) if (Math.abs(spot[i] - q) < GAP - 1e-3) return false; return true; };
  /** Yolun d metre ilerisinde, enine q kadar yanda duvar, basamak ya da taşıt yolu yok mu? */
  function open(w, d, q) {
    const a = along(w.l, clamp(w.s + w.dir * d, 0, w.l.L)), x = a.x - a.dz * q, z = a.z + a.dx * q; ground.collide(x, z, RAD, w.y + 0.45, w.y + 1.6, col);
    return !col.hit && Math.abs(ground.height(x, z, a.y + 0.8, info) - a.y) < 0.6 && (info.mat !== 'asphalt' || w.mat === 'asphalt');
  }
  /**
   * Yolun enine yürünecek yer: iki buçuk saniye içinde karşılaşacaklarının hepsinden GAP kadar açık olan en yakını, eşitse kendi sağı.
   * Böylece karşılaşanlar sağdan geçer, duranın çevresinden dolaşılır.
   */
  function lane(w) {
    let n = 0; const a = along(w.l, w.s), tx = a.dx * w.dir, tz = a.dz * w.dir, v = Math.max(w.v, 0.5);
    for (const o of W) {
      const rx = o.x - w.x, rz = o.z - w.z, f = rx * tx + rz * tz; if (o === w || o.gone || o === w.pal || o === w.boss || n > 7 || f < -0.3 || rx * rx + rz * rz > 25 || Math.abs(o.y - w.y) > 1) continue;
      const vx = Math.sin(o.yaw) * o.v, vz = Math.cos(o.yaw) * o.v, t = clamp(f / Math.max(v - vx * tx - vz * tz, 0.01), 0, 2.5); if (t === 2.5 && f > 1) continue;
      const b = along(w.l, clamp(w.s + w.dir * v * t, 0, w.l.L)); spot[n] = (o.z + vz * t - b.z) * b.dx - (o.x + vx * t - b.x) * b.dz; ahead[n++] = v * t;
    }
    // Duran oyuncu da engeldir: bisikletliyse iki tekerinin ucu ve ortası
    const P = now.P, px = P.pos.x - w.x, pz = P.pos.z - w.z, pf = px * tx + pz * tz;
    if (now.sp < 0.8 && pf > -1.2 && px * px + pz * pz < 25 && Math.abs(P.pos.y - w.y) < 1.5) {
      const b = along(w.l, clamp(w.s + w.dir * pf, 0, w.l.L)), q = (P.pos.z - b.z) * b.dx - (P.pos.x - b.x) * b.dz, h = P.mode === 'walk' ? 0.02 : SAFE + 0.1 - GAP + 0.62 * Math.abs(Math.cos(P.yaw) * b.dx - Math.sin(P.yaw) * b.dz);
      for (let e = -1; e < 2; e++) { spot[n] = q + e * h; ahead[n++] = Math.max(0, pf); }
    }
    if (fits(w.lat, n)) return w.lat; let best = w.lane, cost = 1.6;
    for (let i = 0; i < n * 2; i++) { const g = i & 1 ? -w.dir : w.dir, q = spot[i >> 1] + g * GAP, c = Math.abs(q - w.lane) - (i & 1 ? 0 : 0.2); if (c < cost && fits(q, n) && open(w, ahead[i >> 1], q)) { cost = c; best = q; } }
    return best;
  }
  function hopStep(w, dt, P) {
    w.hopT += dt; const k = w.hopT / w.hopD; move(w, w.vx * dt, w.vz * dt); w.v = w.calm && k < 1 ? flat(w.vx, w.vz) : 0; w.hopY = k < 1 && !w.calm ? 4 * k * (1 - k) * (w.scared ? 0.22 : 0.1) : 0; if (k < 1) return;
    // Yere basınca sürücüyü gözüyle, omzuyla izler, sonra kenardan yürümeyi sürdürür
    w.mode = 'stand'; w.idle = ''; w.timer = w.scared ? 0.55 + r() * 0.5 : 0.35; w.act = w.timer; w.actK = w.scared ? (w.id % 4 === 0 ? 'point' : 'fear') : ''; w.face = P.pos; w.scared = w.calm = false;
    const q = across(w), m = Math.min(1.2, Math.max(Math.abs(q), w.stair ? 1.2 : 0.5)) * (q < 0 ? -1 : 1); if (open(w, 0, m)) { w.lat = m; w.aside = 5; }
  }
  /** Duran ya da sohbet eden: konuşacaklar aralarında bir adım kalana dek birbirine yürür. Dönen: baktığı kişi. */
  function standStep(w, dt) {
    const m = w.mode === 'chat' ? w.mate : null, d = m ? flat(m.x - w.x, m.z - w.z) : 0, sx = Math.sin(w.yaw), sz = Math.cos(w.yaw); w.timer -= dt;
    if (w.mode === 'chat' && (!m || m.mate !== w || d > 2.6) || w.act <= 0 && taken(w, w.x, w.z, 0.55, 0.2)) w.timer = -1; // eşi gitti ya da yeri dolu: yürümeye döner
    const d2 = w.pal ? flat(w.pal.x - w.x, w.pal.z - w.z) : 0; if (w.mode === 'stand' && w.pal && w.act <= 0 && w.timer > 0.6 && w.pal.mode !== 'hop' && !w.pal.mate && together(w) && !w.stair && w.pal.v + w.v < 0.35 && d2 > 0.84 && d2 < 1.6) { meet(w, w.pal, w.timer + 5); return w.pal; } // birlikte yürüyenler durunca birbirine döner
    w.v = damp(w.v, d > 1 && (m.x - w.x) * sx + (m.z - w.z) * sz > d * 0.8 ? Math.min(to.room, clamp((d - 0.8) * 1.5, 0.3, w.pace)) : 0, 9, dt); if (w.v > 0.02) move(w, sx * w.v * dt, sz * w.v * dt);
    if (w.timer < 0) { if (m) { if (m.mate === w) { m.mate = null; m.mode = 'walk'; m.timer = r.range(12, 30); } w.mate = null; } w.mode = 'walk'; w.timer = r.range(8, 34); return null; }
    return w.mode === 'chat' ? m : null;
  }
  function walkStep(w, dt, dc) {
    const { x: sx, z: sz, room, bend } = to, slow = w.cheer > 0 || w.act > 0 && w.actK !== '' ? 0 : 1, b = w.boss, follow = b && together(w) && b.mode !== 'hop'; let tight = false; if (follow) { w.dir = b.dir; w.lat = b.lane + BESIDE * w.side; tight = !open(w, 0.6, w.lat); if (tight) w.lat = b.lane; } else if (b) w.pace = b.pace;
    w.lane = damp(w.lane, lane(w), 4, dt);
    const a = along(w.l, clamp(w.s + w.dir * 0.9, 0, w.l.L)), ex = a.x - a.dz * w.lane - w.x, ez = a.z + a.dx * w.lane - w.z, e = flat(ex, ez); if (e > 0.05) { to.x = ex / e; to.z = ez / e; }
    if (follow) w.pace = clamp(b.v + (b.s - w.s) * w.dir * 1.1 - (tight ? 1 : 0), 0, b.pace + 0.7);
    if (bend) { const x = to.x; to.x -= to.z * bend; to.z += x * bend; }
    w.v = damp(w.v, Math.min(room, w.pace * slow * (w.pal && !w.pal.mate && together(w) && (w.s - w.pal.s) * w.dir > 1.4 ? 0.55 : 1)), 5, dt);
    const m = w.v * dt, x0 = w.x, z0 = w.z, held = w.pm > 0.003 && flat(x0 - w.px, z0 - w.pz) < w.pm * 0.25, ok = move(w, sx * m, sz * m); w.px = x0; w.pz = z0; w.pm = m; w.stuck = slow && (room < 0.2 || held || flat(w.x - x0, w.z - z0) < m * 0.25) ? w.stuck + dt : ok ? 0 : w.stuck; // baktığı yöne adım atar: ayak kaymaz. held: attığı adım, oyuncunun önünden geri itilmiş
    w.s += w.dir * w.v * dt * clamp(1.9 - e, 0, 1.5); // hedef hep 0.9 m önde kalır: yaklaşınca hızlanır, uzaklaşınca bekler
    if ((w.aside -= dt) < 0 && !follow) { w.aside = 1e9; w.lat = r.range(-0.35, 0.35); }
    if (follow) { w.s = clamp(w.s, 0.03, w.l.L - 0.03); if (w.stuck > 0.9) w.apart = 14; else if (b.mode !== 'walk' && b.mode !== 'hop' && w.v < 0.2) { w.mode = 'stand'; w.idle = r.pick(IDLE[w.d.voice]); w.timer = Math.max(0.4, b.timer); return; } else return; } w.apart -= dt;
    if (w.stuck > 0.9) { w.stuck = 0; w.dir *= -1; w.lat = 0; w.s = clamp(w.s + w.dir * 1.2, 0, w.l.L); if (e > 3 && dc > 45) put(w); }
    if (w.s <= 0.02 || w.s >= w.l.L - 0.02) { w.s = clamp(w.s, 0.03, w.l.L - 0.03); w.dir *= -1; w.lat = r.range(-0.35, 0.35); if (w.mat !== 'asphalt') { w.mode = 'stand'; w.idle = r.pick(IDLE[w.d.voice]); w.timer = r.range(2, 7) * w.rest + 1; } }
    w.timer -= dt; if (w.timer < 0) { w.timer = r.range(8, 30); if (w.mat !== 'asphalt' && !w.d.armUp && !w.stair) { w.mode = 'stand'; w.idle = r.pick(IDLE[w.d.voice]); w.timer = r.range(2, 6); } }
    if (w.mate || w.stair || w.mat === 'asphalt' || w.pal && together(w) || taken(w, w.x, w.z, 0.9, 0.2)) return;
    for (const o of W) {
      if (o === w || o.gone || o.mode !== 'walk' || o.mate || (o.pal || o.boss) && together(o) || o.mat === 'asphalt' || Math.abs(o.y - w.y) > 0.5 || w.chatT === o.id) continue;
      const dx = o.x - w.x, dz = o.z - w.z, d = flat(dx, dz); if (d > 1.7 || d < 0.85 + (w.v + o.v) * 0.11 || dx * sx + dz * sz < 0) continue; // önünde ve arada duracak yer var
      meet(w, o, r.range(6, 15)); return;
    }
  }
  /** Birbirinin içine giren iki kişi yavaşça ayrılır: her biri kendi payını çekilir, duvara ve basamağa saygılı. */
  function spread(w, dt) {
    for (const o of W) {
      if (o === w || o.gone || o.mode === 'hop' || Math.abs(o.x - w.x) > 0.6 || Math.abs(o.z - w.z) > 0.6 || Math.abs(o.y - w.y) > 1) continue; const dx = w.x - o.x, dz = w.z - o.z, d = flat(dx, dz); if (d > 0.6) continue;
      const m = Math.min(0.5, (0.62 - d) * 3) * dt, a = d > 0.02 ? Math.atan2(dx, dz) : w.id * 2.4; move(w, Math.sin(a) * m, Math.cos(a) * m);
    }
  }
  /** O anki işinin el duruşu (crowd-pose.js). Eli dolu olan alkış yerine yumruğunu kaldırır, elinde telefonu olan sürücüyü çeker. */
  function gesture(w, act, talking) {
    const D = w.d, two = D.idle[0] && D.idle[1], phone = D.held[0] === 'telefon' || D.held[1] === 'telefon'; if (!two && !D.idle[0] && !D.idle[1]) return '';
    if (phone && (w.cheer > 0 || act === 'joy' || act === 'point')) return 'film'; if (act === 'joy') return two ? 'kollar' : 'yumruk'; if (w.cheer > 0) return two ? 'alkis' : 'yumruk';
    if (act === 'wave') return 'salla'; if (act === 'point') return 'isaret'; if (act === 'fear') return w.oops && w.id % 3 && two ? 'irkil' : 'gogus'; if (act === 'siper') return two ? act : '';
    return (w.mode === 'stand' || w.mode === 'chat') && !talking && !phone && w.v < 0.2 ? (two || w.idle === 'bel' || w.idle === 'cep' ? w.idle : '') : '';
  }
  /** Tavırlar yumuşak geçer, sonra iskelet kurulur. aware: bisiklet yakında; (dx, dz): bisiklete doğru. */
  function pose(w, dt, aware, dx, dz, d) {
    const P = now.P, act = w.act > 0 ? w.actK : '', k = 1 - Math.exp(-8 * dt), slow = 1 - Math.exp(-5 * dt), moving = (w.mode !== 'hop' || w.calm) && w.v > 0.2, ease = (a, b, q) => a + (b - a) * q;
    const m = w.pal || w.boss, yan = m && w.mode === 'walk' && !act && together(w) && flat(m.x - w.x, m.z - w.z) < 1.8, turnT = w.t * 0.62 + w.id * 1.7, ses = Math.sin(m ? (m.id + w.id) * 1.3 + w.t * 0.8 : 0) * (w.pal ? 1 : -1); // yan yana yürüyenler sırayla konuşur, arada birbirine bakar
    const talking = w.mode === 'chat' && Math.sin(w.t * 0.9 + (w.lead ? 0 : Math.PI)) > -0.15, arm = gesture(w, act, talking);
    w.walk = ease(w.walk, moving ? sat(w.v / (w.d.scale * 1.05)) : 0, k); w.run = ease(w.run, sat((w.v - 1.9) / 2), k); w.hop = ease(w.hop, w.mode === 'hop' && w.scared ? 1 : 0, 1 - Math.exp(-16 * dt)); w.fear = ease(w.fear, act === 'fear' ? 1 : 0, k); w.joy = ease(w.joy, act === 'joy' ? 1 : 0, k);
    if (arm !== w.arm && w.armK < 0.07) w.arm = arm; w.armK = ease(w.armK, arm && arm === w.arm ? 1 : 0, arm === w.arm ? 1 - Math.exp(-7 * dt) : 1 - Math.exp(-13 * dt)); if (!w.arm) w.armK = 0;
    w.talk = ease(w.talk, talking ? 1 : yan && ses > 0.25 ? 0.5 : 0, slow);
    const head = aware && d > 0.4 && (now.sp > 1 || w.act > 0) ? clamp(wrap(Math.atan2(dx, dz) - w.yaw), -1.15, 1.15) : yan && Math.sin(turnT) > 0.45 ? clamp(wrap(Math.atan2(m.x - w.x, m.z - w.z) - w.yaw), -0.95, 0.95) : w.mode === 'stand' ? Math.sin(w.t * 0.5 + w.id) * 0.6 : w.mode === 'walk' ? Math.sin(w.t * 0.37 + w.id * 2) ** 3 * 0.55 : 0; w.look = ease(w.look, head, slow);
    w.nod = ease(w.nod, aware && P.pos.y > w.y + 2 ? -0.35 : w.d.held[1] === 'telefon' && w.mode === 'stand' && !act && w.cheer <= 0 ? 0.3 : 0, slow); if (w.walk > 0.05) w.phase += w.v * dt / stride(w.d, w);
    const y = w.y; w.y += w.hopY + (w.d.voice === 'cocuk' ? Math.abs(Math.sin(w.t * 7)) * 0.14 * w.joy : 0); posePerson(mesh.boneData, w.d, w); w.y = y; mesh.touch();
  }
  function think(w) {
    const P = now.P, dt = w.dt = w.wait; w.wait = 0; w.t += dt; const dx = P.pos.x - w.x, dz = P.pos.z - w.z, d = flat(dx, dz), dc = flat(now.cx - w.x, now.cz - w.z);
    w.gone = w.id >= api.limit ? !(w.lod && dc < 40) : w.gone && dc < 40 && sight.sees(w.x, w.y + 1, w.z, 2); w.away = d > FAR + 6 && dc > FAR; const here = dc < FAR && !w.gone;
    const lod = here && (dc < 14 || sight.sees(w.x, w.y + 1, w.z, 2)) ? mesh.level(dc, w.lod) : 0; w.beat = w.gone ? 0.5 : !here ? 0.1 : dc < 7 || w.mode === 'hop' ? 0 : d < 24 || dc < 20 ? 0.013 : dc < 45 ? 0.045 : 0.075;
    if (lod !== w.lod) { mesh.show(w.d.id, lod); if (!lod) { hide(mesh.boneData, w.d.base * 16, BONES); mesh.touch(); } w.lod = lod; } if (w.gone) return discs.drop(disc0 + w.id);
    w.cool -= dt; w.honked -= dt; w.greet -= dt; w.cheer -= dt; w.act -= dt; w.turnT -= dt; const aware = d < 24 && Math.abs(P.pos.y - w.y) < 5; let face = null; to.x = Math.sin(w.yaw); to.z = Math.cos(w.yaw);
    // 1) Tehlike
    if (w.mode !== 'hop') {
      if (now.riding && aware && dodge(w, P)) { if (w.cool < 0) { w.cool = 5; w.near = r.chance(0.5) ? 2 : 0; if (!w.near) say('yakin', w, true); } w.oops = false; } else if (now.traffic && w.honked > 0) makeWay(w);
    }
    if (w.near > 0) { w.near -= dt; if (dx * now.vx + dz * now.vz > now.sp) { w.near = 0; if (d < 7) say('gecti', w, true); } } // sözün ötekisi sürücü geçince söylenir
    if (now.riding && now.sp > 6.5 && d < 5 && w.turnT < 0 && w.act <= 0 && w.mode !== 'hop' && aware && dx * now.vx + dz * now.vz > 0) { w.turnT = 8; if (r.chance(0.6)) { w.act = 1.2 + r(); w.actK = w.d.voice === 'turist' ? 'siper' : ''; w.face = P.pos; } } // hızla geçenin ardından dönüp bakar
    // 2) Hareket
    front(w); if (w.mode === 'hop') hopStep(w, dt, P); else if (w.mode === 'walk') walkStep(w, dt, dc); else face = standStep(w, dt); if (lod && w.mode !== 'hop') spread(w, dt);
    clear(w, P); w.y = Math.abs(w.gy - w.y) > 0.8 ? w.gy : damp(w.y, w.gy, 16, dt);
    // 3) Tavır
    if (w.greet < 0 && d < 4.2 && now.sp < 1.2 && Math.abs(P.pos.y - w.y) < 1.5 && w.mode !== 'hop') {
      w.greet = r.range(14, 30); if (P.mode !== 'crash') { w.face = P.pos; w.act = 2.2; w.actK = 'wave'; if (w.mode === 'walk') { w.mode = 'stand'; w.timer = 2.6; } say('selam', w, false); }
    } else if (w.d.voice === 'esnaf' && w.greet < -6 && d < 18) { w.greet = r.range(10, 20); say('selam', w, false); }
    if (w.act > 0 || w.cheer > 0) face = w.face; const want = w.mode === 'hop' && w.calm ? Math.atan2(w.vx, w.vz) : face ? Math.atan2(face.x - w.x, face.z - w.z) : w.mode === 'walk' ? Math.atan2(to.x, to.z) : w.yaw; w.yaw = dampAngle(w.yaw, want, w.calm ? 15 : face ? 7 : 6, dt);
    // 4) Görünüş
    if (lod) pose(w, dt, aware, dx, dz, d); discs.cast(disc0 + w.id, w, 1.75 * w.d.scale, 0.3 * w.d.scale, lod ? 1 - w.hopY * 2 : 0, dc);
  }

  const reach = (w, P, far, high) => !w.gone && Math.abs(w.y - P.pos.y) <= high && flat(w.x - P.pos.x, w.z - P.pos.z) <= far;
  const api = {
    list: W, /** Kaç yaya dolaşsın: yük azalınca kadro küçülür; görünür olan, gözden uzaklaşınca çekilir, dönen de göz önünde belirmez. */ limit: W.length,
    /** Sürücü havada: çevredekiler durur, ona döner, kollarını kaldırır; en yakındaki seslenir. */
    gaze(P) {
      let best = null, m = 1e9; for (const w of W) { if (w.mode === 'hop' || !reach(w, P, 28, 12)) continue; w.act = 1.3 + r() * 0.7; w.q = 0.8; w.actK = r.chance(0.6) ? 'joy' : r.chance(0.5) ? 'siper' : 'point'; w.face = P.pos; const d = flat(w.x - P.pos.x, w.z - P.pos.z); if (d < m) { m = d; best = w; } } if (best) sound('hey', best.x, best.y + 1.5, best.z, 1); return !!best;
    },
    /** İnişten sonra çevredekiler alkışlar; hareket büyükse bağırırlar, gençler ve çocuklar kolları havada sevinir. */
    applaud(P, power) {
      let n = 0; for (const w of W) { if (w.mode === 'hop' || !reach(w, P, 30, 9)) continue; w.cheer = 2 + power * 1.6 + r(); w.q = 0.3 + 0.7 * power; w.face = P.pos; if (power > 0.45 && /cocuk|genc|turist/.test(w.d.voice)) { w.act = w.cheer * 0.7; w.actK = 'joy'; } if (!n++) sound(power > 0.45 ? 'sevinc' : 'alkis', w.x, w.y + 1, w.z, 0.7 + 0.3 * power); if (n < 4 && r.chance(0.35 + 0.4 * power)) say('alkis', w, n === 1); } return n;
    },
    pity(P) { let n = 0; for (const w of W) { if (!reach(w, P, 20, 6)) continue; w.act = 2.4; w.actK = 'fear'; w.oops = true; w.face = P.pos; if (n++ < 2) say('kaza', w, n === 1); } return n; },
    /** Zil: öndekiler baştan kenara çekilir. */
    bell(P) {
      const sn = Math.sin(P.yaw), c = Math.cos(P.yaw);
      for (const w of W) {
        const dx = w.x - P.pos.x, dz = w.z - P.pos.z, side = dx * c - dz * sn; if (w.mode === 'hop' || !reach(w, P, 22, 3) || dx * sn + dz * c < 1 || Math.abs(side) > 2.2) continue;
        const s = side >= 0 ? 1 : -1, m = free(w, c * s, -sn * s, 1.2); if (m >= 0.5) jump(w, c * s, -sn * s, m, false); w.act = 1.2; w.actK = 'wave'; w.face = P.pos;
      }
    },
    update(dt, P, cam, traffic) {
      now.P = P; now.traffic = traffic; now.vx = P.vel?.x || 0; now.vz = P.vel?.z || 0; now.sp = flat(now.vx, now.vz); now.riding = P.mode !== 'walk' && now.sp > 1.6; now.cx = cam.position.x; now.cz = cam.position.z;
      now.turn = (now.turn + 1) % Math.max(1, W.length); const w = W[now.turn]; if (w?.away && !w.gone) recycle(w, P, cam);
      for (const q of W) { q.wait += dt; if (q.wait >= q.beat) think(q); }
    },
  };
  return api;
}
