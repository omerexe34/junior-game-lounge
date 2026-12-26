import { SIZES } from './film-cizim.js';
import { plainFilm } from './film-sade.js';

/**
 * Albümdeki filmin telefondan çıkacak hâli. Sıra: izi (film-iz.js) bu oturumda duruyorsa en iyi kalitede yeniden çizilir (film-cizim.js); yoksa ya da çizilemezse çekilen film sıradan mp4'e çevrilir (film-sade.js).
 * Çizilen film albümdekinin yerine geçer (yer varsa): bir daha beklenmez. make → { blob, best, said }; said: 'mute' ses konamadı (eski kabuk, AAC kodlayıcısı yok), 'webm' bu telefon H.264 yazamıyor. Atar: AbortError, BadFilm.
 */
const TAPES = 6, ROOM = 900e6; // elde tutulan iz sayısı, toplam bayt; dolunca en eskisi bırakılır (iz yoksa film yine kaydedilir)
export function createFinisher({ album, studio, stamp = null, aac = undefined, plain = plainFilm }) {
  const tapes = new Map(); let last = null;
  const F = {
    /** Çekim albüme girince izini tutar. */
    keep(id, tape) { if (!tape) return; tapes.set(id, tape); let sum = 0; for (const t of tapes.values()) sum += t.bytes; for (const [k, t] of tapes) if (tapes.size > 1 && (tapes.size > TAPES || sum > ROOM)) { sum -= t.bytes; t.drop(); tapes.delete(k); } },
    /** Film yeniden çizilebilir mi? */ can: id => !!tapes.get(id) && !tapes.get(id).dead && !!studio, tape: id => tapes.get(id),
    drop(id) { tapes.get(id)?.drop(); tapes.delete(id); if (last?.id === id) last = null; }, /** Albüm kapandı: hazır film bellekten bırakılır. */ rest() { last = null; },
    /** quick: yeniden çizme, çekileni ver. room: telefonda kalan yer; film oraya iki kez yazılır (önbellek, galeri), sığmayacaksa daha küçüğü çizilir. step('best' | 'plain'): ne yapıldığı. */
    async make(s, { quick = false, room = 1 / 0, progress = () => {}, step = () => {}, signal = null } = {}) {
      if (last?.id === s.id && (last.best || quick || !F.can(s.id))) return last; const film = await album.file(s.id); if (!film) throw Object.assign(new Error('film yok'), { name: 'BadFilm' }); if (s.best) return last = { id: s.id, blob: film, best: true, said: '' };
      if (!quick && F.can(s.id) && await studio.ready()) try {
        const t = tapes.get(s.id), sizes = SIZES.filter(q => q[2] / 8 * t.ms / 1000 * 2.2 + 6e7 < room); if (!sizes.length) throw new Error('no room'); step('best'); const blob = await studio.make(t, { film: { blob: film }, at: s.at, stamp: t.stamp && stamp, sizes, native: aac, progress, signal }); last = { id: s.id, blob, best: true, said: '' }; const done = last; if (await album.swap?.(s.id, blob, { w: blob.w, h: blob.h, ms: blob.ms, type: 'video/mp4', best: true })) F.drop(s.id); return last = done;
      } catch (e) { if (e.name === 'AbortError') throw e; console.warn('[film] yeniden çizilemedi:', e.name, e.message); }
      step('plain'); const o = { at: s.at, native: aac, progress, signal }; let blob, said = '';
      try { blob = await plain(film, o); } catch (e) { if (e.name === 'NoAac') { said = 'mute'; blob = await plain(film, { ...o, mute: true }); } else if (e.name === 'NoH264') { said = 'webm'; blob = film; } else if (e.name === 'AbortError' || e.name === 'BadFilm') throw e; else { console.warn('[film]', e); throw Object.assign(e, { name: 'BadFilm' }); } }
      return last = { id: s.id, blob, best: false, said };
    },
  };
  return F;
}
