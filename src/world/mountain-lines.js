import { Path, crossings } from './mountain-path.js';
import { Trail } from './mountain-trail.js';
import { GATES, RISE_BY } from './layout.js';
/** Dağ hatlarının verisi: plan çizgisi, eğim sınırları, atlayışlar. Yükseklikler buradan türetilir. */
/** Meydanın (hatların ayağının) kotu. Dağ, eteğindeki merdiven şehriyle birlikte RISE_BY kadar yükselir (layout.js). */
export const FOOT = 56.2 + RISE_BY;
export const SUMMIT = { x: 0, z: -506, y: 166 + RISE_BY, r: 19 };
/** Servis yolu: kasabanın tepesinden zirveye, yukarı doğru (eğimler negatif = tırmanış). */
const roadPath = new Path([[0, -135], [0, -153, 12], [55, -166, 40], [205, -198, 13], [208, -219, 11], [120, -226, 60], [42, -238, 12.4], [42, -263, 12.4], [150, -332, 60], [246, -396, 13], [238, -420, 12], [122, -396, 12], [120, -420, 12], [222, -492, 14], [212, -516, 12], [120, -508, 60], [22, -509]]);
export const road = new Trail(roadPath, { id: 'road', w: 6.5, gMin: -0.128, gMax: 0.02, y0: GATES.mountainRoad.y, y1: SUMMIT.y, blur: 26, round: 14, berm: 0.1, noWide: true, crown: 0.035, step: 1.6 });

const cam = new Trail(new Path([[-15, -508], [-40, -497, 20], [-110, -496, 40], [-200, -470, 13], [-186, -446, 13], [-110, -420, 40], [-38, -386, 12], [-40, -360, 12], [-120, -368, 50], [-214, -392, 13], [-212, -364, 13], [-130, -300, 60], [-44, -244, 12], [-52, -216, 12], [-146, -214, 12], [-142, -188, 12], [-60, -168, 40], [-3, -160]]), {
  id: 'cam', w: 3.2, gMin: 0.045, gMax: 0.165, y0: SUMMIT.y, y1: FOOT, berm: 1.05, blur: 18, round: 7, stepA: 2.6,
  jumps: [
    { leg: 1, t: 42, type: 'table', v: 8.6, deg: 11 },
    { leg: 2, t: 26, type: 'table', v: 9.2, deg: 12 },
    { leg: 2, t: 57, type: 'table', v: 9.4, deg: 12 },
    { leg: 4, t: 27, type: 'table', v: 9.2, deg: 12 },
    { leg: 5, t: 24, type: 'table', v: 8.5, deg: 12 },
    { leg: 7, t: 26, type: 'table', v: 9.3, deg: 12 },
    { leg: 8, t: 44, type: 'table', v: 8.9, deg: 12 },
    { leg: 10, t: 24, type: 'table', v: 9.8, deg: 12 },
    { leg: 10, t: 56, type: 'table', v: 8.8, deg: 14 },
    { leg: 11, t: 24, type: 'table', v: 9.6, deg: 12 },
    { leg: 11, t: 58, type: 'table', v: 9.1, deg: 14 },
    { leg: 13, t: 34, type: 'table', v: 9.5, deg: 12 },
    { leg: 15, t: 30, type: 'table', v: 8.7, deg: 12 },
  ],
  rollers: [{ leg: 4, t: 56, h: 0.45, len: 4 }, { leg: 4, t: 65, h: 0.45, len: 4 }, { leg: 5, t: 50, h: 0.4, len: 4 }, { leg: 5, t: 59, h: 0.4, len: 4 }, { leg: 13, t: 56, h: 0.4, len: 4 }, { leg: 16, t: 14, h: 0.4, len: 4 }, { leg: 16, t: 23, h: 0.4, len: 4 }, { leg: 16, t: 32, h: 0.4, len: 4 }],
  decks: [{ leg: 8, t: 6, len: 20, clear: 1.5, rail: true, w: 2.8, raise: 0.5 }],
});
const sarikiz = new Trail(new Path([[-3, -497.5], [-3, -468, 14], [19, -436, 10], [-19, -398, 9.5], [18, -360, 10], [-19, -322, 10], [18, -284, 10], [-16, -246, 10], [7, -210, 16], [0, -160]]), {
  id: 'sarikiz', w: 2.8, gMin: 0.08, gMax: 0.4, y0: SUMMIT.y, y1: FOOT, berm: 1, blur: 10, round: 4,
  jumps: [
    { key: 'kayaDrop', leg: 2, t: 14, type: 'drop', v: 11, deg: -3, H: 1.5, La: 5, run: 8, face: 'rock' },
    { key: 'kokStep', leg: 4, t: 12, type: 'gap', v: 11.6, deg: 6, La: 5, run: 1, floorY: 1.1 },
    { key: 'ahsapDrop', leg: 5, t: 13, type: 'drop', v: 11.2, deg: -2, H: 2, La: 5, run: 7 },
    { leg: 6, t: 20, type: 'table', v: 11.8, deg: 14 },
    { key: 'sonDrop', leg: 8, t: 16, type: 'drop', v: 12.5, deg: -2, H: 1.2, La: 5, run: 4, face: 'rock' },
  ],
  decks: [{ jump: 2, before: -4, w: 2.4, clear: 0.5 }],
  rough: [{ leg: 0, t: 6, len: 14, kind: 'rock' }, { leg: 1, t: 4, len: 18, kind: 'root' }, { leg: 3, t: 6, len: 20, kind: 'rock' }, { leg: 7, t: 5, len: 18, kind: 'rock' }],
});
const kazPath = new Path([[4.5, -497.5], [10, -484, 14], [36, -473, 16], [102, -448, 12], [34, -398, 12], [104, -346, 12], [42, -306, 12], [72, -262, 24], [78, -200, 14], [40, -176, 16], [3, -160]]);
export const kazCross = crossings(kazPath, roadPath).map(c => ({ s: c.sa, y: road.base(c.sb), sb: c.sb }));
const [X1, X2] = kazCross;
const kaz = new Trail(kazPath, {
  id: 'kaz', w: 4, gMin: 0.05, gMax: 0.3, y0: SUMMIT.y, y1: FOOT, berm: 1.05, blur: 12, round: 5,
  pins: [{ leg: 5, t: 41, y: 97.4 + RISE_BY }, { s: X1.s - 11.2, y: X1.y + 5 }, { s: X1.s + 19, y: X1.y - 4.5 }, { s: X2.s - 8.5, y: X2.y + 3.4 }, { s: X2.s + 18, y: X2.y - 3.4 }],
  jumps: [
    { leg: 1, t: 15, type: 'table', v: 9, deg: 16, step: 2, R: 14 },
    { key: 'merdivenKopru', leg: 2, t: 30, type: 'drop', v: 9.2, deg: 0, H: 1.4, La: 5, run: 14 },
    { leg: 3, t: 19, type: 'table', v: 11.2, deg: 17, step: 3.4, R: 20, lz: 12 },
    { key: 'dam', leg: 4, t: 22, type: 'drop', v: 12, deg: -5, H: 2.5, La: 6, run: 8 },
    { key: 'kutukGap', leg: 5, t: 17, type: 'gap', v: 11.8, deg: 15, step: 1, R: 20, lz: 12 },
    { key: 'yolGap', s: X1.s - 5.1, type: 'road', v: 12, deg: 14, La: 6, xk: 10.1, yk: X1.y + 0.7, w: 3.6 },
    { key: 'kopruDrop', s: X2.s + 6, type: 'drop', v: 10.8, deg: 0, La: 4, run: 10, H: 2.4, hk: 1.5 },
    { key: 'hip', leg: 8, t: -0.4, type: 'table', v: 11.5, deg: 15, step: 3, R: 22, lz: 12, hip: true, wl: 8 },
  ],
  decks: [{ jump: 0, w: 3, clear: 0.2 }, { jump: 1, before: -3, w: 2.6, clear: 1.4, rail: true }, { jump: 3, from: -13.5, to: -6.6, w: 2.8, clear: 1, rail: true }, { jump: 3, from: -6.6, w: 4.6, clear: 2.6, kind: 'roof' }, { jump: 4, from: -4.4, w: 3.4, clear: 0.3 }, { jump: 5, w: 3.4, before: -2, clear: 0.4 }, { jump: 6, before: -1, w: 3.2, clear: 0.3, rail: true }],
});
export const LINES = { road, cam, sarikiz, kaz };
