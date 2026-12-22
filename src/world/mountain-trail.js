import { clamp, lerp, sat, smooth } from '../core/math.js';
import { baseHeight } from './layout.js';
import { PathIndex } from './mountain-path.js';
/**
 * Bir hattın düşey profili, kesiti ve atlayışları. Hiçbir şey çizmez; ölçüler hem ağ hem arazi hem de testler için tektir.
 *
 * Taban çizgisi B(s): yumuşatılmış doğal arazi, eğimi [gMin, gMax] (aşağı pozitif) aralığına sıkıştırılmış.
 * Atlayışlar mutlak balistikle çözülür (g=12): tasarım hızının 0.9'u tam iniş omzuna, tasarım hızı iniş eğimine düşer.
 */
export const G = 12, RAD = Math.PI / 180;
const STEP = 0.5;
export const flight = (x, v, tan) => x * tan - 0.5 * G * x * x * (1 + tan * tan) / (v * v);
/** flight(x) = line(x) çözümü: line(x) = c + m·x (kalkış dudağına göre). En büyük kök. */
export function flightHit(v, tan, c, m) { const a = 0.5 * G * (1 + tan * tan) / (v * v), b = m - tan, d = b * b - 4 * a * c; return d < 0 ? NaN : (-b + Math.sqrt(d)) / (2 * a); }
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

export class Trail {
  /**
   * spec: { id, w, gMin, gMax, y0, y1, berm (tan), pins:[{leg,t,y}], jumps:[...], decks:[...], cuts, step }
   * Konum: {leg, t}: düz parçanın başından metre (negatifse sonundan). s doğrudan da verilebilir.
   */
  constructor(path, spec) {
    Object.assign(this, { path, spec, id: spec.id, w: spec.w, length: path.length, berm: spec.berm ?? 0.85 });
    this.n = Math.ceil(this.length / STEP); this.h = this.length / this.n;
    this._base(); this._bank(); this.jumps = (spec.jumps || []).map(j => this._jump(j)).sort((a, b) => a.sL - b.sL);
    for (let i = 1; i < this.jumps.length; i++) if (this.jumps[i].sA < this.jumps[i - 1].sE - 0.01) (this.warn ||= []).push(`${this.id}: ${i - 1}. ve ${i}. atlayış çakışıyor (${this.jumps[i - 1].sE.toFixed(1)} > ${this.jumps[i].sA.toFixed(1)})`);
    this._parts(); this.index = new PathIndex(path, 16);
  }
  pos(p) { if (p.s !== undefined) return p.s; const l = this.path.legs[p.leg]; return p.t >= 0 ? l.s0 + p.t : l.s1 + p.t; }
  _base() {
    const { path, n, h, spec } = this, N = new Float64Array(n + 1), o = {}, nat = spec.natural || baseHeight;
    for (let i = 0; i <= n; i++) { path.at(i * h, o); N[i] = nat(o.x, o.z); }
    const blur = (A, m) => { const w = Math.round(m / h), R = new Float64Array(n + 1); for (let i = 0; i <= n; i++) { const m2 = Math.min(w, i, n - i); let s = 0, c = 0; for (let j = i - m2; j <= i + m2; j++) { const q = 1 - Math.abs(j - i) / (m2 + 1); s += A[j] * q; c += q; } R[i] = s / c; } return R; };
    const T = blur(N, spec.blur ?? 14), pins = [{ s: 0, y: spec.y0 ?? T[0] }, ...[...(spec.pins || []), ...(spec.cross || [])].map(p => ({ s: this.pos(p), y: p.y })), { s: this.length, y: spec.y1 ?? T[n] }].sort((a, b) => a.s - b.s);
    const B = new Float64Array(n + 1), { gMin, gMax } = spec;
    for (let k = 0; k < pins.length - 1; k++) {
      const a = pins[k], b = pins[k + 1], i0 = Math.round(a.s / h), i1 = Math.round(b.s / h), g = (a.y - b.y) / ((i1 - i0) * h);
      const lo = Math.min(gMin, g - 1e-6), hi = Math.max(gMax, g + 1e-6); if (g > gMax + 0.005 || g < gMin - 0.005) (this.warn ||= []).push(`${this.id}: ${a.s.toFixed(0)}-${b.s.toFixed(0)} m eğimi ${(g * 100).toFixed(1)}% sınır dışında`);
      // İleri ve geri eğim sıkıştırması ayrı ayrı sınırları sağlar; ortalamaları da sağlar ve iki uca da oturur
      const F = new Float64Array(i1 - i0 + 1), R = new Float64Array(i1 - i0 + 1); F[0] = a.y; R[i1 - i0] = b.y;
      for (let i = i0 + 1; i <= i1; i++) { const da = (i - i0) * h, db = (i1 - i) * h, p = F[i - i0 - 1], top = Math.min(a.y - lo * da, b.y + hi * db, p - lo * h), bot = Math.max(a.y - hi * da, b.y + lo * db, p - hi * h); F[i - i0] = clamp(T[i], Math.min(bot, top), Math.max(bot, top)); }
      for (let i = i1 - 1; i >= i0; i--) { const da = (i - i0) * h, db = (i1 - i) * h, p = R[i - i0 + 1], top = Math.min(a.y - lo * da, b.y + hi * db, p + hi * h), bot = Math.max(a.y - hi * da, b.y + lo * db, p + lo * h); R[i - i0] = clamp(T[i], Math.min(bot, top), Math.max(bot, top)); }
      for (let i = i0; i <= i1; i++) B[i] = (F[i - i0] + R[i - i0]) / 2;
      B[i1] = b.y;
    }
    this.B = blur(B, spec.round ?? 5); this.B[0] = B[0]; this.B[n] = B[n];
    // Atlayış basamağı: taban, dudaktan önce biraz yükselip uçuş boyunca A kadar iner; fark R metrede geri verilir
    for (const j of spec.jumps || []) {
      const A = j.step ?? spec.stepA ?? 0, sL = this.pos(j) + 0.8, lz = j.lz ?? 9, R = j.R ?? 26; if (!A) continue;
      for (let i = 0; i <= n; i++) { const d = i * h - sL; if (d < -R || d > lz + R) continue; this.B[i] += A * (d < 0 ? 0.5 * smooth(-R, 0, d) : d < lz ? 0.5 - smooth(-lz * 0.25, lz * 1.25, d) * 1.0 : -0.5 * (1 - smooth(lz, lz + R, d))); }
    }
  }
  base(s) { const f = clamp(s / this.h, 0, this.n - 1e-6), i = f | 0; return lerp(this.B[i], this.B[i + 1], f - i); }
  slope(s, e = 1) { const a = Math.max(0, s - e), b = Math.min(this.length, s + e); return (this.base(b) - this.base(a)) / (b - a); }
  _bank() {
    const { n, h, path } = this, K = new Float64Array(n + 1), o = {}; this.K = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) K[i] = path.at(i * h, o).k; const w = Math.round(3.5 / h);
    for (let i = 0; i <= n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(n, i + w); j++) { s += K[j]; c++; } this.K[i] = s / c; }
  }
  curv(s) { const f = clamp(s / this.h, 0, this.n - 1e-6), i = f | 0; return lerp(this.K[i], this.K[i + 1], f - i); }
  /**
   * j: { v, deg, type:'table'|'gap'|'drop'|'road', La (eğri boyu), run (düz son), hk (omuz yüksekliği), land (derece), w, wl, floor, name... }
   * drop: 'H' dudağın altındaki zemin farkı.
   */
  _jump(j) {
    const sL = this.pos(j), tan = Math.tan((j.deg ?? 0) * RAD), run = j.run ?? 0, La = j.La ?? Math.max(4, j.v * 0.5), sA = sL - La - run, yA = this.base(sA), mA = this.slope(sA);
    const lipY = yA + La * (mA + tan) / 2 + run * tan, B = x => this.base(sL + x);
    const rise = lipY - this.base(sL), H = j.type === 'drop' ? j.H : 0;
    /*
     * İniş çözümü: omuz, tasarım hızının 0.88 (boşluklarda 0.8) katıyla uçanın yörüngesi üstündedir (yavaş kalan bile omuzu aşar).
     * (omuz uzaklığı, rampa açısı) çiftleri taranır; 0.9, 1 ve 1.12 katı hızlarda yüzeye dik çarpma hızı en küçük olan seçilir.
     */
    const safe = j.safe ?? (j.type === 'gap' ? 0.8 : 0.88); let land = (j.land ?? 28) * RAD, mL = Math.tan(land), xk = j.xk ?? 0, yk = j.yk, xe;
    const meet = (x, y) => { let e = x; while (e < x + 60 && y - mL * (e - x) > B(e)) e += 0.1; return e; };
    const hit = (x, y, e, v) => { let q = flightHit(v, tan, y - lipY + mL * x, -mL), m = -mL; if (!(q <= e)) { m = this.slope(sL + e + 1, 1); q = flightHit(v, tan, B(e) - lipY - m * e, m); } const vx = v / Math.hypot(1, tan), vy = vx * tan - G * q / vx; return (vx * m - vy) / Math.hypot(1, m); };
    if (!xk) {
      let best = null;
      for (let deg = j.land ?? 32; deg >= (j.land ?? 24); deg--) {
        mL = Math.tan(deg * RAD);
        for (let x = 2; x < 30; x += 0.15) { const y = lipY + flight(x, j.v * safe, tan); if (y < B(x) + 0.35) break; if (y > lipY - H * 0.92) continue; const e = meet(x, y), c = Math.max(hit(x, y, e, j.v * 0.9), hit(x, y, e, j.v), 0.92 * hit(x, y, e, j.v * 1.12)) - (j.reach ?? 0.12) * x; if (!best || c < best.c) best = { x, deg, c }; }
      }
      if (!best) { (this.warn ||= []).push(`${this.id}: ${sL.toFixed(0)} m atlayışına iniş sığmıyor`); best = { x: 3, deg: 26 }; }
      xk = best.x; land = best.deg * RAD; yk = lipY + flight(xk, j.v * safe, tan); mL = Math.tan(land);
    }
    xe = meet(xk, yk); const hk = yk - B(xk);
    const f = j.fillet ?? 3, x1 = flightHit(j.v, tan, yk - lipY + mL * xk, -mL), y0 = j.type === 'drop' ? lipY - H : lipY - 0.02;
    const floorY = j.floor ?? 0.9, sK = sL + xk, sE = sL + xe + f + 0.5;
    return { ...j, sL, sA, La, run, tan, mA, yA, lipY, rise, hk, xk, yk, sK, sE, xe, land, mL, f, y0, floorY, xLand: x1, D: x1 };
  }
  /** Atlayış içi yükseklik (zemin parçası). */
  _jy(j, s) {
    if (s < j.sL) { const d = s - j.sA; return d <= j.La ? j.yA + j.mA * d + (j.tan - j.mA) * d * d / (2 * j.La) : j.lipY - j.tan * (j.sL - s); }
    const x = s - j.sL, b = this.base(s);
    if (s < j.sK) {
      if (j.type === 'gap' || j.type === 'road') return Math.min(j.lipY, j.yk) - j.floorY;
      return lerp(j.y0, j.yk, x / j.xk);
    }
    return smax(j.yk - j.mL * (x - j.xk), b, j.f * (j.mL + this.slope(s, 0.5)));
  }
  jumpAt(s) { for (const j of this.jumps) if (s >= j.sA && s <= j.sE) return j; return null; }
  /** Merkez yüksekliği. */
  y(s) { const j = this.jumpAt(s); return j ? this._jy(j, s) : this.base(s) + this._extra(s); }
  _extra(s) { let y = 0; for (const r of this.spec.rollers || []) { const c = this.pos(r), L = r.len ?? 6, d = Math.abs(s - c); if (d < L) y += r.h * 0.5 * (1 + Math.cos(Math.PI * d / L)); } return y; }
  _flat(s) { let m = 1; for (const j of this.jumps) if (!j.hip) m = Math.min(m, sat(Math.max(j.sA - s, s - j.sE) / 4 + 0.0)); return m; }
  half(s) {
    const L = this.spec.wfn ? this.spec.wfn(s) : this.w; let w = L + (this.spec.noWide ? 0 : 1.1 * sat(Math.abs(this.curv(s)) * 11));
    for (const j of this.jumps) {
      const lip = j.w ?? L + 0.4, ld = j.wl ?? L + 1.4; if (s < j.sA - 5 || s > j.sE + 8) continue;
      const t = s <= j.sL ? lerp(w, lip, smooth(j.sA - 5, j.sL - 1, s)) : s < j.sK ? lerp(lip, ld, sat((s - j.sL) / (j.xk * 0.8))) : lerp(ld, w, smooth(j.sE - 2, j.sE + 8, s)); w = t;
    }
    for (const d of this.decks || []) { const m = sat(Math.min(s - d.s0 + 3, d.s1 + 3 - s) / 3); if (m > 0 && d.w) w = lerp(w, d.w, m); }
    return w / 2;
  }
  /** Kesit: merkez çizgisine göre yükseklik. */
  cross(s, u, hw = this.half(s), flat = false) {
    if (flat) return 0; const q = u / hw, crown = this.spec.crown; let y = crown ? -crown * q * q * hw : 0.07 * q * q + 0.1 * smooth(0.72, 1, Math.abs(q));
    const k = this.curv(s) * this._flat(s), b = this.berm * sat(Math.abs(k) * 11.5); if (b < 0.01) return y;
    const o = clamp(-Math.sign(k) * q, -1.3, 1.3), a = this.spec.bankIn ?? 0.12; return y * (1 - sat(b * 2)) + b * hw * (a * 1.1 * o + 0.95 * (o / 2 + o * o / 4));
  }
  /** Parçalar: {s0,s1,kind}. kind: trail floor plank rock roof none */
  _parts() {
    const cuts = [[0, this.length, 'trail']], split = (a, b, kind, force) => {
      const out = []; for (const [p, q, k] of cuts) { if (b <= p || a >= q || (!force && k !== 'trail')) { out.push([p, q, k]); continue; } if (a > p) out.push([p, a, k]); out.push([Math.max(a, p), Math.min(b, q), kind]); if (b < q) out.push([b, q, k]); } cuts.length = 0; cuts.push(...out.filter(c => c[1] - c[0] > 1e-3));
    };
    this.decks = (this.spec.decks || []).map(d => ({ clear: 0.35, rail: false, kind: 'plank', ...d, s0: d.jump === undefined ? this.pos(d) : d.from !== undefined ? this.jumps[d.jump].sL + d.from : this.jumps[d.jump].sA - (d.before ?? 0), s1: d.jump !== undefined ? this.jumps[d.jump].sL + (d.to ?? 0) : this.pos(d) + d.len }));
    for (const j of this.jumps) if (j.type === 'gap') split(j.sL, j.sK, 'floor'); else if (j.type === 'road') split(j.sL, j.sK, 'none'); else { split(j.sL, j.sK, 'table'); }
    for (const d of this.decks) split(d.s0, d.s1, d.kind);
    for (const r of this.spec.rough || []) { const a = this.pos(r); split(a, a + r.len, r.kind); }
    for (const c of this.spec.cross || []) split(c.s - c.r, c.s + c.r, 'none', true);
    this.parts = cuts.map(([s0, s1, kind]) => ({ s0, s1, kind, deck: this.decks.find(d => s0 >= d.s0 - 1e-3 && s1 <= d.s1 + 1e-3) || null, jump: this.jumpAt((s0 + s1) / 2) }));
  }
  partAt(s) { for (const p of this.parts) if (s <= p.s1) return p; return this.parts[this.parts.length - 1]; }
  /** Bir parçanın boyuna örnek noktaları. */
  rows(p) {
    const len = p.s1 - p.s0, st = p.kind === 'rock' ? 0.45 : p.kind === 'plank' || (p.jump && p.s1 <= p.jump.sL + 0.01) ? 0.6 : this.spec.step ?? 1.05, n = Math.max(1, Math.round(len / st)), R = [];
    for (let i = 0; i <= n; i++) R.push(clamp(p.s0 + len * i / n, p.s0 + 1e-4, p.s1 - 1e-4)); return R;
  }
  isFlat(kind) { return kind === 'plank' || kind === 'roof'; }
  /** Yüzey yüksekliği (arazi hesabı ve kapılar için). */
  surf(s, u) { const p = this.partAt(s), hw = this.half(s); return this.y(s) + this.cross(s, clamp(u, -hw, hw), hw, this.isFlat(p.kind)); }
  point(s, u = 0, dy = 0) { const o = this.path.at(s); return { x: +(o.x + o.tz * u).toFixed(3), y: +(this.surf(s, u) + dy).toFixed(3), z: +(o.z - o.tx * u).toFixed(3), yaw: +Math.atan2(o.tx, o.tz).toFixed(4) }; }
}
