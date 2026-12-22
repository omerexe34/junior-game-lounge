/**
 * Görüş hacmi: kameranın dört yan yüzü. Seyrek yenilenen listeler için pay bırakılır: pad (m) kürenin yarıçapına eklenir,
 * slack (radyan) açıklığı büyütür. Yakın ve uzak yüz yoktur; uzaklığı çağıran bilir.
 */
export function createFrustum(slack = 0) {
  const c = new Float64Array(3), f = new Float64Array(3), r = new Float64Array(3), u = new Float64Array(3); let tx = 1, ty = 1, sx = 1, sy = 1;
  return {
    /** cam.matrixWorld güncel olmalı. */
    update(cam) {
      const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, a = Math.atan(1 / p[0]) + slack, b = Math.atan(1 / p[5]) + slack;
      for (let i = 0; i < 3; i++) { c[i] = e[12 + i]; f[i] = -e[8 + i]; r[i] = e[i]; u[i] = e[4 + i]; }
      tx = Math.tan(Math.min(1.5, a)); ty = Math.tan(Math.min(1.5, b)); sx = Math.sqrt(1 + tx * tx); sy = Math.sqrt(1 + ty * ty);
    },
    /** (x, y, z) merkezli, pad yarıçaplı küre görünebilir mi? */
    sees(x, y, z, pad) {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2], g = dx * f[0] + dy * f[1] + dz * f[2]; if (g < -pad) return false;
      return Math.abs(dx * r[0] + dy * r[1] + dz * r[2]) <= g * tx + pad * sx && Math.abs(dx * u[0] + dy * u[1] + dz * u[2]) <= g * ty + pad * sy;
    },
  };
}
