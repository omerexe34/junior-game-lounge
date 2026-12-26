/**
 * Çeken arkadaşın ve sürücünün ses paketleri (tools/seslendir.mjs yazar, konus.js okur).
 * Seslendirme oyuncunun isteğiyle ŞİMDİLİK KAPALI: paketler oyuna girmez, ayar satırları çizilmez, kimse konuşmaz. Kayıtlar assets/anlatici içinde durur. Yeniden açmak için SESLENDIRME'yi true yap, aşağıdaki iki satırı geri koy:
 *   import tr from '../../assets/anlatici/tr.ses'; import en from '../../assets/anlatici/en.ses'; import soluk from '../../assets/anlatici/soluk.ses';
 *   export const PACKS = { tr, en }, SOLUK = soluk;
 */
export const SESLENDIRME = false, PACKS = {}, SOLUK = null;
