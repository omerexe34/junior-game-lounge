// Kiti gerçek kasabada dener (dev/town-scene.js üzerinden). Görünüm: 0 sokak, 1 meydan, 2 dükkân, 3 çatılar
import { townScene } from './town-scene.js';
const V = [[[2, 0, 122], [-20, 12, 124]], [[8, 0, 97], [27, 22, 84]], [[-6, 0, 131], [4, 12, 122]], [[-30, 34, 96], [10, 14, 120]]];
export default async ctx => {
  const v = V[ctx.view], r = await townScene({ ...ctx, shadowBox: 45, focus: v[1] }), c = ctx.camera, g = r.ground, p = v[0]; if (!p[1]) p[1] = g.height(p[0], p[2], 60) + 1.9; c.position.set(...p); c.fov = 65; c.updateProjectionMatrix(); c.lookAt(...v[1]); c.updateMatrixWorld(); r.kit.update(0.5, { camera: c, time: 0 });
};
