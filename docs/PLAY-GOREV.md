# Görev: Stepdown'u Google Play kapalı testine koy

> **Yapıldı (27 Aralık 2026):** 2.15.0 kapalı testte yayında, 12 kişinin 14 gün kalması bekleniyor. Yeni AAB aynı kanala güncelleme olarak yüklenir. Aşağısı kayıt için duruyor.

Sen oyuncunun Mac'indeki Claude'sun. Chrome'da oyuncunun açık Google hesabıyla Play Console'u (play.google.com/console) **sen kullanırsın**; oyuncu yalnız giriş yapar ve onay verir. Kısa ve sade Türkçe konuş.

## Neden acele
Kasım 2023'ten sonra açılan kişisel hesaplarda Google, herkese açmadan önce en az **12 kişinin 14 gün aralıksız** kapalı testte kalmasını ister. Süre 12 kişi katılınca işler. Oyuncu bu süre şimdiden işlesin istiyor; yeni özellikler aynı teste güncelleme olarak gelir.

## Gerekenler
- **Paket** (`stepdown-play-….aab`): bulut oturumu oyuncuya sohbette zip olarak verir. Depoda yoktur.
- **Yazılar:** `magaza/en-US.txt` (varsayılan), `magaza/tr-TR.txt`.
- **Resimler:** `magaza/icon-512.png`, `magaza/kapak.jpg`, `magaza/ekran-1, 2, 4, 5, 7, 8.jpg`. `ekran-3` eski fiyatları gösterir, koyma.
- **Form cevapları:** `magaza/FORMLAR.md`.
- **Gizlilik adresi:** oyuncunun sohbetinde yazıyor, ona sor. Depoya yazma.

## Kurallar
- Parola, doğrulama kodu, kimlik, kart ve banka bilgisini isteme ve yazma. O ekranda dur, oyuncu yapsın.
- Google'ın sözleşme ve beyan kutularını işaretlemeden önce ne olduğunu bir cümleyle söyle, onay al.
- "İncelemeye gönder" düğmesinden hemen önce dur, özetle, onay al.
- **Üretim** kanalına hiçbir şey gönderme. Hesaptaki öteki uygulamalara dokunma. Para harcama.
- Burada olmayan bir soru çıkarsa uydurma, oyuncuya sor.

## Adımlar
1. Ana sayfada 12 kişi ve 14 gün şartı var mı bak, oyuncuya söyle.
2. `com.juniorfreeride.game` kimlikli ya da Stepdown adlı uygulama var mı bak. Yoksa oluştur: ad `Stepdown`, dil İngilizce (en-US), Oyun, ücretsiz.
3. Mağaza sayfasını doldur, Türkçe çeviriyi ekle. İletişim e-postasını oyuncuya sor. Tanıtım videosu boş kalsın.
4. Uygulama içeriğini `FORMLAR.md` ile doldur. Hedef yaş 13 ve üstü. **Reklam: Evet** (yakında gelecek sürümde oyuncunun kendi uygulamasının pankartları var; Google bunu da reklam sayıyor; `FORMLAR.md` "yok" dese de bu geçerli). Gizlilik adresini önce sekmede aç; açılmıyorsa ya da iletişim adresi yoksa forma koyma, oyuncuya söyle.
5. Test > Kapalı test > yeni sürüm: `.aab` dosyasını yükle. Uygulama imzalamada Google'ın önerdiği seçenek kalsın. Hata çıkarsa sözünü aynen oyuncuya ver, o da bulut oturumuna iletsin.
6. Ülkeler: hepsi, en az Türkiye. Test kullanıcıları: oyuncunun Gmail listesi, en az 12, iyisi 15.
7. Onay alınca incelemeye gönder. Katılma bağlantısını oyuncuya ver: herkes açıp katılmalı, oyunu kurmalı, 14 gün testten çıkmamalı.

## Bu görevde olmayanlar
Coin ürünleri (`magaza/URUNLER.md`), ödeme profili, sunucunun satış anahtarı, herkese açma. Hepsi sonra.
