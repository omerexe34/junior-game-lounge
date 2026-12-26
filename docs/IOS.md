# Stepdown'ı iPhone ve iPad'de çıkarmak

Uygulamanın bütün dosyaları hazır, ama **bir Mac'te ya da iPhone'da daha hiç derlenmedi ve açılmadı.** İlk derlemeyi GitHub'ın kiralık Mac'i yapacak.

## 1. Yalnız senin yapabileceklerin

Mac'in olması gerekmez, hepsi tarayıcıda yapılır.

1. **Üye ol:** developer.apple.com, Apple Developer Program. Yılda 99 dolar. Onay birkaç gün sürebilir.
2. **Satış sözleşmesi:** appstoreconnect.apple.com > Business. "Paid Apps" sözleşmesini onayla, banka ve vergi bilgini gir. Bu bitmeden Coin satışı çalışmaz.
3. **Uygulamayı aç:** önce developer.apple.com > Identifiers bölümünde `com.juniorfreeride.game` kimliğini aç, In-App Purchase işaretli olsun. Sonra App Store Connect > Apps > + ile Stepdown adında bir iOS uygulaması aç ve bu kimliği seç.
4. **Satılan ürünler:** uygulamanın In-App Purchases bölümünde sekiz ürün aç. Hepsinin türü **Consumable**. Adlar harfi harfine böyle olmalı:

   | Product ID | Ne veriyor | Fiyat |
   |---|---|---|
   | `coins_40k` | 40.000 Coin | 0,99 $ / 29,99 TL |
   | `coins_100k` | 100.000 Coin | 1,99 $ / 59,99 TL |
   | `coins_300k` | 300.000 Coin | 4,99 $ / 129,99 TL |
   | `coins_750k` | 750.000 Coin | 9,99 $ / 249,99 TL |
   | `starter` | Başlangıç paketi | 0,99 $ / 19,99 TL |
   | `room_m` | 12 kişilik arkadaş odası, 30 gün | 0,99 $ / 29,99 TL |
   | `room_l` | 30 kişilik arkadaş odası, 30 gün | 1,99 $ / 59,99 TL |
   | `room_xl` | 100 kişilik arkadaş odası, 30 gün | 4,99 $ / 129,99 TL |

   İki dildeki adları ve açıklamaları `magaza/URUNLER.md` içinde. Oda geçişleri abonelik değildir, kendiliğinden yenilenmez. Apple süreli bir hak için **Non-Renewing Subscription** türünü isteyebilir; öyle derse bu üçünü o türde, **başka kimlikle** yeniden açmak gerekir (kullanılmış kimlik bir daha açılamaz): o zaman bana söyle.

5. **Anahtar:** App Store Connect > Users and Access > Integrations > App Store Connect API. Rolü **Admin** olan bir anahtar aç. Dosyası yalnız bir kez iner, iyi sakla, kimseye yollama.
6. **Anahtarı GitHub'a koy:** depoda Settings > Secrets and variables > Actions. Sohbete ya da dosyaya yazma.

   | Ad | Değer |
   |---|---|
   | `APPSTORE_KEY` | inen `.p8` dosyasının içindeki yazının hepsi |
   | `APPSTORE_KEY_ID` | anahtarın numarası |
   | `APPSTORE_ISSUER_ID` | aynı sayfadaki Issuer ID |
   | `APPLE_TEAM_ID` | developer.apple.com > Membership sayfasındaki Team ID |
   | `ONLINE` | oyun sunucusunun adresi, `wss://` ile. Boşsa birlikte sürüş kapalı olur |

7. **Dene:** yükleme bitince telefonuna TestFlight uygulamasını kur, App Store Connect > TestFlight'ta kendini ekle. TestFlight'ta satın almalar para çekmez.
8. **Yayınla:** ekran resimleri, açıklama, yaş soruları ve gizlilik soruları. Gizlilikte topladıklarımız: kullanıcı kimliği, oyun içeriği, satın alma geçmişi. Hepsi oyunun çalışması için, izleme yok. Sonra Submit for Review.

## 2. Teknik bölüm

| Ne | Nerede |
|---|---|
| Kabuk (Swift) ve sayfadaki yarısı | `ios/JuniorFreeride/`, `kopru.js` |
| Xcode projesi | `ios/Stepdown.xcodeproj`. Elle değiştirilmez, `node tools/ios/proje.mjs` yazar |
| Oyunu hazırlamak | `npm run ios` (`www/` ve `ios/Surum.xcconfig`). Satılan yapım: `npm run ios -- --magaza` |
| Derlemek, TestFlight | `.github/workflows/ios.yml`. Nasıl başlatıldığı dosyanın başında |

Mac'te: `npm run ios`, sonra `ios/Stepdown.xcodeproj` açılır, Signing & Capabilities'te takım seçilir, telefon bağlanıp çalıştırılır. En düşük iOS 15.

Sayfa `jf://localhost/` adresinden açılır. **Bu adres değişmez:** oyuncunun kaydı adrese bağlıdır.

Android'den ayrılanlar: `exit`, `fps`, `updateWebView` yoktur (iOS'ta uygulama kendini kapatmaz, sayfa en çok 60 kare çizer, WebKit telefonla güncellenir). Sesli sohbet tarayıcının ses kodlayıcısını ister, bu yüzden yalnız iOS 26 ve yenisinde çalışır.

### Mac olmadan denetlenenler

| Komut | Neye bakar |
|---|---|
| `node tools/ios/denetle.mjs --arac <klasör>` | Gerçek Swift derleyicisi (WebAssembly) bütün kabuğun türlerini denetler. Apple'ın kitaplıkları yoktur, yerlerine elle yazılmış `tools/ios/apple.swift` durur: orada yanlış yazılmış bir imza ancak Mac'te görülür. Dosya sunan ve iletileri okuyan parçaların sınamaları gerçekten çalışır |
| `node --import ./tools/node-assets.mjs --test tests/ios-kabuk.test.mjs` | Proje dosyası, bildirimler, sözler, simge, dosya türleri, köprünün iki yakası |
| `node tools/ios/sayfa.mjs --shots` | Oyun gerçek `kopru.js` ile, sahte kabukta, Chromium'da. WebKit değildir |

### Gerçek iPhone'da bakılacaklar

- Açılış süresi, bellek (en az 3 GB'lık telefonda uzun sürüş), kare hızı.
- Çentik payı iki yönde, alttaki çizgiye değince oyundan çıkılmaması.
- Ses: sessiz anahtarı, çalan müzik, sesli sohbet açılıp kapanınca oyunun sesi.
- Titreşim, kask kamerası çekimi, Fotoğraflar'a kaydetme, paylaşma.
- `juniorfreeride://` davet bağlantısı, uygulama kapalıyken ve açıkken.
- Satın alma: başarılı, vazgeçilen, ebeveyn onayı bekleyen, ödeme biter bitmez uygulama kapatılan.
- İmzasız arşivin `-exportArchive` ile imzalanması. Apple bunu açıkça belgelemez; olmazsa arşiv adımı da imzalı alınır.

### Satışın sunucu yanı
Kabuk makbuz olarak Apple'ın imzaladığı yazıyı (JWS, birkaç KB) verir; sunucu imza zincirini, uygulamayı, ürünü ve iadeyi denetler, alışverişi `transactionId` ile tekilleştirir (`server/src/apple.js`, docs/ONLINE.md "Satış"). **Satıştan önce iki iş kalır:** Apple Root CA G3'ün parmak izini `APPLE_ROOT` değerine koymak (boşken oyun Coin'i verir ama alım hesaba yazılmaz, makbuz telefonda bekler ve sonra yazılır) ve o sunucuyu yüklemek. İkisi bitmeden iPhone sürümünü yayınlama.

