# Uzaktan güncelleme

Oyuncu APK'yı bir kez kurar; sonraki oyun güncellemeleri uygulamanın içine kendiliğinden iner. Yalnız sayfanın dosyaları (`www/`: sayfa, `oyun.js`, `veri/`, hazır dünya) yenilenir. Uygulamanın kendi kodu (Java, dex, so) hiçbir zaman inmez; kabuk değişince yine yeni APK gerekir.

## Yayımlamak: iki komut

```
ONLINE=wss://sunucu npm run app
npm run guncelle -- --cikti /yayin/klasoru
```
Sonra klasörün içi, APK'daki adrese olduğu gibi yüklenir: önce `p/`, en son `KANAL/surum.txt`. Aracın kendisi hiçbir yere yüklemez.

- `ONLINE` son APK'dakiyle aynı olmalı. Bir önceki yayından farklıysa araç durur (unutulursa herkesin birlikte sürüşü kapanırdı); bilerek değiştiyse `--sunucu-degisti`.
- Aynı çıktı klasörünü her yayında yeniden kullan: eski parçalar üç yayın boyunca kalır, indirmesi süren telefon yarıda kalmaz. Klasör kaybolduysa sunucudakini geri indir.
- `--kanal magaza`: mağaza sürümünün yayını. `--kuru`: yazmadan kaç MB ineceğini söyler. `package.json` sürümünü de büyüt, oyuncu ayarlarda onu görür.
- Bozuk çıkan yayını geri almak: eski `www/` klasörünü yeniden yayımla. Numara hep büyür, telefon eskisine inmez.
- Kayıt biçimi geriye uyumlu kalmalı: bozuk çıkan sürümden dönülünce eski oyun aynı kaydı okur.

## Bir kez yapılacaklar

1. `node tools/guncelle/anahtar.mjs`: `~/.junior-freeride/` içine iki dosya yazar. `guncelleme-gizli.pem` yayını imzalar; depoya, sohbete, sunucuya konmaz, yedeği saklanır. Kaybolursa telefonlardaki uygulamalar bir daha uzaktan güncellenemez, yeni APK ister. Başka yerdeyse `--anahtar dosya` ya da `GUNCELLE_GIZLI` (dosya yolu ya da PEM'in kendisi).
2. APK'yı adresle derle: `GUNCELLE=https://yayin.adresi/klasor/ ONLINE=wss://sunucu npm run android -- --yanina`. Açık anahtar `guncelleme-acik.pem` dosyasından (ya da `GUNCELLE_ANAHTAR`) pakete girer. `GUNCELLE` verilmezse güncelleme kapalıdır, uygulama ağa hiç çıkmaz. Android Studio ile derlenen pakette de kapalıdır.
3. Kanal kendiliğinden seçilir: `--magaza` ile derlenen paket `magaza`, ötekiler `deneme` kanalına bakar (`GUNCELLE_KANAL` ile değişir). Kanal imzanın içindedir: denemenin içeriği mağaza uygulamasına giremez.

Sunucu: https, durağan dosya. Kaldığı yerden sürdürmek için `Range` desteği iyi olur, yoksa baştan iner. `p/` sonsuza dek önbelleğe alınabilir (adı içeriğidir), `surum.txt` alınmamalı; `_headers` dosyası bunu Cloudflare Pages'e söyler.

## Nasıl çalışıyor

| Nerede | Ne |
|---|---|
| `tools/guncelle/` | `anahtar.mjs`, `yayinla.mjs`, `liste.mjs` (biçim, parçalara bölme, imza) |
| `UpdateList.java` | Listeyi okur, imzayı denetler (ECDSA P-256, SHA-256; Android 7'den beri yerleşik) |
| `UpdateStore.java` | Hangi sürüm açılır, bozuk sürümden dönüş, depo. `SHELL` kabuğun numarası |
| `UpdateFetcher.java` | Bakmak, indirmek, özet denetimi |
| `Updates.java` | Telefona bağlayan parça: zamanlama, açılış süresi, sayfaya haber |
| `src/core/guncelle.js`, `src/ui/guncelleme.js` | Oyunun istediği en az kabuk (`KABUK`), ayarlar satırı, başlıktaki haber |

- **Yalnız değişen iner.** Dosyalar parçalara bölünür, parçanın adı SHA-256 özetidir; telefon paketinde ya da deposunda olanı indirmez. Hazır dünyanın (25 MB) her derlemede değişen yalnız başlığıdır, bölümleri ayrı parçadır. Yalnız `oyun.js` değişince inen **1,05 MB** (bütün oyun 42 MB). Bir model paketi değişince ona o paketin boyu eklenir; harita değişince dünyanın değişen bölümleri (en irisi 2,3 MB).
- **Ne zaman.** Uygulama açılıp ilk ekran geldikten 4 saniye sonra (son bakıştan en az 10 dakika geçtiyse), açık kaldıkça 4 saatte bir, ayarlarda "Şimdi bak" denince hemen. Sürerken indirme durur, menüde ya da uygulama arkadayken kaldığı yerden sürer. Kotalı hatta (mobil veri) **5 MB**'a kadar iner, büyüğü kotasız ağı bekler.
- **Denetim.** Önce imza, sonra kanal, numara, en az kabuk; her parça yazılmadan önce boyu ve özeti. Eski ya da aynı numara, şifresiz adres, https'ten çıkan yönlendirme geri çevrilir.
- **Geçiş.** Yeni sürüm hazır olunca tek küçük durum dosyası yerine konur; oyun bir sonraki açılışta (ya da başlıktaki "Şimdi yeniden başlat" ile) ona geçer. Açık sayfa kapanana kadar kendi sürümünden okur. Adres aynı kalır, bu yüzden kayıt ve yedeği yerindedir.
- **Bozuk sürüm.** Yeni sürüm önde 120 saniye içinde ilk ekranı açamazsa ya da iki kez çökerse bir önceki sağlam sürüme (yoksa paketinkine) dönülür, bozuk numara bir daha alınmaz. İlk ekrandan sonra 30 saniye çöküşsüz geçince ya da oyuncu kendisi çıkınca sürüm sağlam sayılır. 15 saniye dolmadan kapatılan açılış yarım sayılır.
- **Yeni APK** her zaman eski indirmeden üstündür (numara derleme dakikasıdır). Dolu telefonda indirme olmaz, oyun etkilenmez. Kullanılmayan sürümler silinir.
- **Kabuk değişince.** Oyun kabuğun yeni bir işi olmadan açılamayacaksa `KABUK` ile `UpdateStore.SHELL` birlikte artar; eski uygulama o yayını indirmez, "Yeni uygulamayı kur" der. Yokluğu sessizce atlanan köprü işleri için artırma.

## Güvenlik sınırı

Gizli anahtarı ele geçiren, oyunun sayfasını değiştirebilir: anahtar APK imza anahtarı kadar değerlidir. Sunucuyu ele geçiren ise bir şey değiştiremez, en çok güncellemeyi durdurur. Sayfa ne derse desin kabuktaki sınırlar kalır: içerik kuralı (`GameWeb.POLICY`), yalnız https ve wss, izin listesi, köprünün işleri; satın alma penceresi Google'ındır ve fiş sunucuda doğrulanmalıdır. Sayfaya hiçbir gizli anahtar ya da "satın alındı" kararı bırakılmaz.

## Mağaza kuralları (26 Aralık 2026'da bakıldı)

**Google Play, "Device and Network Abuse".** Mağazadan gelen uygulama kendini Google Play dışında bir yolla değiştiremez, dex, JAR, so gibi çalışan kod indiremez. Kural aynı yerde bir istisna tanır: Android işlevlerine dolaylı erişim veren sanal makine ya da yorumlayıcıda çalışan kod, örnek olarak "JavaScript in a webview or browser". Sonradan yüklenen yorumlanan kod da bütün Play kurallarına uymak zorundadır. Bizim yolumuz bu istisnadır: yalnız WebView'in okuduğu dosyalar iner. Kaynak: https://support.google.com/googleplay/android-developer/answer/16559646 (eski adresi `answer/9888379`).
*Doğrulanamayan:* Bu ortam Google'ın sayfasını açamadı; istisna arama sonucundaki alıntıda görüldü, tam ve güncel metin okunmadı. Mağazaya vermeden önce sayfa açılıp bakılmalı.

**Apple, madde 2.5.2.** "Apps should be self-contained in their bundles, and may not … download, install, or execute code which introduces or changes features or functionality of the app". Geliştirici sözleşmesi 3.3.1 (B) ise yorumlanan kodun indirilmesine izin verir, koşulları: uygulamanın asıl amacını değiştirmemesi, imza ve güvenlik önlemlerini aşmaması, başka uygulamalar için mağaza olmaması. İki metin de Apple'ın sayfasından okundu: https://developer.apple.com/app-store/review/guidelines/ ve https://developer.apple.com/support/terms/apple-developer-program-license-agreement/.
*Yorumumuz:* düzeltme ve ayar güncellemesi sözleşmeye uyar; yeni özellik getiren büyük içerik iPhone'da mağaza sürümüyle gitmeli. Denetçinin nasıl yorumlayacağı bilinemez. iPhone kabuğunda bu özellik şimdi yoktur.

**İki mağazada da:** uzaktan gelen sürüm yeni bir satış yolu, yeni izin ya da mağaza sayfasında anlatılmayan bir içerik getirmesin; büyük yenilik mağaza sürümüyle de verilsin.

**Gizlilik.** Güncelleme açıkken uygulama, tek başına oynayanda da yayın adresine istek yollar. İstekte kimlik, telefon modeli ya da kayıt yoktur; her web sunucusu gibi yayın yeri de IP adresini görür. `android/store/privacy.html` ve veri güvenliği yanıtı ("tek başına oynayanınkinden hiçbir şey çıkmaz") mağaza paketinde güncelleme açılınca buna göre düzeltilmelidir.

## Sınamak

- `node --import ./tools/node-assets.mjs --test tests/guncelle.test.mjs`: aracın ve telefonun kuralları. JDK varsa kabuğun kendi sınıfları düz JVM'de, gerçek bir https sunucusundan indirir: yanlış imza, bozuk parça, eski numara, iki çökme, yarım indirme, kotalı hat, yeni APK, bozulan depo.
- `node tools/android/webview.mjs guncelle --www www --shots`: aynı indirmeyi gerçek oyunla yapar, birleşen dosyalarla oyunu açar, kaydın durduğuna ve yazılara bakar.
- Gerçek telefonda bakılacak: ilk güncelleme, "Şimdi yeniden başlat", indirirken sürüşe başlama, uçak kipi, mobil veri, güncellemeden sonra kayıt.
