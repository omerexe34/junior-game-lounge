import { BOUNDS } from './layout.js';
/**
 * Temas gölgesi: duvar, ev, ağaç, direk ve set diplerinin zeminde bıraktığı yumuşak karartı. Güneş haritası yalnız güneşi keser; gökyüzünün göremediği diplerin
 * loşluğu burada bir kez hesaplanır. Saf hesaptır, three'ye bağımlı değildir: işçide çalışır (crew.js 'temas'). Sonuç telefonda zemin haritasının rengine çarpılır
 * (lite-terrain.js), arazide piksel başına ek iş yoktur; orta ayarda meydan, yol ve basamaklar aynı karartıyı küçük bir dokudan okur (lite-uber.js).
 */
const F = 11, REACH = 3, TOP = 0.66; // katı başına sayı; en geniş karartı (m); en koyu yer
/** Üstü çimli taş duvarın (zeytinlik terasları) çarpışma etiketi: kenarındaki çayır duvarın üstünde de sürer. */
export const LAWN = 'cim';
/** Karartının renk başına payı: dipte ışığın kırmızısı biraz daha az söner, taştan taşa seken ışık ılıktır. */
export const CONTACT_TINT = [0.92, 0.98, 1.02];

/** Ground.solids → düz dizi: [güç, x, z, yarı en, yarı boy, cos, sin, alt, üst (-z ucu), üst (+z ucu), tür]. Tür 1: üstünde yürünen döşeme (yol, meydan, merdiven), 2: üstü çimli duvar; ikisi de zemini yükseltir, kendi üstünü karartmaz. floor: döşemenin etiketi. */
export function packSolids(solids, floor) {
  const out = new Float32Array(solids.length * F); let o = 0;
  for (const s of solids) {
    if (s.kind === 3) { out.set([s.r > 0.12 ? 0.5 : 0.25, s.x, s.z, s.r * 0.89, s.r * 0.89, 1, 0, s.y0, s.y1, s.y1, s.tag === floor ? 1 : 0], o); o += F; continue; } // 0.89: aynı alanlı kare
    const thin = Math.min(s.hw, s.hd); if (thin < 0.03) continue; // tel ve levha iz bırakmaz
    const line = s.kind === 1 && s.ys.length === 2, a = line ? s.ys[0] : s.kind === 2 ? s.yLow + s.rise : s.y1, b = line ? s.ys[1] : s.y1;
    out.set([s.tag === floor ? 0.52 : 0.52 * Math.min(1, 0.35 + thin * 5), s.x, s.z, s.hw, s.hd, s.c, s.s, s.y0, a, b, s.tag === floor ? 1 : s.tag === LAWN ? 2 : 0], o); o += F;
  }
  return out.subarray(0, o);
}

/** hm: 2 m'lik yükseklik haritası, solids: packSolids, W x H: 1 m'lik zemin haritasının boyu. Dönen: { W, H, dark: nokta başına karartı (255: hiç ışık yok), bare: 1 üstüne yapı oturmuş, ot bitmez; 2 üstü çimli duvar }. */
export function bakeContact({ hm, solids, W, H }) {
  const { nx, nz, data } = hm, { x0, z0, x1, z1 } = BOUNDS, kx = (x1 - x0) / W, kz = (z1 - z0) / H, Y = new Float32Array(W * H), A = new Float32Array(W * H), dark = new Uint8Array(W * H), bare = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) * (nx - 1) / W, v = (y + 0.5) * (nz - 1) / H, i = Math.min(nx - 2, u | 0), j = Math.min(nz - 2, v | 0), a = u - i, b = v - j, o = j * nx + i;
    Y[y * W + x] = (data[o] * (1 - a) + data[o + 1] * a) * (1 - b) + (data[o + nx] * (1 - a) + data[o + nx + 1] * a) * b;
  }
  /** Katının r kadar genişletilmiş dikdörtgenindeki noktalar: f(sıra, dışına uzaklık, üst yüzün yüksekliği). */
  const each = (o, r, f) => {
    const X = solids[o + 1], Z = solids[o + 2], hw = solids[o + 3], hd = solids[o + 4], c = solids[o + 5], s = solids[o + 6], ya = solids[o + 8], yb = solids[o + 9], ex = Math.abs(c) * hw + Math.abs(s) * hd + r, ez = Math.abs(s) * hw + Math.abs(c) * hd + r;
    const i0 = Math.max(0, Math.floor((X - ex - x0) / kx)), i1 = Math.min(W - 1, Math.ceil((X + ex - x0) / kx)), j0 = Math.max(0, Math.floor((Z - ez - z0) / kz)), j1 = Math.min(H - 1, Math.ceil((Z + ez - z0) / kz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * kx - X, pz = z0 + (j + 0.5) * kz - Z, lz = px * s + pz * c, dx = Math.max(0, Math.abs(px * c - pz * s) - hw), dz = Math.max(0, Math.abs(lz) - hd), d = Math.sqrt(dx * dx + dz * dz); if (d >= r && r) continue; if (d > 0 && !r) continue;
      f(j * W + i, d, ya + (yb - ya) * Math.max(0, Math.min(1, (lz + hd) / (2 * hd))));
    }
  };
  for (const lawn of [2, 0]) for (let o = 0; o < solids.length; o += F) { // ot: ağaç ve direk dibinde biter; duvarın, döşemenin ve kutunun oturduğu yerde bitmez
    const y0 = solids[o + 7]; if ((solids[o + 10] === 2) !== (lawn === 2) || (solids[o + 3] < 0.6 && solids[o + 4] < 0.6)) continue; each(o, lawn ? 0 : 0.45, (at, d, top) => { if (top > Y[at] - 0.1 && y0 < Y[at] + 0.6) bare[at] = lawn || 1; });
  }
  for (let o = 0; o < solids.length; o += F) if (solids[o + 10]) each(o, 0, (at, d, top) => { if (top > Y[at]) Y[at] = top; });
  for (let o = 0; o < solids.length; o += F) {
    const k = solids[o], y0 = solids[o + 7], r = Math.min(REACH, Math.max(0.7, (Math.max(solids[o + 8], solids[o + 9]) - y0) * 0.6));
    each(o, r, (at, d, top) => {
      const h = top - Y[at]; if (h < 0.15 || y0 > Y[at] + 1.6) return; const q = 1 - d / Math.min(r, 0.5 + h * 0.6); if (q <= 0) return;
      const a = q * q * Math.min(1, 0.15 + h / 1.5) * k, b = A[at], hi = Math.max(a, b); A[at] = 1 - (1 - hi) * (1 - Math.min(a, b) * 0.5); // üst üste binen parçalar tek duvardır, köşede iki duvar daha koyudur
    });
  }
  // Set ve çukur dipleri: dört eksende, karşılıklı iki yönde üç metreye dek ufuk ne kadar yükseliyor. Düz yamaçta bir yanın yükselişi öteki yanın inişini götürür, yamaç kararmaz
  const D = [1, W, W + 1, W - 1];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const at = j * W + i, y = Y[at]; let a = A[at];
    if (i > 2 && j > 2 && i < W - 3 && j < H - 3 && y > -1) {
      let s = 0; for (let n = 0; n < 4; n++) { const step = n < 2 ? 1 : 1.414, e = D[n]; let p = -9, q = -9; for (let k = 1; k < 4; k++) { const t = (Y[at + e * k] - y) / (k * step), u = (Y[at - e * k] - y) / (k * step); if (t > p) p = t; if (u > q) q = u; } const m = p + q; if (m > 0.02) s += m / Math.sqrt(1 + m * m); }
      if (s > 0.25) a = 1 - (1 - a) * (1 - Math.min(0.55, (s / 8 - 0.03) * 1.2));
    }
    dark[at] = Math.min(TOP, a) * 255 + 0.5;
  }
  return { W, H, dark, bare };
}
/** Kopyalanmadan aktarılacak tamponlar. */
export const contactBuffers = r => [r.dark.buffer, r.bare.buffer];

/** Karartıyı zemin haritasının (RGBA8, renkler karekök uzayında) rengine çarpar. */
export function stainGround(base, dark) {
  const T = CONTACT_TINT.map(k => Float32Array.from({ length: 256 }, (_, a) => Math.sqrt(Math.max(0, 1 - a / 255 * k))));
  for (let i = 0, o = 0; i < dark.length; i++, o += 4) { const a = dark[i]; if (a < 2) continue; base[o] *= T[0][a]; base[o + 1] *= T[1][a]; base[o + 2] *= T[2][a]; }
}
