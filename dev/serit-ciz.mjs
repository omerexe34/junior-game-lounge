/** Tarayıcısız film karesi: bisiklet ve sürücünün gerçek ağlarını derisiyle birlikte bellekte çizer (derinlik tamponu, düz ışık). dev/serit.mjs ve dev/kaza-serit.mjs kullanır. */
import { deflateSync } from 'node:zlib'; import { writeFileSync } from 'node:fs'; import { Matrix4, Vector3 } from 'three';
import { SCALE as BIKE_SCALE } from '../src/models/builder.js'; import { SCALE } from '../src/models/rider-build.js';
export class Kare {
  constructor(w, h, bg = [196, 208, 214]) { this.w = w; this.h = h; this.px = new Uint8Array(w * h * 3); this.z = new Float32Array(w * h); this.bg = bg; this.clear(0, 0, w, h); }
  clear() { for (let i = 0; i < this.px.length; i += 3) { this.px[i] = this.bg[0]; this.px[i + 1] = this.bg[1]; this.px[i + 2] = this.bg[2]; } this.z.fill(1e9); }
  /** Görünüm penceresi [x, y, en, boy] ve kamera. */
  look([x, y, w, h], from, at, fov = 30) { const m = new Matrix4().lookAt(from, at, new Vector3(0, 1, 0)).setPosition(from).invert(); this.v = { x, y, w, h, m: m.elements, f: h / 2 / Math.tan(fov * Math.PI / 360) }; }
  /** p: dünya köşeleri (xyz), tris: sıra, col(i): üçgenin rengi (0..1 doğrusal değil, sRGB). */
  mesh(p, tris, col, n0 = 0, n1 = tris.length) {
    const { x: vx, y: vy, w, h, m, f } = this.v, W = this.w, S = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { const X = p[i], Y = p[i + 1], Z = p[i + 2], a = m[0] * X + m[4] * Y + m[8] * Z + m[12], b = m[1] * X + m[5] * Y + m[9] * Z + m[13], c = -(m[2] * X + m[6] * Y + m[10] * Z + m[14]); S[i] = vx + w / 2 + a * f / c; S[i + 1] = vy + h / 2 - b * f / c; S[i + 2] = c; }
    for (let t = n0; t < n1; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3; if (S[a + 2] < 0.05 || S[b + 2] < 0.05 || S[c + 2] < 0.05) continue; const x0 = S[a], y0 = S[a + 1], x1 = S[b], y1 = S[b + 1], x2 = S[c], y2 = S[c + 1], A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(A) < 1e-6) continue;
      const xa = Math.max(vx, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(vx + w - 1, Math.floor(Math.max(x0, x1, x2) + 0.5)), ya = Math.max(vy, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(vy + h - 1, Math.floor(Math.max(y0, y1, y2) + 0.5)); if (xa > xb || ya > yb) continue;
      let ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (A > 0) { nx = -nx; ny = -ny; nz = -nz; } const q = 0.42 + 0.2 * ny + 0.48 * Math.max(0, nx * 0.42 + ny * 0.75 + nz * 0.5), C = col(t); if (!C) continue; const r = Math.min(255, C[0] * q * 255), g = Math.min(255, C[1] * q * 255), B = Math.min(255, C[2] * q * 255);
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / A, w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / A, w2 = 1 - w0 - w1; if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue; const z = 1 / (w0 / S[a + 2] + w1 / S[b + 2] + w2 / S[c + 2]), i = y * W + x; if (z < this.z[i]) { this.z[i] = z; this.px[i * 3] = r; this.px[i * 3 + 1] = g; this.px[i * 3 + 2] = B; } }
    }
  }
  save(file) { const { w, h } = this, raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(this.px.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; }, chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([l, b, e]); }, H = Buffer.alloc(13); H.writeUInt32BE(w, 0); H.writeUInt32BE(h, 4); H[8] = 8; H[9] = 2; writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', H), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])); }
}
const v = new Vector3();
/** Bisikletin o anki köşeleri (dünya). */
export function bikeMesh(bike, M) {
  const mesh = bike.group.children.find(c => c.name === 'bisiklet'), g = mesh.geometry, p = g.attributes.position.array, a = g.attributes.aMix.array, n = p.length / 4, out = new Float32Array(n * 3), U = mesh.material.uniforms, k = BIKE_SCALE / 32767; const B = bike.bones.map(b => new Matrix4().multiplyMatrices(M, b));
  for (let i = 0; i < n; i++) { const b = a[i * 4 + 2]; v.set(p[i * 4] * k, p[i * 4 + 1] * k, p[i * 4 + 2] * k).applyMatrix4(B[b < B.length ? b : 0]); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  const pal = U?.uPal?.value, idx = g.index.array; return [out, idx, t => { const q = a[idx[t] * 4 + 2]; if (q >= B.length) return null; const m = a[idx[t] * 4] * 12; return pal ? [Math.sqrt(pal[m]), Math.sqrt(pal[m + 1]), Math.sqrt(pal[m + 2])] : [0.4, 0.4, 0.4]; }, 0, g.userData.main];
}
/** Sürücünün derili ağları. */
export function* riderMesh(rider, M, cloth = [[0.86, 0.25, 0.16], [0.16, 0.2, 0.3]]) {
  const S = rider.rig.skeleton.boneMatrices; for (const mesh of rider.group.children) {
    const g = mesh.geometry; if (!g?.attributes.skinIndex) continue; const p = g.attributes.position.array, b = g.attributes.skinIndex.array, w = g.attributes.skinWeight.array, n = p.length / 4, out = new Float32Array(n * 3), k = SCALE / 32767, C = g.attributes.aColor?.array, uv = g.attributes.uv.array, idx = g.index.array;
    for (let i = 0; i < n; i++) { const x = p[i * 4] * k, y = p[i * 4 + 1] * k, z = p[i * 4 + 2] * k; let X = 0, Y = 0, Z = 0; for (let j = 0; j < 4; j++) { const q = w[i * 4 + j] / 255; if (!q) continue; const o = b[i * 4 + j] * 16; X += q * (S[o] * x + S[o + 4] * y + S[o + 8] * z + S[o + 12]); Y += q * (S[o + 1] * x + S[o + 5] * y + S[o + 9] * z + S[o + 13]); Z += q * (S[o + 2] * x + S[o + 6] * y + S[o + 10] * z + S[o + 14]); } v.set(X, Y, Z).applyMatrix4(M); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    const from = g.userData.eyes || 0; yield [out, idx, t => { const i = idx[t]; return C ? [C[i * 4] / 255, C[i * 4 + 1] / 255, C[i * 4 + 2] / 255] : uv[i * 2] < 32768 ? cloth[0] : cloth[1]; }, from, g.userData.main];
  }
}
/** Kare zemin parçası (damalı). */
export function floorMesh(height, x, z, r = 3, n = 24, tone = 0.62) { const p = new Float32Array((n + 1) ** 2 * 3), I = []; const gx = Math.floor(x * 2) / 2, gz = Math.floor(z * 2) / 2; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const o = (j * (n + 1) + i) * 3, X = gx + (i / n - 0.5) * 2 * r, Z = gz + (j / n - 0.5) * 2 * r; p[o] = X; p[o + 1] = height(X, Z); p[o + 2] = Z; if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } return [p, I, t => { const k = (Math.floor(t / 6) % n) + Math.floor(t / 6 / n) & 1 ? tone : tone * 0.88; return [k * 1.05, k, k * 0.9]; }]; }
