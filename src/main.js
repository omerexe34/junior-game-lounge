import './core/compat.js';
import * as THREE from 'three';
import { Ground } from './core/ground.js';
import { createBus } from './core/events.js';
import { createInput } from './core/input.js';
import { sat } from './core/math.js';
import { createNative } from './core/native.js';
import { TOUCH, createPacer, pickQuality } from './core/quality.js';
import { byId, deriveStats, PRO_LOADOUT } from './data/catalog.js';
import { createWorld } from './world/index.js';
import { createLife } from './world/life.js';
import { renderMap } from './world/minimap.js';
import { createPhysics } from './game/physics.js';
import { createTricks } from './game/tricks.js';
import { createCamera, CAM_MODES } from './game/camera.js';
import { createFx } from './game/fx.js';
import { createCinema } from './game/cinema.js';
import { createStore } from './game/store.js';
import { createAssist } from './game/assist.js';
import { createAvatar } from './game/avatar.js';
import { createGuide } from './game/guide.js';
import { createMissions } from './game/missions.js';
import { createUI } from './ui/ui.js';
import { createShowroom } from './ui/showroom.js';
import { createAudio } from './audio/audio.js';

const $ = s => document.querySelector(s), REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TRY_TIME = 180;

async function boot() {
  const canvas = $('#game') || $('canvas'), root = $('#ui'), bus = createBus(), store = createStore(bus), quality = pickQuality(new URLSearchParams(location.search).get('q') || store.data.settings.quality);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.level !== 'low', powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = true;
  const pacer = createPacer({ quality, resize: () => resize() }); renderer.setPixelRatio(pacer.dpr); renderer.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.12, 2600), ground = new Ground();
  const input = createInput(canvas, a => onAction(a)); input.enabled = false;
  let ui = null; const early = (p, t) => { const b = $('#load-bar'), l = $('#load-text'); if (b) b.style.transform = `scaleX(${p})`; if (l && t) l.textContent = t; };
  const world = await createWorld({ scene, renderer, ground, quality, progress: early });
  const life = createLife({ scene, world, ground, quality, mats: world.mats, bus });
  const missions = createMissions({ scene, world, ground, store, bus, quality });
  missions.setTouch?.(TOUCH); world.env.setHour?.(store.data.settings.hour ?? 17.2);
  world.env.update(0.016, { camera, player: { pos: new THREE.Vector3(0, 0, 0) }, time: 0 }); renderer.compile(scene, camera); // gölgelendiriciler, aşağıdaki işler sürerken arka planda derlenir

  // Oyuncu. Başlık ekranında aynı bisiklet ve fizik, tam donanımla sinema sürücüsünü oynatır (demo): olayları görev ve ödüllere ulaşmaz.
  // Deneme sürüşü (trial): dükkândaki bisiklet TRY_TIME saniye bedava sürülür.
  let shown = store.data.loadout, demo = true, trial = null; const wear = () => (demo ? PRO_LOADOUT : trial ? { ...store.data.loadout, bike: trial.id, paint: 'p_orj' } : store.data.loadout);
  const pbus = { on: bus.on, emit(k, d) { if (!demo) bus.emit(k, d); } };
  let stats = deriveStats(wear()); const ph = createPhysics({ ground, bus: pbus, stats: () => stats, geo: () => byId[wear().bike].geo, obstacles: life.collide ? { collide: (...a) => life.collide(...a) } : null }), P = ph.player;
  const tricks = createTricks({ bus, player: P }), cam = createCamera({ camera, ground, input, reduced: REDUCED }), fx = createFx({ scene, renderer }), audio = createAudio(bus, { helmet: byId[store.data.loadout.helmet]?.style !== 'none' });
  for (const k of ['sound', 'music']) audio.setVolume?.(k, store.data.settings[k]);
  const S = store.data.settings; input.sens = S.sens ?? 1; input.invert = !!S.invert; cam.mode = S.cam || 0;
  const avatar = createAvatar({ scene, ground, quality, player: P, loadout: wear(), cam, fx, isDemo: () => demo }), { vf, bike, rider, pose, endCrash, crashView } = avatar;
  const assist = createAssist({ player: P, ground, world, missions, store, bus }), guide = createGuide({ scene, player: P, ground, world, missions, store, bus, quality });
  const sp = world.spawn; ph.place(sp.x, sp.y, sp.z, sp.yaw); cam.snap(P);
  const cinema = createCinema({ camera, ground, world, ph, reduced: REDUCED }); let resumeAt = null;
  /** Donanımı (yeniden) giydirir. */
  function dress() { const l = wear(); stats = deriveStats(l); avatar.dress(l); }
  function startDemo() { if (demo) return; missions.active && missions.abort(); endCrash(); if (P.mode === 'walk') ph.dismount(); resumeAt = [P.pos.x, P.pos.y, P.pos.z, P.yaw]; playing = false; demo = true; flag.visible = false; dress(); cinema.start(); }
  function endDemo() { if (!demo) return; map.finish(); cinema.stop(); demo = false; dress(); tricks.clear(); ph.clearSafe(); const [x, y, z, yaw] = resumeAt || [sp.x, sp.y, sp.z, sp.yaw]; ph.place(x, y, z, yaw); flag.visible = !!marker; rider.group.visible = true; veil.style.transition = 'none'; veil.style.opacity = 1; void veil.offsetWidth; veil.style.transition = ''; veil.style.transition = 'opacity .45s'; veil.style.opacity = 0; }

  // İşaret (oturum noktası)
  const flag = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#f4efe2' })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4, 6, 1), new THREE.MeshStandardMaterial({ color: '#ffc629', side: THREE.DoubleSide, roughness: 0.8 }));
  pole.position.y = 0.75; cloth.position.set(0.32, 1.27, 0); flag.add(pole, cloth); flag.visible = false; scene.add(flag); let marker = null;

  // Geçiş perdesi
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#14202b;opacity:0;pointer-events:none;transition:opacity .22s;z-index:5'; document.body.append(veil); let veiled = false;
  const cut = (fn, ms = 240) => { if (veiled) return; veiled = true; veil.style.transition = `opacity ${ms * 0.9}ms`; veil.style.opacity = 1; setTimeout(() => { fn(); cam.snap(P); setTimeout(() => { veil.style.opacity = 0; veiled = false; }, 60); }, ms); };

  let showroom = null, playing = false, hitstop = 0, zone = '', ringT = 0, stuckTip = 0; const view = { camera, player: P, time: 0, hour: 17 };
  const teleport = (x, y, z, yaw, then) => cut(() => { endCrash(); ph.clearSafe(); ph.place(x, y, z, yaw); bus.emit('respawn', { travel: true }); then?.(); });
  function endTry(silent) { if (!trial) return; const b = byId[trial.id]; trial = null; if (!demo) dress(); if (!silent) bus.emit('toast', { text: 'Deneme bitti', sub: b.name + ' dükkânda seni bekliyor', kind: 'info' }); }
  const actions = {
    /** Dükkândaki bisikleti almadan dener. */
    tryBike(id) { if (byId[id]?.slot !== 'bike') return false; trial = { id, left: TRY_TIME }; if (demo) return true; dress(); bus.emit('toast', { text: byId[id].name, sub: `${Math.round(TRY_TIME / 60)} dakika senin`, kind: 'good' }); return true; }, endTry() { endTry(); }, get trial() { return trial; },
    play() { endDemo(); playing = true; audio.unlock(); cam.snap(P); }, resume() { audio.unlock(); }, /** Başlık ekranına dön (sinema yeniden başlar; Oyna deyince kalınan yerden sürer). */ title() { startDemo(); ui.open('title'); }, respawn() { if (!demo) cut(() => { const c = P.mode === 'crash'; endCrash(); ph.respawn(c ? 1 : 2); }, P.mode === 'crash' ? 150 : 240); },
    setMarker() { if (demo) return; if (P.mode === 'crash' || !P.grounded) return bus.emit('toast', { text: 'İşaret için yere bas', kind: 'bad' }); marker = { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw }; flag.position.copy(P.pos); flag.visible = true; bus.emit('toast', { text: 'İşaret kondu', sub: TOUCH ? 'Aynı yerden istediğin kadar dene' : 'G ile buraya dönersin', kind: 'info' }); },
    gotoMarker() { if (!marker) return bus.emit('toast', { text: 'Önce işaret koy', sub: TOUCH ? '' : 'T tuşu', kind: 'bad' }); teleport(marker.x, marker.y, marker.z, marker.yaw); },
    /** Haritadan işaret. Denize konmaz: false döner. */
    markAt(x, z, y0) { const y = ground.height(x, z, y0 != null ? y0 + 1 : 400); if (y < 0.3) return false; marker = { x, y, z, yaw: P.yaw }; flag.position.set(x, y, z); flag.visible = true; },
    travel(id) { const s = world.shuttleStops.find(q => q.id === id); if (s) { missions.active && missions.abort(); teleport(s.x, s.y, s.z, s.yaw); bus.emit('toast', { text: s.name, sub: 'Servis bıraktı', kind: 'info' }); } },
    startMission(id) { const at = missions.startPoint(id); if (!at) return missions.start(id); if (missions.active) missions.abort(); teleport(at.x, at.y, at.z, at.yaw, () => missions.start(id)); /* önce ışınlan, sonra başlat: yoksa kendi ışınlanmamız hile sayılır */ }, abortMission() { missions.abort(); },
    preview(l) { shown = l || store.data.loadout; showroom?.setLoadout(shown); }, focus(s) { showroom?.focus(s); },
    drag(dx, dy) { showroom?.drag(dx, dy); }, zoom(d) { showroom?.zoom(d); }, inset(o) { showroom?.setInset(o); }, toggleBike() { ph.dismount(); }, clearMarker() { marker = null; flag.visible = false; }, get marker() { return marker; },
  };
  const map = renderMap({ renderer, scene, hide: [vf, flag] });
  ui = createUI({ root, store, bus, input, actions, missions, world, map, touch: TOUCH });
  bus.on('ui-open', d => ui.open(d.screen));

  function onAction(a) {
    if (!ui || demo && !ui.screen) return; if (ui.screen) { if (a === 'pause' || (a === 'map' && ui.screen === 'map') || (a === 'missions' && ui.screen === 'missions')) ui.back ? ui.back() : ui.close(); return; }
    if (!playing) return;
    if (a === 'pause' || a === 'map' || a === 'missions') return ui.open(a);
    if (a === 'camera') { cam.mode = cam.mode + 1; store.setting('cam', cam.mode); return bus.emit('toast', { text: 'Kamera: ' + CAM_MODES[cam.mode], kind: 'info' }); }
    if (a === 'marker') return actions.setMarker(); if (a === 'goto') return actions.gotoMarker(); if (a === 'bell') return bus.emit('bell', { pos: P.pos });
    if (a === 'respawn') return actions.respawn(); if (P.mode === 'crash') return;
    if (a === 'dismount') { if (!ph.dismount() && P.mode === 'ride') bus.emit('toast', { text: 'İnmek için yavaşla', kind: 'info' }); return; }
    if (a === 'interact') { const p = missions.prompt(P); if (p) p.run(); }
  }
  bus.on('crash', d => { hitstop = REDUCED ? 0 : 0.05; cam.kick(0.9); avatar.startCrash(ph.matrix); fx.burst(P.pos, P.mat, 0.8, P); bus.emit('toast', { text: d.reason, sub: TOUCH ? 'Zıpla ile hemen kalk' : 'Boşluk ile hemen kalk', kind: 'bad' }); store.data.stats.crashes = (store.data.stats.crashes || 0) + 1; });
  bus.on('land', d => { if (d.quality !== 'crash' && d.airTime > 0.2) { const k = sat(d.impact / 11); if (k > 0.12) fx.burst(P.pos, P.mat, k * 0.8, P); cam.kick(k * 0.6); } });
  bus.on('splash', d => { fx.splash(d.pos); endCrash(); bus.emit('toast', { text: 'Denize uçtun', kind: 'bad' }); }); bus.on('respawn', () => { endCrash(); if (!veiled) cam.snap(P); }); bus.on('jump', d => { if (d.k > 0.3) fx.burst(P.pos, P.mat, 0.12 * d.k, P); });
  bus.on('bump', d => { cam.kick(sat((d.impact || 0) / 14)); if (d.x !== undefined && d.speed > 3.5) fx.sparks(d.x, d.y + 0.25, d.z, d.nx, d.nz, P.vel.x, 0.4, P.vel.z, Math.round(3 + d.impact * 1.4), 'stone'); });
  bus.on('edge', () => { if (!demo) bus.emit('toast', { text: 'Buradan ötesi yol değil', sub: TOUCH ? 'Geri dön ya da haritadan servise bin' : 'Geri dön ya da M ile servise bin', kind: 'info' }); });
  bus.on('equip', e => { if (e?.slot === 'bike') trial = null; if (!demo) dress(); });
  bus.on('setting', ({ key, value }) => { if (key === 'sens') input.sens = value; else if (key === 'invert') input.invert = value; else if (key === 'hour') world.env.setHour?.(value); else if (key === 'cam') cam.mode = value; else if (key === 'sound' || key === 'music') audio.setVolume?.(key, value); else if (key === 'quality') { const q = pickQuality(value); quality.dpr = q.dpr; pacer.reset(); bus.emit('toast', { text: 'Görüntü ayarı kaydedildi', sub: 'Tamamı sayfa yenilenince uygulanır', kind: 'info' }); } });
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => audio.unlock(), { once: true });

  function resize() { renderer.setPixelRatio(pacer.dpr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); showroom?.resize(innerWidth, innerHeight); }
  let resizeT = 0; const later = () => { resize(); clearTimeout(resizeT); resizeT = setTimeout(resize, 260); }; // telefonda dönüşün ölçüsü gecikmeli gelir
  addEventListener('resize', later); addEventListener('orientationchange', later); visualViewport?.addEventListener('resize', later);
  const native = createNative({ onBack: () => goBack(), onPause: () => { pauseNow(); store.save(); } }); ui.native = native;
  /** Android geri tuşu: açık ekranı kapatır, oyundaysa molaya alır; başlıkta false döner (kabuk uygulamayı küçültür). */
  function goBack() { if (ui.screen === 'title' || !ui.screen && !playing) return false; if (ui.screen) ui.back ? ui.back() : ui.close(); else ui.open('pause'); return true; }
  const pauseNow = () => { if (playing && !ui.screen) ui.open('pause'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pauseNow(); store.save(); } }); addEventListener('gamepaddisconnected', pauseNow);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; pauseNow(); bus.emit('toast', { text: 'Görüntü koptu', sub: 'Birazdan geri gelir; gelmezse sayfayı yenile', kind: 'bad' }); }); canvas.addEventListener('webglcontextrestored', () => { lost = false; resize(); world.env.rebake(); });

  const hud = { player: { x: 0, y: 0, z: 0, yaw: 0 }, combo: null, touch: TOUCH }; let lost = false;
  const roomScreens = { shop: 1, garage: 1 }; 

  function frame(dt) {
    view.time += dt; view.hour = world.env.hour; const scr = ui.screen, room = roomScreens[scr], paused = !!scr; input.enabled = playing && !paused; if (hitstop > 0) { hitstop -= dt; dt *= 0.15; }
    const inp = input.update(dt, P.airborne && playing); if (demo) input.lookX = input.lookY = 0;
    if (room) {
      if (!showroom) { showroom = createShowroom({ renderer, quality }); showroom.resize(innerWidth, innerHeight); showroom.setLoadout(shown); ui.showroomReady?.(); }
      showroom.update(dt); ui.update(hud); audio.update(dt, { player: P, view, paused: true }); showroom.render(); return;
    }
    if (demo) { // başlık ekranı
      const d = dt * cinema.slow; ph.step(d, cinema.input()); const L = P.landInfo; if (L && L.airTime > 0.25) fx.burst(P.pos, P.mat, sat(L.impact / 14), P); cinema.update(dt); pose(d); life.update(dt, view); fx.update(d, P, 1 - 0.75 * (world.env.nightFactor || 0)); rider.group.visible = true;
    } else if (!paused) {
      assist.update(dt); ph.step(dt, assist.filter(inp, dt), cam.yaw); tricks.update(dt); missions.update(dt, P); if (P.mode === 'ride') store.data.stats.dist = (store.data.stats.dist || 0) + Math.hypot(P.vel.x, P.vel.z) * dt;
      if (P.mode === 'crash' && assist.recover(inp, avatar.settled)) actions.respawn();
      if (trial && (trial.left -= dt) <= 0) endTry(); guide.update(dt, marker);
      stuckTip -= dt; if (P.stuck && P.mode === 'ride' && stuckTip <= 0) { stuckTip = 14; bus.emit('toast', { text: 'Sıkıştın mı?', sub: TOUCH ? 'Fren düğmesine basılı tut, geri geri çık' : input.lastDevice === 'pad' ? 'Freni basılı tut, geri geri çık' : 'S ile geri geri çık ya da R ile son sağlam yere dön', kind: 'info' }); }
      pose(dt); life.update(dt, view); fx.update(dt, P, 1 - 0.75 * (world.env.nightFactor || 0));
      cam.update(dt, P.mode === 'crash' ? crashView : P, avatar.headWorld()); rider.group.visible = !(cam.mode === 3 && P.mode === 'ride') && !cam.near;
    }
    camera.updateMatrixWorld(); world.update(dt, view); cloth.rotation.y = Math.sin(view.time * 3) * 0.25;
    ringT -= dt; if (ringT <= 0) { ringT = 0.4; let z = ''; let br = 1e9; for (const q of world.zones) { const d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (d < q.r && q.r < br) { br = q.r; z = q.name; } } if (z && z !== zone && playing) { zone = z; bus.emit('zone', { name: z }); } }
    hud.mode = P.mode; hud.speed = Math.abs(P.speed) * 3.6; hud.grounded = P.grounded; hud.airborne = !!P.airborne; hud.airTime = P.airborne ? P.airTime : 0; hud.combo = tricks.combo; hud.live = tricks.liveText(); hud.money = store.data.money; hud.level = store.data.level; hud.xpK = store.xpK?.() ?? 0; hud.zone = zone; hud.prompt = playing && P.mode !== 'crash' ? missions.prompt(P) : null;
    hud.objective = missions.hud(); hud.blips = missions.blips(); hud.charge = P.charge; hud.camYaw = cam.yaw; hud.manual = P.manual; hud.canDismount = P.mode === 'walk' || (P.grounded && Math.abs(P.speed) < 3.5); hud.marker = marker; hud.fps = pacer.fps; hud.trial = trial; hud.hint = assist.hint; hud.stuck = P.stuck;
    hud.player.x = P.pos.x; hud.player.y = P.pos.y; hud.player.z = P.pos.z; hud.player.yaw = P.yaw; ui.update(hud); audio.update(dt, { player: P, view, paused }); renderer.render(scene, camera);
  }
  let manualStep = false;
  function loop(t) {
    requestAnimationFrame(loop); if (manualStep) return;
    const dt = pacer.begin(t); if (!dt || document.hidden || lost) return;
    if (view.time > 1) map.step(); frame(dt); pacer.end();
  }
  cinema.start(); ph.step(0.016, cinema.input()); cinema.update(0.016); pose(0.016); early(1, 'Hazır'); await new Promise(r => setTimeout(r)); world.update(0.016, view); renderer.render(scene, camera); /* gölgelendiriciler perde açılmadan biter: başlık ekranı takılmaz */ ui.ready ? ui.ready() : ui.open('title'); $('#loading')?.remove(); requestAnimationFrame(loop);
  addEventListener('pagehide', () => store.save()); try { window.claude?.hot?.snapshot?.(() => ({ save: store.data })); } catch (e) { console.warn('[anlık kayıt]', e); }
  window.__game = { cinema, avatar, assist, guide, pacer, native, startDemo, get demo() { return demo; }, THREE, scene, camera, renderer, ground, world, life, missions, store, bus, input, ph, P, tricks, cam, ui, rider, bike, vf, actions, map, quality, frame, pose, hud, manual: v => { manualStep = v; }, get showroom() { return showroom; } };
}
boot().catch(e => { console.error(e); const l = $('#load-text') || document.body; l.textContent = /webgl/i.test(e.message) ? 'Tarayıcın WebGL açamadı. Başka bir tarayıcı ya da güncel bir telefon dene.' : 'Oyun açılamadı: ' + e.message; });
