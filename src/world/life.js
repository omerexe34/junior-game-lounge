import * as THREE from 'three';
import { rng } from '../core/math.js';
import { Rig, lifeMaterial, setRoot } from './life-rig.js';
import { CAST, buildPerson } from './life-people.js';
import { createWalkers } from './life-walkers.js';
import { buildCat, createCats, buildGull, createGulls } from './life-animals.js';
import { buildVehicles, buildBoats, createTraffic, createBoats } from './life-traffic.js';
import { createTalk } from './life-talk.js';
/**
 * Kasabanın canlıları: yayalar, kediler, martılar, araçlar, tekneler, laf balonları.
 *   createLife({scene,world,ground,quality,mats,bus?}) -> { update(dt, view), collide(x,z,r,yLo,yHi,out), stats, ... }
 * Hepsi 2 ağ + temas gölgesi + en çok 3 balon: gölge geçişi dahil 14 çizimin altında.
 * Sesler view.cues'a yazılır ({n, list:[{name,x,y,z,g}]}); audio.js oradan okur ve boşaltır.
 */
const COUNT = { low: { people: 14, cats: 5, gulls: 7, cars: 3, boats: 3 }, mid: { people: 20, cats: 7, gulls: 9, cars: 4, boats: 5 }, high: { people: 26, cats: 9, gulls: 12, cars: 5, boats: 6 } };

export function createLife({ scene, world, ground, quality = {}, bus = null }) {
  const C = COUNT[quality.level] || COUNT.mid, r = rng(8), walk = world.walkPaths || [], cars = world.carPaths || [], mat = lifeMaterial();
  const soft = new Rig(), people = walk.length ? CAST.slice(0, C.people).map((t, i) => buildPerson(soft, t, i + 3)) : [], spots = catSpots(ground, walk, C.cats, r), cats = spots.map((_, i) => buildCat(soft, i)), gulls = Array.from({ length: C.gulls }, () => buildGull(soft));
  const hard = new Rig(), vans = cars.length ? buildVehicles(hard, C.cars) : [], boats = buildBoats(hard, C.boats), A = soft.mesh('canlilar', mat, quality.level === 'low' ? 0.07 : 0.055), B = hard.mesh('araclar', mat, 0.12); A.coarseAt = { low: 9, mid: 24 }[quality.level] || 38; B.coarseAt = A.coarseAt * 2.2; scene.add(A, B);
  const cues = { n: 0, list: Array.from({ length: 12 }, () => ({ name: '', x: 0, y: 0, z: 0, g: 1 })) }, sound = (name, x, y, z, g = 1) => { if (cues.n >= cues.list.length) return; const q = cues.list[cues.n++]; q.name = name; q.x = x; q.y = y; q.z = z; q.g = g; };
  const discs = createDiscs(scene, ground, people.length + cats.length + vans.length + 1), talk = createTalk({ scene, n: quality.level === 'low' ? 2 : 3 }), say = (kind, w, urgent) => talk.say(kind, w.d.voice, w, 1.95 * w.d.scale * (w.d.armUp ? 1.08 : 1), urgent);
  const walkers = createWalkers({ ground, paths: walk, D: people, mesh: A, sound, discs, say }), kitty = createCats({ ground, spots, D: cats, mesh: A, sound, discs });
  const quay = world.places?.harbor || { x: 8, y: 2, z: 171 }, perches = [[-9, 5], [-7.4, 6.2], [7, 5.4], [15, 6]].map(([a, b]) => ({ x: quay.x + a, y: quay.y + 1, z: quay.z + b })).filter(p => { const h = ground.height(p.x, p.z, p.y); return h > 0.8 && h < quay.y + 1.2; });
  const sky = createGulls({ ground, D: gulls, mesh: A, sound, perches }), traffic = createTraffic({ ground, paths: cars, D: vans, mesh: B, sound, discs, say: c => talk.say('kornaci', '', c, c.d.kind === 'dolmus' ? 2.9 : 1.75, true) }), sea = createBoats({ D: boats, mesh: B });
  const air = { spin: 0, flip: 0, t: 0, top: 0, trick: false, was: false, mode: 'ride' }; let quiet = 0; bus?.on('bell', () => { bell = true; }); let bell = false;

  /** Büyük hareketi oyuncu durumundan sezer: havadayken en büyük değerleri tutar, iniş anında tartar. */
  function watch(dt, P) {
    quiet -= dt; if (P.airborne) { if (!air.was) { air.spin = air.flip = air.t = 0; air.top = P.pos.y; air.trick = false; } air.was = true; air.spin = Math.max(air.spin, Math.abs(P.spin || 0)); air.flip = Math.max(air.flip, Math.abs(P.flip || 0)); air.t = Math.max(air.t, P.airTime || 0); air.top = Math.max(air.top, P.pos.y); if (P.trick && P.trick.k > 0.6) air.trick = true; }
    else if (air.was) { air.was = false; if (P.mode === 'ride' && quiet < 0) { const p = (air.flip > 5 ? 0.6 : 0) + (air.spin > 2.6 ? 0.4 : 0) + (air.trick ? 0.3 : 0) + Math.max(0, air.t - 0.6) * 0.5 + Math.max(0, air.top - P.pos.y - 2) * 0.12; if (p > 0.22) { quiet = 2.5; walkers.applaud(P, Math.min(1, p)); } } }
    if (P.mode === 'crash' && air.mode !== 'crash') walkers.pity(P); air.mode = P.mode;
  }
  const api = {
    walkers, cats: kitty, gulls: sky, traffic, boats: sea, talk, cues, meshes: [A, B],
    stats: { people: people.length, cats: cats.length, gulls: gulls.length, cars: vans.length, boats: boats.length, tris: A.tris + B.tris },
    update(dt, view) {
      const P = view.player, cam = view.camera; view.cues = cues; dt = Math.min(dt, 0.1); discs.begin(cam.position);
      if (!quality.shadows && P.mode !== 'crash') { const q = P.pos, y = ground.height(q.x, q.z, q.y + 0.4), k = Math.max(0.35, 1 - Math.max(0, q.y - y) * 0.12), ride = P.mode === 'ride'; discs.put(q.x, y, q.z, ride ? 0.52 : 0.4, ride ? 1.25 : 0.36, P.yaw, k); } // gölgesiz ayarda sürücünün altında yumuşak leke: havadayken iniş yerini de gösterir
     
      if (bell) { bell = false; walkers.bell(P); } watch(dt, P); walkers.update(dt, P, cam, traffic); traffic.update(dt, P, walkers.list, cam.position); kitty.update(dt, P, cam.position); sky.update(dt, P, cam.position, view.time || 0); sea.update(dt, cam.position); talk.update(dt, cam.position); A.commit(); B.commit(); discs.end();
    },
    /** Yalnız araçlar katıdır; imza ve dönüş Ground.collide ile aynıdır. */
    collide: traffic.collide,
  };
  return api;
}

/** Yürüyüş yollarının kenarındaki duvar dipleri: kedinin şekerleme yerleri. */
function catSpots(ground, paths, n, r) {
  const out = [], col = {}; for (let k = 0; k < 900 && out.length < n; k++) {
    if (!paths.length) break; const p = r.pick(paths), i = r.int(0, p.length - 2), t = r(), a = p[i], b = p[i + 1], ang = r() * 6.283, d = r.range(1.3, 3.4), x = a.x + (b.x - a.x) * t + Math.sin(ang) * d, z = a.z + (b.z - a.z) * t + Math.cos(ang) * d, y0 = a.y + (b.y - a.y) * t, y = ground.height(x, z, y0 + 1.1);
    if (y < y0 - 0.3 || y < 1) continue; ground.collide(x, z, 0.24, y + 0.2, y + 0.6, col); if (col.hit) continue; ground.collide(x, z, 0.75, y + 0.2, y + 0.6, col); if (!col.hit && y < y0 + 0.3) continue; if (Math.abs(ground.height(x + 0.25, z, y + 0.3) - y) + Math.abs(ground.height(x, z + 0.25, y + 0.3) - y) > 0.1) continue; if (out.some(q => Math.hypot(q.x - x, q.z - z) < 16)) continue; out.push({ x, y, z });
  } return out;
}

/** Ayak altı temas gölgesi: tek InstancedMesh. */
function createDiscs(scene, ground, max) {
  const S = 64, data = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { const x = (i % S) / (S - 1) * 2 - 1, y = Math.floor(i / S) / (S - 1) * 2 - 1, d = Math.min(1, Math.hypot(x, y)); data[i * 4 + 3] = 255 * Math.pow(1 - d, 1.5) * 0.62; } const tex = new THREE.DataTexture(data, S, S); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, color: '#1b1510', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), Math.max(1, max)); m.name = 'temas'; m.frustumCulled = false; m.renderOrder = 1; m.raycast = () => {}; scene.add(m);
  const M = new THREE.Matrix4(), N = { x: 0, y: 1, z: 0 }, buf = new Float32Array(16); let n = 0, cx = 0, cz = 0;
  return {
    begin(c) { n = 0; cx = c.x; cz = c.z; },
    put(x, y, z, w, d, yaw, k) {
      if (n >= max || k <= 0.05 || Math.hypot(x - cx, z - cz) > 60) return; ground.normal(x, z, y + 0.35, N, 0.18); if (N.y < 0.8) { N.x *= 0.5; N.z *= 0.5; } const s = Math.sin(yaw), c = Math.cos(yaw);
      setRoot(buf, 0, x, y + 0.018, z, yaw, Math.atan2(N.x * s + N.z * c, N.y), -Math.atan2(N.x * c - N.z * s, N.y), w * (0.7 + 0.3 * k), 1, d * (0.7 + 0.3 * k)); m.setMatrixAt(n++, M.fromArray(buf));
    },
    end() { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; },
  };
}
