import * as THREE from 'three';
import { rng } from '../core/math.js';
import { createFrustum } from '../core/frustum.js';
import { ROOT, Rig, lifeMaterial, root } from './life-rig.js';
import { CAST, buildPerson } from './life-people.js';
import { peopleTexture } from './life-pack.js';
import { createWalkers } from './life-walkers.js';
import { buildCat, createCats, buildGull, createGulls } from './life-animals.js';
import { buildVehicles, buildBoats, createTraffic, createBoats } from './life-traffic.js';
import { createTalk } from './life-talk.js';
import { ROADS, CIRCLES } from './town-plan.js';
/**
 * Kasabanın canlıları: yayalar, kediler, martılar, araçlar, tekneler, laf balonları.
 *   createLife({scene,world,ground,quality,mats,bus?}) -> { update(dt, view), setDetail(0..2), collide(x,z,r,yLo,yHi,out), stats, ... }
 * Hepsi 2 ağ + temas gölgesi + en çok 3 balon: gölge geçişi dahil 14 çizimin altında.
 * Sesler view.cues'a yazılır ({n, list:[{name,x,y,z,g}]}); audio.js oradan okur ve boşaltır.
 */
const COUNT = {
  low: { people: 10, cats: 4, gulls: 5, cars: 3, boats: 3 }, mid: { people: 16, cats: 6, gulls: 8, cars: 4, boats: 4 }, high: { people: 26, cats: 9, gulls: 12, cars: 5, boats: 6 },
};
/** Kademe uzaklıkları (m) ve kaba ağların küme boyu (m): insan 1.7 m, 16 m öteden bir telefonda ~80 piksel. */
const LOOK = {
  low: { at: [8, 22], cell: 0.07, far: 0.14, discs: 26, talk: 2 }, mid: { at: [16, 34], cell: 0.055, far: 0.14, discs: 40, talk: 3 }, high: { at: [38, 80], cell: 0.055, far: 0.11, discs: 60, talk: 3 },
};
/** Liste 0.12 s'de bir yenilenir; kamera o sırada dönerse kenardan kimse birden belirmesin diye açıklık bu kadar (radyan) büyütülür. */
const TURN_ROOM = 0.32;

/** Canlıların zemini. Yol kaplaması araziden birkaç santim yukarıda çizilir (town-masonry.js, roads): ayak, pati, teker ve gölge lekesi kaplamaya basar, içine gömülmez. */
export function createFloor(ground) {
  const G = 4, cells = new Map(), info = {}, put = (ax, az, bx, bz, r, h) => { // 4 m'lik gözlerde oraya değen yol parçaları
    const dx = bx - ax, dz = bz - az, e = [ax, az, dx, dz, 1 / Math.max(dx * dx + dz * dz, 1e-6), r * r, h];
    for (let i = Math.floor((Math.min(ax, bx) - r) / G); i <= (Math.max(ax, bx) + r) / G; i++) for (let j = Math.floor((Math.min(az, bz) - r) / G); j <= (Math.max(az, bz) + r) / G; j++) { const k = i * 4096 + j; if (cells.has(k)) cells.get(k).push(e); else cells.set(k, [e]); }
  };
  for (const { pts, w, mat } of ROADS) for (let i = 1; i < pts.length; i++) put(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z, w / 2, mat === 'asphalt' ? 0.034 : 0.02); for (const c of CIRCLES) put(c.x, c.z, c.x, c.z, c.r, 0.026);
  const cover = (x, z) => {
    const q = cells.get(Math.floor(x / G) * 4096 + Math.floor(z / G)); let h = 0; if (q) for (const s of q) { const px = x - s[0], pz = z - s[1], t = Math.min(1, Math.max(0, (px * s[2] + pz * s[3]) * s[4])), dx = px - s[2] * t, dz = pz - s[3] * t; if (s[6] > h && dx * dx + dz * dz < s[5]) h = s[6]; } return h;
  };
  // Merdivende katı yüzey teker izidir, basamağın üstünde kalır: ayak basamağa basar, son beşte ikisinde öbür basamağa yükselir
  const tread = (s, x, z) => { const q = Math.max(0, ((x - s.x) * s.s + (z - s.z) * s.c + s.hd) / s.run), k = Math.min(Math.floor(q), s.steps - 1), f = k < s.steps - 1 ? Math.max(0, (q - k) * 2.5 - 1.5) : 0; return s.yLow + s.rise * (k + 1 + f * f * (3 - 2 * f)); };
  return { height: (x, z, yMax, out = info) => { const y = ground.height(x, z, yMax, out), s = out.solid; return s?.kind === 2 ? tread(s, x, z) : s && s.tag !== 'yol' ? y : y + cover(x, z); }, collide: (x, z, r, lo, hi, out) => ground.collide(x, z, r, lo, hi, out), normal: (x, z, y, n, e) => ground.normal(x, z, y, n, e) };
}

export function createLife({ scene, world, ground: solid, quality = {}, bus = null }) {
  const ground = createFloor(solid);
  const C = COUNT[quality.level] || COUNT.mid, V = LOOK[quality.level] || LOOK.mid, shade = quality.shadows !== false && quality.level !== 'low', r = rng(8), walk = world.walkPaths || [], paths = world.carPaths || [], skin = peopleTexture(quality.level), mat = lifeMaterial(skin);
  const soft = new Rig(), people = walk.length ? CAST.slice(0, C.people).map((t, i) => buildPerson(soft, t, i + 3)) : [], spots = catSpots(ground, walk, C.cats, r), cats = spots.map((_, i) => buildCat(soft, i)), gulls = Array.from({ length: C.gulls }, () => buildGull(soft));
  const hard = new Rig(), vans = paths.length ? buildVehicles(hard, C.cars) : [], boats = buildBoats(hard, C.boats);
  const A = soft.mesh('canlilar', mat, { cell: V.cell, far: V.far, at: V.at, shade }), B = hard.mesh('araclar', mat, { cell: 0.12, far: 0.3, at: V.at.map(d => d * 2.2), shade }); scene.add(A, B);
  const cues = { n: 0, list: Array.from({ length: 12 }, () => ({ name: '', x: 0, y: 0, z: 0, g: 1 })) };
  const sound = (name, x, y, z, g = 1) => { if (cues.n >= cues.list.length) return; const q = cues.list[cues.n++]; q.name = name; q.x = x; q.y = y; q.z = z; q.g = g; };
  const nP = people.length, nC = cats.length, me = nP + nC + vans.length, discs = createDiscs(scene, ground, me + 2, V.discs), sight = createFrustum(TURN_ROOM), talk = createTalk({ scene, n: V.talk });
  const say = (kind, w, urgent) => talk.say(kind, w.d.voice, w, 1.95 * w.d.scale * (w.d.armUp ? 1.08 : 1), urgent), honk = c => talk.say('kornaci', '', c, c.d.kind === 'dolmus' ? 2.9 : 1.75, true);
  const walkers = createWalkers({ ground, paths: walk, D: people, mesh: A, sound, discs, say, sight }), kitty = createCats({ ground, spots, D: cats, mesh: A, sound, discs, sight, disc0: nP });
  const quay = world.places?.harbor || { x: 8, y: 2, z: 171 }, perches = [[-9, 5], [-7.4, 6.2], [7, 5.4], [15, 6]].map(([a, b]) => ({ x: quay.x + a, y: quay.y + 1, z: quay.z + b })).filter(p => { const h = ground.height(p.x, p.z, p.y); return h > 0.8 && h < quay.y + 1.2; });
  const sky = createGulls({ ground, D: gulls, mesh: A, sound, perches }), traffic = createTraffic({ ground, paths, D: vans, mesh: B, sound, discs, say: honk, sight, disc0: nP + nC }), sea = createBoats({ D: boats, mesh: B, sight });
  const air = { spin: 0, flip: 0, t: 0, top: 0, trick: false, was: false, mode: 'ride' }, foot = { x: 0, y: 0, z: 0, yaw: 0 }, eye = new THREE.Vector3(1e6, 0, 0); let quiet = 0, bell = false; bus?.on('bell', () => { bell = true; });

  /** Büyük hareketi oyuncu durumundan sezer: havadayken en büyük değerleri tutar, iniş anında tartar. */
  function watch(dt, P) {
    quiet -= dt;
    if (P.airborne) {
      if (!air.was) { air.spin = air.flip = air.t = 0; air.top = P.pos.y; air.trick = false; } air.was = true; if (P.trick && P.trick.k > 0.6) air.trick = true;
      air.spin = Math.max(air.spin, Math.abs(P.spin || 0)); air.flip = Math.max(air.flip, Math.abs(P.flip || 0)); air.t = Math.max(air.t, P.airTime || 0); air.top = Math.max(air.top, P.pos.y);
    } else if (air.was) {
      air.was = false; const p = (air.flip > 5 ? 0.6 : 0) + (air.spin > 2.6 ? 0.4 : 0) + (air.trick ? 0.3 : 0) + Math.max(0, air.t - 0.6) * 0.5 + Math.max(0, air.top - P.pos.y - 2) * 0.12;
      if (P.mode === 'ride' && quiet < 0 && p > 0.22) { quiet = 2.5; walkers.applaud(P, Math.min(1, p)); }
    }
    if (P.mode === 'crash' && air.mode !== 'crash') walkers.pity(P); air.mode = P.mode;
  }
  /** Gölgesiz ayarda sürücünün altındaki leke. Geniş ve yumuşak olanı havadayken iniş yerini gösterir; dar ve koyu olanı tekerleri (ayakları) yere oturtur, yerden kesilince silinir. */
  function blob(P) {
    if (quality.shadows || P.mode === 'crash') { discs.drop(me); discs.drop(me + 1); return; } const q = P.pos, ride = P.mode === 'ride'; foot.x = q.x; foot.z = q.z; foot.y = ground.height(q.x, q.z, q.y + 0.4); foot.yaw = P.yaw;
    const up = Math.max(0, q.y - foot.y); discs.put(me, foot, ride ? 0.68 : 0.46, ride ? 1.36 : 0.44, Math.max(0.35, 1 - up * 0.12), 0); discs.put(me + 1, foot, ride ? 0.34 : 0.3, ride ? 1.12 : 0.28, 1 - up / 1.2, 0);
  }
  return {
    /** Doku çözülünce biten söz: yükleme ekranı bunu bekler. */ ready: skin.ready,
    walkers, cats: kitty, gulls: sky, traffic, boats: sea, talk, cues, meshes: [A, B],
    stats: { people: nP, cats: nC, gulls: gulls.length, cars: vans.length, boats: boats.length, tris: A.tris + B.tris },
    /** Yük: 2 tam kadro, 1 dörtte üçü, 0 yarısı. Kimse göz önünde kaybolmaz ya da belirmez: gözden uzaktayken çekilir ve döner. */
    setDetail(k) { const f = [0.5, 0.75, 1][k] ?? 1; walkers.limit = Math.ceil(nP * f); kitty.limit = Math.ceil(nC * f); sky.limit = Math.ceil(gulls.length * f); },
    update(dt, view) {
      const P = view.player, cam = view.camera, cut = eye.distanceToSquared(cam.position) > 36; // kamera sıçradı (yeniden doğma, ışınlanma, sinema kesmesi): sırasını bekleyenler de bu karede yerini alır
      view.cues = cues; dt = cut ? 0.1 : Math.min(dt, 0.1); eye.copy(cam.position); if (cut) for (const q of [...walkers.list, ...kitty.cats]) { q.gone = false; q.beat = 0; } sight.update(cam); blob(P); if (bell) { bell = false; walkers.bell(P); } watch(dt, P);
      walkers.update(dt, P, cam, traffic); traffic.update(dt, P, walkers.list, cam.position); kitty.update(dt, P, cam.position); sky.update(dt, P, cam.position, view.time || 0); sea.update(dt, cam.position); talk.update(dt, cam.position);
      A.commit(cut ? 1 : dt); B.commit(cut ? 1 : dt); discs.end();
    },
    /** Yalnız araçlar katıdır; imza ve dönüş Ground.collide ile aynıdır. */
    collide: traffic.collide,
  };
}

/** Yürüyüş yollarının kenarındaki duvar dipleri: kedinin şekerleme yerleri. */
function catSpots(ground, paths, n, r) {
  const out = [], col = {}; for (let k = 0; k < 900 && out.length < n; k++) {
    if (!paths.length) break; const p = r.pick(paths), i = r.int(0, p.length - 2), t = r(), a = p[i], b = p[i + 1], ang = r() * 6.283, d = r.range(1.3, 3.4), x = a.x + (b.x - a.x) * t + Math.sin(ang) * d, z = a.z + (b.z - a.z) * t + Math.cos(ang) * d, y0 = a.y + (b.y - a.y) * t, y = ground.height(x, z, y0 + 1.1);
    if (y < y0 - 0.3 || y < 1) continue; ground.collide(x, z, 0.24, y + 0.2, y + 0.6, col); if (col.hit) continue; ground.collide(x, z, 0.75, y + 0.2, y + 0.6, col); if (!col.hit && y < y0 + 0.3) continue; if (Math.abs(ground.height(x + 0.25, z, y + 0.3) - y) + Math.abs(ground.height(x, z + 0.25, y + 0.3) - y) > 0.1) continue; if (out.some(q => Math.hypot(q.x - x, q.z - z) < 16)) continue; out.push({ x, y, z });
  } return out;
}

/** Ayak altı temas gölgesi. Canlı başına sabit bir yuva, tek InstancedMesh; yalnız yeri değişen yazılır. reach: görünme uzaklığı (m). */
function createDiscs(scene, ground, max, reach) {
  const S = 64, data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { const x = (i % S) / (S - 1) * 2 - 1, y = Math.floor(i / S) / (S - 1) * 2 - 1, d = Math.min(1, Math.hypot(x, y)); data[i * 4 + 3] = 255 * Math.pow(1 - d, 1.5) * 0.62; }
  const tex = new THREE.DataTexture(data, S, S); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, color: '#1b1510', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), Math.max(1, max));
  m.name = 'temas'; m.frustumCulled = false; m.renderOrder = 1; m.matrixAutoUpdate = false; m.raycast = () => {}; scene.add(m);
  const out = m.instanceMatrix.array.fill(0), N = { x: 0, y: 1, z: 0 }, at = new Float32Array(max * 5).fill(1e9), on = new Uint8Array(max); let changed = true, n = 0; // at: normalin ölçüldüğü yer (x, z) ve normal
  const discs = {
    /** o: { x, y, z, yaw }; w, d: yarı boyutlar; k: koyuluk ve boy payı (0: yok); far: kameraya uzaklık. */
    put(i, o, w, d, k, far) {
      if (k <= 0.05 || far > reach) return discs.drop(i); const j = i * 5;
      if ((o.x - at[j]) ** 2 + (o.z - at[j + 1]) ** 2 > 0.03) { ground.normal(o.x, o.z, o.y + 0.35, N, 0.18); const q = N.y < 0.8 ? 0.5 : 1; at[j] = o.x; at[j + 1] = o.z; at[j + 2] = N.x * q; at[j + 3] = N.y; at[j + 4] = N.z * q; }
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw), nx = at[j + 2], ny = at[j + 3], nz = at[j + 4]; if (!on[i]) { on[i] = 1; n++; } changed = true;
      ROOT[0] = o.x; ROOT[1] = o.y + 0.018; ROOT[2] = o.z; ROOT[3] = o.yaw; ROOT[4] = Math.atan2(nx * s + nz * c, ny); ROOT[5] = -Math.atan2(nx * c - nz * s, ny); ROOT[6] = w * (0.7 + 0.3 * k); ROOT[7] = 1; ROOT[8] = d * (0.7 + 0.3 * k); root(out, i * 16);
    },
    drop(i) { if (on[i]) { on[i] = 0; n--; out.fill(0, i * 16, i * 16 + 16); changed = true; } },
    end() { m.visible = n > 0; if (changed) { m.instanceMatrix.needsUpdate = true; changed = false; } },
  }; return discs;
}
