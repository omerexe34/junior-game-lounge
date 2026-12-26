import { Speaker } from './speaker.js';

/* Sesin kendi ipi (AudioWorklet): kare takılsa da konuşma akar. İki düğüm: 'jf-mic' mikrofonu 60 ms'lik parçalara böler, 'jf-voices' arkadaşların seslerini çalar. */
registerProcessor('jf-mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2880); this.n = 0; }
  process([[x]]) { if (x) for (let i = 0; i < x.length; i++) { this.b[this.n++] = x[i]; if (this.n === this.b.length) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(2880); this.n = 0; } } return true; }
});
/** Gelen: { s: yeri, x | gap, end } ses · { s, pan } yönü · { vol } · { drop: yeri }. Giden: { s, on } konuşmaya başladı, sustu. */
registerProcessor('jf-voices', class extends AudioWorkletProcessor {
  constructor() {
    super(); this.all = new Map(); this.vol = this.now = 1; this.x = new Float32Array(128); this.port.onmessage = ({ data: m }) => {
      if (m.stats) return this.port.postMessage({ stats: [...this.all].map(([s, q]) => ({ s, holes: q.p.holes, cuts: q.p.cuts, pay: q.p.pay / 48, have: (q.p.w - q.p.r) / 48, gain: q.p.gain })) }); if (m.vol !== undefined) this.vol = m.vol; if (m.drop !== undefined) { if (this.all.get(m.drop)?.on) this.port.postMessage({ s: m.drop, on: false }); this.all.delete(m.drop); } if (m.s === undefined) return;
      let q = this.all.get(m.s); if (!q) this.all.set(m.s, q = { p: new Speaker(), pan: 0, to: 0, on: false }); if (m.pan !== undefined) q.to = m.pan; if (m.gap) q.p.push(null, m.gap); if (m.x) q.p.push(m.x); if (m.end) q.p.end();
    };
  }
  process(_, [[l, r]]) {
    for (const [s, q] of this.all) {
      const on = q.p.read(this.x); if (on !== q.on) this.port.postMessage({ s, on: q.on = on }); if (!on) continue; const from = q.pan; q.pan += (q.to - from) * 0.02; for (let i = 0; i < l.length; i++) { const v = this.x[i] * (this.now += (this.vol - this.now) * 0.0005), p = from; l[i] += v * (p > 0 ? 1 - p * 0.55 : 1); if (r) r[i] += v * (p < 0 ? 1 + p * 0.55 : 1); }
    } return true;
  }
});
