# Görev: ikinci sohbet, sınama ve akıcılık (27 Aralık 2026, 16:00 UTC)

Sen başka bir hesapta açılmış Claude'sun. İlk sohbet hâlâ çalışıyor: 14 ekiple yeni özellikleri bitiriyor ve sonunda hepsini birleştirip tek APK verecek. Senin kendi bilgisayarın var, işin **hata avı ve akıcılık**. Birbirinize karışmazsınız, çünkü sen kendi dalında çalışırsın.

## Kurallar
- Önce `docs/HAFIZA.md`, sonra `docs/DEVIR.md` bölüm 0, `docs/MIMARI.md` ("Bütçe" dahil), `docs/devir/ortak.md` 3, 4, 7-10. kurallar.
- Dal: `claude/happy-cori-yyjnyj` ucundan **`yeni/sinav`** dalını aç, yalnız oraya commit at ve gönder. `claude/happy-cori-yyjnyj`, `main` ve öteki dallara hiçbir şey gönderme. Çekme isteği açma.
- Commit iletileri Türkçe, her düzeltme ayrı ve küçük commit: ilk sohbet onları tek tek alacak. Sık gönder.
- Oyuncu teknik değildir. Kısa, sade Türkçe yaz, soru sorma, mantıklı olanı seç. APK verme (oyuncu her şey bitince tek APK istiyor), video çekme.
- Depo herkese açıktır: anahtar, parola, sunucu adresi, kişisel bilgi, fotoğraf koyma. Sunucuya kurulum, mağazaya gönderme, uzaktan güncelleme yapma.
- Yeni özellik ekleme, görünüş ve fiyat değiştirme, sınama gevşetme.
- Ajan açabilirsin. 4 çekirdekte aynı anda en çok 2 tarayıcı, en çok 4-5 ajan: fazlası hepsini yavaşlatır.

## Neden bu iş
Oyuncunun bulduğu hata: Maçka'nın başında soldaki merdivene girince ekran donuyor, bir daha gelmiyordu. Çizimsiz fizik sınamaları görmedi, çünkü bozulan yalnız çizimdi: `wheels.js` 70 cm'den uzun basamakta NaN veriyor, three.js her karede hata atıyordu (düzeltme `4f068f0`, sınaması `tests/uzun-basamak.test.mjs`). **Bundan sonra her yer gerçek sayfada sürülüp çizilecek.**

## İşler, bu sırayla
1. **Çizerek tarama aracı.** `tools/play.mjs` üstüne `dev/cizim-tara.mjs`: her merdivene, transfere, rampaya, hatta, göreve, yarışa ve Maçka'nın her basamağına gerçek sayfada sürücü bırakır, 0,3 saniyede bir kare çizdirir. Yakalar: sayfa hatası, NaN olan matris ya da kemik, GL hatası, bağlam kaybı, 100 ms'den uzun kare, artan ağ, doku ve program sayısı, zeminin altına düşme, bir yerde sıkışma, kameranın duvara girmesi. Yürüme, bankta oturma, düşme ve kalkma, ışınlanma, garaj ve dükkân gidiş dönüşü de taransın. Bölünüp iki tarayıcıda yan yana koşabilsin, kaldığı yerden sürsün. Yeni harita, bisiklet ve karakterler gelince **değişmeden** yeniden koşulabilmeli: listeyi dünyadan okusun, elle yazılmasın.
2. **Tara, bulduklarını kök nedenden düzelt**, her birine sınama yaz.
3. **Rastgele oynayan robot** (`dev/maymun.mjs`): uzun koşu, bellek ve kare süresi izlensin.
4. **Akıcılık.** Hedef telefon: 144 Hz, 2400x1080, Adreno 650. Kare başına işlemci süresini ölç (`dev/kare-profil.mjs`, `dev/profil.mjs`), en pahalı işleri azalt: liman, kalabalık, gölge, arayüz. Kare başına yeni nesne ayrılmasın. `crew-worker`, `far-worker`, `pismis-worker` ana betiğin dışına ayrı dosyaya çıksın (Android ve iOS kabuğunda, tek dosyalık derlemede de açılmalı). Önce ve sonra sayıları yaz. Görüntü bozulmasın.
5. **Bütün sınama takımı** tek seferde: `npm test`. Kırmızı kalanları ayır: gerçek hata mı, yeniden üretilecek dosya mı.

## Dokunma, başka ekipte
Bisiklet, maşa ve parça modelleri; sürücü modeli, duruşu ve `src/models/rider*`; göğüs koruması; `src/world/` içindeki yeni semtler ve ışık renkleri; ekranlar ve simgeler; `src/data/catalog.js`, `market.js`, `season.js`; hesap ve sunucu; kayıt sürümü (`SAVE_VERSION`). Orada hata bulursan düzeltme: rapora dosya, satır, nasıl çıktığı ve çaresiyle yaz. Tek satırlık çökme düzeltmesi serbesttir, ayrı commit olsun.

## Rapor
`docs/devir/SINAV-RAPOR.md` (yalnız `yeni/sinav` dalında): bulunan her hata, düzeldi mi, commit numarası, kanıtı; akıcılık sayıları önce ve sonra; sınanmayan yerler. Her iki saatte bir güncelle ve gönder. Oyuncuya her aşamada iki üç cümleyle ne bulduğunu yaz. İlk sohbet raporu GitHub'dan okur; birleştirme bitince oyuncu sana "yeniden tara" der, o zaman `claude/happy-cori-yyjnyj` dalını kendi dalına al (merge) ve 1-3. işleri yeniden koş.
