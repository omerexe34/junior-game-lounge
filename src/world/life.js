import * as THREE from 'three';
import { rng } from '../core/math.js';
import { createFrustum } from '../core/frustum.js';
import { ROOT, Rig, lifeMaterial, rigMesh, root } from './life-rig.js';
import { CAST, buildFan, buildPerson } from './life-people.js';
import { LOOKS, PARK } from './crowd-looks.js';
import { createFans } from './life-fans.js';
import { peopleTexture } from './life-pack.js';
import { createWalkers } from './life-walkers.js';
import { createPass } from './life-pass.js';
import { buildCat, createCats, buildDove, buildGull, createGulls } from './life-animals.js';
import { createFlock, openSpots } from './life-flock.js';
import { buildVehicles, buildBoats, createTraffic, createBoats } from './life-traffic.js';
import { createTalk } from './life-talk.js';
import { SHARED } from './materials.js';
import { keep } from './pismis.js';
/**
 * Kasabanın canlıları: yayalar, yarış seyircileri, kediler, martılar, güvercinler, araçlar, tekneler, laf balonları. Sürüşe karşılık verirler: büyük uçuşta dönüp kollarını kaldırır, inişte alkışlar ve bağırırlar;
 * kediler yana sıçrar, güvercinler hep birden havalanır.
 *   createLife({scene,world,ground,quality,mats,bus?}) -> { update(dt, view), setDetail(0..2), collide(x,z,r,yLo,yHi,out), stats, ... }
 * Hepsi 2 ağ + temas gölgesi + en çok 3 balon: gölge geçişi dahil 14 çizimin altında.
 * Sesler view.cues'a yazılır ({n, list:[{name,x,y,z,g}]}); audio.js oradan okur ve boşaltır. view.wall: yanlardaki duvarın yakınlığı (life-pass.js).
 */
/** Canlı kadrodaki görünümler: yarış seyircisinin ilk n'i ve parktakilerin hepsi. */
const PARKTAKI = n => LOOKS.map((_, i) => i).filter(i => i < n || i >= 16);
const COUNT = {
  low: { people: 10, fans: PARKTAKI(8), cats: 4, gulls: 5, doves: 5, cars: 3, boats: 3 }, mid: { people: 16, fans: PARKTAKI(16), cats: 6, gulls: 8, doves: 7, cars: 4, boats: 4 }, high: { people: 26, fans: PARKTAKI(16), cats: 9, gulls: 12, doves: 10, cars: 5, boats: 6 },
};
/** Kademe uzaklıkları (m) ve kaba ağların küme boyu (m): insan 1.7 m, 16 m öteden bir telefonda ~80 piksel. */
const LOOK = {
  low: { at: [8, 22, 50], cell: 0.07, far: 0.14, discs: 26, talk: 2 }, mid: { at: [16, 32, 70], cell: 0.055, far: 0.14, discs: 40, talk: 3 }, high: { at: [38, 80, 130], cell: 0.055, far: 0.11, discs: 60, talk: 3 },
};
/** Liste 0.12 s'de bir yenilenir; kamera o sırada dönerse kenardan kimse birden belirmesin diye açıklık bu kadar (radyan) büyütülür. */
const TURN_ROOM = 0.32;

const OTHERS = 25; // birlikte sürenlerin gölge yuvaları
/** Canlıların zemini: ayak, pati, teker ve gölge lekesi yolun kaplamasına (Ground.cover) ve basamağın kendisine basar. */
export function createFloor(ground) {
  const info = {};
  // Merdivende katı yüzey teker izidir, basamağın üstünde kalır: ayak basamağa basar, son beşte ikisinde öbür basamağa yükselir
  const tread = (s, x, z) => { const q = Math.max(0, ((x - s.x) * s.s + (z - s.z) * s.c + s.hd) / s.run), k = Math.min(Math.floor(q), s.steps - 1), f = k < s.steps - 1 ? Math.max(0, (q - k) * 2.5 - 1.5) : 0; return s.yLow + s.rise * (k + 1 + f * f * (3 - 2 * f)); };
  const crest = (s, x, z) => s.yLow + s.rise * Math.min(s.steps, 1 + Math.max(0, (x - s.x) * s.s + (z - s.z) * s.c + s.hd) / s.run); // basamak burunlarından geçen düzlem
  return { height: (x, z, yMax, out = info) => { const y = ground.height(x, z, yMax, out), s = out.solid; return s?.kind === 2 ? tread(s, x, z) : y + ground.cover(x, z, y); }, /** Yere serilen lekenin yüksekliği: merdivende burunların düzlemidir, leke basamakların içine gömülmez. */ lay: (x, z, yMax) => { const y = ground.height(x, z, yMax, info), s = info.solid; return s?.kind === 2 ? crest(s, x, z) : y + ground.cover(x, z, y); }, collide: (x, z, r, lo, hi, out) => ground.collide(x, z, r, lo, hi, out), normal: (x, z, y, n, e) => ground.normal(x, z, y, n, e) };
}

/** Bütün canlıların ölçüleri ve iki ağın verisi (Rig.cook). n: kaçar tane, V: LOOK. Pişmiş dünyada (pismis.js) hazır gelir. */
function breed(n, V) {
  const soft = new Rig(), hard = new Rig(), many = (k, f) => Array.from({ length: k }, (_, i) => f(i));
  return { people: many(n.people, i => buildPerson(soft, CAST[i], i + 3)), fans: n.fans.map(i => buildFan(soft, LOOKS[i], i)), cats: many(n.cats, i => buildCat(soft, i)), gulls: many(n.gulls, () => buildGull(soft)), doves: many(n.doves, i => buildDove(soft, i)), vans: n.cars ? buildVehicles(hard, n.cars) : [], boats: buildBoats(hard, n.boats), soft: soft.cook(V), hard: hard.cook({ cell: 0.12, far: 0.3 }) };
}

export function createLife({ scene, world, ground: solid, quality = {}, bus = null }) {
  const ground = createFloor(solid);
  const C = COUNT[quality.rich ? 'high' : quality.level] || COUNT.mid, V = LOOK[quality.level] || LOOK.mid, shade = quality.shadows !== false && quality.level !== 'low', r = rng(8), walk = world.walkPaths || [], paths = world.carPaths || [], skin = peopleTexture(quality.level), mat = lifeMaterial(skin);
  const spots = catSpots(ground, walk, C.cats, r), yards = openSpots(ground, walk, 40, rng(19)), { people, fans: crew = [], cats, gulls, doves, vans, boats, soft, hard } = world.takeLife?.() || keep('canli', breed({ people: walk.length && C.people, fans: world.seyirci?.length ? C.fans : [], cats: spots.length, gulls: C.gulls, doves: yards.length && C.doves, cars: paths.length && C.cars, boats: C.boats }, V));
  const A = rigMesh(soft, 'canlilar', mat, { at: V.at, shade }), B = rigMesh(hard, 'araclar', mat, { at: V.at.map(d => d * 2.2), shade }); scene.add(A, B);
  const cues = { n: 0, list: Array.from({ length: 12 }, () => ({ name: '', x: 0, y: 0, z: 0, g: 1 })) };
  const sound = (name, x, y, z, g = 1) => { if (cues.n >= cues.list.length) return; const q = cues.list[cues.n++]; q.name = name; q.x = x; q.y = y; q.z = z; q.g = g; };
  const nP = people.length, nC = cats.length, kadro = nP + nC + vans.length * 5, me = kadro + crew.length + OTHERS, discs = createDiscs(scene, ground, me + 4, V.discs, shade), sight = createFrustum(TURN_ROOM), talk = createTalk({ scene, n: V.talk }); let mated = 0;
  const say = (kind, w, urgent) => talk.say(kind, w.d.voice, w, 1.95 * w.d.scale * (w.d.armUp ? 1.08 : 1), urgent), honk = c => talk.say('kornaci', '', c, c.d.kind === 'dolmus' ? 2.9 : 1.75, true);
  const walkers = createWalkers({ ground, paths: walk, D: people, mesh: A, sound, discs, say, sight }), kitty = createCats({ ground, spots, D: cats, mesh: A, sound, discs, sight, disc0: nP });
  const fans = createFans({ D: crew, crowd: world.seyirci, show: world.showFan || (() => {}), mesh: A, discs, disc0: kadro, sight, say, sound, level: quality.level });
  const quay = world.places?.harbor || { x: 8, y: 2, z: 171 }, perches = [[-9, 5], [-7.4, 6.2], [7, 5.4], [15, 6]].map(([a, b]) => ({ x: quay.x + a, y: quay.y + 1, z: quay.z + b })).filter(p => { const h = ground.height(p.x, p.z, p.y); return h > 0.8 && h < quay.y + 1.2; });
  const flock = createFlock({ ground, spots: yards, D: doves, mesh: A, sound, sight }), sky = createGulls({ ground, D: gulls, mesh: A, sound, perches }), traffic = createTraffic({ ground, paths, D: vans, mesh: B, sound, discs, say: honk, sight, disc0: nP + nC }), sea = createBoats({ D: boats, mesh: B, sight }), pass = createPass({ ground: solid, sound, walkers: walkers.list, cars: traffic.cars });
  const air = { spin: 0, flip: 0, t: 0, top: 0, trick: false, told: false, was: false, mode: 'ride', steps: 0 }, foot = { x: 0, y: 0, z: 0, yaw: 0 }, eye = new THREE.Vector3(1e6, 0, 0); let quiet = 0, bell = false, link = 0; bus?.on('chain', e => { if (e.phase === 'link') link = e.n; }); bus?.on('bell', () => { bell = true; });

  const praise = (P, k) => fans.applaud(P, k, !walkers.applaud(P, k));
  const band = (world.seyirci || []).find(c => c.tip === PARK.saks); let beat = 0; // Maçka'nın çalgıcıları: yakınken hafifçe duyulur
  function play(dt) { beat -= dt; if (beat > 0 || Math.hypot(band.x - eye.x, band.z - eye.z) > 38) return; beat = beat < -0.3 ? 0.29 : beat + 0.29; sound('calgi', band.x, band.y + 1.3, band.z, 1); }
  let near = 18; // m: tek tekerin bir dahaki alkışı
  /** Büyük hareketi oyuncu durumundan sezer: havadayken en büyük değerleri tutar, iniş anında tartar. */
  function watch(dt, P) {
    quiet -= dt;
    if (P.airborne) {
      if (!air.was) { air.spin = air.flip = air.t = 0; air.top = P.pos.y; air.trick = air.told = false; } air.was = true; if (P.trick && P.trick.k > 0.6) air.trick = true;
      air.spin = Math.max(air.spin, Math.abs(P.spin || 0)); air.flip = Math.max(air.flip, Math.abs(P.flip || 0)); air.t = Math.max(air.t, P.airTime || 0); air.top = Math.max(air.top, P.pos.y);
      if (!air.told && quiet < 0.4 && (air.trick || air.flip > 0.6 || air.spin > 1.2 || air.t > 0.55)) { const a = fans.gaze(P), b = P.mode === 'ride' && walkers.gaze(P); air.told = P.mode !== 'ride' || a || b; }
    } else if (air.was) {
      air.was = false; flock.startle(P); const p = (air.flip > 5 ? 0.6 : 0) + (air.spin > 2.6 ? 0.4 : 0) + (air.trick ? 0.3 : 0) + Math.max(0, air.t - 0.6) * 0.5 + Math.max(0, air.top - P.pos.y - 2) * 0.12 + Math.min(0.7, link * 0.12), go = link > 2 ? 1.2 : 0; link = 0; // uzayan zinciri gören her inişte coşar
      if (P.mode === 'ride' && quiet < go && p > 0.22) { quiet = 2.5; praise(P, Math.min(1, p)); }
    }
    const n = P.stair?.on ? P.stair.n : 0; if (!n && air.steps > 14 && P.mode === 'ride' && quiet < 0) { quiet = 2.5; praise(P, Math.min(0.6, air.steps / 60)); } air.steps = n; // uzun merdiveni inen de alkış alır
    const W = P.wheelie; if (!W?.on) near = 18; else if (W.m > near) { near += 30; if (quiet < 0) { quiet = 2; praise(P, Math.min(0.9, 0.25 + W.m / 120)); } } // tek tekeri görenler ona döner, uzadıkça coşar
    if (P.mode === 'crash' && air.mode !== 'crash') fans.pity(P, !walkers.pity(P)); air.mode = P.mode;
  }
  /**
   * Sürücünün altındaki lekeler. Gerçek gölgeler açıkken de dururlar: yapının gölgesine giren bisikletin kendi gölgesi yoktur, leke onu yere oturtur. Yumuşak olanı gölgedir: boyu tall kadar olanın güneşin tersine uzanan gölgesi; havadayken iniş yerini gösterir. Dar olanı ayakları (yatan bisikleti) yere
   * oturtur, yerden kesilince silinir. w: gölgenin yarı eni, w1, l1: dar lekenin yarı boyutları (0: yok), u: yana kayma (m), dark: koyuluk çarpanı.
   */
  function stain(i, q, yaw, tall, w, w1, l1, k = 1, u = 0, dark = 1) { foot.x = q.x + Math.cos(yaw) * u; foot.z = q.z - Math.sin(yaw) * u; foot.y = ground.lay(foot.x, foot.z, q.y + 0.4); foot.yaw = yaw; const up = Math.max(0, q.y - foot.y); discs.cast(i, foot, tall, w, k * Math.max(0.35, 1 - up * 0.12), 0, up, dark); if (w1) discs.put(i + 1, foot, w1, l1, k * (1 - up / 1.2), 0, dark); }
  /** Binerken dar leke ikiye bölünür: ön ve arka tekerin değdiği yer. Ortada tek leke, tekerleri havada gösteriyordu. */
  function treads(q, yaw, pitch = 0) { for (let e = 0; e < 2; e++) { const f = e ? -0.55 : 0.6; foot.x = q.x + Math.sin(yaw) * f; foot.z = q.z + Math.cos(yaw) * f; foot.y = ground.lay(foot.x, foot.z, q.y + 0.6); foot.yaw = yaw; discs.put(me + 1 + e, foot, 0.2, 0.5, 1 - Math.max(0, q.y + f * Math.sin(pitch) - foot.y) / 0.8, 0, 1.4); } }
  /** Gölgenin yanındaki yumuşak leke: bisikletin altına gökyüzü az gelir. */
  function under(q, yaw, i = me) { foot.x = q.x; foot.z = q.z; foot.y = ground.lay(q.x, q.z, q.y + 0.4); foot.yaw = yaw; discs.put(i, foot, 0.42, 1.05, 1 - Math.max(0, q.y - foot.y) / 1.4, 0, 0.5); }
  /** Bisikletin gölgesi güneşi yandan alınca geniş, boydan alınca dardır. */
  const girth = yaw => 0.38 + 0.3 * Math.abs(Math.sin(yaw - Math.atan2(SHARED.uSunDir.value.x, SHARED.uSunDir.value.z)));
  /** fallen: düşen sürücünün gövdesi. Sürücüden ayrılan bisikletin kendi lekesi olur: gölge penceresi onunla gittiği için gölgeli ayarda da. */
  function blob(P, fallen) {
    const real = quality.shadows || quality.level === 'low' && !quality.lean, ride = P.mode === 'ride', walk = P.mode === 'walk', body = !ride && !walk && fallen || P.pos, bike = walk ? P.bikePos : P.pos, apart = ride ? 0 : Math.hypot(body.x - bike.x, body.z - bike.z), own = real ? Math.min(1, (apart - 2.3) / 0.4) : 1;
    if (ride && real) { under(body, P.yaw); treads(body, P.yaw, P.pitch); } else if (real) { discs.drop(me); discs.drop(me + 1); } else if (ride) { stain(me, body, P.yaw, 1.7, girth(P.yaw), 0, 0); treads(body, P.yaw, P.pitch); under(body, P.yaw, me + 3); } else if (walk) stain(me, body, P.yaw, 1.8, 0.32, 0.26, 0.24); else stain(me, body, P.yaw, 0.6, 0.56, 0.42, 0.42);
    if (ride || own <= 0) { if (!ride) discs.drop(me + 2); if (!ride || real) discs.drop(me + 3); } else if (walk) stain(me + 2, bike, P.bikeYaw, 1, girth(P.bikeYaw), 0.17, 1, own); else stain(me + 2, bike, P.yaw, 0.5, 0.7, 0.5, 0.85, own, Math.sin(P.lean || 0) * 0.45, (real ? 0.6 : 1) * (1 - 0.75 * Math.abs(Math.sin(P.pitch || 0)))); // güneşte duran basamakta kara delik gibi görünmesin; burnunun üstünde dikilen bisiklet yere az gölge düşürür; devrilen bisiklet teker çizgisinin yalnız bir yanındadır
  }
  /** Birlikte sürenlerin gölgesi (game/others.js view.others): bisikletin altında tek leke, gölge haritası yoksa güneşin tersine uzanır. */
  let tour = 0; function mates(list) {
    if (!list && !mated) return; mated = list ? list.length : 0; tour++; for (let i = 0; i < OTHERS; i++) {
      const q = list?.[i], j = me - OTHERS + i; if (!q || q.k <= 0.05) { discs.drop(j); continue; } const far = Math.hypot(q.x - eye.x, q.z - eye.z); foot.x = q.x; foot.z = q.z; if (far < 9 || (tour + i) % 4 === 0 || !(Math.abs(q.gap) < 9)) q.gap = q.y - ground.lay(q.x, q.z, q.y + 0.4); /* yerden yüksekliği: uzaktakinde dört karede bir ölçülür */ foot.y = q.y - q.gap; foot.yaw = q.yaw; const up = Math.max(0, q.gap);
      if (quality.shadows) discs.put(j, foot, 0.46, q.ride ? 1.05 : 0.5, q.k * (1 - up / 4), far, 0.85); else discs.cast(j, foot, 1.7, girth(q.yaw), q.k * Math.max(0.35, 1 - up * 0.12), far, up);
    }
  }
  return {
    /** Doku çözülünce biten söz: yükleme ekranı bunu bekler. */ ready: skin.ready,
    walkers, fans, cats: kitty, gulls: sky, flock, traffic, boats: sea, talk, cues, meshes: [A, B],
    stats: { people: nP, cats: nC, gulls: gulls.length, doves: doves.length, cars: vans.length, boats: boats.length, tris: A.tris + B.tris },
    /** Yük: 2 tam kadro, 1 dörtte üçü, 0 yarısı. Kimse göz önünde kaybolmaz ya da belirmez: gözden uzaktayken çekilir ve döner. */
    setDetail(k) { const f = [0.5, 0.75, 1][k] ?? 1; walkers.limit = Math.ceil(nP * f); fans.limit = Math.ceil(crew.length * f); kitty.limit = Math.ceil(nC * f); sky.limit = Math.ceil(gulls.length * f); flock.limit = Math.ceil(doves.length * f); },
    update(dt, view) {
      const P = view.player, cam = view.camera, cut = eye.distanceToSquared(cam.position) > 36; // kamera sıçradı (yeniden doğma, ışınlanma, sinema kesmesi): sırasını bekleyenler de bu karede yerini alır
      view.cues = cues; dt = cut ? 0.1 : Math.min(dt, 0.1); eye.copy(cam.position); if (cut) for (const q of [...walkers.list, ...kitty.cats]) { q.gone = false; q.beat = 0; } sight.update(cam); blob(P, view.fallen); mates(view.others); if (bell) { bell = false; walkers.bell(P); } watch(dt, P); if (band) play(dt);
      walkers.update(dt, P, cam, traffic); { const e = cam.matrixWorld.elements, n = Math.hypot(e[8], e[10]) || 1; fans.fx = -e[8] / n; fans.fz = -e[10] / n; } fans.update(dt, P, cam.position, cut); traffic.update(dt, P, walkers.list, cam.position); kitty.update(dt, P, cam.position); flock.update(dt, P, cam.position); sky.update(dt, P, cam.position, view.time || 0); sea.update(dt, cam.position); talk.fast = P.speed > 6; talk.update(dt, cam.position, cam.fov); view.wall = pass.update(dt, P);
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
    if (y < y0 - 0.3 || y < 1) continue; ground.collide(x, z, 0.42, y + 0.15, y + 0.6, col); if (col.hit) continue; ground.collide(x, z, 0.85, y + 0.2, y + 0.6, col); if (!col.hit && y < y0 + 0.3) continue; const yaw = col.hit ? Math.atan2(col.nx, col.nz) : undefined; /* sırtı duvara */ if (Math.abs(ground.height(x + 0.25, z, y + 0.3) - y) + Math.abs(ground.height(x, z + 0.25, y + 0.3) - y) > 0.1) continue; if (out.some(q => Math.hypot(q.x - x, q.z - z) < 16)) continue; out.push({ x, y, z, yaw });
  } return out;
}

/** Ayak altı temas gölgesi. Canlı başına sabit bir yuva, tek InstancedMesh; yalnız yeri değişen yazılır. reach: görünme uzaklığı (m), shade: gerçek gölgeler açık mı (canlılar gölge haritasına giriyor). */
function createDiscs(scene, ground, max, reach, shade) {
  const S = 64, data = new Uint8Array(S * S * 8), side = (v, a) => { const t = Math.min(1, Math.max(0, (Math.abs(v) - a) / (1 - a))); return 1 - t * t * (3 - 2 * t); };
  for (let i = 0; i < S * S; i++) { const x = (i % S) / (S - 1) * 2 - 1, y = Math.floor(i / S) / (S - 1) * 2 - 1, d = Math.min(1, Math.hypot(x, y)), k = (i + Math.floor(i / S) * S) * 4; data[k + 3] = 255 * Math.pow(1 - d, 1.5) * 0.62; data[k + S * 4 + 3] = 255 * side(x, 0.6) * side(y, 0.72) * 0.8; } // solda ayak ve teker lekesi, sağda araç altı: gövdenin gölgelediği yuvarlak köşeli dikdörtgen
  const tex = new THREE.DataTexture(data, S * 2, S); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
  const ink = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vT; void main() { vT = vec3( uv, length( instanceMatrix[ 1 ].xyz ) ); vT.x *= .5; if ( vT.z > 2. ) vT.xz += vec2( .5, -2. ); gl_Position = projectionMatrix * viewMatrix * ( instanceMatrix * vec4( position, 1. ) ); }', // lekenin kalınlığı yoktur: matrisin y ölçeği koyuluğunu taşır, 2 fazlası araç altı demektir
    fragmentShader: 'precision mediump float; varying vec3 vT; uniform sampler2D map; void main() { gl_FragColor = vec4( .055, .06, .09, texture2D( map, vT.xy ).a * vT.z ); }', // düz koyuluk: ışık, sis ve ton eğrisi sorulmaz
  }), m = new THREE.InstancedMesh(g, ink, Math.max(1, max));
  m.name = 'temas'; m.frustumCulled = false; m.renderOrder = 1; m.matrixAutoUpdate = false; m.raycast = () => {}; scene.add(m);
  const out = m.instanceMatrix.array.fill(0), N = { x: 0, y: 1, z: 0 }, far1 = { x: 0, y: 0, z: 0, yaw: 0 }, at = new Float32Array(max * 5).fill(1e9), on = new Uint8Array(max); let changed = true, n = 0; // at: normalin ölçüldüğü yer (x, z) ve normal
  const discs = {
    /** o: { x, y, z, yaw }; aracınki kendi eğimiyle (pitch, bank) ve altındaki tümsek kadar (up) yukarıda serilir. w, d: yarı boyutlar; k: boy payı (0: yok); far: kameraya uzaklık; dark: koyuluk çarpanı (+2: araç altı lekesi). */
    put(i, o, w, d, k, far, dark = 1) {
      if (k <= 0.05 || far > reach) return discs.drop(i); let { pitch, bank, up = 0 } = o;
      if (bank === undefined) {
        const j = i * 5; if ((o.x - at[j]) ** 2 + (o.z - at[j + 1]) ** 2 > 0.03) { ground.normal(o.x, o.z, o.y + 0.35, N, 0.18); const q = N.y < 0.8 ? 0.5 : 1; at[j] = o.x; at[j + 1] = o.z; at[j + 2] = N.x * q; at[j + 3] = N.y; at[j + 4] = N.z * q; }
        const s = Math.sin(o.yaw), c = Math.cos(o.yaw), nx = at[j + 2], ny = at[j + 3], nz = at[j + 4]; pitch = Math.atan2(nx * s + nz * c, ny); bank = -Math.atan2(nx * c - nz * s, ny);
      }
      if (!on[i]) { on[i] = 1; n++; } changed = true;
      ROOT[0] = o.x; ROOT[1] = o.y + 0.018 + up; ROOT[2] = o.z; ROOT[3] = o.yaw; ROOT[4] = pitch; ROOT[5] = bank; ROOT[6] = w * (0.7 + 0.3 * k); ROOT[7] = dark; ROOT[8] = d * (0.7 + 0.3 * k); root(out, i * 16);
    },
    /** Boyu tall olanın gölgesi: gölge haritası yoksa güneşin tersine uzanan yumuşak elips, varsa yalnız ayak altı lekesi. w: yarı en; up: yerden yüksekliği (havada gölge altına toplanır, iniş yerini gösterir). */
    cast(i, o, tall, w, k, far, up = 0, dark = 1) {
      if (shade) return discs.put(i, o, w, w * 0.87, k, far, dark); if (k <= 0.05 || far > reach) return discs.drop(i);
      const s = SHARED.uSunDir.value, flat = Math.hypot(s.x, s.z) || 1, l = Math.max(w, tall * Math.min(1.5, flat / Math.max(s.y, 0.2)) / 2), kay = l * 0.6 * Math.max(0, 1 - up); far1.x = o.x - s.x / flat * kay; far1.z = o.z - s.z / flat * kay; far1.yaw = Math.atan2(s.x, s.z);
      far1.y = ground.lay(far1.x, far1.z, o.y + 0.5); if (Math.abs(far1.y - o.y) > 0.2 + kay * 0.7) { far1.x = o.x; far1.y = o.y; far1.z = o.z; } discs.put(i, far1, w, l, k, far, 0.66 * dark); // set kenarında gölge alt terasa atlamaz
    },
    drop(i) { if (on[i]) { on[i] = 0; n--; out.fill(0, i * 16, i * 16 + 16); changed = true; } },
    end() { m.visible = n > 0; if (changed) { m.instanceMatrix.needsUpdate = true; changed = false; } },
  }; return discs;
}
