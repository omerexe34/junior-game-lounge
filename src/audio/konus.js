import { lang } from '../i18n/index.js';
import * as KAYIT from './sesler.js';
/**
 * Arkadaşın ve sürücünün seslerini çalar (paketleri tools/seslendir.mjs yazar, ne zaman söyleneceğine dost.js karar verir).
 * Paket yalnız oyunun dilindekidir, başlık ekranı açıldıktan sonra okunur; o dilin sesi yoksa kimse konuşmaz (başka dilde konuşulmaz). Söz söylenirken çözülür: çözülmüş ses telefonda saniyesi 128 KB tutar, bu yüzden yalnız son birkaçı saklanır (sekizi en çok 2 MB). Çözmek tarayıcının kendi ipindedir, kare beklemez.
 */
const KEEP = 8;
const bytes = async x => (typeof x === 'string' ? new Uint8Array(await (await fetch(x)).arrayBuffer()) : x); // uygulamada adres, tek dosyalı sayfada bayt dizisi (core/crate.js)

export function openVoices(b) {
  const n = (b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]) >>> 0, H = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), count = {}; for (const k in H) { const s = k.slice(0, -1); count[s] = (count[s] || 0) + 1; }
  return { stock: key => count[key] || 0, ms: name => H[name]?.ms || 0, data: name => { const { at, len } = H[name]; return b.slice(4 + n + at, 4 + n + at + len).buffer; } };
}

/** ctx: ses bağlamı; code: dil, boşsa oyununki. Üçüncüsü paketler: seslendirme kapalıyken boştur (sesler.js), sınama kayıtları kendisi verir. */
export function createKonus(ctx, code, { PACKS, SOLUK } = KAYIT) {
  const packs = {}, bufs = new Map(); let asked = null, ready = null;
  const load = async (name, x) => { try { const p = openVoices(await bytes(x)); if (name !== 'soz' || PACKS[asked] === x) packs[name] = p; } catch { /* paket gelmedi: kimse konuşmaz, oyun sürer */ } };
  const decode = name => { let p = bufs.get(name); if (p) { bufs.delete(name); bufs.set(name, p); return p; } const [set, key] = name.split(':'); p = new Promise((ok, no) => { ctx.decodeAudioData(packs[set].data(key), ok, no); }).catch(() => null); bufs.set(name, p); if (bufs.size > KEEP) bufs.delete(bufs.keys().next().value); return p; };
  return {
    load() { const want = code || lang(); if (asked === want) return ready; const first = asked === null; asked = want; delete packs.soz; for (const k of [...bufs.keys()]) if (k.startsWith('soz')) bufs.delete(k); return ready = Promise.all([PACKS[want] && load('soz', PACKS[want]), first && SOLUK && load('soluk', SOLUK)]); },
    /** Arkadaşın dili ('' oyununki). Paket bir sonraki load ile okunur, eskisi bırakılır. */
    use(c) { code = c; },
    stock: (set, key) => packs[set]?.stock(key) || 0, ms: (set, name) => packs[set]?.ms(name) || 0,
    /** Az sonra gerekecek sesler (geri sayım) önceden çözülür. */
    warm(set, names) { if (packs[set]) for (const n of names) if (packs[set].ms(n)) decode(set + ':' + n); },
    /** Sesi açar, hazır olunca f(tampon). */
    get(set, name, f) { if (packs[set]?.ms(name)) decode(set + ':' + name).then(b => b && f(b)); },
  };
}
