# Hafıza: bu projede bildiğim her şey

27 Aralık 2026, gece (dördüncü devir). **Süren işlerin en yeni hâli `docs/DEVIR.md` bölüm 00'dadır.** Bu dosya başka bir oturumdaki Claude içindir. Oyuncu "bildiğin her şeyi GitHub'a yaz, öteki oradan okusun" dedi. Ayrıntı `docs/DEVIR.md`, mimari `docs/MIMARI.md`, Android `docs/ANDROID.md`, sunucu `docs/ONLINE.md` içindedir.

**Hangi iş için geldin?**
- Google Play'e koyma işi bitti: 2.15.0 kapalı testte yayında. Yalnız oyuncu isterse `docs/PLAY-GOREV.md`.
- Oyunu sürdürmek için geldiysen: `docs/DEVIR.md` bölüm 00. Mac'teki oturumun ekipleri de durunca iş yalnız yeni oturumdadır.

## Oyuncu
- Türkçe konuşur, teknik değildir, telefondan yazar. Kısa, sade Türkçe yaz. Soru sorma, mantıklı olanı seç, sonra bildir.
- Android telefonu 144 Hz, 2400x1080 (Adreno 650). Mac'i var.
- Biten her parçanın **resmini** ister. "Video yapma daha yeter" dedi (27 Aralık): yeni video çekme.
- Tarayıcı sürümü istemez, APK ister. Çekme isteği açılmaz, `main` dalına dokunulmaz.
- "Mantıksız bir şey olursa yapma, düşün öyle yap."

## Oyun
**Stepdown** (eski adı Junior Freeride): merdiven şehrinde açık dünya freeride bisiklet oyunu. three.js, düz ES modülleri, esbuild; Android WebView kabuğu (Java), iOS WKWebView kabuğu, Node sunucu (`server/`) ve Cloudflare sunucusu (`server/bulut/`). Paket kimliği `com.juniorfreeride.game`; değişmez, değişirse kayıtlar kaybolur.

Bu dalda (`claude/happy-cori-yyjnyj`) duran ve oyuncuda olan son sürüm **2.15.0**: 19 bisiklet, dolar ekonomisi, etrafa bakma, keskin resimler, yeni açılış.

## Verilmiş kararlar
| Konu | Karar |
|---|---|
| Para | 1 Coin = 1 dolar. Paketler 400 / 1.000 / 3.000 / 7.500 Coin: 29,99 / 59,99 / 129,99 / 249,99 TL |
| Sezon bileti | Aylık, 99,99 TL / 2,99 $; yana kaydırılan ödül yolu |
| Odalar | 5 kişiye kadar bedava. 12, 30, 100 kişi: 29,99 / 59,99 / 129,99 TL, 30 gün, kendiliğinden yenilenmez, yalnız oda sahibi öder. Açık şehir bedava, 300 kişi |
| Yaş | 13+. Açık şehirde sesli konuşma yok |
| Hava ve saat | Yalnız oda sahibi seçer |
| Pankart | Yalnız yazı: FREERIDERX APP, freeriderx.com. **Pankartta logo yok.** Depoda geçebilen tek gerçek ad budur; öteki marka adları uydurmadır |
| Seslendirme | Kapalı |
| Ekran renkleri | **Mor ve pembe yok** (hiçbir ekranda, hiçbir sezon ayında) |
| Parçalar | Bir parça aynı anda tek bisiklette; ikincisi ayrıca alınır |
| İlk kurulum | Pro ayar, yardım kapalı, botlar kapalı; kız ya da erkek seçilir |
| Teslim | Her şey bitince tek APK ve tek AAB; arada dosya verilmez |
| Maçka | 3-2-3; üçlüler zor, zıplama basılı tutulur |
| Şehirdeki insanlar | Över, kızar, takılır ama az konuşur; yalnız balon, küfür yok |
| BMX | Sarı, frensiz, ayakla durur: "ZOIK Dee-Zee", fiyatı kurala göre 500 Coin |
| Uygulama simgesi | 13 numara: oyundan bir kare (devir zip'inde `simge/`). Yapay çizim istemedi |
| Apple | Mağaza sayfası taslak hâlinde hazır, gönderme **durdu**: oyuncu "devam" demeden dokunulmaz |
| Düğmeler | Köşeli çizim (B) seçildi |
| Deneme sürümü | Sınırsız para açık. **Mağaza sürümünde kapalı** (`--magaza`) |
| Yanıtsız kalanlar | Haftalık skate yarışması: yapılmaz. Kolay ayarda sert hatada düşme: değiştirilmez |

**Oyuncunun açık onayı olmadan yapılmaz:** yeni sunucuyu buluta kurmak, uzaktan güncelleme yayınlamak, mağazada yayınlamak, para harcamak, tanıtımı paylaşmak, başka dala göndermek.

## Yapılan ve süren işler
`docs/DEVIR.md` bölüm 00.

**Bilinen açıklar:** liman kalabalıkta ağır; gerçek satın alma hiç denenmedi; telefonda kare ölçümü yok; saat kulesinin arkasında kamera duvara giriyor; benzetilmiş adlarda marka itirazı olabilir.

## Güvenlik
- Depo herkese açıktır. İmza anahtarı, parola, sunucunun adresi, oyuncunun fotoğrafları ve e-postası buraya **konmaz**. Anahtar ve adres oyuncunun `stepdown-devir-4a.zip` dosyasındadır.
- Anahtar kaybolursa yeni APK eskisinin üstüne kurulmaz.
- Oyuncudan parola isteme, sohbete anahtar yapıştırtma.
- Cloudflare hesabında oyuncunun iki eski sitesi daha var: dokunma.
