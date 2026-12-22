import { DetachedBindMode, Group, Matrix4, SkinnedMesh, Vector3 } from 'three';
import { compactMesh } from '../core/cluster.js';
import { byId, DEFAULT_LOADOUT } from '../data/catalog.js';
import { BIND, L, Rig } from './rider-rig.js';
import { Builder } from './rider-mesh.js';
import { buildHands, buildJersey, buildPants, buildSkinLimbs, handPt } from './rider-body.js';
import { buildBeanie, buildCap, buildFace, buildFullFace, buildGoggles, buildHair, buildHalfHelmet, buildSimpleHelmet } from './rider-head.js';
import { buildArmor, buildGloveTrim, buildPads, buildShoes, buildSimpleArmor, buildSimplePads } from './rider-gear.js';
import { createMaterials, simplePaint } from './outfit.js';
import { rgb } from './rider-mesh.js';
import { Pose } from './rider-pose.js';
import { Ragdoll } from './rider-ragdoll.js';

const PARTS = ['cloth', 'skin', 'soft', 'hard', 'lens'], GEAR = ['helmet', 'goggles', 'armor', 'pads', 'jersey', 'pants', 'gloves', 'shoes'];
/** Loadout kimliklerini katalog kayıtlarına çevirir; doğrudan kayıt nesnesi de verilebilir (yayalar için serbest renk). */
const resolve = l => Object.fromEntries(GEAR.map(s => { const v = l?.[s]; return [s, (v && typeof v === 'object' ? v : byId[v]) || byId[DEFAULT_LOADOUT[s]]]; }));

/** Donanıma göre bütün geometriyi kurar. */
function build(g, lod, look, coarse) {
  const M = {}; if (lod) { const one = new Builder(); for (const k of PARTS) M[k] = one; } else for (const k of PARTS) M[k] = new Builder(k === 'cloth' ? Math.min(coarse, 1) : coarse); // kol evi dikişi satır seyreltmeyi kaldırmıyor
  const paint = lod ? simplePaint(g.jersey, g.pants) : null, vest = g.armor.style === 'vest', long = g.jersey.sleeve === 'long', suit = g.armor.style === 'suit', gloved = g.gloves.style === 'glove', full = g.helmet.style === 'full';
  const field = buildJersey(M, g.jersey, { vest: vest ? g.armor : null, lod, paint }), pants = buildPants(M, g.pants, { lod, paint }), short = g.pants.style === 'short';
  buildSkinLimbs(M, look.skin, { armFrom: long ? 0.44 : 0.12, legFrom: short ? L.thigh - 0.06 : 0.86, lod });
  buildFace(M, look.skin, { lod, eyes: look.eyes, masked: full }); if (!full) buildHair(M, look.hair, { lod, cut: g.helmet.style === 'half' ? 44 : 22 });
  if (gloved) { const a = rgb(g.gloves.colors[0]), p = rgb(g.gloves.colors[1]); buildHands(M, lod ? 'skin' : 'soft', { back: a, palm: rgb('#1b1c1f'), tip: a, k: p }, { fat: 0.0014, lod }); if (!lod) buildGloveTrim(M, g.gloves, handPt); }
  else { const s = rgb(look.skin), t = [s[0], s[1] * 0.86, s[2] * 0.82]; buildHands(M, 'skin', { back: s, palm: t, tip: t }, { lod }); }
  buildShoes(M, g.shoes, { lod });
  if (lod) { simpleGear(M, g, field, pants); return M; }
  if (full) buildFullFace(M, g.helmet); else if (g.helmet.style === 'half') buildHalfHelmet(M, g.helmet); else (g.helmet.hat === 'cap' ? buildCap : buildBeanie)(M, g.helmet.colors, { lod });
  if (g.goggles.style === 'goggle') buildGoggles(M, g.goggles, g.helmet.style);
  if (g.armor.style === 'chest' || suit) buildArmor(M, g.armor, field);
  if (g.pads.style !== 'none') buildPads(M, g.pads, pants.field, short);
  return M;
}
/** lod=1 donanımı: aynı renkler, birkaç yüz üçgen. */
function simpleGear(M, g, field, pants) {
  const W = M.cloth, bare = g.pants.style === 'short'; if (g.helmet.style === 'none') (g.helmet.hat === 'cap' ? buildCap : buildBeanie)(M, g.helmet.colors, { lod: 1 }); else buildSimpleHelmet(W, g.helmet, g.goggles.lens);
  if (g.armor.style === 'chest' || g.armor.style === 'suit') buildSimpleArmor(W, g.armor, field); if (g.pads.style !== 'none') buildSimplePads(W, g.pads, pants.field, bare);
}

/**
 * Sürücü modeli. Sözleşme: docs/MIMARI.md.
 * opts: lod 0|1, look {skin, hair, eyes} (yayalar için), quality {level}: 'mid' ve 'low' aynı biçimi daha seyrek ızgarayla kurar.
 * game: true ise gölge haritasına kaba bir kopya düşer (görünen ağ aynı kalır).
 */
export function createRider(loadout = DEFAULT_LOADOUT, { lod = 0, look = {}, quality = null, game = false } = {}) {
  const coarse = lod ? 0 : { low: 2, mid: 1 }[quality?.level ?? quality] || 0;
  look = { skin: '#d79c74', hair: '#2b1c13', eyes: '#5a3a20', ...look };
  const group = new Group(), rig = new Rig({ fingers: !lod }), pose = new Pose(rig), mats = createMaterials(lod), headPos = new Vector3(), identity = new Matrix4(); group.name = 'surucu';
  let meshes = [], key = '', doll = null, tris = 0;

  function apply(l) {
    const g = resolve(l), k = JSON.stringify(g); if (k === key) return; key = k; for (const m of meshes) { group.remove(m); m.geometry.dispose(); } meshes = []; tris = 0;
    const M = build(g, lod, look, coarse); mats.apply(g);
    for (const n of lod ? ['cloth'] : PARTS) {
      if (!M[n].i.length) continue; const mesh = new SkinnedMesh(M[n].geometry(), lod ? mats.all : mats[n]); mesh.bindMode = DetachedBindMode; mesh.bind(rig.skeleton, identity); mesh.name = 'surucu-' + n;
      mesh.boundingSphere = mesh.geometry.boundingSphere.clone(); mesh.castShadow = n !== 'lens'; mesh.receiveShadow = true; group.add(mesh); meshes.push(mesh); tris += M[n].tris; if (game) compactMesh(mesh, { cell: coarse === 2 ? 0.0095 : 0 });
    }
  }
  const sphere = (x, y, z) => { for (const m of meshes) m.boundingSphere.center.set(x, y, z); };
  const trackHead = () => { const h = rig.pos[4]; headPos.set(0, BIND.skull.y - BIND.head.y, 0).applyQuaternion(rig.quat[4]).add(h); };

  apply(loadout);
  const api = {
    group, headPos, rig, pose, get parts() { return meshes.map(m => m.name.slice(7) + ' ' + m.geometry.index.count / 3).join(', '); }, get tris() { return tris; }, get drawCalls() { return meshes.length; },
    apply, update(p) { if (doll) return; pose.update(p); trackHead(); sphere(0, 0.95, 0); },
    /** Geçiş yumuşatmasını atla (ışınlanma, vitrin, ilk kare). */
    snap() { pose.snap(); },
    startRagdoll(o) { doll = new Ragdoll(rig, o); doll.write(); const p = doll.pelvis; sphere(p.x, p.y, p.z); trackHead(); },
    updateRagdoll(dt, ground) { if (!doll) return { settled: true, x: 0, y: 0, z: 0 }; const r = doll.step(dt, ground); sphere(r.x, r.y, r.z); trackHead(); return r; },
    stopRagdoll() { doll = null; pose.snap(); sphere(0, 0.95, 0); },
    dispose() { for (const m of meshes) { group.remove(m); m.geometry.dispose(); } meshes = []; mats.dispose(); rig.skeleton.dispose(); group.removeFromParent(); },
  };
  return api;
}
