// node dev/mountain-cam.mjs hat s [geri] [yükseklik] [yan] ... -> dev/mountain-cams.js: hat boyunca kameralar
import { writeFileSync } from 'node:fs'; import { mountainField } from '../src/world/mountain-field.js';
const f = mountainField(), out = [];
for (const a of process.argv.slice(2)) { const [id, s, back = 7, up = 2.4, side = 0, ahead = 8] = a.split(','); const T = f.trails.find(t => t.id === id), A = T.path.at(+s - back), B = T.path.at(+s + +ahead), y0 = T.y(+s - back), y1 = T.y(+s + +ahead);
  const L = +side ? T.path.at(+s) : A, yb = +side ? T.y(+s) : y0; out.push({ from: [L.x + L.tz * side, yb + +up, L.z - L.tx * side], to: +side ? [L.x, yb + 0.5, L.z] : [B.x, y1 + 0.6, B.z], rel: false, fov: 65, sh: 40 }); }
writeFileSync(new URL('./mountain-cams.js', import.meta.url), 'export const CAMS = ' + JSON.stringify(out) + ';\n');
