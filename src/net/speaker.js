/**
 * Bir arkadaşın sesini çalan tampon (ses ipinde koşar, ses-ip.js). İleti düzensiz gelir, ses düzgün akar: ilk iletiden sonra bir pay (120 ms) beklenir. Boşalırsa pay büyür, hat iyi gittikçe 50 ms'ye dek küçülür.
 * Pay fazlaysa ya da azsa sesin bir titreşimi (perdesi değişmeden) atılır ya da yinelenir: iki telefonun saat farkı ve tünelden sonra yığılan ses böyle erir. Eksik kalan yer son titreşimin sönmesiyle kapanır, tık sesi çıkmaz.
 */
const SR = 48000, N = 1 << 17, MASK = N - 1, ms = t => Math.round(t * SR / 1000);
const FIRST = ms(120), LEAST = ms(50), MOST = ms(450), PIECE = 240, FADE = 240, NEED = 2400, WATCH = ms(600), PILE = ms(250); // PILE: bu kadar yığılan hızla eritilir

export class Speaker {
  constructor() { this.b = new Float32Array(N); this.seg = new Float32Array(4096); this.w = this.r = 0; this.i = this.n = 0; this.mode = 'idle'; this.pay = FIRST; this.left = 0; this.low = N; this.seen = 0; this.debt = 0; this.since = 0; this.over = false; this.fade = 0; this.power = 0.01; this.gain = 1; this.holes = 0; this.cuts = 0; }
  get on() { return this.mode !== 'idle'; }
  /** x: çözülmüş örnekler (null: n örneklik kayıp yer). */
  push(x, n = x.length) {
    if (this.w - this.r + n > N - 8000) this.r = this.w + n - N + 8000; for (let i = 0; i < n; i++) this.b[this.w + i & MASK] = x ? x[i] : 0; this.w += n; this.over = false;
    if (this.mode === 'idle' || this.mode === 'hole') { this.left = this.mode === 'idle' ? this.pay : this.pay / 2; this.mode = 'wait'; this.low = N; this.seen = this.debt = 0; }
  }
  /** Söz bitti: kalan çalınır, boşalınca pay büyümez. */
  end() { this.over = true; }
  /** at yerindeki sesin titreşim boyu (örnek); 12 kHz'e seyreltilip kendine en çok benzediği kayma bulunur. */
  period(at) {
    const { b } = this; let best = -2, lag = 60; for (let l = 30; l <= 150; l += l < 60 ? 1 : 2) { let ab = 0, aa = 1e-6, bb = 1e-6; for (let i = 0; i < 800; i += 8) { const p = b[at + i & MASK], q = b[at + i + l * 4 & MASK]; ab += p * q; aa += p * p; bb += q * q; } const c = ab / Math.sqrt(aa * bb); if (c > best) { best = c; lag = l; } } return lag * 4;
  }
  piece() {
    const { b, seg } = this, have = this.w - this.r; let n = 0;
    if (have < PIECE) { // bitti ya da yolda kaldı
      if (this.over) { for (; n < have; n++) seg[n] = b[this.r + n & MASK] * (1 - n / have); this.r += have; this.mode = 'idle'; return n; }
      const p = this.period(this.r - 1500), long = ms(70); for (; n < long; n++) seg[n] = b[this.r - p + n % p & MASK] * (1 - n / long); this.r = this.w; this.mode = 'hole'; this.holes++; this.pay = Math.min(MOST, this.pay + ms(70)); return n;
    }
    this.low = Math.min(this.low, have);
    if (this.seen > WATCH) { const m = this.low; if (!this.over) { const d = m - this.pay; this.debt = Math.abs(d) > ms(15) ? d : 0; if (m > this.pay * 0.6) this.pay = Math.max(LEAST, this.pay - ms(3)); } this.low = N; this.seen = 0; }
    if (have > NEED && this.debt && this.since > (this.debt > PILE ? 480 : 2400)) {
      const p = this.period(this.r), { r } = this; if (this.debt > p) { for (; n < p; n++) { const k = n / p; seg[n] = b[r + n & MASK] * (1 - k) + b[r + p + n & MASK] * k; } this.r += 2 * p; this.debt -= p; this.since = 0; this.cuts++; return n; }
      if (this.debt < -p) { for (; n < p; n++) seg[n] = b[r + n & MASK]; for (let i = 0; i < p; i++, n++) { const k = i / p; seg[n] = b[r + p + i & MASK] * (1 - k) + b[r + i & MASK] * k; } this.r += p; this.debt += p; this.since = 0; this.cuts++; return n; }
    }
    for (; n < PIECE; n++) seg[n] = b[this.r + n & MASK]; this.r += PIECE; return n;
  }
  /** Sıradaki örnekleri out'a yazar; sessizse false. Ses kimde olursa olsun aynı yükseklikte duyulur: güç ağırca izlenir, kazanç 0,5-4 arasında uyar. */
  read(out) {
    if (this.mode === 'idle' && this.i >= this.n) return false; for (let k = 0; k < out.length; k++) {
      if (this.i >= this.n) {
        this.i = 0; if (this.mode === 'wait') { this.left -= PIECE; if (this.left > 0) { this.seg.fill(0, 0, PIECE); this.n = PIECE; } else { this.mode = 'play'; this.fade = FADE; this.n = this.level(this.piece()); } } else if (this.mode === 'play') this.n = this.level(this.piece()); else { this.seg.fill(0, 0, PIECE); this.n = this.mode === 'idle' ? 0 : PIECE; if (this.mode === 'hole' && ++this.quiet > 400) this.mode = 'idle'; } this.seen += this.n; this.since += this.n;
        if (!this.n) { out.fill(0, k); return true; }
      }
      out[k] = this.seg[this.i++];
    } return true;
  }
  level(n) {
    const { seg } = this; let e = 0; for (let i = 0; i < n; i++) e += seg[i] * seg[i]; e /= n || 1; this.quiet = 0; if (e > 4e-5) this.power += (e - this.power) * (e > this.power ? 0.06 : 0.012); const g = Math.min(4, Math.max(0.5, 0.13 / Math.sqrt(this.power))), from = this.gain; this.gain += (g - from) * 0.05;
    for (let i = 0; i < n; i++) { let v = seg[i] * (from + (this.gain - from) * i / n); if (this.fade > 0) v *= 1 - this.fade-- / FADE; const a = Math.abs(v); seg[i] = a > 0.6 ? Math.sign(v) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)) : v; } return n;
  }
}
