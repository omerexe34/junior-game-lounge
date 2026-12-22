import { scene3, KIT } from './bike.js';
const L = (id, o) => ({ bike: id, ...KIT[id], ...o }), V = [
  { items: [{ l: L('firtina', { paint: 'p_altin', rims: 'ri_altin' }) }, { l: L('kartal', { paint: 'p_mat', tires: 'ti_dh', rims: 'ri_turuncu' }) }, { l: L('poyraz', { paint: 'p_ham' }) }], cam: [3.6, 1.7, 3.6], look: [0, 0.45, 0], fov: 32, spread: [-0.7, -1.0] },
  { items: [{ l: L('ida', { paint: 'p_begonvil' }) }, { l: L('keci', { paint: 'p_limon' }) }, { l: L('marti', { paint: 'p_zeytin' }) }], cam: [-3.6, 1.5, 3.2], look: [0, 0.45, 0], fov: 32, spread: [0.7, -1.0], env: 0 },
  { items: ['marti', 'kartal', 'poyraz'].map(id => ({ l: L(id), lod: 1, s: { crank: 0.8 } })), cam: [-3.2, 1.3, 2.6], look: [0, 0.45, 0], fov: 32, spread: [0.8, -0.9] },
  { items: [{ l: L('ida'), s: { crank: 0.8, steer: 0.4 } }], cam: [-1.9, 0.9, -1.9], look: [0, 0.5, 0], fov: 32 },
  { items: [{ l: L('kartal'), s: { barspin: Math.PI, brakeF: 1 }, y: 0.3 }, { l: L('ida'), s: { table: 1.1, steer: 0.5 }, y: 0.5 }], cam: [2.2, 1.7, 2.6], look: [0, 0.85, 0.6], fov: 40, spread: [0, 1.4] },
  { items: [{ l: L('kartal'), s: { whip: 1.7 }, y: 0.3 }], cam: [1.4, 1.5, 1.6], look: [0, 0.95, 0.3], fov: 40 },
];
export default ctx => { scene3(ctx, V[ctx.view]); };
