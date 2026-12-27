# Hafıza: bu projede bildiğim her şey

27 Aralık 2026, 11:45 UTC. Bu dosya başka bir oturumdaki Claude içindir. Oyuncu "bildiğin her şeyi GitHub'a yaz, öteki oradan okusun" dedi. Ayrıntı `docs/DEVIR.md`, mimari `docs/MIMARI.md`, Android `docs/ANDROID.md`, sunucu `docs/ONLINE.md` içindedir.

**Hangi iş için geldin?**
- Google Play'e koymak için geldiysen: `docs/PLAY-GOREV.md` dosyasını oku ve onu yap. Oyunun koduna dokunma.
- Oyunu sürdürmek için geldiysen: önce oyuncuya bulut oturumunun hâlâ çalışıp çalışmadığını sor. Çalışıyorsa aynı dala iki kişi birden yazmasın.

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
| Pankart | Yalnız yazı: FREERIDERX APP, freeriderx.com. **Logo yok.** Depoda geçebilen tek gerçek ad budur; öteki marka adları uydurmadır |
| Seslendirme | Kapalı |
| Maçka | 3-2-3; üçlüler zor, zıplama basılı tutulur |
| Şehirdeki insanlar | Över, kızar, takılır ama az konuşur; yalnız balon, küfür yok |
| BMX | Sarı, frensiz, ayakla durur: "ZOIK Dee-Zee", 420 Coin |
| Düğmeler | Köşeli çizim (B) seçildi |
| Deneme sürümü | Sınırsız para açık. **Mağaza sürümünde kapalı** (`--magaza`) |
| Yanıtsız kalanlar | Haftalık skate yarışması: yapılmaz. Kolay ayarda sert hatada düşme: değiştirilmez |

**Oyuncunun açık onayı olmadan yapılmaz:** yeni sunucuyu buluta kurmak, uzaktan güncelleme yayınlamak, mağazada yayınlamak, para harcamak, tanıtımı paylaşmak, başka dala göndermek.

## Yapılan ve süren işler
Hepsi bulut oturumunun bilgisayarında, `yeni/…` dallarındadır; sınandıkça bu dala gelir.

**Birleşti, 2.16.0'ı bekliyor (`yeni/toplu`):** ekranların yeni görünümü, göbek sesleri, ücretli oda, zıplama ve sürücü fiziği, Coin ile öğrenilen beceriler, whip, table top, FreeriderX pankartları, telefona inen filmin düzeltilmesi, düşünce kırılan bisiklet, sürücünün yeni görünüşü, değişen aktarıcılar.

**Son düzeltmesi sürüyor:** Maçka, yeni ekipman, gerçek kameralar, bankta oturma, kalabalıkta akıcılık, tek düzen simgeler, oda ekranının resimleri.

**Sürüyor:** enduro maşaları (Rox 36 ve Rokko), 19 bisikletin gerçeğine benzetilmesi, şehirdeki insanlar, göğüs korumaları, büyük harita (skate park, bisiklet yolu, bisiklet parkı ve teleferik, müze, kale, liman), sarı BMX.

**Sırada:** canlı renkler ve downhill ruhu, kendi bisikletini toplama, Google ve Apple ile giriş ve profil resmi, sezon bileti, insanların sözleri, 144 kare denemesi, hata avı, App Store.

**Bilinen açıklar:** liman kalabalıkta ağır; gerçek satın alma hiç denenmedi; telefonda kare ölçümü yok; saat kulesinin arkasında kamera duvara giriyor; benzetilmiş adlarda marka itirazı olabilir.

## Güvenlik
- Depo herkese açıktır. İmza anahtarı, parola, sunucunun adresi, oyuncunun fotoğrafları ve e-postası buraya **konmaz**. Anahtar ve adres oyuncunun `stepdown-devir.zip` dosyasındadır.
- Anahtar kaybolursa yeni APK eskisinin üstüne kurulmaz.
- Oyuncudan parola isteme, sohbete anahtar yapıştırtma.
- Cloudflare hesabında oyuncunun iki eski sitesi daha var: dokunma.
