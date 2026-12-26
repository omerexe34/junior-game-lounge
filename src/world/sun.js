import * as THREE from 'three';
import { BOUNDS } from './layout.js';
import { SUN_TEX } from './lite-glsl.js';
import { createCasters } from './sun-casters.js';
/**
 * Güneş haritaları (telefon yolu): dünyanın gölgesi her karede çizilmez. Durağan dünya, güneşin gözünden iki derinlik dokusuna çizilir:
 *  0 yakın: oyuncunun önünü kapsayan kare, keskin   1 dünya: bütün harita, yumuşak   2 oyuncu (yalnız mid): sürücü ve bisiklet
 * Oyuncu karenin kenarına yaklaşınca ya da güneş gözle görülür biçimde dönünce arka kopya kare kare, dilim dilim yeniden çizilir ve
 * bitince öndekiyle değişir; hiçbir karede takılma olmaz. Gölgeyi okumak piksel başına tek süzülmüş dokudur (lite-glsl.js glslSun).
 *
 * Çizim düzlemi ışığa değil zemine paraleldir (ışık boyunca kaydırılmış izdüşüm): alçak güneşte de zemindeki doku noktası hep aynı boydadır.
 */
const SET = {
  low: { near: 640, half: 34, far: [768, 1024], turn: 0.6, slice: 15e3, most: 12, player: 256, lift: [0.13, 0.7] },
  mid: { near: 1024, half: 46, far: [1280, 1536], turn: 0.4, slice: 42e3, most: 24, player: 320, lift: [0.11, 0.5] },
  rich: { near: 1536, half: 46, far: [1792, 2048], turn: 0.4, slice: 60e3, most: 24, player: 512, lift: [0.11, 0.5] },
};
const RAD = Math.PI / 180, LOW_SUN = Math.sin(10 * RAD), SIDE_SUN = Math.sin(32 * RAD), LONG = 1.16, UP = new THREE.Vector3(0, 1, 0); // SIDE_SUN: güneş bundan alçakken yakın kare ona döner ve o yönde LONG kat uzar (frameNear); oyunun başladığı 17.2 (30°) da içindedir

/** Gölge yönü: güneş ufka çok yakınken gölgeler sonsuza uzamasın diye yüksekliği sınırlanır. */
export function shadowDir(light, out) { const y = Math.max(light.y, LOW_SUN), h = Math.hypot(light.x, light.z), k = h > 1e-6 ? Math.sqrt(Math.max(0, 1 - y * y)) / h : 0; return out.set(light.x * k, y, light.z * k).normalize(); }

/**
 * Eğik izdüşüm. L: güneşe doğru birim yön. plane: { y0, sx, sz } yüzey y = y0 + sx·x + sz·z. box: { x0, x1, z0, z1 } düzlemdeki kare; eksenleri
 * (c, s) ve (-s, c), verilmezse dünyanın x ve z'si. d0, d1: P·L aralığı (d1 güneşe yakın uç). out: dünya konumu → [0,1]³ (z: 0 güneş, 1 uzak).
 */
export function sunMatrix(L, plane, box, d0, d1, out, c = 1, s = 0) {
  const n = L.y - plane.sx * L.x - plane.sz * L.z, ax = (c * L.x + s * L.z) / n, az = (c * L.z - s * L.x) / n, iu = 1 / (box.x1 - box.x0), iv = 1 / (box.z1 - box.z0), id = 1 / (d1 - d0); // P, L boyunca t = (y0 + sx·Px + sz·Pz - Py) / n kadar kayınca düzleme oturur
  return out.set(
    (c + ax * plane.sx) * iu, -ax * iu, (s + ax * plane.sz) * iu, (ax * plane.y0 - box.x0) * iu,
    (az * plane.sx - s) * iv, -az * iv, (c + az * plane.sz) * iv, (az * plane.y0 - box.z0) * iv,
    -L.x * id, -L.y * id, -L.z * id, d1 * id, 0, 0, 0, 1);
}
/** Noktalara en iyi oturan düzlem; ışık düzleme çok yatık düşecekse eğim azaltılır. pts: xyz dizisi. */
export function fitPlane(pts, L, out = { y0: 0, sx: 0, sz: 0 }) {
  const n = pts.length / 3; let mx = 0, my = 0, mz = 0, xx = 0, xz = 0, zz = 0, xy = 0, zy = 0; for (let i = 0; i < n; i++) { mx += pts[i * 3]; my += pts[i * 3 + 1]; mz += pts[i * 3 + 2]; } mx /= n; my /= n; mz /= n;
  for (let i = 0; i < n; i++) { const x = pts[i * 3] - mx, y = pts[i * 3 + 1] - my, z = pts[i * 3 + 2] - mz; xx += x * x; xz += x * z; zz += z * z; xy += x * y; zy += z * y; }
  const det = xx * zz - xz * xz; let sx = det > 1e-6 ? (xy * zz - zy * xz) / det : 0, sz = det > 1e-6 ? (zy * xx - xy * xz) / det : 0;
  for (let k = 0; k < 12 && L.y - sx * L.x - sz * L.z < 0.62 * L.y; k++) { sx *= 0.7; sz *= 0.7; } out.sx = sx; out.sz = sz; out.y0 = my - sx * mx - sz * mz; return out;
}
/** Işığa dik kare pencere: c çevresinde yarı boyu h (m), ışık boyunca yarı derinliği deep. */
export function lightWindow(L, c, h, deep, out) {
  _x.crossVectors(UP, L).normalize(); _y.crossVectors(L, _x); const k = 0.5 / h, q = 0.5 / deep;
  return out.set(_x.x * k, _x.y * k, _x.z * k, 0.5 - _x.dot(c) * k, _y.x * k, _y.y * k, _y.z * k, 0.5 - _y.dot(c) * k, -L.x * q, -L.y * q, -L.z * q, 0.5 + L.dot(c) * q, 0, 0, 0, 1);
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3();
const CLIP = new THREE.Matrix4().set(2, 0, 0, -1, 0, 2, 0, -1, 0, 0, 2, -1, 0, 0, 0, 1);

export function createSunMaps({ renderer, level, own = true, rich = false, world }) {
  const K = SET[rich ? 'rich' : level] || SET.mid, want = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), fwd = new THREE.Vector3();
  const target = (w, h) => {
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, stencilBuffer: false, depthTexture: depth }); t.userData = { at: new THREE.Matrix4(), L: new THREE.Vector3(), x: 0, z: 0, half: 0 }; return t;
  };
  /** Kenar halkası hep boş kalır: haritanın dışına düşen her okuma "güneşli" döner. */
  const wipe = t => { t.scissorTest = false; const c = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.setRenderTarget(t); renderer.clear(true, true, false); renderer.setRenderTarget(c); renderer.autoClear = auto; t.scissor.set(1, 1, t.width - 2, t.height - 2); t.scissorTest = true; };
  const near = [target(K.near, K.near), target(K.near, K.near)], far = [target(...K.far), target(...K.far)], mine = own ? target(K.player, K.player) : null, all = [...near, ...far, ...(mine ? [mine] : [])];
  const paint = renderer.render; // denemeler oyunu çizmeden ilerletirken renderer.render'ı susturur; haritalar yine de çizilmeli
  const stage = new THREE.Scene(), cam = new THREE.Camera(); stage.matrixWorldAutoUpdate = false; cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false; stage.name = 'gunes-haritasi';
  let casters = null, ground = null, job = null, nearAt = 0, farAt = 0, fresh = false, player = null, tick = 0, scan = 0, size = 1, spot = null; const plane = { y0: 0, sx: 0, sz: 0 }, pts = [], anchor = new THREE.Vector3(), back = new THREE.Vector3(), _c = new THREE.Vector3(), stats = { near: 0, far: 0, slices: 0 };
  world.lift = K.lift; all.forEach(wipe); SUN_TEX[0] = near[0].depthTexture; SUN_TEX[1] = far[0].depthTexture; SUN_TEX[2] = (mine || near[0]).depthTexture;

  /**
   * Yakın kare: merkez m, zemine oturan düzlem, gölge düşürebilecek her şeyi içine alan derinlik. Alçak güneşte gölge duvarlara vurur: karenin ekseni
   * güneşin yatay yönüne döner, direğin ve bina köşesinin gölgesi tek doku satırında kalır, tarak gibi dişlenmez. Gölgeler o yönde uzadığından kare de uzar,
   * yanlardan daralır: satır incelir (orta ayarda 7.7 cm), 8 cm'lik direk iki satırın arasına düşüp yitmez. Gündüz eksen dünyanınkidir: saçaklar onunla aynı yöndedir.
   * Yeni kare eskisinden tam sayıda doku noktası uzağa konur: sürerken kenarlar titremez.
   */
  function frameNear(t, m) {
    const D = t.userData, N = near[nearAt].userData, low = want.y < SIDE_SUN, l = Math.hypot(want.x, want.z), c = low ? want.x / l : 1, s = low ? want.z / l : 0, k = low ? LONG : 1, hu = K.half * k, hv = K.half / k, tu = 2 * hu / K.near, tv = 2 * hv / K.near;
    D.L.copy(want); pts.length = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = m.x + i * K.half * 0.45, z = m.z + j * K.half * 0.45; pts.push(x, ground.terrainY(x, z), z); }
    fitPlane(pts, D.L, plane); const dx = m.x - N.x, dz = m.z - N.z, a = Math.round((c * dx + s * dz) / tu) * tu, b = Math.round((c * dz - s * dx) / tv) * tv, x = N.x + c * a - s * b, z = N.z + s * a + c * b, y = plane.y0 + plane.sx * x + plane.sz * z; D.x = x; D.z = z;
    const p = Math.abs(c), q = Math.abs(s); D.half = low ? 0.9 * Math.max(hu * p + hv * q, hu * q + hv * p) : K.half; // half: ağaçların arandığı, dünya eksenli kutu; dönük karenin uçları zaten uzak haritaya karışır
    const d = x * D.L.x + y * D.L.y + z * D.L.z, reach = 200 / D.L.y, u = c * x + s * z, w = c * z - s * x; sunMatrix(D.L, plane, { x0: u - hu, x1: u + hu, z0: w - hv, z1: w + hv }, d - 170, d + Math.min(700, reach), D.at, c, s);
  }
  /** Dünya haritası: bütün arazi ve çatılar karenin içinde kalacak biçimde. */
  function frameFar(t) {
    const D = t.userData, b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; let d0 = 1e9, d1 = -1e9; D.L.copy(want); pts.length = 0; for (let z = BOUNDS.z0; z <= BOUNDS.z1; z += 43) for (let x = BOUNDS.x0; x <= BOUNDS.x1; x += 40) pts.push(x, Math.max(0, ground.terrainY(x, z)), z);
    fitPlane(pts, D.L, plane); const n = D.L.y - plane.sx * D.L.x - plane.sz * D.L.z;
    for (let i = 0; i < pts.length; i += 3) for (const up of [0, 18]) { const x = pts[i], y = pts[i + 1] + up, z = pts[i + 2], s = (plane.y0 + plane.sx * x + plane.sz * z - y) / n, X = x + s * D.L.x, Z = z + s * D.L.z, d = x * D.L.x + y * D.L.y + z * D.L.z; b.x0 = Math.min(b.x0, X); b.x1 = Math.max(b.x1, X); b.z0 = Math.min(b.z0, Z); b.z1 = Math.max(b.z1, Z); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
    b.x0 -= 3; b.x1 += 3; b.z0 -= 3; b.z1 += 3; sunMatrix(D.L, plane, b, d0 - 12, d1 + 12, D.at); D.x = D.z = 0;
  }
  /** Listeyi t'ye çizer; clear: önce temizle. */
  function draw(t, at, items, clear) {
    const old = renderer.getRenderTarget(), auto = renderer.autoClear; cam.projectionMatrix.multiplyMatrices(CLIP, at); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); renderer.setRenderTarget(t); renderer.autoClear = false; if (clear) renderer.clear(true, true, false);
    const kids = stage.children; kids.length = 0; for (const q of items) { q.before?.(renderer, cam); kids.push(q.mesh); } if (kids.length) paint.call(renderer, stage, cam); for (const q of items) q.after?.(renderer, cam); kids.length = 0; renderer.setRenderTarget(old); renderer.autoClear = auto; stats.slices++;
  }
  const flip = j => { const i = j.set.indexOf(j.t); if (j.set === near) { nearAt = i; SUN_TEX[0] = j.t.depthTexture; world.near.copy(j.t.userData.at); stats.near++; } else { farAt = i; SUN_TEX[1] = j.t.depthTexture; world.far.copy(j.t.userData.at); stats.far++; } };
  function begin(set, c) { const t = set[(set === near ? nearAt : farAt) ^ 1], isFar = set === far; isFar ? frameFar(t) : frameNear(t, c); cam.userData.uzak = isFar; job = { set, t, i: 0, items: casters.pick(t.userData, isFar, isFar ? null : t.userData) }; spot = isFar ? spot : { x: t.userData.x, z: t.userData.z, at: t.userData.at.elements }; }
  /** İşin bir dilimini çizer: üçgen (slice) ya da çizim (most) bütçesi dolana dek. all: hepsini. */
  function advance(all) {
    const J = job, n = J.items.length, from = J.i; let sum = 0; while (J.i < n && (all || sum === 0 || (J.i - from < K.most && sum + J.items[J.i].tris <= K.slice))) sum += J.items[J.i++].tris;
    cam.userData.uzak = J.set === far; draw(J.t, J.t.userData.at, J.items.slice(from, J.i), from === 0); if (J.i >= n) { job = null; flip(J); }
  }
  const turned = D => D.L.dot(want) < Math.cos(K.turn * RAD);

  const _m = new THREE.Matrix4(), _r = new THREE.Matrix4();
  /**
   * Oyuncunun kendi gölgesi: ışığa dik küçük bir pencere, içeriği iki karede bir yenilenir. Ara karede pencere oyuncuyla birlikte kayar:
   * gölge tekerleğin altından ayrılmaz, yalnız duruş bir kare geriden gelir. Kare düzeni: duruş → world.update (burası) → çizim.
   */
  function drawPlayer(p) {
    if (mine && !player && scan++ % 30 === 0) player = casters.findPlayer(p); const list = mine && player ? casters.moving(player, p, tick % 2 === 0) : null; world.riderOn = !!list?.length; if (!world.riderOn) return; const N = near[nearAt].userData;
    if (tick++ % 2 === 0) { anchor.copy(list.c); size = list.r; back.copy(p); cam.userData.uzak = false; draw(mine, lightWindow(N.L, anchor, size, size + 2, _r), list, true); }
    _c.copy(p).sub(back).add(anchor); world.rider.multiplyMatrices(lightWindow(N.L, _c, size, size + 2, _r), _m.copy(N.at).invert());
  }

  return {
    stats, get center() { return spot; }, get busy() { return !!job; }, half: K.half,
    /** Dünya kurulduktan sonra bir kez: gölge atan durağan ağlar toplanır. */
    setWorld(o) { ground = o.ground; casters = createCasters({ ...o, level }); fresh = true; },
    /** Gölgesi her karede çizilecek gruplar (sürücü, bisiklet). */
    setPlayer(...groups) { player = groups.filter(Boolean); },
    turn(light) { shadowDir(light, want); },
    /** Işınlanma, saat atlaması ya da ekran kartı bağlamının geri gelmesi: bir sonraki çizimde her şey baştan. */
    refresh() { all.forEach(wipe); fresh = true; job = null; },
    /** Her karede, çizimden önce: gerekirse yeni iş açar. at: oyuncu konumu, camera: bakış. */
    plan(p, camera) {
      if (!casters) return; camera.getWorldDirection(fwd); const l = Math.hypot(fwd.x, fwd.z), a = l > 0.2 ? K.half * 0.4 / l : 0; v.set(p.x + fwd.x * a, 0, p.z + fwd.z * a); const N = near[nearAt].userData, off = Math.max(Math.abs(v.x - N.x), Math.abs(v.z - N.z));
      if (fresh) { job = null; begin(near, v); return; } if (off > K.half * 1.6 && !(job && job.set === near && Math.abs(job.t.userData.x - v.x) < K.half)) { job = null; begin(near, v); job.now = true; return; } // ışınlandı
      if (job) { if (job.set === far && off > K.half * 0.34) { job = null; begin(near, v); } return; } // yakın iş önceliklidir; yarım kalan dünya haritası sonra baştan çizilir
      if (off > K.half * 0.3 || turned(N)) begin(near, v); else if (turned(far[farAt].userData)) begin(far);
    },
    /** plan() ile açılan işin bir dilimi ve oyuncunun gölgesi. Kit gölge listesini plan() ile step() arasında kurar. */
    step(p) {
      if (!casters) return; if (fresh) { advance(true); begin(far); advance(true); fresh = false; } else if (job) advance(job.now); drawPlayer(p);
    },
    dispose() { for (const t of all) { t.depthTexture.dispose(); t.dispose(); } SUN_TEX[0] = SUN_TEX[1] = SUN_TEX[2] = null; casters?.dispose(); },
    get direction() { return near[nearAt].userData.L; },
    /** Haritaların kendisi (denemeler için). */
    debug: () => [near[nearAt], far[farAt], ...(mine ? [mine] : [])], get player() { return player; }, get riderOn() { return world.riderOn; }, get window() { return _r; },
  };
}
