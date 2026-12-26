/**
 * Bu oyunun istediği en az kabuk numarası (Android: UpdateStore.SHELL). Uzaktan gelen oyun eski bir kabukta da açılabilir: oyun kabuğun yeni bir işine dayanmadan
 * çalışamıyorsa ikisi birlikte artar, eski kabuk yeni oyunu indirmez, oyuncuya "yeni uygulamayı kur" der. Kabukta yoksa sessizce atlanan işler için artırma. Anlatım: docs/GUNCELLEME.md.
 */
export const KABUK = 1;

/** Kabuğun söylediği durum: { durum, surum, boy } ya da null (tarayıcı, eski kabuk, güncelleme kapalı). durum: '' daha bakılmadı · guncel · bakiyor · iniyor · dur (sürüşten sonra sürer) · bekliyor (kotasız ağ) · hazir · kabuk · yer · hata · dondu (yenisi açılmadı, eskisine dönüldü). */
export function readUpdate(text) { try { const u = JSON.parse(text); return u && typeof u.durum === 'string' ? { durum: u.durum, surum: String(u.surum || ''), boy: +u.boy || 0 } : null; } catch { return null; } }
