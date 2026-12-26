import { sat, smooth } from '../core/math.js';
/** Konuma ve saate göre ortam: deniz, kasaba uğultusu, ağaçlar, ağustos böceği, cırcır + seyrek tekil sesler. */
const TABLES = [[-20, 11], [14, 23], [8, 168], [20, 90], [-20, 166]]; // kahve, meydan, rıhtım: kaşık ve tavla sesi duyulan yerler
const box = (v, a, b, s) => smooth(a - s, a + s, v) * (1 - smooth(b - s, b + s, v));

export function createAmbience(M) {
  const L = (n, o) => M.loop(n, 'amb', o), sea = L('sea', { type: 'lowpass', f: 3000 }), town = L('town', { type: 'lowpass', f: 1400 }), trees = L('trees'), cicada = L('cicada'), cicada2 = L('cicada', { type: 'bandpass', f: 5200, q: 1.2 }), cricket = L('cricket'), rain0 = L('yagmur', { type: 'lowpass', f: 5200 });
  const T = { marti: 2, kopek: 9, horoz: 14, serce: 1.5, kasik: 2, tavla: 5, damla: 0.4 }, R = Math.random; let t = 0, wait = 1, was = false;
  const every = (k, dt, on, a, b, fn) => { if (!on) return; if ((T[k] -= dt) < 0) { T[k] = a + R() * (b - a); fn(); } };
  const one = (n, g, wet, r = 0.08) => M.hit('amb', n, g * (0.6 + R() * 0.4), 1 - r + R() * 2 * r, 0, R() * 1.6 - 0.8, wet);
  return {
    /** Doğrulama için son karışım. */ mix: { coast: 0, town: 0, wild: 0, day: 1 },
    /** rain: yağış 0..1, open: kameranın üstü açık mı (kapalıysa yağmur boğuk, saçaktan damla sesi gelir). */
    update(dt, x, y, z, hour, on, rain = 0, open = 1) {
      wait += dt; if (wait < 0.1 && on === was) return; dt = wait; wait = 0; was = on; // çevre sesi ağır değişir: saniyede 10 kez yeter
      t += dt; const m = this.mix, day = smooth(5.6, 7.4, hour) * (1 - smooth(19, 20.6, hour)), eve = Math.max(1 - day, smooth(18.2, 19.8, hour)), coast = m.coast = smooth(70, 178, z) * (1 - smooth(30, 60, y)), inTown = m.town = box(x, -128, 128, 22) * box(z, -118, 178, 16), wild = m.wild = Math.max(smooth(-125, -190, z), smooth(-140, -178, x), 0.6 * smooth(140, 175, x)); m.day = day;
      const k = on ? 1 : 0, slow = 0.4, puff = 0.75 + 0.25 * Math.sin(t * 0.23) * Math.sin(t * 0.071 + 1);
      sea.set(k * (0.05 + 0.75 * coast * coast) * (z > 40 ? 1 : 0.5), 1, 700 + 3300 * coast, slow); town.set(k * inTown * (0.05 + 0.2 * day) * (1 - 0.4 * coast), 1, 700 + 900 * inTown, slow);
      trees.set(k * (0.12 + 0.4 * wild + 0.25 * rain) * puff, 1, 0, slow); rain0.set(k * rain * (0.3 + 0.36 * open), 1, 800 + 6000 * open, slow); const bug = (1 - Math.min(1, rain * 3)) * day * (0.1 * inTown * (1 - coast) + 0.42 * wild) * smooth(8, 11, hour) * (1 - smooth(18.6, 19.8, hour));
      cicada.set(k * bug * (0.65 + 0.35 * Math.sin(t * 0.11)), 1, 0, slow); cicada2.set(k * bug * 0.6 * (0.5 + 0.5 * Math.sin(t * 0.083 + 2)), 0.93, 0, slow); cricket.set(k * (1 - Math.min(1, rain * 3)) * eve * (0.14 + 0.36 * wild) * (1 - 0.6 * coast), 1, 0, slow);
      if (!on) return;
      every('damla', dt, rain > 0.05 && open < 0.5, 0.12, 0.6, () => one('damla', 0.12, 0.7, 0.25)); every('marti', dt, rain < 0.1 && coast > 0.12 && day > 0.2, 3, 11, () => one('marti', 0.05 + 0.13 * coast, 0.6)); every('kopek', dt, inTown + wild * 0.4 > 0.3, 14, 45, () => one('kopek', 0.055, 0.9)); every('horoz', dt, day > 0.1 && z < 90 && inTown + wild * 0.3 > 0.25, hour < 10 ? 12 : 40, hour < 10 ? 30 : 110, () => one('horoz', 0.045, 0.9, 0.05));
      every('serce', dt, rain < 0.1 && day > 0.3 && inTown + wild * 0.7 > 0.3, 0.9, 5, () => one('serce', 0.035 + 0.02 * wild, 0.35, 0.14)); let near = 0; for (const [a, b] of TABLES) near = Math.max(near, sat(1 - Math.hypot(x - a, z - b) / 24));
      every('kasik', dt, near > 0.05 && day > 0.05, 2.5, 8, () => one('kasik', 0.09 * near, 0.4)); every('tavla', dt, near > 0.05, 4, 13, () => one('tavla', 0.12 * near, 0.4));
    },
  };
}
