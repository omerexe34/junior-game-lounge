/**
 * Sürücü: gövde, giysi ve koruma paketlerini (assets/models, üreten: tools/models/gear) kuşanıma göre iki derili ağda birleştirir.
 * Kumaş (forma + pantolon) kendi atlası ve kırışık haritasıyla, geri kalan her şey tek paletli malzemeyle çizilir. Sözleşme: docs/MIMARI.md.
 */
import { BufferAttribute, CanvasTexture, CustomBlending, DetachedBindMode, DynamicDrawUsage, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, NoColorSpace, NormalBlending, SkinnedMesh, SRGBColorSpace, Texture, Vector3, Vector4 } from 'three';
import { sat, smooth } from '../core/math.js';
import { once, onceTexture } from '../core/release.js';
import { finish } from '../core/slice.js';
import { byId, DEFAULT_LOADOUT } from '../data/catalog.js';
import { foldJersey, paintJersey } from './gear/forma.js';
import { fit } from './gear/canta.js';
import { bare as cuffed, elbows } from './gear/diz.js';
import { foldPants } from './gear/pantolon.js';
import { SLOTS } from './gear/index.js';
import { image } from './images.js';
import { Lights, WORLD, carry } from './lite-light.js';
import { isLite, liteCloth, liteGear, liteRiderDepth, paintGear, riderBones } from './lite-model.js';
import { Palette } from './model-material.js';
import { CLEAN } from './mud-map.js';
import { pack as open } from './packs.js';
import { SoftBuilder } from './rider-build.js';
import { clothMaterial, gearMaterial, riderDepth } from './rider-material.js';
import { Pose } from './rider-pose.js';
import { Ragdoll } from './rider-ragdoll.js';
import { Own, eyeParts, sortOwn } from './rider-own.js';
import { B, BIND, Rig, SKIN_COUNT } from './rider-rig.js';
import { growRider } from './rider-scale.js';

const GEAR = ['helmet', 'goggles', 'camera', 'armor', 'pads', 'jersey', 'pants', 'gloves', 'shoes', 'bag', 'neck', 'socks'], LEVEL = { high: [0, 1], mid: [0, 2], low: [1, 2], lean: [1, 3] }, hasDOM = typeof document !== 'undefined'; // [vitrin, oyun]
/** Loadout kimliklerini katalog kayıtlarına çevirir; doğrudan kayıt nesnesi de verilebilir. */
const resolve = l => Object.fromEntries(GEAR.map(s => { const v = l?.[s]; return [s, (v && typeof v === 'object' ? v : byId[v]) || byId[DEFAULT_LOADOUT[s]]]; }));
/** Zırhın altında ezilen ya da yeleğin üstünde kabaran forma biçimi. */
const jerseyAlt = g => ({ vest: 'gogus', chest: 'gogus', suit: 'zirh' })[g.armor.style] || null, standAlt = g => ({ vest: 'durg', chest: 'durg', suit: 'durz' })[g.armor.style] || 'dur', pantsAlt = g => ({ hard: 'diz', soft: 'dizy' })[g.pads.style] || null;
const PANTS = { jean: 'jean', short: 'sort', dh: 'dh' };
/** Sert korumanın altındaki kumaş az kabarır: plakanın üstüne taşmasın. */
const jerseyFlap = g => ({ vest: 0.2, chest: 0.2, suit: 0.14 })[g.armor.style] || (g.bag.style && g.bag.style !== 'none' ? 0.3 : 1), pantsFlap = g => (g.pads.style === 'none' ? 1 : 0.2);

/** Pantolonun formanın altında kalan beli: sürüşte az, ayağı yere basınca çok çekilir (kumaşın iki biçimi karışırken eteğin ortasından çıkıyordu). */
const TUCK = [0.875, 0.915, 0.010, 0.030];
/** Kayıt lambasının köşeleri: [malzeme, ilk, son] ya da null (parça tek öbektir, gölge kopyası sayılmaz). */
function lampOf(G, m) { if (m < 0) return null; const M = G.attributes.aMix.array, n = M.length / 4; let a = 0; while (a < n && M[a * 4] !== m) a++; let b = a; while (b < n && M[b * 4] === m) b++; return b > a ? [m, a, b] : null; }
const STAND = [0.25, 0.80], _up = new Vector3(), _leg = new Vector3();
const pack = p => (typeof p === 'string' ? open(p) : p); // paketini kendi kuran parça (aksiyon.js)
let skinTex = null;
function skinTexture() { if (skinTex || !hasDOM) return skinTex; const t = skinTex = new Texture(), r = image('ten'); t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = 4; r.ready.then(b => { if (b) { t.image = b; t.needsUpdate = true; } }); return onceTexture(t); }

let knit = null;
/** Örgü: 4 x 2 piksellik ilmekler, sıra sıra kaydırılmış; yalnız eğim (kırışık haritasının RG'si). Vitrinde kumaş yakından boyalı plastik gibi durmasın; uzaklaşınca katlar onu kendiliğinden düzler. */
function weave(g, x, S) {
  if (!knit) { knit = document.createElement('canvas'); knit.width = knit.height = 4; const c = knit.getContext('2d'); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { c.fillStyle = `rgb(${Math.round(128 + 42 * Math.sin((i + 0.5 + (j & 2)) * Math.PI / 2))},${j & 1 ? 148 : 108},128)`; c.fillRect(i, j, 1, 1); } }
  g.save(); g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(knit, 'repeat'); g.fillRect(x, 0, S, S); g.restore();
}
/** Kumaş atlası: solda forma, sağda pantolon; renk ve kırışık haritası aynı düzende. */
const bare = g => !g.armor || g.armor.style === 'none' || g.armor.style === 'vest'; // göğüste plaka yok: formanın yazısı görünür
class Cloth {
  constructor(size) {
    this.key = this.seen = ''; if (!hasDOM) return; const make = space => { const c = document.createElement('canvas'); c.width = size * 2; c.height = size; const t = new CanvasTexture(c); t.colorSpace = space; t.anisotropy = 4; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; return [c, t]; };
    this.size = size; [this.c, this.map] = make(SRGBColorSpace); [this.n, this.normal] = make(NoColorSpace);
  }
  /** Karenin kenarı. Ekrandaki doku show()'a dek eski boyda kalır; boyu değişen doku ekran kartında baştan açılır. */
  fit(size) { if (!this.c || size === this.size) return; this.size = size; this.key = ''; for (const c of [this.c, this.n]) { c.width = size * 2; c.height = size; } this.grown = true; }
  /** Tuvali boyar (üreteç); ekrandaki doku show() ile değişir. */
  *paint(g, names, metas) {
    const k = JSON.stringify([g.jersey.id, g.jersey.colors, g.pants.id, g.pants.colors, names, bare(g)]); if (k === this.key || !this.c) return; this.key = ''; const S = this.size, c = this.c.getContext('2d'), n = this.n.getContext('2d');
    c.save(); c.beginPath(); c.rect(0, 0, S, S); c.clip(); if (metas[0]) paintJersey(c, g.jersey, S, S, metas[0], !bare(g)); c.restore(); yield; c.save(); c.translate(S, 0); c.beginPath(); c.rect(0, 0, S, S); c.clip(); if (SLOTS.pantolon) SLOTS.pantolon.paint(c, g.pants, S, S, metas[1], g); else { c.fillStyle = g.pants.colors[0]; c.fillRect(0, 0, S, S); } c.restore(); yield; this.key = k; // yarıda bırakılırsa boş kalır: sonraki istek baştan boyar
    n.fillStyle = 'rgb(128,128,255)'; n.fillRect(0, 0, S * 2, S); names.forEach((name, i) => { const r = image(name + '_n'), put = b => { if (!b || this.key !== k) return; n.drawImage(b, i * S, 0, S, S); if (!i && metas[0]) foldJersey(n, S, S, metas[0]); if (i && metas[1]) foldPants(n, S, S, metas[1], g.pants.style); if (S > 512) weave(n, i * S, S); if (this.seen === k) this.normal.needsUpdate = true; }; if (r.bitmap) put(r.bitmap); else r.ready.then(put); });
  }
  show() { if (this.seen !== this.key || this.grown) { if (this.grown) { this.map.dispose(); this.normal.dispose(); this.grown = false; } this.seen = this.key; this.map.needsUpdate = this.normal.needsUpdate = true; } }
  dispose() { this.map?.dispose(); this.normal?.dispose(); }
}
/** Takım atlası: her yuva kendi karesini boyar. */
class Art {
  constructor(size) { this.key = this.seen = ''; if (!hasDOM) return; this.size = size; this.c = document.createElement('canvas'); this.c.width = this.c.height = size; this.map = new CanvasTexture(this.c); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 4; this.map.premultiplyAlpha = true; } // gölgelendirici rengi alfaya böler: çarpılmamış yüklenirse yarı saydam kenar pikseli parlar, çizgi basamaklanır
  *paint(list) {
    const k = JSON.stringify(list.map(l => [l.slot, l.item.id, l.item.colors, l.item.lens])); if (k === this.key || !this.c) return; this.key = ''; const c = this.c.getContext('2d'), S = this.size; c.clearRect(0, 0, S, S);
    for (const { slot, item, g } of list) { const m = SLOTS[slot]; if (!m.paint || !m.box || !m.parts(item, g).length) continue; const [x, y, w, h] = m.box; c.save(); c.translate(x * S, (1 - y - h) * S); c.beginPath(); c.rect(0, 0, w * S, h * S); c.clip(); m.paint(c, item, w * S, h * S, pack(m.pack).meta, g); c.restore(); yield; } this.key = k;
  }
  show() { if (this.seen !== this.key) { this.seen = this.key; this.map.needsUpdate = true; } }
  dispose() { this.map?.dispose(); }
}
const ITEM = { kask: 'helmet', kaskb: 'helmet', kaskc: 'helmet', gozluk: 'goggles', aksiyon: 'camera', koruma: 'armor', diz: 'pads', eldiven: 'gloves', ayak: 'shoes', canta: 'bag', boyun: 'neck', corap: 'socks' };

/**
 * opts: lod 0 | 1 (tek ağ, dokusuz), look {skin, hair, eyes}, quality {level}, game: oyun kamerasına göre bir düzey sade. shade: gölgeyi düşüren sade kopyanın düzeyi (oyunda 3; 0: kopya yok). Kumaş yalnız oyunda kopyadandır; vitrinde ayakta durur, kendi biçimiyle gölge düşürür.
 * only(yuva, parça): yalnız seçilen parçalar kurulur (dükkân kartları). lazy: kurulurken giydirilmez; dressing(l) adım adım bitirilince görünür.
 * own: kask kamerası için sürücünün kendi gözünden görünüşü de kurulur (rider-own.js).
 * light: telefonda (low, mid) ışığın geldiği yer (lite-light.js): sokak ya da dükkân odası.
 */
export function createRider(loadout = DEFAULT_LOADOUT, { lod = 0, look = {}, quality = null, game = false, only = null, shade = game ? 3 : 0, lazy = false, own = false, light = WORLD } = {}) {
  const ql = quality?.level ?? quality ?? 'high', play = lod ? 3 : (LEVEL[quality?.lean ? 'lean' : quality?.rich ? 'high' : ql] || LEVEL.high)[game ? 1 : 0]; look = { id: 'ten', skin: '#cc8f68', hair: '#2b1c13', eyes: '#5a3a20', ...look };
  const group = new Group(), rig = new Rig({ fingers: !lod }), pose = new Pose(rig), headPos = new Vector3(), identity = new Matrix4(), wind = { value: new Vector4() }, soil = { value: CLEAN }, lights = !lod && isLite(ql) ? new Lights(light, 1) : null, palette = lights ? null : new Palette(64), near = play < 2 || !game, cloth = lod ? null : new Cloth(near ? 1024 : 512), art = lod ? null : new Art(play < 1 ? 2048 : near || play < 3 ? 1024 : 512); let level = play; // vitrin düşük ayarda da yakından bakar; telefonda sürüşte de kask yazısı bulanmasın
  group.name = 'surucu'; if (lights && game && play > 2) shade = 0; // en zayıf telefonda oyuncunun gölge haritası yoktur (world/sun.js)
  const bone = lights && riderBones(), dark = lights && liteRiderDepth(bone, wind), depth = lights ? { takim: dark, kumas: dark } : { takim: riderDepth(wind, palette), kumas: lod ? null : riderDepth(wind) };
  const mats = lights ? { gear: liteGear(lights, { art: art.map, skin: skinTexture(), bone, wind }), cloth: liteCloth(lights, { map: cloth.map, normal: cloth.normal, bone, wind }) } : { gear: gearMaterial({ palette, art: art?.map, skin: lod ? null : skinTexture(), coat: !lod && ql !== 'low', soil }), cloth: lod ? null : clothMaterial(cloth.map, cloth.normal, wind, soil) }; const eyes = own && !lod ? new Own(rig, group) : null; let lamp = null, lit = false, meshes = [], key = '', doll = null, tris = 0, full = false, info = null;
  /** Telefonda her çizimden hemen önce: kemikler dünyaya taşınır, ışık takımı dolar (iki ağ ortak kullanır, kare başına bir kez). */
  let drawn = -1; const ready = (r, s, camera, g, m) => { if (drawn === (drawn = r.info.render.frame)) return; const M = group.matrixWorld.elements, b = rig.skeleton.boneMatrices; for (let i = 0; i < SKIN_COUNT; i++) carry(bone.value, i, M, b, i * 16); if (m !== dark) lights.aim(r, camera, M); };

  /** Kuşanımı değiştirir. Üreteç (core/slice.js): yeni ağlar hazır olana dek eskileri yerinde durur, değişim tek adımda olur. */
  function* dressing(l) {
    const g = resolve(l), k = level + JSON.stringify(g); if (k === key) return;
    const soft = new SoftBuilder(), hard = new SoftBuilder(), J = g.jersey.sleeve === 'long' ? 'uzun' : 'kisa', Pn = PANTS[g.pants.style] || 'jean', list = Object.keys(SLOTS).filter(s => s !== 'pantolon').map(slot => { const m = SLOTS[slot], item = slot === 'ten' ? look : g[ITEM[slot]], spec = m.mats(item, g); return { slot, m, item, g, spec, plain: new Set(Object.keys(spec).filter(n => spec[n].kind === 4 || spec[n].kind === 5)) }; });
    const wear = function* (b, lv, flat) { if (!only || only('forma', J)) { yield* pack('forma').warm(lv); b.part(pack('forma'), J, lv, { alt: jerseyAlt(g), dur: flat ? null : standAlt(g), box: [0, 0, 0.5, 1], slot: flat ? 'forma:' : '', flap: jerseyFlap(g), fit: fit(g), keep: J === 'uzun' && elbows(g) ? cuffed : null }); yield; } if (!only || only('pantolon', Pn)) { yield* pack('pantolon').warm(lv); b.part(pack('pantolon'), Pn, lv, { alt: pantsAlt(g), box: [0.5, 0, 0.5, 1], slot: flat ? 'pantolon:' : '', flap: pantsFlap(g), tuck: TUCK }); yield; } };
    const kit = function* (lv, dark = false) { for (const { slot, m, item, plain } of list) for (const [name, alt, keep] of m.parts(item, g, dark)) if (!only || only(slot, name)) { const P = pack(m.pack); if (P.warm) yield* P.warm(Math.max(lv, P.meta.ilk || 0)); hard.part(P, name, Math.max(lv, P.meta.ilk || 0), { slot: slot + ':', alt, box: m.box, plain, keep }); yield; } };
    if (eyes) { for (const [e, name, o] of eyeParts(list)) hard.part(pack(e.m.pack), name, e.slot === 'gozluk' ? level : pack(e.m.pack).meta.ilk || 0, { slot: e.slot + ':', box: e.m.box, plain: e.plain, ...o }); hard.own(); yield; }
    if (lod) yield* wear(hard, 3, true); else yield* wear(soft, level); yield* kit(level); if (shade && !lod) { hard.shadow(); if (game) yield* wear(hard, shade, true); yield* kit(shade, true); }
    const G = yield* hard.pour(), C = lod ? null : yield* soft.pour(), pal = { forma: () => ({ cloth: { color: g.jersey.colors[0], rough: 0.88 } }), pantolon: () => ({ cloth: { color: g.pants.colors[0], rough: 0.88 } }) }; for (const { slot, spec } of list) pal[slot] = () => spec; const memo = {};
    if (!lod) { yield; cloth.fit(near || level < 2 ? 1024 : 512); yield* cloth.paint(g, [J, Pn], [pack('forma').meta[J], pack('pantolon').meta[Pn]]); yield* art.paint(list.filter(e => e.item)); }
    if (eyes) { sortOwn(G, g.camera?.model === 'yuvar' ? new Set(hard.mats.flatMap((n, i) => (n.startsWith('aksiyon:') ? [i] : []))) : null); sortOwn(C); yield; }
    // --- değişim: buradan sonrası tek adım
    key = k; full = g.helmet.style === 'full'; for (const m of meshes) { group.remove(m); m.geometry.dispose(); } meshes = []; tris = 0; cloth?.show(); art?.show();
    info = lod ? { g, J, Pn, list, names: hard.mats, spec: name => { const [slot, mat] = name.split(':'); return (memo[slot] ??= pal[slot]())[mat] || {}; } } : null;
    const specs = hard.mats.map(name => { const [slot, mat] = name.split(':'), spec = (memo[slot] ??= pal[slot]())[mat]; if (!spec) console.warn('palet kaydı yok:', name); return lod && spec?.kind ? { ...spec, kind: 0 } : spec || {}; });
    const used = new Set(), mix = G.attributes.aMix.array; for (let v = 0; v < mix.length; v += 4) used.add(mix[v]); // boya aşağıda sırayı ezer, önce sayılır
    lamp = lampOf(G, hard.mats.indexOf('aksiyon:lamba')); if (lights) paintGear(G, specs).forEach((a, i) => G.setAttribute(i ? 'aSurf' : 'aColor', new BufferAttribute(a, 4, true))); else specs.forEach((q, i) => palette.set(i, q)); if (lights && lamp) G.attributes.aColor.setUsage(DynamicDrawUsage); // lambanın boyası sürerken değişir: kopyası bellekte kalır (core/release.js)
    const glass = specs.some((s, i) => s.glow && used.has(i)); mats.gear.blending = glass ? CustomBlending : NormalBlending; // saydam cam aynı çizimde karışır
    for (const [n, geo, mat] of [['takim', G, mats.gear], ...(lod ? [] : [['kumas', C, mats.cloth]])]) {
      if (!geo.index.count) continue; const mesh = new SkinnedMesh(geo, mat), main = geo.userData.main, sh = geo.index.count - main, from = geo.userData.eyes; mesh.bindMode = DetachedBindMode; mesh.bind(rig.skeleton, identity); mesh.name = 'surucu-' + n; mesh.boundingSphere = geo.boundingSphere.clone(); mesh.customDepthMaterial = depth[n]; mesh.castShadow = n === 'takim' || !game; mesh.receiveShadow = true; if (glass && n === 'takim') mesh.renderOrder = 65; tris += (main - from) / 3; // cam: arkası (kumaş, dünya, gök) önce çizilmiş olsun
      if (sh > 0) { mesh.onBeforeShadow = (r, q, cam, sc) => geo.setDrawRange(main, sc.userData.uzak ? 0 : sh); mesh.onAfterShadow = () => (eyes ? eyes.range(geo) : geo.setDrawRange(from, main - from)); } group.add(mesh); meshes.push(mesh); once(geo);
    }
    eyes?.wear(meshes); if (lamp) yak(game ? lit : true);
    if (lights) for (const m of meshes) m.onBeforeRender = ready;
  }
  /** Kameranın kayıt lambası: köşedeki boya (telefon) ya da paletteki satır (masaüstü) değişir. */
  const yak = on => { const c = on ? [255, 74, 58] : [66, 22, 20], [m, a, b] = lamp, A = meshes[0]?.geometry.attributes.aColor; if (!lights) return palette.set(m, { color: on ? '#ff2620' : '#200403', rough: 0.3, coat: 0.6 }); if (!A) return; for (let v = a; v < b; v++) A.array.set(c, v * 4); A.addUpdateRange(a * 4, (b - a) * 4); A.needsUpdate = true; };
  const apply = l => finish(dressing(l));
  const sphere = (x, y, z) => { for (const m of meshes) m.boundingSphere.center.set(x, y, z); };
  const trackHead = () => { const h = rig.pos[4]; headPos.set(0, BIND.skull.y - BIND.head.y, 0).applyQuaternion(rig.quat[4]).add(h); };

  /** Ayakta duruş payı: bacaklar gövdeyle aynı doğrultudaysa 1, sürüşteki gibi öne bükülüyse 0 (kumaşın iki biçimi buna göre karışır). */
  const stance = () => { const J = rig.J, p = rig.pos[B.pelvis]; _up.subVectors(rig.pos[B.neck], p).normalize(); let d = 0; for (let s = 0; s < 2; s++) d -= _leg.subVectors(J.K[s], J.H[s]).normalize().dot(_up) / 2; wind.value.w = smooth(STAND[0], STAND[1], d); };

  if (!lazy) apply(loadout);
  return {
    group, headPos, rig, pose, /** Sade ağın (lod 1) neyden kurulduğu: uzaktaki sürücünün boyası (far-model.js). */ get info() { return info; }, get parts() { return meshes.map(m => m.name.slice(7) + ' ' + m.geometry.userData.main / 3).join(', '); }, get tris() { return tris; }, get drawCalls() { return meshes.length; }, get standing() { return wind.value.w; },
    /** Üstündeki çamur: MUD ya da CLEAN (mud-map.js). */ set soil(v) { soil.value = v; if (lights) lights.soil = v; },
    /** Öz çekim: kamera bir kol boyu ötedeyken orta ayarda da sık örgülü ağ ve 1024'lük kumaş. Döndürdüğü: değişti mi (değiştiyse yeniden giydirilir). Düşük ayarda telefon zayıftır, değişmez. */
    fine(on) { const l = on && game && play === 2 && ql !== 'low' ? 1 : play; if (l === level) return false; level = l; return true; },
    apply, dressing, update(p) { if (doll) return; pose.update(p); growRider(rig, full); trackHead(); stance(); sphere(0, 0.95, 0); const v = Math.abs(p.speed || 0), w = wind.value; w.x = (w.x + (p.dt || 0) * (5 + v * 1.5)) % 6283; w.y = 0.038 * Math.max(sat((v - 2) / 8), 0.6 * sat(((p.airTime || 0) - 0.15) * 3)); },
    /** Takılı kamera şu an çekiyor mu: lambası yanar. */ set filming(v) { if (v === lit) return; lit = v; if (lamp) yak(v); },
    /** Kask kamerasındayken her kare: camera verilirse yalnız kendi gördüğü yerleri (kollar, bacaklar, siperliğin ucu) çizilir, boşsa bütün beden. stick: 360 kamerasının kendi görüntüsü, tepedeki cihaz çizilmez. */
    see(camera, bare, stick) { eyes?.see(camera, bare, stick); },
    /** Geçiş yumuşatmasını atla (ışınlanma, vitrin, ilk kare). */
    snap() { pose.snap(); },
    startRagdoll(o) { doll = new Ragdoll(rig, o); doll.write(); growRider(rig, full); const p = doll.pelvis; sphere(p.x, p.y, p.z); trackHead(); stance(); },
    updateRagdoll(dt, ground, bike = null) { if (!doll) return { settled: true, x: 0, y: 0, z: 0 }; const r = doll.step(dt, ground, bike); growRider(rig, full); sphere(r.x, r.y, r.z); trackHead(); stance(); return r; },
    /** Yerde yatan sürücü doğrulsun (rider-getup.js); -> başladı mı. */
    getUp(speed, dur) { return !!doll?.getUp(speed, dur); },
    stopRagdoll() { doll = null; pose.snap(true); sphere(0, 0.95, 0); },
    dispose() { for (const m of meshes) { group.remove(m); m.geometry.dispose(); } meshes = []; mats.gear.dispose(); mats.cloth?.dispose(); depth.takim.dispose(); depth.kumas?.dispose(); cloth?.dispose(); art?.dispose(); palette?.texture.dispose(); rig.skeleton.dispose(); group.removeFromParent(); },
  };
}
