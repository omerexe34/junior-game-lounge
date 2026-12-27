import { PerspectiveCamera } from 'three';
import { onceAll, onceTexture } from '../core/release.js';
import { t } from '../i18n/index.js';
import { Batch } from './batch.js';
import { createMaterials, phonePath } from './materials.js';
import { buildTerrain } from './terrain.js';
import { bushesNear, createKit } from './kit.js';
import { createEnvironment } from './environment.js';
import { closeCrew } from './crew.js';
import { createGrass } from './lite-grass.js';
import { LOD } from './lod-tiles.js';
import * as town from './town.js';
import * as mountain from './mountain.js';
import * as macka from './macka.js';
import { createMurals } from './town-murals.js';
import { YOL } from './town-masonry.js';
import { baking, keep } from './pismis.js';
import { mountainField, seedField } from './mountain-field.js';
import { seedSurface, townSurface } from './town-terrain.js';

const LISTS = ['transfers', 'races', 'scoreZones', 'miles', 'deliveries', 'simit', 'zones', 'walkPaths', 'carPaths', 'boats', 'shuttleStops', 'yards', 'bezler', 'seyirci'];
/**
 * Bütün dünyayı kurar. progress(0..1, yazı) yükleme çubuğu içindir. textures: prepareTextures sözü; dünya dokuları beklemeden kurulur (verilmezse dokular burada üretilir).
 * baked: pişmiş dünya sözü (pismis.js openBaked). Gelirse kasaba ve dağ hesaplanmaz: geometri, çarpışma ve oyun verisi paketten alınır, burada yalnız çizim nesneleri kurulur.
 */
export async function createWorld({ scene, renderer, ground, quality, textures = null, baked = null, progress = () => {} }) {
  /** Aşama başı. Telefonda o ana dek kurulan malzemeler hemen derlenmeye gönderilir: ekran kartı sürücüsü onları dünya kurulurken arka planda hazırlar. */
  const eye = new PerspectiveCamera(), tick = async (p, text) => { if (phonePath() && p > 0.2) renderer.compile(scene, eye); progress(p, text); await new Promise(r => setTimeout(r)); };
  await tick(0.05, t('Building the city')); const mats = createMaterials(quality, renderer, textures), env = createEnvironment({ scene, renderer, quality }), hot = await baked; // paket inerken malzemeler ve gök hazırlanır
  if (hot) { seedField(hot.izgara.dag); seedSurface(hot.izgara.kasaba); } else if (baking) ground.log = []; const plans = [mountain.plan(), town.plan(), macka.plan()];
  await tick(0.2, t('Shaping the hills')); const land = buildTerrain({ scene, ground, mats, plans, quality, hot }); if (hot) ground.load(hot.yer);
  const batch = new Batch({ low: 80, mid: 80 }[quality.level]), kit = createKit({ scene, batch, ground, quality: phonePath() ? { ...quality, shadows: true } : quality, mats }), /* telefonda eşya gölgesi güneş haritasına girer */ ctx = { scene, batch, ground, quality, mats, kit, plans };
  await tick(0.35, t('Laying the stairs')); const a = town.build(ctx, hot), m = macka.build(ctx, hot), resim = createMurals(ctx, hot);
  await tick(0.6, t('Opening the trails')); const b = mountain.build(ctx, hot); if (baking && !hot) { keep('yer', ground.dump()); keep('izgara', { dag: mountainField().M, kasaba: townSurface() }); }
  await tick(0.8, t('Planting the grass')); const grass = land.contact ? createGrass({ scene, ground, level: quality.level, rich: quality.rich, macro: mats.ground.macro, tuft: mats.tuft }) : null, contact = land.contact?.(ground.solids, YOL).then(grass.open), still = batch.flush(scene, mats, quality, 'statik', hot), things = kit.flush(hot); env.setLamps?.(kit.lamps); const roots = [...scene.children]; // canlılar ve görev nesneleri durağan gölgeye girmez
  /** ready: işçilerde örülen ağlar ve dokular yerinde. İlk çizimden önce beklenir. */
  const world = { ready: Promise.all([land.ready, contact, b.ready, still.ready, things, mats.ready, resim.ready]).then(() => { closeCrew(); for (const k in hot) delete hot[k]; env.setWorld({ ground, roots }); world.roots = new Set(roots); onceAll(roots); for (const t of [mats.ground.detail, mats.leafcard.map, mats.tuft, ...(b.nature.materials || []).map(m => m.map)]) if (t) onceTexture(t); /* bunları bir daha kimse okumaz; lamba, gürültü ve zemin haritaları işlemciden de okunur, kalır */ }), env, mats, spawn: a.spawn, places: { ...b.places, ...m.places, ...a.places } };
  for (const k of LISTS) world[k] = [...(a[k] || []), ...(b[k] || []), ...(m[k] || [])];
  world.showFan = kit.showFan; const shade = { pos: { x: 0, y: 0, z: 0 } }, kitView = {}; // kit gölge listesini oyuncunun değil, çizilecek güneş haritasının çevresinden toplar
  let life = hot?.canli; /** Canlıların hazır verisi; bir kez alınır (life.js). */ world.takeLife = () => { const r = life; life = null; return r; };
  world.oturaklar = hot?.oturak || keep('oturak', kit.seats); // oturulacak yerler: kit.js seat
  world.calilar = hot?.cali || keep('cali', bushesNear(kit.seats, kit.bushes)); // oturanın kamerasının içine girmeyeceği çalılar
  world.update = (dt, view) => {
    const at = view?.player?.pos; if (at) { env.setClouds(macka.skyAt(at)); macka.icinde(at, LOD); } env.update(dt, view); a.update?.(dt, view); b.update?.(dt, view); const c = env.maps?.center; if (c && view) { shade.pos.x = c.x; shade.pos.z = c.z; shade.sunAt = c.at; Object.assign(kitView, view); kitView.player = shade; }
    kit.update?.(dt, c && view ? kitView : view); if (view?.camera) { batch.lod.update(view.camera.position); land.lod.update(view.camera.position); } grass?.update(view); env.drawSun(view);
  };
  /** Telefon kareyi yetiştiremeyince (core/quality.js pacer) ayrıntıyı kısar. k: 2 tam, 0 en az; ara değerler de olur. Derleme ya da yeniden kurma yoktur, yalnız kademe uzaklıkları kısalır. */
  let spare = 1, zoom = 1; const reach = () => { LOD.k = spare * (quality.rich ? 0.75 : 1) / zoom; }; reach(); /** Telefonun yakınlaştıran objektifi: uzaktaki de yakındaki ayrıntısıyla çizilir (çerçeveye az şey girer). */ world.setZoom = z => { if (z !== zoom) { zoom = z; reach(); } };
  world.setDetail = k => { spare = 1 + (2 - Math.max(0, Math.min(2, k))) * 0.4; reach(); kit.setDetail?.(k); grass?.setDetail(k); };
  await tick(0.9, t('Getting the bike ready')); return world;
}
