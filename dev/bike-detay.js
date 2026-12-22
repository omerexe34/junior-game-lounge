import { scene3, KIT } from './bike.js';
// Yakın planlar: 3/4 ön, aktarma, ön göbek, kokpit, süspansiyon, whip/barspin
const L = id => ({ bike: id, ...KIT[id] }), V = [
  [{ items: [{ l: L('kartal'), s: { crank: 0.3, steer: 0.25 } }], cam: [1.9, 1.15, 2.3], look: [0, 0.55, 0.05], fov: 27 }],
  [{ items: [{ l: L('firtina'), s: { crank: 0.3 } }], cam: [-1.0, 0.5, -0.75], look: [0, 0.36, -0.42], fov: 38 }],
  [{ items: [{ l: L('kartal'), s: {} }], cam: [0.85, 0.5, 0.35], look: [0.03, 0.36, 0.6], fov: 34 }],
  [{ items: [{ l: L('poyraz'), s: {} }], cam: [-0.75, 1.55, -0.55], look: [0, 1.0, 0.33], fov: 34 }],
  [{ items: [{ l: L('kartal'), s: {}, yaw: 0 }, { l: L('kartal'), s: { compF: 1, compR: 1 }, opt: { planted: true } }], cam: [-4.2, 0.9, 1], look: [0, 0.5, 1], fov: 34, spread: [0, 2.05] }],
  [{ items: [{ l: L('keci'), s: { whip: 2.6 }, y: 0.3 }, { l: L('firtina'), s: { barspin: 2.4 }, y: 0.3 }], cam: [3.4, 1.5, 3.2], look: [0, 0.75, 1], fov: 32, spread: [0, 1.8] }],
];
export default ctx => { scene3(ctx, V[ctx.view][0]); };
