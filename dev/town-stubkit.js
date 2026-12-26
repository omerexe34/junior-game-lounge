import * as THREE from 'three';
/** Kitin yerine geçen küçük vekil: testlerde ve kit.js hazır değilken kullanılır. Çarpışma sözleşmesi aynıdır. */
export function createStubKit({ batch, ground }) {
  const box = (o, w, h, d, mat, color, noTop) => { const y0 = o.y; ground.addBox({ x: o.x, z: o.z, w, d, y0, y1: y0 + h, yaw: o.yaw || 0, mat: 'wood', noTop }); batch.box({ x: o.x, z: o.z, w, d, y0, y1: y0 + h, yaw: o.yaw || 0, mat, color }); };
  const S = { lamp: [0.16, 4, 0.16], bench: [1.7, 0.45, 0.5], planter: [1.2, 0.5, 0.5], pot: [0.5, 0.6, 0.5], bin: [0.5, 1, 0.5], cafeTable: [1.7, 0.75, 1.7], umbrella: [0.1, 2.5, 0.1], stall: [2.4, 2.3, 1.4], crate: [0.6, 0.4, 0.5], barrel: [0.6, 0.9, 0.6], bollard: [0.3, 0.6, 0.3], arch: [0.1, 0.1, 0.1], fountain: [2, 1.4, 2], well: [1.4, 1, 1.4], tree: [0.4, 4, 0.4], car: [1.8, 1.45, 4], scooter: [0.6, 1.1, 1.7], boat: [2.4, 1, 7], net: [3, 0.1, 2], sign: [0.1, 2.4, 0.1], streetSign: [0.08, 2.4, 0.08], clockTower: [4, 14, 4], windmill: [6, 9, 6], kiosk: [3, 2.8, 3], pergola: [0.1, 2.6, 0.1], awning: [0.1, 0.1, 0.1], flag: [0.1, 6, 0.1], shuttleVan: [2, 2.4, 5.2], container: [2.4, 2.6, 6], billboard: [0.2, 4, 0.2] };
  const kit = { flush() {}, update() {}, laundry() {}, cable() {} };
  for (const k in S) kit[k] = o => box(o, ...[S[k][0], S[k][1], S[k][2]], 'paint', k === 'tree' ? '#3f7a3c' : '#c8502b', k === 'lamp');
  kit.railing = ({ from: a, to: b, h = 0.9 }) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]); ground.addBox({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: 0.06, d: L, y0: a[1], y1: a[1] + h, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), noTop: true }); batch.box({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: 0.06, d: L, y0: a[1] + h - 0.08, y1: a[1] + h, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), mat: 'metal' }); };
  kit.wall = ({ from: a, to: b, h, t = 0.3 }) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), q = { x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: t, d: L, y0: a[1], y1: a[1] + h, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) }; ground.addBox(q); batch.box({ ...q, mat: 'stoneWall' }); };
  kit.kicker = ({ x, y, z, w, d, h, yaw = 0, curve = 0.5 }) => { const ys = []; for (let i = 0; i <= 8; i++) ys.push(y + h * Math.pow(i / 8, 1 + curve)); ground.addProfile({ x, z, w, d, y0: y - 0.3, ys, yaw, mat: 'wood' }); batch.box({ x, z, w, d, y0: y, y1: y + h * 0.6, yaw, mat: 'plank' }); };
  kit.ramp = kit.kicker; kit.perch = ({ x, y, z, w, d, yaw = 0, fall = 0.478 }) => { ground.addBox({ x, z, w, d, y0: y - d * fall - 0.4, y1: y, yaw, mat: 'wood' }); batch.box({ x, z, w, d, y0: y - 0.2, y1: y, yaw, mat: 'plank' }); };
  kit.house = o => {
    const { x, y, z, w, d, floors = 2, yaw = 0, foundation = 1.5, roof = 'gable' } = o, eave = y + floors * 3;
    ground.addBox({ x, z, w, d, y0: y - foundation, y1: eave, yaw, mat: 'stone' });
    batch.box({ x, z, w, d, y0: y - foundation, y1: eave, yaw, mat: o.wall || 'plaster', color: o.color || '#fff', top: roof === 'flat' ? 'concrete' : false });
    let ridge = eave; const ph = o.parapet ?? 0.25;
    if (roof !== 'flat') { ridge = eave + 0.4 * (d / 2 + 0.35); ground.addProfile({ x, z, w: w + 0.24, d: d + 0.7, y0: eave - 0.14, ys: [eave, ridge, eave], yaw, mat: 'tile' }); const g = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1); g.rotateY(Math.PI / 4); g.computeVertexNormals(); batch.geo(g, 'roofTile', new THREE.Matrix4().compose(new THREE.Vector3(x, (eave + ridge) / 2, z), new THREE.Quaternion(), new THREE.Vector3((w + 0.3) / 1.414, ridge - eave, (d + 0.7) / 1.414))); }
    else if (ph) for (const [cx, cz, pw, pd] of [[0, d / 2 - 0.1, w, 0.2], [0, -d / 2 + 0.1, w, 0.2], [w / 2 - 0.1, 0, 0.2, d], [-w / 2 + 0.1, 0, 0.2, d]]) ground.addBox({ x: x + cx, z: z + cz, w: pw, d: pd, y0: eave, y1: eave + ph });
    return { eaveY: eave, ridgeY: ridge, topY: ridge };
  };
  // Yarış (kit-race.js): katı parçaların ayak izi ve yarış süsünün okuduğu dönüşler
  const loc = (o, x, z) => { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0); return { ...o, x: o.x + x * c + z * s, z: o.z - x * s + z * c }; };
  Object.assign(kit, { fan: () => 0, barrier: o => box(o, 2.3, 1.06, 0.1, 'metal', '#aeb4b6', true), hay: o => box(o, 1, 0.46, 0.5, 'plaster', '#dfbb62'), foam: o => box(o, 1.5, 0.98, 0.5, 'paint', '#1747a6'), photographer: o => box(o, 0.5, 1.1, 0.6, 'paint', '#ff7a1a', true), tent: o => box(loc(o, 0, -0.42), 1.9, 0.78, 0.65, 'paint', '#f4f1e8'),
    startGate: o => { for (const e of [1, -1]) box(loc(o, e * (o.w / 2 + 0.5), 0), 1.2, 4.8, 1.2, 'paint', '#f6efe0', true); return { header: [o.w / 2, 4.6, 1], pole: 7.7 }; }, finishArch: o => { for (const e of [1, -1]) box(loc(o, e * 5.2, 0), 1.1, 5, 1.1, 'paint', '#e8402c', true); },
    grandstand: o => { for (const i of [0, 1, 2]) box(loc(o, 0, -i * 0.78 - 0.36), o.l, 0.42 + i * 0.4, 0.84, 'paint', '#173a6b'); return { seats: [[0, 0.42, -0.3]], back: [-2.47, 2.16, o.l] }; }, podium: o => box(o, 3.1, 0.6, 0.8, 'paint', '#ffb21c') });
  return new Proxy(kit, { get: (t, k) => t[k] || (() => {}) });
}
