// Arayüz denemeleri için sahte dünya, harita ve sahne. Kayıt ve görevler gerçek modüllerdir.
import * as THREE from 'three';
import { rng } from '../src/core/math.js';
import { BOUNDS, baseHeight } from '../src/world/layout.js';
import { Ground } from '../src/core/ground.js';

const NAMES = ['Kuyulu Çıkmaz', 'Fırın damı', 'Çift basamak', 'Liman duvarı', 'Şadırvan boşluğu', 'Begonvil aralığı', 'Minare sokağı', 'Kör dönüş', 'Zeytin çatlağı', 'Balıkçı atlayışı', 'Saat kulesi', 'Uzun İğde', 'Değirmen düşüşü', 'Kiremit yolu', 'Üç teras', 'Ihlamur geçidi', 'Eski gümrük', 'Son basamak'];
export function stubWorld() {
  const r = rng(7), P = (x, z, o = {}) => ({ x, z, y: Math.max(0, baseHeight(x, z)), yaw: 0, ...o });
  return {
    spawn: P(10, -40), places: { shop: P(-30, 20, { name: 'Usta Bisiklet' }), garage: P(35, -20, { name: 'Garajın' }), cafe: P(0, 60, { name: 'Çınar Kahvesi' }), simitci: P(48, 74, { name: 'Simitçi' }) },
    transfers: NAMES.map((name, i) => { const f = P(r.range(-130, 120), r.range(-120, 160), { w: 3, d: 2 }); return { id: 'tr' + i, name, desc: 'Terastan karşı merdivenin sahanlığına.', difficulty: 1 + i % 5, reward: 150 + 120 * (i % 5), from: f, to: P(f.x + 7, f.z + 3, { w: 3, d: 4 }), minSpeed: 7 + i % 5 }; }),
    races: ['Kasaba inişi', 'Limana kadar', 'Çamlık DH', 'Ocak turu'].map((name, i) => ({ id: 'r' + i, name, desc: ['Tepeden iskeleye, sadece merdiven.', 'Dar sokaklar, çok viraj.', 'Zirveden aşağı, nefes yok.', 'Bike parkta iki tur.'][i], points: [0, 1, 2].map(k => P([10, -60, 40, 220][i] + k * 10, [-120, 0, -480, -40][i] + k * 25, { w: 5 })), times: { gold: 52 + i * 11, silver: 60 + i * 12, bronze: 75 + i * 14 } })),
    scoreZones: ['İskele Meydanı', 'Taş Ocağı', 'Yukarı Çeşme'].map((name, i) => ({ id: 'z' + i, name, ...P([20, 215, -70][i], [150, -30, -60][i]), r: 22, target: { bronze: 1500, silver: 4000, gold: 9000 } })),
    deliveries: [0, 1, 2, 3, 4].map(i => ({ id: 'd' + i, name: ['Hatice Teyze', 'Berber Nuri', 'Pansiyon', 'Balıkhane', 'Okul kapısı'][i], ...P(-100 + i * 45, 100 - i * 40) })),
    simit: Array.from({ length: 30 }, () => P(r.range(-140, 280), r.range(-400, 170))), shuttleStops: ['Liman', 'Orta Durak', 'Tepe', 'Zirve', 'Taş Ocağı Park'].map((name, i) => ({ id: ['liman', 'orta', 'tepe', 'zirve', 'park'][i], name, ...P([0, -40, 5, 20, 170][i], [165, 40, -128, -500, -45][i]) })),
    zones: [['Liman', 10, 160], ['Çarşı', -10, 60], ['Yukarı Mahalle', 0, -70], ['Çamlık', 20, -330], ['Taş Ocağı', 225, -35], ['Zeytinlik', -230, 40]].map(([name, x, z]) => ({ name, x, z, r: 60 })),
  };
}
export function stubGround() { const g = new Ground(), nx = 5, nz = 5; g.setHeightmap({ x0: -400, z0: -600, cell: 250, nx, nz, data: new Float32Array(nx * nz) }, () => 'stone'); return g; }

/** Kuşbakışı görüntü taklidi. */
export function stubMap() {
  const s = 1.6, W = BOUNDS.x1 - BOUNDS.x0, H = BOUNDS.z1 - BOUNDS.z0, c = document.createElement('canvas'), g = c.getContext('2d'), r = rng(3); c.width = W * s; c.height = H * s; g.scale(s, s); g.translate(-BOUNDS.x0, -BOUNDS.z0);
  for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 5) for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 5) { const y = baseHeight(x, z), n = r() * 8; g.fillStyle = y < 0 ? '#1aa0a6' : y < 2 ? '#e2cfa2' : z < -140 ? `rgb(${92 + n + y / 4},${112 + n + y / 5},62)` : `rgb(${150 + n},${152 + n},92)`; g.fillRect(x, z, 5.2, 5.2); }
  g.strokeStyle = '#d5c8ad'; g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-140 + i * 32, 170); g.lineTo(-120 + i * 29, -130); g.stroke(); g.beginPath(); g.moveTo(-145, 165 - i * 36); g.lineTo(130, 150 - i * 36); g.stroke(); }
  for (let i = 0; i < 420; i++) { const x = r.range(-145, 125), z = r.range(-130, 168); g.fillStyle = r.pick(['#c8602f', '#b85528', '#d47a48', '#efe6d4']); g.fillRect(x, z, r.range(6, 12), r.range(6, 11)); }
  g.strokeStyle = '#a9713c'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, -500); for (let i = 1; i < 14; i++) g.lineTo(20 + Math.sin(i * 1.3) * 90, -500 + i * 28); g.stroke(); return { canvas: c, x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1 };
}
/** Arayüzün arkasında duracak, ışığı ve renkleri gerçeğe benzeyen küçük bir kasaba. */
export function stubScene(scene, camera) {
  const r = rng(5); scene.background = new THREE.Color('#a9d3e6'); scene.fog = new THREE.Fog('#cfe0dd', 60, 190); scene.add(new THREE.HemisphereLight('#cfe6f5', '#c9a071', 1.6)); const sun = new THREE.DirectionalLight('#ffdca8', 3); sun.position.set(30, 30, 12); scene.add(sun);
  const box = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })); m.position.set(x, y + h / 2, z); scene.add(m); };
  box(0, -9.2, 100, 600, 0.2, 240, '#129aa3'); for (let i = 0; i < 26; i++) box(0, -i * 0.32 - 1, 4 + i * 1.1, 7, 1, 1.1, i % 2 ? '#cbb894' : '#d8c6a3'); box(0, -1, -20, 40, 1, 47, '#c4b391');
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const w = r.range(6, 9), h0 = r.range(5, 9), z = -8 + i * 8, y = -Math.max(0, z - 4) * 0.29 - 1; box(s * (4 + w / 2 + r() * 2), y - 3, z, w, h0 + 3, 7, r.pick(['#fbf7ee', '#e9cfa0', '#f3e3c8'])); box(s * (4 + w / 2 + 1), y + h0, z, w + 1.4, 0.6, 8, '#c25a34'); for (let k = 0; k < 3; k++) box(s * 4.6, y + 1.6 + k * 2.4, z - 1 + (k % 2) * 2, 1, 1.3, 1, '#2d6aa8'); }
  box(0, -1, -4, 0.3, 1.7, 0.9, '#d6402b'); camera.position.set(1.4, 2.6, -10.5); camera.lookAt(0, -0.6, 8); camera.fov = 60; camera.updateProjectionMatrix();
}
