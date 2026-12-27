import { FPS, SIZES } from './film-cizim.js';
import { plainFilm } from './film-sade.js';
import { VOICE } from './telefon-kayit.js';

/**
 * Albümdeki filmin telefondan çıkacak hâli. Sıra: izi (film-iz.js) bu oturumda duruyorsa en iyi kalitede yeniden çizilir (film-cizim.js); yoksa ya da çizilemezse çekilen film sıradan mp4'e çevrilir (film-sade.js).
 * Çizilen film albümdekinin yerine geçer: bir daha beklenmez, oyun kapansa da kalır. Boyu ve bit hızı bu yüzden baştan albümdeki yere göre seçilir (sizesFor); yine de sığmazsa yalnız telefona verilir ve kaydına yazılır (out).
 * make → { blob, best, said }; said: 'asfilmed' tam kalitede çizilemedi, 'noroom' ona yer yok (ikisinde de çekilen film döner, iz durur: yeniden denenebilir), 'mute' ses konamadı (eski kabuk, AAC kodlayıcısı yok; başka söz öndeyse yalnız mute: true), 'webm' bu telefon H.264 yazamıyor. Atar: AbortError, BadFilm.
 */
const TAPES = 6, ROOM = 900e6; // elde tutulan iz sayısı, toplam bayt; dolunca en eskisi bırakılır (iz yoksa film yine kaydedilir)
const SHARE = 0.6, FULL = 0.96, SPARE = 6e7; // bir film albümde kalan yerin en çok bu kadarını alır (ötekilere de yer kalsın); o boya yetmezse hepsini; bayt: telefonda boş kalacak yer

/** Filmin istenebilecek boyları: [en, boy, bit/sn] büyükten küçüğe. space: albümde, room: telefonda ona ayrılabilecek yer (bayt; telefona önbellek ve galeri için iki kez yazılır). Yer yoksa boş liste. */
export function sizesFor(sec, space = 1 / 0, room = 1 / 0) {
  const phone = (room - SPARE) / 2.2, fit = b => SIZES.flatMap(([w, h, top, low]) => { const bits = Math.min(top, b * 0.94 * 8 / sec - VOICE); return bits >= low ? [[w, h, Math.round(bits)]] : []; });
  for (const b of [space * SHARE, space * FULL, 1 / 0]) { const L = fit(Math.min(b, phone)); if (L.length) return L; } return [];
}

export function createFinisher({ album, studio, stamp = null, aac = undefined, plain = plainFilm }) {
  const tapes = new Map(); let last = null, able = !!studio; if (studio) studio.ready().then(v => { able = v; }, () => { able = false; });
  const space = s => album.space?.(s.id) ?? 1 / 0;
  const F = {
    /** Çekim albüme girince izini tutar. */
    keep(id, tape) { if (!tape) return; tapes.set(id, tape); let sum = 0; for (const t of tapes.values()) sum += t.bytes; for (const [k, t] of tapes) if (tapes.size > 1 && (tapes.size > TAPES || sum > ROOM)) { sum -= t.bytes; t.drop(); tapes.delete(k); } },
    /** Film yeniden çizilebilir mi? */ can: id => !!tapes.get(id) && !tapes.get(id).dead && able, tape: id => tapes.get(id),
    /** Tam kalitesi bu oturumda daha alınmamış film sayısı: oyun kapanırsa çekildiği gibi kalırlar. */ get waiting() { let n = 0; if (able) for (const t of tapes.values()) if (!t.dead && !t.out) n++; return n; }, /** Onların en yenisi. */ get next() { let id = 0; for (const [k, t] of tapes) if (!t.dead && !t.out) id = k; return id; },
    /** Kaydedilince ne iner: { how: 'best' (hazır) | 'can' (çizilecek; sec: bekleme, bilinmiyorsa 0) | 'plain' (çekildiği gibi), h, fps, sec, out (tam kalitesi telefonun galerisinde) }. */
    state(s, room = 1 / 0) { const plain = { how: 'plain', h: s.h, fps: 0, sec: 0, out: s.out || null }; if (s.best) return { ...plain, how: 'best', fps: s.fps || FPS }; if (!F.can(s.id)) return plain; const t = tapes.get(s.id), L = sizesFor(t.ms / 1000, space(s), room); return L.length ? { ...plain, how: 'can', ...(studio.plan?.(t.ms, L) || { h: L[0][1], fps: FPS, sec: 0 }) } : plain; },
    drop(id) { tapes.get(id)?.drop(); tapes.delete(id); if (last?.id === id) last = null; }, /** Albüm kapandı: hazır film bellekten bırakılır. */ rest() { last = null; },
    /** Film telefonun galerisine indi. Tam kalitelisi albüme sığmamıştıysa kaydına yazılır: oyuncu onu orada bulur. */ async saved(id) { const b = last?.id === id && last.best && last.blob, t = tapes.get(id); if (!b || !t) return; t.out = true; await album.note?.(id, { out: { h: b.h, fps: b.fps || FPS } }); },
    /** quick: yeniden çizme, çekileni ver. room: telefonda kalan yer. step('best' | 'plain'): ne yapıldığı. progress(0..1, kalan sn). */
    async make(s, { quick = false, room = 1 / 0, progress = () => {}, step = () => {}, signal = null } = {}) {
      if (last?.id === s.id && (last.best || quick || !F.can(s.id))) return last; const film = await album.file(s.id); if (!film) throw Object.assign(new Error('film yok'), { name: 'BadFilm' }); if (s.best) return last = { id: s.id, blob: film, best: true, said: '' }; let miss = '';
      if (!quick && F.can(s.id) && await studio.ready()) try {
        const t = tapes.get(s.id), sizes = sizesFor(t.ms / 1000, space(s), room); if (!sizes.length) throw Object.assign(new Error('no room'), { name: 'NoRoom' }); step('best'); const blob = await studio.make(t, { film: { blob: film }, at: s.at, stamp: t.stamp && stamp, sizes, native: aac, progress, signal }); last = { id: s.id, blob, best: true, said: '' }; const done = last; if (await album.swap?.(s.id, blob, { w: blob.w, h: blob.h, ms: blob.ms, fps: blob.fps, type: 'video/mp4', best: true })) F.drop(s.id); return last = done;
      } catch (e) { if (e.name === 'AbortError') throw e; miss = e.name === 'NoRoom' ? 'noroom' : 'asfilmed'; console.warn('[film] yeniden çizilemedi:', e.name, e.message); }
      step('plain'); const o = { at: s.at, native: aac, progress, signal }; let blob, said = '';
      try { blob = await plain(film, o); } catch (e) { if (e.name === 'NoAac') { said = 'mute'; blob = await plain(film, { ...o, mute: true }); } else if (e.name === 'NoH264') { said = 'webm'; blob = film; } else if (e.name === 'AbortError' || e.name === 'BadFilm') throw e; else { console.warn('[film]', e); throw Object.assign(e, { name: 'BadFilm' }); } }
      return last = { id: s.id, blob, best: false, said: miss || said, mute: said === 'mute' };
    },
  };
  return F;
}
