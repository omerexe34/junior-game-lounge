/** Kemik hesabı: kök dönüşümü ve iskeletin çözümü. three bağımsızdır; işçiler de (kit-gather.js) kullanır. */
/** Kök dönüşümünün girdisi: x, y, z, yaw, öne yatış, yana yatış, ölçek x, y, z. */
export const ROOT = new Float64Array([0, 0, 0, 0, 0, 0, 1, 1, 1]);
/** out[o..] = ROOT'taki dönüşüm (önce yaw, sonra öne, sonra yana). */
export function root(out, o) {
  const a = Math.cos(ROOT[4]), b = Math.sin(ROOT[4]), c = Math.cos(ROOT[3]), d = Math.sin(ROOT[3]), e = Math.cos(ROOT[5]), f = Math.sin(ROOT[5]), sx = ROOT[6], sy = ROOT[7], sz = ROOT[8];
  out[o] = (c * e + d * b * f) * sx; out[o + 1] = a * f * sx; out[o + 2] = (c * b * f - d * e) * sx; out[o + 3] = 0;
  out[o + 4] = (d * b * e - c * f) * sy; out[o + 5] = a * e * sy; out[o + 6] = (d * f + c * b * e) * sy; out[o + 7] = 0;
  out[o + 8] = d * a * sz; out[o + 9] = -b * sz; out[o + 10] = c * a * sz; out[o + 11] = 0;
  out[o + 12] = ROOT[0]; out[o + 13] = ROOT[1]; out[o + 14] = ROOT[2]; out[o + 15] = 1;
}
export function setRoot(out, o, x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) { ROOT[0] = x; ROOT[1] = y; ROOT[2] = z; ROOT[3] = yaw; ROOT[4] = pitch; ROOT[5] = roll; ROOT[6] = sx; ROOT[7] = sy; ROOT[8] = sz; root(out, o); }

/** Kemik ağacı. list[k] = [ebeveyn, eksen x, y, z]; 0. kemik köktür, ebeveyn her zaman önce gelir. */
export function skeleton(list) { return { n: list.length, up: Uint8Array.from(list, b => b[0]), pivot: Float32Array.from(list.flatMap(b => b.slice(1))) }; }
/** Kökten uca bütün kemikler. ang: kemik başına rx (öne/arkaya), ry (burulma), rz (yana); her kemik kendi ekseni çevresinde döner. */
export function solve(out, base, S, ang) {
  const { n, up, pivot } = S, first = base * 16;
  for (let k = 1; k < n; k++) {
    const j = k * 3, p = first + up[k] * 16, o = first + k * 16, px = pivot[j], py = pivot[j + 1], pz = pivot[j + 2];
    const a = Math.cos(ang[j]), b = Math.sin(ang[j]), c = Math.cos(ang[j + 1]), d = Math.sin(ang[j + 1]), e = Math.cos(ang[j + 2]), f = Math.sin(ang[j + 2]);
    const m00 = c * e + d * b * f, m01 = d * b * e - c * f, m02 = d * a, m10 = a * f, m11 = a * e, m12 = -b, m20 = c * b * f - d * e, m21 = d * f + c * b * e, m22 = c * a; // R = Ry * Rx * Rz
    const tx = px - (m00 * px + m01 * py + m02 * pz), ty = py - (m10 * px + m11 * py + m12 * pz), tz = pz - (m20 * px + m21 * py + m22 * pz);
    for (let r = 0; r < 3; r++) {
      const A = out[p + r], B = out[p + 4 + r], C = out[p + 8 + r];
      out[o + r] = A * m00 + B * m10 + C * m20; out[o + 4 + r] = A * m01 + B * m11 + C * m21; out[o + 8 + r] = A * m02 + B * m12 + C * m22; out[o + 12 + r] = A * tx + B * ty + C * tz + out[p + 12 + r];
    }
    out[o + 3] = out[o + 7] = out[o + 11] = 0; out[o + 15] = 1;
  }
}
