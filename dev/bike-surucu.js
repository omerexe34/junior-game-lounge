import { scene3, KIT } from './bike.js';
import { createRider } from '../src/models/rider.js';
import { PRO_LOADOUT } from '../src/data/catalog.js';
// Gerçek sürücüyle birlikte: el/ayak teması ve oyun kamerası uzaklığı
const V = [
  { id: 'kartal', s: { crank: 0, compF: 0.25, compR: 0.25 }, r: { crouch: 0.3 }, cam: [2.0, 1.4, 2.0], look: [0, 0.85, 0.1], fov: 42 },
  { id: 'keci', s: { crank: 0, whip: 2.4 }, r: { trick: { id: 'tailwhip', k: 1 }, grounded: false, airTime: 0.5 }, cam: [2.4, 1.6, 2.0], look: [0, 0.85, 0.1], fov: 42, y: 0.4 },
  { id: 'ida', s: { crank: 0, compF: 0.25, compR: 0.25 }, r: { crouch: 0.2, speed: 8 }, cam: [-0.6, 2.3, -4.2], look: [0, 1.0, 1], fov: 58 },
];
export default ctx => { const v = V[ctx.view], l = { ...PRO_LOADOUT, bike: v.id, ...KIT[v.id] }, [b] = scene3(ctx, { items: [{ l, s: v.s, y: v.y }], cam: v.cam, look: v.look, fov: v.fov }), r = createRider(l), p = { dt: 0.016, mode: 'ride', bike: b, crouch: 0, fore: 0, lean: 0, steer: 0, grounded: true, airTime: 0, speed: 5, pedaling: false, trick: null, look: 0, impact: 0, ...v.r }; b.group.parent.add(r.group); for (let i = 0; i < 90; i++) r.update(p); };
