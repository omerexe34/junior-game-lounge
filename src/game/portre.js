import { AmbientLight, Color, DirectionalLight, PerspectiveCamera, Scene } from 'three';
import { advance } from '../core/slice.js';
import { createFarRider } from '../models/far-model.js';
import { F, V, WORLD } from '../models/lite-light.js';
import { loadoutOf } from '../net/wear.js';
import { createOtherPose } from './other-pose.js';

/**
 * Oda sayfasının fotoğrafları: sürücü kendi bisikleti ve giysisiyle, bekler hâlde, saydam zeminde: aynı kare önce koyu, sonra açık zeminle çizilir, ikisinin farkı saydamlığı verir. Kenarı her resmin üstünde temizdir.
 * Uzak model yeter: kart en çok 200 px boyundadır. Yalnız menüdeyken çekilir, modeli karelere yayılarak giydirilir, resmi saklanır. Sürüş başlarsa yarım kalan iş bırakılır, menüye dönünce baştan alınır.
 */
const KEEP = 24, FOV = 17.5, EYE = [3.35, 1.55, 5.1], AIM = [0.02, 0.86, 0.04]; // saklanan resim; kamera
/** Stüdyo: geceye, gölgeye ve oyuncunun yerine bakmaz. */
const STUDIO = { map: WORLD.map, shadows: WORLD.shadows, fill(q) { q.add([0.95, 1, 1.08], 0.55, 1); q.add([1.15, 1.1, 1], 0.2, 1, 0, 1, 0, 0.8); q.beam([1, 0.95, 0.86], 1.7, 0.55, 0.62, 0.56); q.v[V.cross * 4 + 3] = 0.12; q.put(V.sun, 0.55, 0.62, 0.56, 0); q.put(V.fall, 0, 0, 0, 1); q.put(V.lift, 0, 0, 0); q.pixel(F.sun, 0.55, 0.62, 0.56, 1); q.pixel(F.light, 0, 0, 0, 0); q.pixel(F.rim, 0.62, 0.74, 0.86); } };
const FLAT = { height: () => 0, cover: () => 0, normal: (x, z, y, n) => n?.set?.(0, 1, 0), collide: (x, z, r, a, b, o) => { o.hit = false; return o; }, inside: () => false };
const VIEW = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, steer: 0.14, crouch: 0, manual: 0, k: 0, spin: 0, compF: 0.2, compR: 0.2, speed: 0, mode: 'ride', trick: null, air: false, pedal: false, brake: true, stairs: false, skid: false, still: true };

/** stage: core/stage.js, çizip kopyasını verir; calm(): oyuncu menüde. */
export function createPortraits({ stage, renderer, quality, calm }) {
  const SIDE = quality.level === 'low' ? 320 : 512, WIDE = SIDE * 25 / 32; // px: kartta 200 CSS pikseline dek, 3x ekranda da keskin
  let far = null, pose = null, chain = Promise.resolve(); const scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 0.5, 20), pics = new Map(), sun = new DirectionalLight('#fff4e0', 3); const back = scene.background = new Color('#000'); sun.position.set(3, 5, 4); scene.add(new AmbientLight('#dfe8f2', 1.6), sun);
  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms)), idle = async () => { while (!calm()) await tick(300); }, snap = () => { cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 2 * Math.atan(Math.tan(FOV * Math.PI / 360) / cam.aspect) * 180 / Math.PI : FOV; cam.position.set(...EYE); cam.lookAt(...AIM); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); renderer.render(scene, cam); };
  async function take(wear) {
    const l = loadoutOf(wear); if (!far) { far = createFarRider({ quality, light: STUDIO }); pose = createOtherPose({ ground: FLAT, deck: FLAT }); scene.add(far.mesh); }
    for (let it = null; !it;) { await idle(); it = far.dressing(l); while (!advance(it, 7)) { await tick(); if (!calm()) { it.return(); it = null; break; } } } // yarım işi bırakan tezgâhı da yoldaki sürücülere bırakır
    pose.reset(); pose.use(far); for (let i = 0; i < 40; i++) { pose.place(VIEW, 0.05, false, l.bike); pose.pose(VIEW, 0.05, false, false); }
    far.pose(); far.place(pose.vf, pose.body); far.tiny(false); far.show(1); far.mesh.visible = true; try { await renderer.compileAsync(scene, cam); } catch { /* çizerken derlenir */ } await idle();
    const w = innerWidth, h = innerHeight, wide = Math.round(w >= h ? SIDE * w / h : SIDE), shot = tone => { back.set(tone); const full = stage.snapshot(snap, wide), c = document.createElement('canvas'); c.width = WIDE; c.height = SIDE; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(full, (full.width - WIDE) / 2, (full.height - SIDE) / 2, WIDE, SIDE, 0, 0, WIDE, SIDE); return { c, g, d: g.getImageData(0, 0, WIDE, SIDE) }; }, dark = shot('#000'); cut(dark.d.data, shot('#fff').d.data); dark.g.putImageData(dark.d, 0, 0); return dark.c;
  }
  /** a: koyu zeminli kare, saydamlığı yazılır; b: aynısı açık zeminle. Köşedeki nokta zeminin kendisidir. */
  function cut(a, b) { const G = b[1] - a[1] || 1, z = [a[0], a[1], a[2]]; for (let i = 0; i < a.length; i += 4) { const k = Math.min(1, Math.max(0, 1 - (b[i + 1] - a[i + 1]) / G)); a[i + 3] = Math.round(k * 255); if (k > 0 && k < 1) for (let j = 0; j < 3; j++) a[i + j] = Math.min(255, Math.max(0, (a[i + j] - z[j] * (1 - k)) / k)); } }
  /** wear: net/wear.js wearOf. Dönen: saklanan resmin kendisi (kopyalanarak kullanılır). */
  return wear => { const k = JSON.stringify(wear); if (!pics.has(k)) { const p = chain.then(() => take(wear)); chain = p.catch(e => { console.warn('sürücü resmi çekilemedi', e); pics.delete(k); }); pics.set(k, p); if (pics.size > KEEP) pics.delete(pics.keys().next().value); } return pics.get(k); };
}
