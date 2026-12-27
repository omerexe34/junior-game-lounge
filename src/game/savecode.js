import { repairSave } from './store.js';

/**
 * Kaydı başka telefona ya da uygulamaya taşıyan yazı: "JF2.<base64>.<denetim>". Kopyalanıp mesajla yollanacak kadar kısa olsun diye
 * yarış hayaletleri girmez; ayarlar da girmez, çünkü onlar aygıta özeldir. Hediyenin günü ve satın alma fişleri (market) girer: kod geri yüklenince aynı hediye ya da paket ikinci kez verilmez.
 * JF1, 1 Coin'in 1 dolar olmasından önceki koddur; okunur ama yazılmaz: eski oyun JF2'yi tanımaz, yoksa yeni parayı eski sanır, güncellenince bir kez daha yüze bölerdi.
 * Dolabında yalnız kadro olan kayıt JF3 ile yazılır: onu bilmeyen oyun kodu geri çevirir, kadroyu sessizce silmez. Kadrosu olmayanınki JF2 kalır, eski oyun da okur.
 */
const FIELDS = ['v', 'money', 'xp', 'owned', 'loadout', 'builds', 'done', 'best', 'found', 'stats', 'market', 'skills', 'practice'], ODD = /[^\x00-\x7f]/g;
const sum = s => { let k = 2166136261; for (let i = 0; i < s.length; i++) k = Math.imul(k ^ s.charCodeAt(i), 16777619); return (k >>> 0).toString(36); };

export function packSave(data) {
  const o = {}; for (const k of FIELDS) o[k] = data[k];
  const body = btoa(JSON.stringify(o).replace(ODD, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))); return `JF${data.owned.some(id => id.startsWith('kadro.')) ? 3 : 2}.${body}.${sum(body)}`;
}

/** Yazıdaki kayıt; eksik ya da bozuksa null. Kodun çevresindeki yazı ve mesajla gelirken araya giren boşluklar sorun olmaz. */
export function readSave(text) {
  const m = /JF[123]\.([\w+/=]+)\.([0-9a-z]+)/.exec(String(text ?? '').replace(/[\s\u200b-\u200f\u2060\ufeff]+/g, '')); if (!m) return null;
  for (let end = m[2]; end; end = end.slice(0, -1)) if (end === sum(m[1])) try { return repairSave(JSON.parse(atob(m[1]))); } catch { return null; } // kodun hemen ardına yazı yapışmış olabilir
  return null;
}
