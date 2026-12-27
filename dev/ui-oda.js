// Sahte sunucu, oda ve albüm: online sayfaları ve galeri ağ olmadan görünsün diye (dev/ui-screens.js). Yalnız arayüzün sorduğu alanlar vardır.
import tepedenLimana from '../assets/foto/tepedenLimana.webp';
import dag_cam from '../assets/foto/dag_cam.webp';
import m_kordon from '../assets/foto/m_kordon.webp';
import batiHatti from '../assets/foto/batiHatti.webp';
import gecitler from '../assets/foto/gecitler.webp';
import dag_kaz from '../assets/foto/dag_kaz.webp';
import macka from '../assets/foto/macka.webp';
import { createPortraits } from '../src/game/portre.js';
import { noShade } from '../src/models/lite-light.js';
import { SUN_TEX } from '../src/world/lite-glsl.js';
import { wearOf } from '../src/net/wear.js';

const WEAR = [{ bike: 'keci' }, { bike: 'boz', helmet: 'he_yarim' }, { bike: 'kartal' }, { bike: 'ari' }];
/** kind: 'dolu' beş kişilik oda doldu, biri giremedi · 'yuz' yüz kişilik oda · 'gecis' geçişi var, odasız. '' odasız, 'oda' üç arkadaş, 'yalniz' odada tek başına, 'yok' sunucu yok. */
export function fakeNet(kind) {
  const names = ['Milo', 'Aleksandra_R', 'Zed'], list = kind === 'yuz' ? Array.from({ length: 99 }, (_, i) => 'Rider' + (1000 + i * 37)) : kind === 'dolu' ? [...names, 'Tiger_77'] : names, riders = new Map((/^(oda|mik|dolu|yuz)$/.test(kind) ? list : []).map((name, i) => [i + 1, { id: 'r' + i, name, s: i + 1, wear: WEAR[i % 4], talks: i === 0, hidden: false, muted: false, away: i === 2, track: { n: i === 2 ? 0 : 5 } }]));
  const on = kind !== 'yok', big = kind === 'yuz' || kind === 'gecis', at = Date.now() / 1000, pass = { free: 5, now: at, size: big ? kind === 'yuz' ? 100 : 30 : 5, until: big ? at + 22.4 * 86400 : 0, list: big ? [{ size: kind === 'yuz' ? 100 : 30, until: at + 22.4 * 86400 }, ...(kind === 'gecis' ? [{ size: 12, until: at + 31 * 86400 }] : [])] : [] }, me = { id: 'ben', name: 'Rider4821', token: 'x', guest: true }, away = [42, 118, NaN];
  return {
    server: { state: on ? 'on' : 'none', why: on ? '' : 'none', from: 'built', name: on ? 'play.example.net' : '', riders: 23, sells: ['google'], typed: '', find: async () => ({ ok: true }), clear() {} }, address: '', phase: on ? 'in' : '', race: null, invite: null,
    sky: /^(oda|yalniz|mik|dolu|yuz)$/.test(kind) ? { hour: 19, hold: true, rain: 'auto', mine: true } : null, get count() { return this.many || riders.size + 1; }, account: { me, pass, mutes: () => false }, room: /^(oda|yalniz|mik|dolu|yuz)$/.test(kind) ? { code: 'KVRTP', seat: 0, owner: 0, size: pass.size, knock: kind === 'dolu', open: false, voice: kind !== 'yalniz' } : null, riders, others: () => [...riders.values()].map((r, i) => ({ r, d: i < 3 ? away[i] : 120 + i * 9 })),
    voice: { able: true, state: kind === 'mik' ? 'ask' : 'on', mute() {} }, invitation: () => null, enter() {}, leave() {},
    scores: { board: async () => ({ ok: true, of: 214, me: { rank: 5, v: 51300 }, top: ['Nadia', 'Kofi', 'Milo', 'Tiger_77', 'Rider4821', 'Zed', 'Aleksandra_R', 'Bruno', 'Yuki', 'Sam'].map((name, i) => ({ id: i === 4 ? 'ben' : name, name, v: 38400 + i * 3225 + i * i * 40 })) }) },
  };
}

/** Oda sayfasındaki sürücüler oyunun kendi resimleridir. */
export const portraits = renderer => ([0, 1, 2].forEach(i => { SUN_TEX[i] ||= noShade(); }), createPortraits)({ renderer, quality: { level: 'low' }, calm: () => true, stage: { snapshot(snap, wide) {
  snap(); const k = wide / innerWidth, c = document.createElement('canvas'); c.width = wide; c.height = Math.round(innerHeight * k); c.getContext('2d').drawImage(renderer.domElement, 0, 0, c.width, c.height); return c;
} } });
export { wearOf };

/** Albüm: çekimler oyunun fotoğraflarıdır. */
export async function fakeAlbum(n) {
  const photos = [tepedenLimana, dag_cam, m_kordon, batiHatti, gecitler, dag_kaz, macka], list = []; for (let i = 0; i < n; i++) { const b = new Blob([photos[i % photos.length]], { type: 'image/webp' }); list.push({ id: 's' + i, thumb: b, kind: i % 3 === 1 ? 'video' : 'photo', ms: 8400 + i * 900, who: i % 4 === 2 ? 'Milo' : '', place: i % 2 ? 'Lantern Hill' : '', from: i % 5 === 4 ? 'kask' : '', type: 'image/webp' }); }
  return { list, ready: Promise.resolve(), room: { used: 38.2e6, cap: 200e6 }, file: async id => list.find(s => s.id === id).thumb, remove: async () => {}, keep: async () => {} };
}
