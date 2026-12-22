import { townScene } from './town-scene.js';
import { LINES } from '../src/world/town-plan.js';
/** Sürücü gözü: bir hat boyunca eşit aralıklı kareler. Tek görüntüde 6 kare (3x2). Hat numarası = view. */
export default async ctx => {
  const { scene, camera, renderer, size, view } = ctx, L = LINES[view % 4], part = Math.floor(view / 4), P = L.pts, S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = s => { let i = 1; while (i < P.length - 1 && S[i] < s) i++; const t = Math.min(1, (s - S[i - 1]) / (S[i] - S[i - 1] || 1)); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; };
  const total = S[S.length - 1], shots = []; for (let i = 0; i < 6; i++) shots.push(total * (part * 6 + i + 0.35) / 12);
  const r = await townScene({ ...ctx, shadowBox: 60, focus: [...(([x, z]) => [x, 25, z])(at(shots[3]))] }), W = size[0] / 3, H = size[1] / 2; camera.aspect = W / H; camera.fov = 72; camera.updateProjectionMatrix(); let yy = 70;
  const views = shots.map(s => { const [x, z] = at(s), [ax, az] = at(Math.min(total, s + 7)), y = r.ground.height(x, z, r.ground.terrainY(x, z) + 6.8); return { x, z, y, ax, az, ay: r.ground.height(ax, az, y + 0.5) }; }); void yy;
  return { render() { renderer.setScissorTest(true); views.forEach((v, i) => { const X = (i % 3) * W, Y = (1 - Math.floor(i / 3)) * H; renderer.setViewport(X, Y, W, H); renderer.setScissor(X, Y, W, H); camera.position.set(v.x, v.y + 2.1, v.z); camera.lookAt(v.ax, Math.max(v.ay + 1.2, v.y - 2.2), v.az); camera.updateMatrixWorld(); r.kit.update(0.016, { camera, time: 0 }); renderer.render(scene, camera); }); } };
};
