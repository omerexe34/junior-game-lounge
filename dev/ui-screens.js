// Arayüzün bütün görünümleri: gerçek dünyanın verisi (window.__dunya, dev/ui-dunya.mjs), gerçek kayıt ve görevler; sahne ve bisiklet hareketi sahtedir. dev/ui-tour.mjs her görünümü ?v=ad&dokun=1 ile açar.
// Hızlıdır (oyun dünyası kurulmaz); dokunuş ve sürüş denemesi için dev/ui-touch.mjs gerçek oyunu kullanır.
import * as THREE from 'three';
import { createBus } from '../src/core/events.js';
import { createStore } from '../src/game/store.js';
import { num, t } from '../src/i18n/index.js';
import { createMissions } from '../src/game/missions.js';
import { ITEMS, byId } from '../src/data/catalog.js';
import { createReturn } from '../src/ui/donus.js';
import { createUI } from '../src/ui/ui.js';
import { createRoom } from '../src/ui/room.js';
import { HALLER, KIND } from './ui-hal.js';
import { fakeAlbum, fakeNet, portraits, wearOf } from './ui-oda.js';
import { stubGround, stubScene } from './ui-stub.js';

const Q = new URLSearchParams(location.search), touch = Q.get('dokun') === '1', LEARNED = { 'ders:steer': 1, 'ders:hop': 1, 'ders:trick': 1, 'ders:teker': 1 };
const items = [{ name: 'Tailwhip' }, { name: '360' }, { name: t('Log Gap') }];
/** Sonuç kartı: görevlerin verdiği sonucun aynı biçimi (missions.js result). */
const card = (e, o) => { const l = e.missions.nextLine(); e.ui.open('kart', { kind: 'race', id: 'tepedenLimana', name: 'Pine Flow', medal: null, fail: '', time: 44.12, before: null, points: 0, money: 0, parts: [], aim: null, gift: null, up: { id: l.id, name: l.name, drop: l.drop }, next: e.missions.piggy, bag: { money: 0, level: 0, mark: null }, ...o }); };
/** Altı yarışçının varışı; me: oyuncunun yeri (0 birinci). */
const TABLE = (me = 1) => { const L = [['Moss', 'kartal', 54], ['June', 'keci', 55.4], ['Dex', 'ari', 56.3], ['Kit', 'kackar', 58], ['Zola', 'sahin', 60.2]].map(([name, bike, time]) => ({ name, bike, time })); L.splice(me, 0, { you: true, time: me ? 54.8 : 52.1 }); return L; };
/** Hattın üçte birinde yarışan oyuncu: yer, süre, hattın basamakları. */
const race = (e, o) => { e.missions.start('tepedenLimana'); Object.assign(e.hud, { player: { x: 12, y: 30, z: -52, yaw: 0.35 }, objective: { kind: 'race', title: 'Top to Harbour', place: 2, of: 6, time: 31.4, x: 20, y: 20, z: -20 } }, o); };
const teker = (a, zone, edge) => ({ W: { on: true, a, half: 0.17, back: 0.5, n: 1, m: 23.4, zone, edge, e: 0, v: 0 }, x: innerWidth * 0.46, y: innerHeight * 0.72, mile: null });
const click = q => document.querySelector('.screen:not([hidden]) ' + q).click();
const AIR = { grounded: false, airborne: true, airTime: 1 }, CALM = ['ride', 'hiz', 'zone', 'puan', 'yon', 'zipla', 'ciftcek', 'hareket', 'air', 'yaris']; // CALM: sürüş anları, ekran boş kalmalı
/** Dolabında iki iniş bisikleti ve yalnız kadrosu olan oyuncu; put: kadroya takılmış parçalar. */
const desk = (e, id, put = [], own = ['kartal', 'lodos', 'el_kor', 'gi_kirmizi']) => { e.store.data.owned.push(...own.filter(i => byId[i]), 'kadro.' + id); for (const p of put) e.store.equip(p, id); e.ui.open('garage', id); };
/** Oyuncu durdu: harita, para, sıradaki iş ve kestirmeler açılana dek bekler. */
const stand = (e, o) => { Object.assign(e.hud, { speed: 0, lift: { name: 'Quarry Slalom', drop: 46 } }, o); return e.run(40); };
const score = (e, o) => { e.bus.emit('combo', { items, total: 1240, mult: 2.5, state: 'add', ...o }); e.bus.emit('transfer', { name: 'Log Gap' }); };

/** Her görünüm: hud alanlarını ve ekranı kurar. e = { ui, hud, bus, store, missions, P, run } */
export /** Beceri gözünde i. satır: sürücü o işi yaparken. */
const SKILL = async (e, i) => { e.store.setting('bol', 'kapali'); Object.assign(e.store.data.skills, { wheelie: 2, stoppie: 1, hop: 2, transfer: 3, tricks: 1, landing: 2 }); e.store.data.practice.tricks = 200; e.ui.open('garage', 'beceri'); await e.run(2); click(`.beceri:nth-child(${i})`); };
const VIEWS = {
  title: e => e.ui.open('title'),
  ride: e => { e.hud.marker = { x: 30, y: 0, z: 0 }; }, hiz: e => { e.set('kmh', true); score(e); },
  zone: e => { e.hud.zone = 'The Quarry'; }, puan: e => { Object.assign(e.hud, AIR); score(e); },
  dur: e => stand(e), kapida: e => stand(e, { prompt: { text: t('Pick up the parcels') } }), takildi: e => stand(e, { stuck: true }), hint: e => stand(e, { objective: null, hint: { text: t('Too hard? Pick Easy in the settings') } }),
  bildirim: async e => { await stand(e); e.bus.emit('toast', { text: t('This browser does not keep your save'), sub: t('Copy it before you leave: Settings, Save data') }); }, trial: e => stand(e, { trial: { id: 'keci', left: 151 }, lift: null }),
  yon: e => { e.hud.lesson = 'steer'; }, zipla: e => { e.hud.lesson = 'hop'; }, ciftcek: e => { e.hud.lesson = 'stoppie'; }, hareket: e => { Object.assign(e.hud, AIR, { lesson: 'trick' }); }, yonsol: e => { e.set('hand', 'sol'); e.hud.lesson = 'steer'; }, yonok: e => { e.set('steerBy', 'tus'); e.hud.lesson = 'steer'; },
  air: e => { e.missions.start('saatli'); e.missions.update(0.1, e.P); e.hud.objective = e.missions.hud(); Object.assign(e.hud, AIR); },
  klasik: e => { e.set('controls', 'klasik'); e.hud.charge = 1; }, klasikhava: e => { e.set('controls', 'klasik'); Object.assign(e.hud, AIR); }, klasikdur: e => { e.set('controls', 'klasik'); return stand(e); },
  oklar: e => { e.set('steerBy', 'tus'); e.set('hand', 'sol'); }, soldur: e => { e.set('hand', 'sol'); return stand(e, { prompt: { text: t('Go into the shop') } }); },
  walk: e => stand(e, { mode: 'walk', canDismount: true }),
  crash: e => { e.set('assist', 'normal'); e.hud.mode = 'crash'; e.bus.emit('crash', { reason: t('Front wheel dug in') }); return e.run(28); },
  yaris: e => race(e), kapi: async e => { race(e); await e.run(3); e.bus.emit('checkpoint', { rival: { s: 0.42, name: 'Moss' } }); }, zincir: e => { race(e, AIR); e.bus.emit('transfer', { size: 3 }); e.bus.emit('chain', { phase: 'link', n: 3 }); }, tekteker: e => { e.hud.wheelie = teker(0.8, 1, 0); }, geriye: e => { e.set('hand', 'sol'); e.hud.wheelie = teker(1.15, 0, 0.8); },
  basla: async e => { race(e, { speed: 0 }); e.bus.emit('countdown', { n: 1 }); await e.run(4); e.bus.emit('countdown', { n: 0 }); await e.run(1); }, sozler: e => { document.querySelector('.sozler').hidden = false; document.querySelector('.mini-btn.cagir').hidden = false; }, duzen: e => e.ui.open('arrange'),
  count: e => e.bus.emit('countdown', { n: 3 }),
  pause: e => { e.hud.marker = { x: 30, z: 0 }; e.ui.open('pause'); },
  quick: e => { e.marker = { x: 60, y: 0, z: 40, yaw: 0 }; e.ui.open('quick'); },
  stops: e => { Object.assign(e.hud.player, { x: 26, z: 24 }); e.ui.open('stops'); },
  // Büyük haritanın on beş durağı; dersin parmağı ekrandayken moladan açılan görevler (sayfa yukarı kaymamalı)
  duraklar: e => { const L = window.__dunya.shuttleStops; while (L.length < 15) L.push({ ...L[L.length % 9], id: 'ek' + L.length, y: 90 - L.length * 5 }); Object.assign(e.hud.player, { x: 26, z: 24 }); e.ui.open('stops'); }, dersgorev: async e => { e.hud.lesson = 'steer'; await e.run(20); e.ui.open('pause'); await e.run(4); [...document.querySelectorAll('.mola .levha')].find(b => b.firstChild.textContent === t('Challenges')).click(); }, sinirsiz: e => { e.store.setting('bol', 'acik'); e.ui.open('pause'); },
  settings: e => e.ui.open('settings'), ses: e => e.ui.open('settings', 'sound'), kol: e => e.ui.open('settings', 'pad'), kalite: e => { e.ui.open('settings'); click('.gad:nth-child(6)'); click('.gliste > div:not([hidden]) .seg:nth-child(2)'); },
  ctl: e => e.ui.open('settings', 'ctl'), cam: e => e.ui.open('settings', 'cam'), flow: e => e.ui.open('settings', 'flow'), save: e => { e.ui.open('settings', 'save'); [...document.querySelectorAll('.diger .btn')].find(b => b.textContent === t('Delete')).click(); },
  tasi: e => { e.ui.open('settings', 'save'); [...document.querySelectorAll('.diger .btn')].find(b => b.textContent === t('Paste')).click(); },
  garage: e => e.ui.open('garage'), duvar: async e => { e.ui.open('garage'); await e.run(2); click('.rad:nth-child(3)'); }, bike: async e => { e.ui.open('garage'); await e.run(2); click('.urun:nth-child(6)'); }, pahali: async e => { e.ui.open('garage'); await e.run(2); click('.urun:nth-child(12)'); },
  beceri: async e => { const D = e.store.data; e.store.setting('bol', 'kapali'); Object.assign(D.skills, { wheelie: 2, stoppie: 1, hop: 1, landing: 5 }); Object.assign(D.practice, { wheelie: 1300, hop: 90, tricks: 70 }); e.ui.open('garage', 'beceri'); }, becerideneme: async e => { e.ui.open('garage', 'beceri'); await e.run(2); click('.beceri:nth-child(3)'); await e.run(2); click('.yap .yellow, .yap .ok'); },
  becstoppie: e => SKILL(e, 2), beczipla: e => SKILL(e, 3), bectransfer: e => SKILL(e, 4), bechareket: e => SKILL(e, 5), becinis: e => SKILL(e, 6),
  fork: e => e.ui.open('garage', 'ma_rox36_mavi'), catal: e => e.ui.open('garage', 'ma_orj'), gobek: e => e.ui.open('garage', 'hu_hydro_siyah'), kaskpahali: e => e.ui.open('garage', 'he_karbon'), uygunsuz: e => { e.store.data.owned.push('ma_welter'); e.ui.open('garage', 'ma_welter'); }, kilitli: e => { e.store.data.level = 1; e.ui.open('garage', 'p_altin'); }, kamera: e => e.ui.open('garage', 'ca_ace'), takili: e => { e.store.equip('he_yarim'); e.ui.open('garage', 'he_yarim'); }, indirim: async e => { e.store.data.money = 460000; e.ui.open('garage'); await e.run(2); click('.urun:nth-child(8)'); }, ucret: e => { e.store.data.money = 460000; e.ui.open('garage', 'ida'); }, oda0: e => { e.ui.open('garage'); e.ui.showroomWait(0.45); },
  // Kendi bisikletini toplama: iki fiyat, çıplak kadro, yarısı takılı, seçilen parça yerinin yanında, biten bisiklet, eksik kadro listede
  ikifiyat: async e => { e.store.data.money = 6000; e.ui.open('garage', 'poyraz'); }, kadrofiyat: async e => { e.store.data.money = 6000; e.ui.open('garage', 'poyraz'); await e.run(2); click('.ikili .seg:nth-child(2)'); }, ciplak: async e => { desk(e, 'kasirga'); await e.run(2); click('.yap .ok'); }, bosyuva: async e => { desk(e, 'kasirga', [], []); await e.run(2); click('.yap .ok'); },
  tuzak: async e => { e.store.data.money = 65; e.ui.open('garage', 'kaya'); await e.run(2); click('.ikili .seg:nth-child(2)'); }, oncateker: async e => { desk(e, 'kasirga'); await e.run(2); click('.yap .ok'); await e.run(2); click('.kanca:nth-child(3)'); },
  yarim: async e => { desk(e, 'kasirga', ['ma_orj.kartal', 'am_orj.lodos']); await e.run(2); click('.yap .ok'); }, yuva: async e => { desk(e, 'kasirga', ['ma_orj.kartal', 'am_orj.lodos']); await e.run(2); click('.yap .ok'); await e.run(2); click('.kanca:nth-child(3)'); }, sirada: async e => { desk(e, 'kasirga'); await e.run(2); click('.yap .ok'); await e.run(2); click('.kanca:nth-child(1)'); await e.run(2); click('.yap .ok'); },
  toplandi: async e => { desk(e, 'kasirga', ['ma_orj.kartal']); await e.run(2); click('.yap .ok'); await e.run(2); click('.yap .ok'); }, eksikkadro: e => { desk(e, 'kasirga', ['ma_orj.kartal']); },
  shop: e => e.ui.open('shop'), gear: async e => { e.ui.open('garage'); await e.run(2); click('.rad:last-child'); await e.run(2); click('.urun:nth-child(1)'); await e.run(2); click('.urun:nth-child(9)'); }, renk: async e => { e.ui.open('garage'); await e.run(2); click('.rad:nth-child(2)'); }, giysi: async e => { e.ui.open('garage'); await e.run(2); click('.rad:last-child'); await e.run(2); click('.urun:nth-child(6)'); },
  map: e => e.ui.open('map'), mapkart: e => e.ui.open('map', { id: 'tepedenLimana', x: 26, z: -92 }), mapyakin: async e => { e.ui.open('map'); const c = document.querySelector('.harita canvas'); for (let i = 0; i < 2; i++) c.dispatchEvent(new WheelEvent('wheel', { deltaY: -160, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true })); await e.run(2); }, mapuzak: async e => { e.ui.open('map'); const c = document.querySelector('.harita canvas'); for (let i = 0; i < 6; i++) c.dispatchEvent(new WheelEvent('wheel', { deltaY: 160, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true })); await e.run(2); }, mapgecis: e => e.ui.open('map', { id: 'keci', x: 30, z: -40 }), isaret: e => { e.marker = { x: 60, y: 0, z: 40, yaw: 0 }; e.hud.marker = e.marker; e.ui.open('map'); },
  missions: e => e.ui.open('missions'), meydan: e => e.ui.open('missions', 'meydan'), transfers: e => e.ui.open('missions', 'transfer'), teslimat: e => e.ui.open('missions', 'teslimat'), simit: e => e.ui.open('missions', 'altin'), goals: e => e.ui.open('missions', 'hedef'),
  kart: e => card(e, { medal: 'gold', time: 38.42, before: 41.06, points: 18240, money: 32, parts: [{ label: t('First run'), money: 15 }, { label: t('Medal bonus'), money: 9 }, { label: t('Transfer') + ' ×3', money: 5 }, { label: t('Combo'), money: 2 }, { label: t('Riding'), money: 1 }], gift: { kind: 'item', id: 'gl_siyah', name: byId.gl_siyah.name } }),
  kartsade: e => card(e, { time: 71.3, before: 66.2, money: 3, parts: [{ label: t('Run'), money: 3 }], aim: { medal: 'bronze', at: 67 } }),
  kartbolge: e => card(e, { kind: 'zone', id: 'kordon', name: 'The Quarry', time: null, score: 820, fail: t('Bronze needs {n} points', { n: num(1500) }), money: 1, parts: [{ label: t('Combo'), money: 1 }] }),
  kartteslim: e => card(e, { kind: 'delivery', id: 'teslimat', name: 'Parcel delivery', time: null, note: t('Not one parcel lost'), money: 6, parts: [{ label: t('Delivery'), money: 4 }, { label: t('Tip'), money: 1 }, { label: t('Nothing lost'), money: 1 }], gift: { kind: 'level', level: 6 } }),
  kartyaris: e => card(e, { id: 'gecitler', name: 'The Elbows', medal: 'silver', time: 54.8, before: 57.5, money: 12, parts: [{ label: t('Run'), money: 12 }], table: TABLE() }),
  kartilk: e => card(e, { medal: 'gold', time: 52.1, before: null, money: 24, parts: [], table: TABLE(0), gift: { kind: 'level', level: 6 }, up: { id: 'dag_cam', name: 'Pine Flow', drop: 109 } }),
  kartoda: e => { Object.assign(e.birlikte, { busy: true, still: 2, points: () => 4 }); const L = TABLE(1); L[4].time = L[5].time = null; L[5].out = true; L.friends = true; return card(e, { medal: 'bronze', time: 53.6, before: 50.2, money: 5, parts: [], table: L }); },
  kartkaldi: e => card(e, { time: null, fail: t('Time is up'), money: 0, aim: { medal: 'bronze', at: 67 } }),
  guncel: e => { e.ui.native = { update: { state: { durum: 'hazir', surum: '3.0.1', boy: 9e6 }, restart() {} }, closes: true }; e.ui.open('title'); },
  molagorev: e => { e.missions.start('saatli'); e.missions.update(0.1, e.P); e.hud.objective = e.missions.hud(); e.net.phase = 'in'; e.ui.open('pause'); },
  ikikayit: e => { e.net.cloud = { asked: { money: 12840, time: 48200 }, choose: async () => true }; e.ui.open('saves'); },
  coinsbos: e => { const d = Date.now; Date.now = () => d() + 3 * 864e5; e.store.takeDaily(); e.ui.open('coins'); },
  donus: e => { e.ui.el.style.display = 'none'; const c = document.createElement('canvas'); createReturn({ canvas: c, state: () => ({ at: 1 }), reload() {}, box: { get: () => JSON.stringify({ t: Date.now(), tries: 5 }), set() {}, clear() {} } }); c.dispatchEvent(new Event('webglcontextlost')); },
  haykir: e => { e.ui.close(); e.ui.shout(t('Straight into the sea!')); },
  coins: e => { const s = e.store; s.tasks(); s.data.stats.time = 4000; for (const q of s.data.market.day ? ['dist', 'stairs'] : []) s.stat(q, 1e4); s.stat('transfers', 3); e.ui.open('coins'); }, coinsaz: e => { e.store.takeDaily(); e.store.grant('coins_s', 'x'); e.ui.open('coins'); },
  online: e => e.ui.open('online'), oda: e => e.ui.open('online'), mik: e => { e.ui.open('online'); e.bus.emit('net', { what: 'riders' }); e.bus.emit('net', { what: 'voice' }); }, yalniz: e => e.ui.open('online'), sunucu: e => e.ui.open('online'), hat: e => e.ui.open('racepick'), kisi: e => e.ui.open('person', 'r0'), dereceler: e => e.ui.open('board'), hesap: e => e.ui.open('account'),
  galeri: e => e.ui.open('galeri'), galeribos: e => e.ui.open('galeri'), galeritek: async e => { e.ui.open('galeri'); await e.run(3); click('.cekim:nth-child(3)'); }, diller: e => e.ui.open('lang'),
  loading: () => { const l = document.getElementById('loading'); l.hidden = false; l.style.display = ''; const b = l.querySelector('#load-bar'); b.style.transform = 'translate(45%,45%)'; },
};

/** Katalog büyüyünce de sığmalı: eksikse 14 bisiklete tamamlar. Aralarında önü 29, arkası 27,5 olanlar da var. */
const EXTRA = [
  ['Ravine Zeno 29 Mk2', 'Dağ hardtail', { wheelR: 0.37, hta: 64.5, travelF: 0.15, travelR: 0, fork: 'single', shock: false }],
  ['Santa Luz Drifter Carbon', 'Enduro karbon', { wheelR: 0.37, wheelRr: 0.352, hta: 63.8, travelF: 0.17, travelR: 0.165, fork: 'single', shock: true }],
  ['Trax Recess Freeride', 'Freeride', { wheelR: 0.352, hta: 63.8, travelF: 0.18, travelR: 0.18, fork: 'single', shock: true }],
  ['Aspire Lightning DH Carbon', 'Downhill', { wheelR: 0.37, wheelRr: 0.352, hta: 62.5, travelF: 0.203, travelR: 0.2, fork: 'dual', shock: true }],
  ['Lodos Enduro', 'Enduro', { wheelR: 0.37, hta: 64, travelF: 0.17, travelR: 0.16, fork: 'single', shock: true }],
  ['BT Somersault', 'Slopestyle', { wheelR: 0.338, hta: 68.5, travelF: 0.1, travelR: 0.1, fork: 'single', shock: true }],
];
function moreBikes(n = 14) {
  const base = ITEMS.filter(i => i.slot === 'bike');
  for (let k = 0; k < n - base.length; k++) {
    const [name, type, geo] = EXTRA[k % EXTRA.length], from = base[(k * 3 + 1) % base.length];
    const b = { ...from, id: 'ek' + k, name, type, geo: { ...from.geo, ...geo }, price: 9000 + k * 7300, level: 2 + k }; ITEMS.splice(base.length, 0, b); byId[b.id] = b;
  }
}

async function start() {
  const name = Q.get('v') || 'ride', size = [innerWidth, innerHeight], root = document.querySelector('#ui'), canvas = document.querySelector('#game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); renderer.setSize(...size, false); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, size[0] / size[1], 0.05, 2000); stubScene(scene, camera); await Promise.all(['600 20px "Sofia"', '700 20px "Sofia"', '700 20px "Sofia Dar"'].map(f => document.fonts.load(f, 'Ağış')));
  const bus = createBus(), store = createStore(bus, { storage: null, ...(name === 'indirim' && { now: () => new Date(2027, 0, 2, 12).getTime() }) }), world = window.__dunya, missions = createMissions({ world, ground: stubGround(), store, bus }), D = store.data;
  D.owned.push('keci', 'he_yarim', 'ar_yelek', 'ti_dirt'); D.loadout.helmet = 'he_yarim'; world.transfers.forEach((t, i) => { if (i % 7 === 0) D.done[t.id] = 1; });
  Object.assign(D.best, { tepedenLimana: 51.3, dag_slalom: 16.8, batiHatti: 78.4, kordon: 2310 }); D.found = [1, 4, 7, 9, 15]; Object.assign(D.done, LEARNED, { 'in:tepedenLimana': 4, 'in:dag_slalom': 3, 'in:batiHatti': 1 });
  Object.assign(D.stats, { dist: 48210, time: 8230, air: 2.31, topSpeed: 58, combo: 8450, transfers: 21, perfect: 34, crashes: 51, drop: 6.4 }); moreBikes();
  const P = { pos: { x: 10, y: 38, z: -40 }, mode: 'ride', speed: 5, vel: { y: 0 } }; missions.update(0.016, P); missions.update(2, P); Object.assign(D, { money: 1248, xp: 6900, level: 5 }); // kilometre taşları önceden ödensin

  const input = { touch: {}, press() {}, addLook() {} }, e = { bus, store, missions, P, marker: null, set: (k, v) => store.setting(k, v) }, actions = { get marker() { return e.marker; }, get trial() { return null; }, tryBike() {} };
  for (const k of ['play', 'resume', 'respawn', 'setMarker', 'gotoMarker', 'markAt', 'clearMarker', 'travel', 'startMission', 'abortMission', 'preview', 'focus', 'look', 'zoom', 'inset', 'bench', 'title', 'endTry', 'lift', 'liftList', 'garage']) actions[k] = () => {}; actions.where = () => t(missions.nextLine().name);
  let room = null; if (/^(shop|beceri|bec[a-z]+|gear|garage|duvar|bike|pahali|renk|giysi|fork|catal|gobek|kaskpahali|uygunsuz|kilitli|kamera|takili|indirim|ucret|ikifiyat|kadrofiyat|tuzak|oncateker|ciplak|bosyuva|yarim|yuva|sirada|toplandi|eksikkadro)$/.test(name)) {
    const R = createRoom({ renderer, quality: { level: 'low' }, scene }); R.resize(...size); R.work(D.loadout); room = R.show; Object.assign(actions, { preview: l => room.setLoadout(byId[l?.bike]?.id.startsWith('ek') ? D.loadout : l || D.loadout), focus: s => room.focus(s), inset: o => room.setInset(o), bench: (on, p) => room.bench(on, p) });
  }
  const album = /^(galeri|album)/.test(name) && await fakeAlbum(name === 'galeribos' ? 0 : 11) || { list: [], ready: Promise.resolve() }, net = fakeNet({ oda: 'oda', mik: 'mik', kisi: 'oda', hat: 'oda', dereceler: 'oda', yalniz: 'yalniz', sunucu: 'yok', kartoda: 'oda', guncel: 'oda', molagorev: 'oda', ...KIND }[name] || ''), draw = portraits(renderer); window.__portre = () => [...document.querySelectorAll('.surucu, .hbinici')].every(e => e.matches('.bosyer') || !e.offsetParent || e.getBoundingClientRect().left > innerWidth || e.classList.contains('cizildi')); Object.assign(actions, { wear: () => wearOf(D), portrait: w => draw.then ? draw.then(f => f(w)) : draw(w) });
  const ui = e.ui = createUI({ root, store, bus, input, actions, missions, world, touch, net, tel: { album, sync() {}, can: () => true, open() {} }, together: e.birlikte = { mine: () => false, next: missions.nextLine(), race: { phase: '' }, item: null, busy: false } }); e.net = net; if (Q.get('kabuk') === '1' || /galeritek|album/.test(name)) ui.native = { files: { canKeep: true, canShare: true, share: async () => true, keep: async () => true }, present: true, version: '2.0.0', buzz() {}, exit() {} };
  const hud = e.hud = {
    mode: 'ride', speed: 34, grounded: true, airborne: false, airTime: 0, combo: { items: [], total: 0, mult: 1, lifeK: 0 }, live: null, money: D.money, level: 5, xpK: 0.38, zone: '', prompt: null,
    objective: missions.hud(), player: { x: 10, y: 38, z: -40, yaw: 0.35 }, blips: missions.blips(), charge: 0, camYaw: 0.35, touch, marker: null, canDismount: false, trial: null, hint: null, stuck: false,
  };
  const run = e.run = (n, ms = 40) => new Promise(r => { let i = 0; const t = setInterval(() => { ui.update(hud); if (++i >= n) { clearInterval(t); r(); } }, ms); });
  ui.update(hud); await run(2); e.net = net; await (VIEWS[name] || HALLER[name])(e); await run(name === 'bank' || name === 'lost' ? 2 : name.startsWith('kart') ? 60 : 14); // kartın sayımı bitsin
  for (let i = 0; i < 400 && !window.__portre(); i++) await run(2); // sürücülerin resmi arka planda çekilir
  if (room) { for (let i = 0; i < 90; i++) room.update(1 / 30); room.render(); } else renderer.render(scene, camera);
}

/** Taşan, kırpılan, küçük kalan ve üst üste binen parçalar. */
window.__denetle = () => {
  const app = document.querySelector('#app'), W = innerWidth, H = innerHeight, out = new Set(); if (app.scrollTop || app.scrollLeft) out.add(`[kaydı] sayfa ${app.scrollTop} px yukarıda`); app.scrollTop = 40; if (app.scrollTop) out.add(`[kayar] sayfa ${app.scrollTop} px kaydırılabiliyor`); app.scrollTop = 0;
  const shown = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e), k = e.closest('.sees'); return r.width && r.height && s.visibility !== 'hidden' && +s.opacity > 0 && (!k || +getComputedStyle(k).opacity > 0) && r; };
  for (const e of document.querySelectorAll('.ui *')) {
    if (e.closest('svg,.pscreen,.namesign') || e.tagName === 'CANVAS') continue; const r = shown(e); if (!r) continue; const cs = getComputedStyle(e), sc = e.closest('.scroll'), id = `${e.className || e.tagName} "${e.textContent.trim().slice(0, 26)}"`;
    const own = [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()); if (!own && e.tagName !== 'BUTTON') continue; if (cs.position === 'absolute' && r.width <= 1.5) continue;
    if (!sc && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) out.add(`[taşma] ${id} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (sc && sc.scrollWidth <= sc.clientWidth + 1 && r.right > sc.getBoundingClientRect().right + 2) out.add(`[yan taşma] ${id}`);
    const wide = getComputedStyle(e, '::after'); if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && cs.display !== 'inline' && own && wide.position !== 'absolute') out.add(`[kırpık] ${id} ${e.scrollWidth}>${e.clientWidth}`);
    const box = e.closest('button')?.getBoundingClientRect(), txt = own && box && (() => { const q = document.createRange(); q.selectNodeContents(e); return q.getBoundingClientRect(); })(); if (txt && (txt.top < box.top - parseFloat(cs.fontSize) * 0.18 || txt.bottom > box.bottom + parseFloat(cs.fontSize) * 0.18)) out.add(`[boydan taşma] ${id} yazı ${Math.round(txt.top)}..${Math.round(txt.bottom)}, düğme ${Math.round(box.top)}..${Math.round(box.bottom)}`);
    if (own && parseFloat(cs.fontSize) < 13) out.add(`[küçük yazı] ${id} ${cs.fontSize}`);
    if (e.tagName === 'BUTTON' && touch) { const a = getComputedStyle(e, '::after'), p = a.content !== 'none' && a.position === 'absolute' ? [-parseFloat(a.left) - parseFloat(a.right) || 0, -parseFloat(a.top) - parseFloat(a.bottom) || 0] : [0, 0]; const w = r.width + Math.max(0, p[0]), h = r.height + Math.max(0, p[1]); if (Math.min(w, h) < 43.5) out.add(`[küçük hedef] ${id} ${w.toFixed(0)}x${h.toFixed(0)}`); }
  }
  // Oyun sırasında levhalar, düğmeler ve kumanda birbirine binmemeli. Düğmeler yuvarlak: köşeleri boş sayılır
  const round = (e, c, r) => {
    if (!e.matches('.pad, .stick')) return 1e9; const x = (c.left + c.right) / 2, y = (c.top + c.bottom) / 2;
    return c.width / 2 - Math.hypot(Math.max(r.left - x, x - r.right, 0), Math.max(r.top - y, y - r.bottom, 0));
  };
  if (!document.querySelector('.ui.open')) {
    const list = ['.mini', '.mini-btn', '.objective', '.hat', '.kmh', '.combo', '.word', '.halka', '.count', '.place', '.plate', '.trial', '.line', '.short', '.prompt', '.tus', '.pad', '.stick', '.arrows'].flatMap(q => [...document.querySelectorAll('.layer ' + q)]).map(e => [e, shown(e)]).filter(q => q[1]);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, r] = list[i], [b, q] = list[j], n = e => '.' + e.className.split(' ').slice(0, 2).join('.');
      const x = Math.min(r.right, q.right) - Math.max(r.left, q.left), y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top), deep = Math.min(x, y, round(a, r, q), round(b, q, r));
      if (deep > 5) out.add(`[üst üste] ${n(a)} ile ${n(b)} ${Math.round(deep)} px`);
    }
  }
  // Sürerken ekran boş kalmalı: göstergelerin ve kumandanın kapladığı alan (4 px'lik ızgarada) ve kelime sayısı
  if (CALM.includes(Q.get('v'))) {
    const seen = [...document.querySelectorAll('.layer :is(.mini-btn, .objective, .hat, .kmh, .combo, .word, .halka, .place, .prompt, .line, .stick, .arrows), .layer .pad .face')].map(e => [e, shown(e)]).filter(q => q[1]), grid = new Set(), n = 4;
    for (const [q, r] of seen) { // diskler yuvarlaktır, boştaki çubuk yalnız bir halka ile topuzdur
      const disc = q.matches('.face, .stick'), ring = q.matches('.stick:not(.on)'), R = r.width / 2, a = (r.left + r.right) / 2, b = (r.top + r.bottom) / 2, knob = ring ? q.querySelector('i').offsetWidth / 2 : 0;
      for (let y = Math.floor(r.top / n); y < r.bottom / n; y++) for (let x = Math.floor(r.left / n); x < r.right / n; x++) { const d = disc ? Math.hypot((x + 0.5) * n - a, (y + 0.5) * n - b) : 0; if (!disc || d < R && (!ring || d > R - 4 || d < knob)) grid.add(y * 9999 + x); }
    }
    const cover = grid.size * n * n / (W * H) * 100, words = seen.map(q => q[0].textContent).join(' ').match(/[a-zçğıöşü]{3,}/gi)?.length || 0, peak = ['hiz', 'puan', 'yaris', 'zincir'].includes(Q.get('v')), most = W > 800 ? (peak ? 9.2 : 7) : 11; // peak: puan levhası bir an, yarışta süre ve hat; boş sürüş %7'nin altındadır
    if (cover > most || words > 4) out.add(`[kalabalık] kaplama %${cover.toFixed(1)} (en çok ${most}), ${words} kelime`);
  }
  // Açık ekranda düğmeler birbirinin üstüne binmemeli (kaydırılan listede görünen kısım sayılır)
  const seen = [...document.querySelectorAll('.screen:not([hidden]) button, .screen:not([hidden]) input')].map(e => {
    const r = !e.matches('.kesik') && shown(e), sc = r && e.closest('.scroll'), c = sc && sc.getBoundingClientRect(); if (!r) return null;
    return [e, c ? { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) } : r, sc];
  }).filter(Boolean);
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
    const [a, r] = seen[i], [b, q] = seen[j], x = Math.min(r.right, q.right) - Math.max(r.left, q.left), y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
    const label = e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20); if (x > 3 && y > 3) out.add(`[düğme üstüne düğme] "${label(a)}" ile "${label(b)}" ${Math.round(Math.min(x, y))} px`);
  }
  return [...out];
};
start().then(() => { window.__done = true; }, e => { console.error(e.stack); window.__done = 'err'; });
