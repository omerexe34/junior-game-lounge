import { Mesh } from 'three';
import { cloth, feather, NearIndex, pole, Soup } from './cloth.js';
/**
 * Yarışın kalıcı bezleri (world/town-race.js'in listesi) tek ağda: tak başlığı, panolar, parkur şeridi, yelken bayraklar, kurdeleler. Malzeme ve atlas hedefin bayraklarınınkidir,
 * bu yüzden bütün bezler tek çizimdir. Hiçbirinin çarpışması yoktur: şerit ve direk, bisiklet değince yana yatar.
 * Öğe { t: tür, far: kaç metreye kadar çizilir (yoksa ortak uzaklık), ... }:
 *   'bez'     c: hücre, a, b: üst kenarın uçları (ön yüzüne bakınca a solda), h: boy, sag: sarkma, wind: salınım (m), bend: değince kaçma payı, ns, nt: bölme, u: [u0, u1] hücrenin kullanılan eni, lean: alt kenarın öne kayması
 *   'direk'   at: dip, h, r, color, bend
 *   'yelken'  at: dip, yaw, c, h
 *   'kurdele' at: direğe bağlandığı üst köşe, yaw: uçtuğu yön, l, w, color
 */
export function raceCloth(list, art, mat, range) {
  const S = new Soup(), W = art.cells.white, items = [], wu = (W[0] + W[2]) / 2, wv = (W[1] + W[3]) / 2;
  const DRAW = {
    bez({ c, a, b, h, sag = 0, wind = 0.04, bend = 0, ns = 1, nt = 1, u: [u0, u1] = [0, 1], lean = 0 }) {
      const C = art.cells[c], [ax, ay, az] = a, dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, L = Math.hypot(dx, dz) || 1, N = [-dz / L, dx / L];
      cloth(S, ns, nt, (s, t) => { const e = 4 * s * (1 - s), q = (1 - t) * lean; return [ax + dx * s + N[0] * q, ay + dy * s - sag * e - (1 - t) * h, az + dz * s + N[1] * q, wind * (nt > 1 || ns > 1 ? (sag ? e : 1) * (sag ? 1 : 1 - t) : 0)]; },
        (s, t) => [C[0] + (C[2] - C[0]) * (u0 + (u1 - u0) * s), C[1] + (C[3] - C[1]) * t], N, ax * 0.9 + az * 0.7, bend); return [ax + dx / 2, ay - h / 2, az + dz / 2, L / 2 + h / 2];
    },
    direk({ at: [x, y, z], h, r = 0.022, color = '#f3ebda', bend = 0.9 }) { pole(S, W, bend ? [[x, y - 0.1, z, 0], [x, y + h * 0.5, z, bend * 0.35], [x, y + h, z, bend]] : [[x, y - 0.1, z, 0], [x, y + h, z, 0]], r, color, 4); return [x, y + h / 2, z, h / 2]; },
    yelken({ at: [x, y, z], yaw, c, h = 3.4 }) { feather(S, W, art.cells[c], x, y, z, yaw, { h, seg: 6, side: 4, ns: 2, nt: 7 }); return [x, y + h / 2, z, h / 2]; },
    kurdele({ at: [x, y, z], yaw, l, w, color }) {
      const dx = Math.sin(yaw), dz = Math.cos(yaw); cloth(S, 9, 1, (s, t) => { const k = w * (1 - 0.55 * s); return [x + dx * l * s * (1 - 0.1 * s), y - l * 0.2 * s * s - (1 - t) * k - (w - k) / 2, z + dz * l * s * (1 - 0.1 * s), 0.05 + 0.75 * s ** 1.3]; }, () => [wu, wv], [-dz, dx], x + z, 0, color); return [x + dx * l / 2, y - 0.5, z + dz * l / 2, l / 2 + 0.8];
    },
  };
  S.born = -9; for (const o of list) { const a = S.i.length, [x, y, z, size] = DRAW[o.t](o); items.push({ x, y, z, size, a, b: S.i.length, far2: o.far ? o.far * o.far : 0 }); } // born: kalıcıdır, oyun açılırken yerden dikilmez
  const mesh = new Mesh(S.geometry(), mat); mesh.name = 'yaris-bezleri'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; const near = new NearIndex(mesh, items, S.i, range);
  return { mesh, update: (x, z, sight, turned) => near.update(x, z, sight, turned) };
}
