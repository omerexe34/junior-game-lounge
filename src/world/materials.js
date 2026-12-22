import * as THREE from 'three';
/** GEÇİCİ düz renk sürümü. "Çevre" ajanı bunu dokulu sürümle değiştirir; anahtar listesi aynen kalmalı. */
export const MATERIAL_KEYS = ['plaster', 'stoneWall', 'cobble', 'asphalt', 'concrete', 'marble', 'roofTile', 'wood', 'plank', 'metal', 'paint', 'glass', 'emissive', 'fabric', 'grass', 'dirt', 'trail', 'sand', 'rock', 'gravel', 'bark', 'foliage', 'leafcard'];
const FLAT = { plaster: '#f3eee2', stoneWall: '#bfa98a', cobble: '#a59a88', asphalt: '#55575a', concrete: '#b9b5ab', marble: '#ddd8cc', roofTile: '#c0623c', wood: '#7a5537', plank: '#a87c50', metal: '#7d8388', paint: '#ffffff', glass: '#35505e', emissive: '#ffe2a8', fabric: '#ffffff', grass: '#8a9a4e', dirt: '#9a7048', trail: '#8a5c38', sand: '#e2cfa2', rock: '#9b9284', gravel: '#a89d8c', bark: '#6b5340', foliage: '#ffffff', leafcard: '#ffffff' };
export function createMaterials() {
  const m = {};
  for (const k of MATERIAL_KEYS) m[k] = new THREE.MeshStandardMaterial({ color: FLAT[k], vertexColors: true, roughness: k === 'metal' || k === 'glass' ? 0.35 : 0.92, metalness: k === 'metal' ? 0.6 : 0, side: k === 'leafcard' || k === 'fabric' ? THREE.DoubleSide : THREE.FrontSide });
  m.emissive.emissive.set('#ffd890'); m.emissive.emissiveIntensity = 0.6; return m;
}
