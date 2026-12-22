// Bütün arayüz ekranları: --views 12. Boyut 900'den darsa dokunmatik sayılır. VIEWS sırası rapordaki sırayla aynıdır.
import css from '../src/ui/style.css';
import { createBus } from '../src/core/events.js';
import { createStore } from '../src/game/store.js';
import { createMissions } from '../src/game/missions.js';
import { createUI } from '../src/ui/ui.js';
import { createShowroom } from '../src/ui/showroom.js';
import { stubWorld, stubGround, stubMap, stubScene } from './ui-stub.js';

const VIEWS = ['title', 'ride', 'air', 'bank', 'pause', 'settings', 'keys', 'shop', 'gear', 'map', 'missions', 'transfers', 'walk', 'crash', 'loading', 'garage', 'goals', 'lost'];
export default async function ({ scene, camera, renderer, view, size }) {
  const only = new URLSearchParams(location.search).get('v'), name = VIEWS[(window.__offset || 0) + view] || only, touch = size[0] < 900;
  const st = document.createElement('style'); st.textContent = `@font-face{font-family:'Asap Condensed';font-weight:500;src:local('Asap Condensed Medium')}@font-face{font-family:'Asap Condensed';font-weight:700;src:local('Asap Condensed Bold')}` + css; document.head.append(st);
  const app = document.createElement('div'); app.id = 'app'; const root = document.createElement('div'); root.id = 'ui'; document.body.append(app); app.append(renderer.domElement, root);
  stubScene(scene, camera); renderer.render(scene, camera); await document.fonts.ready;
  const bus = createBus(), store = createStore(bus, { storage: null }), world = stubWorld(), missions = createMissions({ world, ground: stubGround(), store, bus, touch });
  const D = store.data; D.money = 12480; D.xp = 6900; D.level = 5; D.owned.push('keci', 'he_yarim', 'ar_yelek', 'ti_dirt'); D.loadout.helmet = 'he_yarim'; for (let i = 0; i < 6; i++) D.done['tr' + i * 2] = 1; D.best.r0 = 58.4; D.best.r2 = 71.2; D.best.z0 = 4820; D.found = [1, 4, 7, 9, 15]; D.done.tutorial = name === 'ride' ? 3 : 99; Object.assign(D.stats, { dist: 48210, time: 8230, air: 2.31, topSpeed: 58, combo: 8450, transfers: 21, perfect: 34, crashes: 51, drop: 6.4 });
  const input = { touch: {}, press() {}, addLook() {} }, noop = () => {}, log = n => (...a) => console.log('[eylem]', n, JSON.stringify(a));
  const actions = { play: noop, resume: noop, respawn: noop, setMarker: noop, gotoMarker: noop, markAt: log('markAt'), clearMarker: noop, travel: noop, startMission: noop, abortMission: noop, preview: noop, focus: noop, drag: noop, zoom: noop, inset: log('inset') };
  const warm = { pos: { x: 10, y: 38, z: -40 }, mode: 'ride', speed: 5, vel: { y: 0 } }; missions.update(0.016, warm); missions.update(2, warm); D.money = 12480; D.xp = 6900; D.level = 5; // kilometre taşları önceden ödensin
  let room = null; if (/^(shop|gear|garage)$/.test(name)) { room = createShowroom({ renderer, quality: { level: 'high' } }); room.resize(size[0], size[1]); Object.assign(actions, { preview: l => room.setLoadout(l || D.loadout), focus: s => room.focus(s), inset: o => room.setInset(o) }); }
  const ui = createUI({ root, store, bus, input, actions, missions, world, map: stubMap(), touch });
  const hud = { mode: 'ride', speed: 34, grounded: true, airborne: false, airTime: 0, combo: { items: [], total: 0, mult: 1, lifeK: 0 }, live: null, money: D.money, level: 5, xpK: 0.38, zone: '', prompt: null, objective: null, player: { x: 10, y: 38, z: -40, yaw: 0.35 }, blips: [], charge: 0, camYaw: 0.35, touch, marker: null, canDismount: false };
  const P = { pos: hud.player, mode: 'ride', speed: 5, vel: { y: 0 } }; missions.update(0.016, P); missions.update(2, P); hud.objective = missions.hud(); hud.blips = missions.blips();
  const items = [{ name: 'Tailwhip' }, { name: '360' }, { name: 'Kuyulu Çıkmaz' }], run = (n, ms = 40) => new Promise(r => { let i = 0; const t = setInterval(() => { ui.update(hud); if (++i >= n) { clearInterval(t); r(); } }, ms); });
  ui.update(hud);
  if (name === 'title') ui.open('title');
  if (name === 'ride') { hud.zone = 'Yukarı Mahalle'; hud.charge = 0.6; hud.prompt = { text: 'Dükkâna gir' }; hud.marker = { x: 30, z: 0 }; }
  if (name === 'air') { missions.start('z0'); missions.update(0.1, P); hud.objective = missions.hud(); Object.assign(hud, { grounded: false, airborne: true, airTime: 1.4, live: ['Backflip', 'Superman'], combo: { items: [{ name: 'Merdiven' }], total: 145, mult: 1, lifeK: 0.5 } }); }
  if (name === 'bank' || name === 'lost') { hud.combo = { items, total: 1240, mult: 2.5, lifeK: 0.6 }; bus.emit('transfer', { name: 'Kuyulu Çıkmaz', reward: 390, first: true }); bus.emit('toast', { text: 'Altın simit 6/30', sub: '+75 ₺', kind: 'good' }); bus.emit('toast', { text: 'İnmek için yavaşla' }); bus.emit('money', { amount: 390 }); }
  if (name === 'walk') { hud.mode = 'walk'; hud.speed = 9; hud.canDismount = true; bus.emit('mission', { state: 'win', name: 'Kasaba inişi', medal: 'gold', time: 51.3, reward: 1100 }); bus.emit('toast', { text: 'Kasaba inişi', sub: 'Yeni rekor, 7,1 sn', kind: 'good' }); }
  if (name === 'crash') { hud.mode = 'crash'; bus.emit('mission', { state: 'fail', name: 'Yukarı Çeşme' }); bus.emit('toast', { text: 'Yukarı Çeşme', sub: '820 puan. Bronz için 1.500 gerek', kind: 'bad' }); bus.emit('toast', { text: 'Ön teker saplandı', kind: 'bad' }); }
  if (name === 'pause') { hud.marker = { x: 30, z: 0 }; ui.open('pause'); } if (name === 'settings') ui.open('settings'); if (name === 'keys') ui.open('settings', 'keys');
  if (name === 'shop' || name === 'gear') { ui.open('shop'); await run(2); const click = q => document.querySelector('.shop:not([hidden]) ' + q).click(); if (name === 'gear') { click('.tab[data-g=koruma]'); await run(2); click('.card:nth-child(5)'); } else click('.card:nth-child(4)'); }
  if (name === 'garage') ui.open('garage'); if (name === 'map') ui.open('map', { id: 'r0', x: 10, z: -120 }); if (name === 'missions') ui.open('missions'); if (name === 'transfers') ui.open('missions', 'transfer'); if (name === 'goals') ui.open('missions', 'goals'); if (name === 'loading') ui.loading(0.55, 'Merdivenler diziliyor');
  await run(name === 'bank' || name === 'lost' ? 8 : 22);
  if (name === 'bank' || name === 'lost') { hud.combo = { items: [], total: 0, mult: 1 }; bus.emit('combo', { items, total: 3100, mult: 2.5, state: name }); await run(name === 'lost' ? 22 : 14); }
  if (room) { for (let i = 0; i < 160; i++) room.update(1 / 30); room.render(); }
  // Taşma denetimi
  const W = innerWidth, H = innerHeight; for (const e of document.querySelectorAll('.ui button, .hud *, .ui h2, .ui h3')) { const r = e.getBoundingClientRect(); if (r.width && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.scroll') && !e.closest('.mini') && (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1)) console.log('[taşma]', e.className || e.tagName, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)); if (e.tagName === 'BUTTON' && r.width && touch && (r.height < 43.5 || r.width < 43.5)) console.log('[küçük hedef]', e.className, e.textContent, Math.round(r.width) + 'x' + Math.round(r.height)); }
  return { render() { if (room) room.render(); else renderer.render(scene, camera); } };
}
