import { scene3, KIT } from './bike.js';
const L = (id, o) => ({ bike: id, ...KIT[id], ...o }), V = [
  { items: [{ l: L('poyraz'), s: { steer: -0.3, crank: 0.4 } }], cam: [1.7, 0.95, 2.0], look: [0, 0.52, 0.1], fov: 31 },
  { items: [{ l: L('marti'), s: { crank: 0.4 } }], cam: [-1.0, 0.55, 1.35], look: [0, 0.42, 0.4], fov: 36 },
  { items: [{ l: L('kartal'), s: { barspin: 1.6 }, y: 0.3 }], cam: [0.9, 1.6, 1.5], look: [0, 1.15, 0.35], fov: 40 },
  { items: [{ l: L('kartal'), s: { compF: 1, compR: 1 }, opt: { planted: true } }], cam: [-1.7, 0.7, -0.3], look: [0, 0.45, -0.15], fov: 40 },
];
export default ctx => { scene3(ctx, V[ctx.view]); };
