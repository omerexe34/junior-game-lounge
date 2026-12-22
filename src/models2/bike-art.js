/**
 * Kadro desenleri. Her işlev bir yanı boyar (s: livery.js Side). Noktalar [y, z] metre, araç çerçevesinde; b(y, z) orta göbeğe göredir.
 * s.poly/line: keskin ikinci renk, s.fade: yumuşak geçiş, s.text: yazı.
 */
const from = o => (y, z) => [o.bb[0] + y, o.bb[1] + z];
export const DESIGN = {
  firtina(s, o) {
    const b = from(o); // alt boru ekseni: kafadan orta göbeğe
    const p = b(0.408, 0.362), q = b(0.115, 0.112), at = (t, d) => { const y = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [y + (q[1] - p[1]) / l * -d, z + (q[0] - p[0]) / l * d]; };
    s.text('firtina', p, q, 0.031, { at: 0.44 });
    for (const [a, w] of [[0.80, 0.055], [0.875, 0.032], [0.925, 0.018]]) s.poly([at(a, -0.06), at(a + w, -0.06), at(a + w + 0.09, 0.06), at(a + 0.09, 0.06)]);
    s.text('junior', b(0.56, 0.33), b(0.46, 0.10), 0.011, { at: 0.5 });
  },
};
