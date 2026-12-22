/** Dalga biçimi + tayf (log frekans) çizimi; ses tezgâhının ortak yardımcıları. */
export function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } }
  for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + l / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
}
export function sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.style.cssText = 'position:fixed;inset:0;z-index:9;background:#111'; document.body.append(c); const g = c.getContext('2d'); g.fillStyle = '#0d1116'; g.fillRect(0, 0, w, h); return g; }
export function draw(g, d, sr, x, y, w, h, label) {
  const H1 = Math.round(h * 0.28), H2 = h - H1 - 2, N = 1024, img = g.createImageData(w, H2), re = new Float32Array(N), im = new Float32Array(N), hop = (d.length - 1) / w;
  g.fillStyle = '#18212a'; g.fillRect(x, y, w, h); g.fillStyle = '#ffc629';
  for (let i = 0; i < w; i++) { let a = 1, b = -1; for (let j = Math.floor(i * hop); j < Math.min(d.length, (i + 1) * hop + 1); j++) { if (d[j] < a) a = d[j]; if (d[j] > b) b = d[j]; } g.fillRect(x + i, y + H1 / 2 - b * H1 / 2, 1, Math.max(1, (b - a) * H1 / 2)); }
  for (let i = 0; i < w; i++) {
    const c = Math.floor(i * hop) - N / 2; for (let j = 0; j < N; j++) { re[j] = (d[c + j] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * j / N)); im[j] = 0; } fft(re, im);
    for (let k = 0; k < H2; k++) { const f = 40 * Math.pow(400, 1 - k / H2), b = Math.max(1, Math.min(N / 2 - 1, Math.round(f * N / sr))), db = 20 * Math.log10(Math.hypot(re[b], im[b]) / N * 4 + 1e-7), t = Math.max(0, Math.min(1, (db + 78) / 72)), q = (k * w + i) * 4; img.data[q] = 255 * Math.min(1, t * 1.7); img.data[q + 1] = 255 * Math.max(0, t * 1.6 - 0.45); img.data[q + 2] = 255 * (t < 0.4 ? t * 1.6 : Math.max(0, 1 - t * 1.1) + Math.max(0, t - 0.85) * 4); img.data[q + 3] = 255; }
  }
  g.putImageData(img, x, y + H1 + 2); g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(label, x + 3, y + 11);
}
