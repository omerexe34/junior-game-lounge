import { LINES, SUMMIT } from './mountain-lines.js';
import { PARK, pitY } from './mountain-park-plan.js';
import { OLIVES, MILL, FARM } from './mountain-olive-plan.js';
import { KONTEYNER, parkSpot } from './mountain-park.js';
/** Oyun verisi: transferler, yarışlar, puan bölgeleri, teslimatlar, simitler, duraklar. Hepsi hat geometrisinden hesaplanır. */
const J = (T, k) => typeof k === 'number' ? T.jumps[k] : T.jumps.find(j => j.key === k);
/** Kalkış kutusu dudağın son 2.6 metresi; iniş kutusu omuz ile tasarım hızının indiği noktanın ortasındadır (inBox dikey payı yamaçta ~±2.6 m bırakır). */
const jump = (T, k, id, name, desc, difficulty, min = 0.8) => {
  const j = J(T, k), a = T.point(j.sL - 1.1, 0, 0), b = T.point(j.sL + (j.xk + j.xLand) / 2, 0, 0), w = T.half(j.sL - 0.5) * 2; return { id: 'dag_' + id, name, desc, difficulty, minSpeed: Math.round(j.v * min * 10) / 10, from: { ...a, w: w + 0.6, d: 4 }, to: { ...b, w: T.half(j.sK + 2) * 2 + 1, d: 6.5 } };
};
const race = (T, id, name, desc, times, gap, s0, s1) => { const n = Math.round((s1 - s0) / gap), points = []; for (let i = 0; i <= n; i++) { let s = s0 + (s1 - s0) * i / n; const j = T.jumps.find(q => s > q.sL - 3 && s < q.sK + 3); if (j) s = s - j.sL < j.sK - s ? j.sL - 3.5 : j.sK + 4; points.push({ ...T.point(s, 0, 0), w: T.half(s) * 2 + 2.4 }); } return { id: 'dag_' + id, name, desc, points, times }; };
export function mountainData(ground) {
  const { cam, sarikiz, kaz, road } = LINES, P = PARK, on = (x, z, up = 0) => ({ x, y: ground.height(x, z) + up, z }), T = (Tr, s, u = 0, up = 0) => { const p = Tr.point(s, u, 0); return { x: p.x, y: ground.height(p.x, p.z, p.y + 1.2) + up, z: p.z }; }, fly = (Tr, k, up = 1.7) => { const j = J(Tr, k), q = Tr.point((j.sL + j.sK) / 2, 0, 0); return { x: q.x, y: Math.max(j.lipY, j.yk) + up, z: q.z }; };
  const K = KONTEYNER, yB = pitY(-69.1) + 1.45 + 2.59, spot = parkSpot();
  const transfers = [
    jump(kaz, 'merdivenKopru', 'kopru', 'Kütük İskele', 'Yarım kalan köprüden toprağa', 2),
    jump(kaz, 'dam', 'dam', 'Ağıl Damı', 'Ağılın damından aşağı', 4),
    jump(kaz, 'kutukGap', 'kutuk', 'Kütük Boşluğu', 'İki kütük duvar, arası boş', 4),
    jump(kaz, 'yolGap', 'yol', 'Servis Yolu Üstü', 'Servis yolunun üstünden', 5),
    jump(kaz, 'kopruDrop', 'altgecit', 'Köprü Sonu', 'Köprüyle yolu geç, ucundan atla', 3),
    jump(kaz, 'hip', 'hip', 'Kaz Dönüşü', 'Havada dön, yan yamaca in', 4),
    jump(sarikiz, 'kayaDrop', 'kaya', 'Sarıkız Kayası', 'Kayadan aşağıdaki toprağa', 3),
    jump(sarikiz, 'kokStep', 'kok', 'Kök Aşımı', 'Köklerin üstünden sırta', 4),
    jump(sarikiz, 'ahsapDrop', 'ikimetre', 'İki Metre', 'İki metreden uzun inişe', 4),
    jump(sarikiz, 'sonDrop', 'son', 'Son Taş', 'Bitişten önceki taştan aşağı', 3),
    jump(P.buyuk, 'devTable', 'devtable', 'Ocak Isınması', 'Tepesi düz, kısa kalsan da olur', 2),
    jump(P.buyuk, 'devGap', 'devgap', 'Birinci Dev', 'Arası boş, kuleden pedalla', 4), jump(P.buyuk, 'devGap2', 'devgap2', 'İkinci Dev', 'Birinciden çıkan hızla', 5),
    jump(P.buyuk, 'parkHip', 'parkhip', 'Sıranın Sonu', 'Son büyük rampa, inişi geniş', 4),
    jump(P.dropKucuk, 0, 'drop1', 'Bir Metre', 'İlk drop, bir metreden toprağa', 1), jump(P.dropOrta, 0, 'drop2', 'Ocak Dropu', 'İki metreden sarı toprağa', 3), jump(P.dropBuyuk, 0, 'drop3', 'Üç Buçuk', 'Üç buçuk metreden aşağı', 5),
    jump(P.mega, 0, 'mega', 'Dev Rampa', 'Bike parkın en uzun atlayışı', 5),
    { id: 'dag_konteyner', name: 'Konteynerden Konteynere', desc: 'Üsttekinden alttakine, arası boş', difficulty: 4, minSpeed: 8.4, from: { x: K.x, y: K.top, z: K.from.z - 1.1, yaw: 0, w: 2.6, d: 4 }, to: { x: K.x, y: yB, z: -69, yaw: 0, w: 2.6, d: 6.6 } },
    { id: 'dag_atlagel', name: 'Atla Gel', desc: 'Konteynerin ucundan toprağa', difficulty: 2, minSpeed: 5, from: { x: K.x, y: yB, z: K.to.z - 1.1, yaw: 0, w: 2.6, d: 4 }, to: { x: K.x, y: ground.height(K.x, -59.2, yB), z: -59.2, yaw: 0, w: 3.6, d: 9 } },
    jump(OLIVES.patika, 'harimDrop', 'harim', 'Harım Duvarı', 'Taş duvardan alt terasa', 2), jump(OLIVES.patika, 'terasGap', 'teras', 'Terastan Terasa', 'Üst terastan alt terasa', 3),
  ];
  const races = [
    race(cam, 'cam', 'Çam Hattı', 'Uzun, akıcı, yatık virajlı', { gold: 96, silver: 108, bronze: 125 }, 25, 8, cam.length - 6), race(sarikiz, 'sarikiz', 'Sarıkız DH', 'Dik, taşlı, köklü', { gold: 36, silver: 42, bronze: 52 }, 20, 6, sarikiz.length - 6),
    race(kaz, 'kaz', 'Kaz Uçuran', 'Köprü, dam, yol üstü atlayış', { gold: 46, silver: 52, bronze: 62 }, 21, 6, kaz.length - 6), race(P.kucuk, 'slalom', 'Park Slalomu', 'Altı yatık viraj, bir atlayış', { gold: 17, silver: 20, bronze: 25 }, 14, 4, P.kucuk.length - 6),
  ];
  const scoreZones = [
    { id: 'dag_ocak', name: 'Büyük Sıra', ...T(P.buyuk, 78), r: 48, target: { bronze: 1200, silver: 3000, gold: 6500 } }, { id: 'dag_pump', name: 'Pump Çukuru', x: 178, y: pitY(-34), z: -34, r: 26, target: { bronze: 700, silver: 1800, gold: 4000 } }, { id: 'dag_kaz', name: 'Kaz Uçuran Ortası', ...T(kaz, 285), r: 55, target: { bronze: 1500, silver: 3500, gold: 7500 } },
  ];
  const deliveries = [{ id: 'dag_t_zirve', name: 'Zirve Çay Ocağı', ...on(-7, -516.4) }, { id: 'dag_t_bag', name: 'Nafia’nın Bağı', ...on(FARM.x, FARM.z - 4) }, { id: 'dag_t_degirmen', name: 'Değirmen Tepesi', ...on(MILL.x + 5, MILL.z) }, { id: 'dag_t_ocak', name: 'Ocak Büfe', ...on(169, -58.9) }];
  const simit = [fly(cam, 2), fly(cam, 8), T(cam, 470, 0, 0.9), fly(kaz, 'dam'), fly(kaz, 'yolGap', 2), fly(kaz, 'hip'), fly(sarikiz, 'kokStep'), T(sarikiz, 150, 0, 0.9), fly(P.buyuk, 'devGap2'), fly(P.mega, 0, 3), { x: K.x, y: K.top + 1, z: -71.8 - 2.3 }, { x: 175, y: pitY(-28) + 1.1, z: -29 }, { x: -14, y: SUMMIT.y + 1.08, z: -490 }, on(MILL.x + 3, MILL.z - 7, 0.9), fly(OLIVES.patika, 'terasGap'), on(FARM.x + 1, FARM.z - 1, 0.9)];
  const zones = [{ name: 'Sarıkız Zirvesi', x: 0, z: -506, r: 34 }, { name: 'Çam Ormanı', x: -130, z: -390, r: 105 }, { name: 'Kaz Uçuran', x: 75, z: -350, r: 90 }, { name: 'Parkur Meydanı', x: 0, z: -166, r: 28 }, { name: 'Taş Ocağı Bike Park', x: 224, z: -48, r: 78 }, { name: 'Zeytinlik', x: -225, z: 20, r: 78 }, { name: 'Değirmen Tepesi', x: MILL.x, z: MILL.z, r: 26 }];
  // Servis yolu: sağdan gidiş; zirvede ve kapının dışında araç önce sağa açılır, geniş bir halkayla geri döner
  const LANE = 1.45, TURN = 4.5, WIDE = 1, OPEN = 10.5, loop = [], n = Math.round((road.length - 21) / 4.5), lane = i => 6.5 + (road.length - 21) * i / n, ease = t => t * t * (3 - 2 * t);
  /** Halkanın ortası (cx, cz), geliş yönü (hx, hz); geliş şeridi o yönün sağındadır. */
  const turn = (cx, cz, hx, hz) => {
    const top = ground.height(cx, cz) + 1.5, put = (ahead, right) => { const x = cx + hx * ahead - hz * right, z = cz + hz * ahead + hx * right; loop.push({ x, y: ground.height(x, z, top), z }); };
    for (let k = 1; k < 7; k++) put(OPEN * (k / 7 - 1), LANE + (TURN + WIDE - LANE) * ease(k / 7));
    for (let k = 0; k <= 9; k++) put(TURN * Math.sin(k * Math.PI / 9), WIDE + TURN * Math.cos(k * Math.PI / 9));
    for (let k = 6; k > 0; k--) put(OPEN * (k / 7 - 1), -LANE - (TURN - WIDE - LANE) * ease(k / 7));
  };
  for (let i = 0; i <= n; i++) loop.push(T(road, lane(i), -LANE)); turn(26, -508.96, -1, 0);
  for (let i = n; i >= 0; i--) loop.push(T(road, lane(i), LANE)); turn(0, -131, 0, 1);
  const at = (x, z, yaw) => ({ ...on(x, z), yaw });
  return {
    places: { summit: { ...at(15, -513, -Math.PI / 2), name: 'Sarıkız Zirvesi' }, park: { ...at(spot.x, spot.z, spot.yaw), name: 'Taş Ocağı Bike Park' } }, transfers, races, scoreZones, deliveries, simit, zones, walkPaths: [], carPaths: [{ closed: true, points: loop }],
    shuttleStops: [{ id: 'zirve', name: 'Sarıkız Zirvesi', ...at(15, -513, -Math.PI / 2) }, { id: 'park', name: 'Taş Ocağı Bike Park', ...at(spot.x, spot.z, spot.yaw) }],
  };
}
