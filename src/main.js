import * as THREE from 'three';
import { Ground } from './core/ground.js';
import { createBus } from './core/events.js';
import { createInput } from './core/input.js';
import { clamp, damp, sat, wrap } from './core/math.js';
import { byId, deriveStats } from './data/catalog.js';
import { createWorld } from './world/index.js';
import { createLife } from './world/life.js';
import { renderMap } from './world/minimap.js';
import { createPhysics } from './game/physics.js';
import { createTricks } from './game/tricks.js';
import { createCamera, CAM_MODES } from './game/camera.js';
import { createFx } from './game/fx.js';
import { createStore } from './game/store.js';
import { createMissions } from './game/missions.js';
import { createBike } from './models/bike.js';
import { createRider } from './models/rider.js';
import { createUI } from './ui/ui.js';
import { createShowroom } from './ui/showroom.js';
import { createAudio } from './audio/audio.js';

const $ = s => document.querySelector(s), TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 1100, REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEVELS = { low: { shadows: false, shadowSize: 1024, dpr: 1, foliage: 0.35, far: 420 }, mid: { shadows: true, shadowSize: 1024, dpr: 1.5, foliage: 0.65, far: 700 }, high: { shadows: true, shadowSize: 2048, dpr: 2, foliage: 1, far: 1100 } };
const pickQuality = s => { const l = LEVELS[s] ? s : TOUCH ? (devicePixelRatio > 1 && (navigator.hardwareConcurrency || 4) >= 6 ? 'mid' : 'low') : 'high'; return { level: l, ...LEVELS[l] }; };

async function boot() {
  const canvas = $('#game') || $('canvas'), root = $('#ui'), bus = createBus(), store = createStore(bus), quality = pickQuality(new URLSearchParams(location.search).get('q') || store.data.settings.quality);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.level !== 'low', powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = true;
  let dpr = Math.min(devicePixelRatio || 1, quality.dpr); renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.12, 2600), ground = new Ground();
  const input = createInput(canvas, a => onAction(a)); input.enabled = false;
  let ui = null; const early = (p, t) => { const b = $('#load-bar'), l = $('#load-text'); if (b) b.style.transform = `scaleX(${p})`; if (l && t) l.textContent = t; };
  const world = await createWorld({ scene, renderer, ground, quality, progress: early });
  const life = createLife({ scene, world, ground, quality, mats: world.mats });
  const missions = createMissions({ scene, world, ground, store, bus });
  world.env.setHour?.(store.data.settings.hour ?? 17.2);
  world.env.update(0.016, { camera, player: { pos: new THREE.Vector3(0, 0, 0) }, time: 0 }); const map = renderMap({ renderer, scene });

  // Oyuncu
  const lo = store.data.loadout; let shown = lo; const bike = createBike(lo), rider = createRider(lo), vf = new THREE.Group(); vf.add(bike.group, rider.group); scene.add(vf);
  for (const g of [bike.group, rider.group]) g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const ph = createPhysics({ ground, bus, stats: () => deriveStats(store.data.loadout), geo: () => byId[store.data.loadout.bike].geo, obstacles: life.collide ? { collide: (...a) => life.collide(...a) } : null }), P = ph.player;
  const tricks = createTricks({ bus, player: P }), cam = createCamera({ camera, ground, input, reduced: REDUCED }), fx = createFx({ scene, renderer }), audio = createAudio(bus);
  for (const k of ['sound', 'music']) audio.setVolume?.(k, store.data.settings[k]);
  const S = store.data.settings; input.sens = S.sens ?? 1; input.invert = !!S.invert; cam.mode = S.cam || 0;
  const sp = world.spawn; ph.place(sp.x, sp.y, sp.z, sp.yaw); cam.snap(P);

  // İşaret (oturum noktası)
  const flag = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#f4efe2' })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4, 6, 1), new THREE.MeshStandardMaterial({ color: '#ffc629', side: THREE.DoubleSide, roughness: 0.8 }));
  pole.position.y = 0.75; cloth.position.set(0.32, 1.27, 0); flag.add(pole, cloth); flag.visible = false; scene.add(flag); let marker = null;

  // Geçiş perdesi
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#14202b;opacity:0;pointer-events:none;transition:opacity .22s;z-index:5'; document.body.append(veil); let veiled = false;
  const cut = fn => { if (veiled) return; veiled = true; veil.style.opacity = 1; setTimeout(() => { fn(); cam.snap(P); setTimeout(() => { veil.style.opacity = 0; veiled = false; }, 90); }, 240); };

  let showroom = null, playing = false, titleT = 0, hitstop = 0, ragSettled = 0, zone = '', ringT = 0; const view = { camera, player: P, time: 0, hour: 17 };
  const teleport = (x, y, z, yaw) => cut(() => { endCrash(); ph.clearSafe(); ph.place(x, y, z, yaw); bus.emit('respawn', { travel: true }); });
  const actions = {
    play() { playing = true; audio.unlock(); titleT = 0; cam.snap(P); }, resume() { audio.unlock(); }, respawn() { cut(() => { endCrash(); ph.respawn(1); }); },
    setMarker() { if (P.mode === 'crash' || !P.grounded) return bus.emit('toast', { text: 'İşaret için yere bas', kind: 'bad' }); marker = { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw }; flag.position.copy(P.pos); flag.visible = true; bus.emit('toast', { text: 'İşaret kondu', sub: TOUCH ? 'Aynı yerden istediğin kadar dene' : 'G ile buraya dönersin', kind: 'info' }); },
    gotoMarker() { if (!marker) return bus.emit('toast', { text: 'Önce işaret koy', sub: TOUCH ? '' : 'T tuşu', kind: 'bad' }); teleport(marker.x, marker.y, marker.z, marker.yaw); },
    markAt(x, z) { const y = ground.height(x, z, 400); marker = { x, y, z, yaw: P.yaw }; flag.position.set(x, y, z); flag.visible = true; },
    travel(id) { const s = world.shuttleStops.find(q => q.id === id); if (s) { missions.active && missions.abort(); teleport(s.x, s.y, s.z, s.yaw); bus.emit('toast', { text: s.name, sub: 'Servis bıraktı', kind: 'info' }); } },
    startMission(id) { const m = missions.start(id), at = m && m.at || missions.startPoint?.(id); if (at) teleport(at.x, at.y, at.z, at.yaw); }, abortMission() { missions.abort(); },
    preview(l) { shown = l || store.data.loadout; showroom?.setLoadout(shown); }, focus(s) { showroom?.focus(s); },
    drag(dx, dy) { showroom?.drag(dx, dy); }, zoom(d) { showroom?.zoom(d); }, inset(o) { showroom?.setInset(o); }, toggleBike() { ph.dismount(); }, clearMarker() { marker = null; flag.visible = false; }, get marker() { return marker; },
  };
  ui = createUI({ root, store, bus, input, actions, missions, world, map, touch: TOUCH });
  bus.on('ui-open', d => ui.open(d.screen));

  function endCrash() { if (rider.group.parent !== vf) { rider.stopRagdoll?.(); vf.add(rider.group); rider.group.position.set(0, 0, 0); rider.group.rotation.set(0, 0, 0); } ragSettled = 0; }
  function onAction(a) {
    if (!ui) return; if (ui.screen) { if (a === 'pause' || (a === 'map' && ui.screen === 'map') || (a === 'missions' && ui.screen === 'missions')) ui.back ? ui.back() : ui.close(); return; }
    if (!playing) return;
    if (a === 'pause' || a === 'map' || a === 'missions') return ui.open(a);
    if (a === 'camera') { cam.mode = cam.mode + 1; store.setting('cam', cam.mode); return bus.emit('toast', { text: 'Kamera: ' + CAM_MODES[cam.mode], kind: 'info' }); }
    if (a === 'marker') return actions.setMarker(); if (a === 'goto') return actions.gotoMarker(); if (a === 'bell') return bus.emit('bell', { pos: P.pos });
    if (a === 'respawn') return actions.respawn(); if (P.mode === 'crash') return;
    if (a === 'dismount') { if (!ph.dismount() && P.mode === 'ride') bus.emit('toast', { text: 'İnmek için yavaşla', kind: 'info' }); return; }
    if (a === 'interact') { const p = missions.prompt(P); if (p) p.run(); }
  }
  bus.on('crash', d => { hitstop = REDUCED ? 0 : 0.05; cam.kick(0.9); const m = ph.matrix(new THREE.Matrix4()); vf.updateMatrixWorld(true); rider.group.removeFromParent(); rider.group.position.set(0, 0, 0); rider.group.quaternion.identity(); scene.add(rider.group); rider.startRagdoll({ matrix: m, vel: P.vel.clone(), spin: 3, bike }); fx.burst(P.pos, P.mat, 1); bus.emit('toast', { text: d.reason, kind: 'bad' }); store.data.stats.crashes = (store.data.stats.crashes || 0) + 1; });
  bus.on('land', d => { if (d.quality !== 'crash' && d.airTime > 0.2) { const k = sat(d.impact / 11); if (k > 0.2) fx.burst(P.pos, P.mat, k * 0.8); cam.kick(k * 0.6); } });
  bus.on('splash', d => { fx.splash(d.pos); endCrash(); bus.emit('toast', { text: 'Denize uçtun', kind: 'bad' }); }); bus.on('respawn', () => { endCrash(); if (!veiled) cam.snap(P); }); bus.on('jump', () => {}); bus.on('bump', d => cam.kick(sat(d.impact / 14)));
  bus.on('equip', () => { bike.apply(store.data.loadout); rider.apply(store.data.loadout); for (const g of [bike.group, rider.group]) g.traverse(o => { if (o.isMesh) o.castShadow = true; }); });
  bus.on('setting', ({ key, value }) => { if (key === 'sens') input.sens = value; else if (key === 'invert') input.invert = value; else if (key === 'hour') world.env.setHour?.(value); else if (key === 'cam') cam.mode = value; else if (key === 'sound' || key === 'music') audio.setVolume?.(key, value); else if (key === 'quality') { const q = pickQuality(value); quality.dpr = q.dpr; dpr = Math.min(devicePixelRatio || 1, q.dpr); resize(); bus.emit('toast', { text: 'Görüntü ayarı kaydedildi', sub: 'Tamamı sayfa yenilenince uygulanır', kind: 'info' }); } });
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => audio.unlock(), { once: true });

  function resize() { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); showroom?.resize(innerWidth, innerHeight); }
  addEventListener('resize', resize);

  const rp = { dt: 0, mode: 'ride', bike, walk: P.walk }, bp = {}, hud = { player: { x: 0, y: 0, z: 0, yaw: 0 }, combo: null, touch: TOUCH }; let steerVis = 0, moved = 0;
  function pose(dt) {
    const riding = P.mode === 'ride', hs = Math.abs(P.speed); steerVis = damp(steerVis, riding ? P.steer * clamp(0.62 - hs * 0.045, 0.1, 0.62) : 0, 14, dt); const T = P.trick;
    if (P.mode === 'walk') { vf.position.copy(P.bikePos); vf.rotation.set(-(P.bikePitch || 0), P.bikeYaw, 0.13, 'YXZ'); } else { vf.position.copy(P.pos); vf.quaternion.copy(P.quat); }
    Object.assign(bp, { dt, steer: steerVis + (T?.id === 'xup' ? T.k * 2.5 : 0) + (P.mode === 'walk' ? 0.45 : 0), barspin: P.barspin, whip: P.whip, table: P.table, crank: P.crank, wheelF: P.wheelF, wheelR: P.wheelR, compF: P.mode === 'walk' ? 0.12 : P.compF, compR: P.mode === 'walk' ? 0.12 : P.compR, brakeF: P.brake, brakeR: P.brake }); bike.update(bp);
    if (P.mode === 'crash') { const r = rider.updateRagdoll(dt, ground); if (r) { ragSettled = r.settled ? ragSettled + dt : 0; rag.set(r.x, r.y, r.z); } return; }
    if (P.mode === 'walk') { if (rider.group.parent !== scene) scene.add(rider.group); rider.group.position.copy(P.pos); rider.group.rotation.set(0, P.yaw, 0); } else if (rider.group.parent !== vf) { vf.add(rider.group); rider.group.position.set(0, 0, 0); rider.group.rotation.set(0, 0, 0); }
    rp.dt = dt; rp.mode = P.mode; rp.crouch = P.crouch; rp.fore = clamp(P.manual > 0.1 ? -P.manual : P.airborne ? clamp(-P.pitch, -0.5, 0.5) : clamp(P.pitch * 1.4 - P.brake * 0.5, -1, 1), -1, 1); rp.lean = P.lean; rp.steer = steerVis; rp.grounded = P.grounded; rp.airTime = P.airTime; rp.speed = hs; rp.pedaling = P.pedaling; rp.sprint = P.pedaling && hs < 7; rp.brake = P.brake; rp.trick = T; rp.look = clamp(wrap(cam.yaw - P.yaw) * 0.5, -0.8, 0.8); rp.impact = P.impact; rp.idle = riding && hs < 0.3 && P.grounded; rider.update(rp);
  }
  const rag = new THREE.Vector3(), headW = new THREE.Vector3(), crashView = { mode: 'crash', pos: rag, vel: P.vel, yaw: 0, pitch: 0, lean: 0, speed: 0, airTime: 0, grounded: true, airborne: false };
  const roomScreens = { shop: 1, garage: 1 }; let slowN = 0, frames = 0, fpsT = 0, fps = 60;

  function frame(dt) {
    view.time += dt; const scr = ui.screen, room = roomScreens[scr], paused = !!scr; input.enabled = playing && !paused; if (hitstop > 0) { hitstop -= dt; dt *= 0.15; }
    if (room) {
      if (!showroom) { showroom = createShowroom({ renderer, quality }); showroom.resize(innerWidth, innerHeight); showroom.setLoadout(shown); ui.showroomReady?.(); }
      showroom.update(dt); ui.update(hud); audio.update(dt, { player: P, view, paused: true }); showroom.render(); return;
    }
    const inp = input.update(dt, P.airborne);
    if (!paused) {
      ph.step(dt, inp, cam.yaw); tricks.update(dt); if (playing) { missions.update(dt, P); const d = Math.hypot(P.vel.x, P.vel.z) * dt; if (P.mode === 'ride') { store.data.stats.dist = (store.data.stats.dist || 0) + d; } moved += d; }
      if (P.mode === 'crash') { if ((ragSettled > 0.5 && P.crashT > 1.6) || P.crashT > 6 || (P.crashT > 0.9 && (inp.jump || inp.pedal))) actions.respawn(); }
      pose(dt); life.update(dt, view); fx.update(dt, P, 1 - 0.75 * (world.env.nightFactor || 0));
    }
    if (scr === 'title' || !playing) { titleT += dt; const a = P.yaw + 2.6 + Math.sin(titleT * 0.07) * 0.5, r = camera.aspect < 0.8 ? 5.2 : 4.4; camera.position.set(P.pos.x + Math.sin(a) * r, P.pos.y + 1.25 + Math.sin(titleT * 0.11) * 0.2, P.pos.z + Math.cos(a) * r); const g = ground.height(camera.position.x, camera.position.z, camera.position.y + 1); if (camera.position.y < g + 0.5) camera.position.y = g + 0.5; camera.lookAt(P.pos.x, P.pos.y + 1.15, P.pos.z); if (camera.fov !== 52) { camera.fov = 52; camera.updateProjectionMatrix(); } input.lookX = input.lookY = 0; }
    else if (!paused) { let h = null; if (rider.headPos && P.mode === 'ride') { h = headW.copy(rider.headPos); if (rider.group.parent === vf) h.applyMatrix4(vf.matrixWorld); } rider.group.visible = !(cam.mode === 3 && P.mode === 'ride'); cam.update(dt, P.mode === 'crash' ? crashView : P, h); }
    camera.updateMatrixWorld(); world.update(dt, view); cloth.rotation.y = Math.sin(view.time * 3) * 0.25;
    ringT -= dt; if (ringT <= 0) { ringT = 0.4; let z = ''; let br = 1e9; for (const q of world.zones) { const d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (d < q.r && q.r < br) { br = q.r; z = q.name; } } if (z && z !== zone && playing) { zone = z; bus.emit('zone', { name: z }); } }
    Object.assign(hud, { mode: P.mode, speed: Math.abs(P.speed) * 3.6, grounded: P.grounded, airborne: !!P.airborne, airTime: P.airborne ? P.airTime : 0, combo: tricks.combo, live: tricks.liveText(), money: store.data.money, level: store.data.level, xpK: store.xpK?.() ?? 0, zone, prompt: playing && P.mode !== 'crash' ? missions.prompt(P) : null, objective: missions.hud(), blips: missions.blips(), charge: P.charge, camYaw: cam.yaw, manual: P.manual, canDismount: P.mode === 'walk' || (P.grounded && Math.abs(P.speed) < 3.5), marker, fps, stuck: P.stuck });
    hud.player.x = P.pos.x; hud.player.y = P.pos.y; hud.player.z = P.pos.z; hud.player.yaw = P.yaw; ui.update(hud); audio.update(dt, { player: P, view, paused }); renderer.render(scene, camera);
  }
  let last = 0, manualStep = false;
  function loop(t) {
    requestAnimationFrame(loop); if (manualStep) return; const raw = Math.min(0.25, (t - last) / 1000 || 0.016); last = t; if (document.hidden) return; frame(Math.min(raw, 0.05));
    frames++; fpsT += raw; if (fpsT > 2) { fps = frames / fpsT; frames = fpsT = 0; // uyarlanır çözünürlük
      const max = Math.min(devicePixelRatio || 1, quality.dpr); if (fps < 40 && dpr > 0.65) { if (++slowN > 1) { dpr = Math.max(0.65, dpr * 0.85); slowN = 0; resize(); } } else if (fps > 57 && dpr < max && --slowN < -6) { dpr = Math.min(max, dpr * 1.1); slowN = 0; resize(); } }
  }
  pose(0.016); early(1, 'Hazır'); await new Promise(r => setTimeout(r)); renderer.compile(scene, camera); ui.ready ? ui.ready() : ui.open('title'); $('#loading')?.remove(); requestAnimationFrame(loop);
  addEventListener('pagehide', () => store.save()); window.claude?.hot?.snapshot?.(() => ({ save: store.data }));
  window.__game = { THREE, scene, camera, renderer, ground, world, life, missions, store, bus, input, ph, P, tricks, cam, ui, rider, bike, vf, actions, map, quality, frame, pose, hud, manual: v => { manualStep = v; }, get showroom() { return showroom; } };
}
boot().catch(e => { console.error(e); const l = $('#load-text') || document.body; l.textContent = /webgl/i.test(e.message) ? 'Tarayıcın WebGL açamadı. Başka bir tarayıcı ya da güncel bir telefon dene.' : 'Oyun açılamadı: ' + e.message; });
