# Junior Freeride'ı Android'de kullanmak

Oyun artık bir Android uygulaması. İnternetsiz çalışır, tam ekran ve yatay açılır, kaydını telefonda tutar, senin hakkında hiçbir bilgi toplamaz.

1. [Telefona kurmak](#1-telefona-kurmak): elinde `junior-freeride.apk` varsa bu bölüm yeter.
2. [Bir sorun çıkarsa](#2-bir-sorun-çıkarsa)
3. [Google Play'e koymak](#3-google-playe-koymak)
4. [Teknik bölüm](#4-teknik-bölüm): geliştirici için.

---

## 1. Telefona kurmak

Android 7 ya da daha yeni, en az 3 GB bellekli bir telefon önerilir. Kurmak beş dakika sürer.

1. `junior-freeride.apk` dosyasını telefonuna al: kendine mesajla yolla, Drive'a koy ya da kabloyla kopyala. Sonra telefonda dosyaya dokun.
2. Telefon ilk seferde "bu kaynaktan uygulama yüklemeye izin yok" der. **Ayarlar**'a dokun, **Bu kaynağa izin ver**'i aç, geri dön ve **Yükle**'ye bas. İzin yalnız dosyayı açtığın uygulama içindir (Dosyalar, Chrome, WhatsApp gibi); kurduktan sonra geri kapatabilirsin.
3. Google Play Protect "bu uygulamayı tanımıyorum" diye araya girebilir, çünkü uygulama mağazadan gelmiyor. **Ayrıntılar**'a, sonra **Yine de yükle**'ye dokun.
4. **Samsung'da** kurulum hiç başlamıyorsa **Ayarlar > Güvenlik ve gizlilik > Otomatik Engelleyici**'yi kapat, oyunu kur, sonra yeniden aç.
5. Mavi tabelalı simgeye dokun. İlk ekran gelmeden şehir kurulur, bu biraz sürebilir. Oyun telefonunun diliyle açılır; dili **Settings > Language** (Ayarlar > Dil) satırından değiştirirsin.

**Yeni sürüm gelince** yeni APK'yı aynı yolla aç. Eskisinin üstüne kurulur, paran ve bisikletlerin durur.

**"Uygulama yüklenmedi" ya da "paket çakışıyor" derse** yeni dosya başka bir anahtarla imzalanmıştır. Önce eskisini kaldırman gerekir, kaldırınca da kayıt silinir. Kaldırmadan önce oyunda **Ayarlar > Kayıt > Kopyala** de, kodu kendine mesajla yolla, yenisini kurunca aynı yerde **Yapıştır**. Bunu hiç yaşamamak için her APK aynı anahtarla imzalanmalı ([Anahtar ve imza](#anahtar-ve-imza)).

**Geri tuşu** sürerken molaya alır, menüde bir önceki ekrana döner, başlık ekranında oyunu küçültür. Oyunu bütünüyle kapatan düğme başlık ekranındaki **Çık**'tır.

## 2. Bir sorun çıkarsa

| Ne görüyorsun | Ne yapmalı |
|---|---|
| **Bir güncelleme gerekiyor** | Oyunu telefonundaki "Android System WebView" (bazı telefonlarda Chrome) çizer ve seninki eski kalmış. Ekrandaki düğme Play Store'da açar: güncelle, oyunu yeniden aç. |
| **Görüntü açılamadı** | Telefonu kapatıp aç. Sürerse aynı parçayı güncelle. |
| **Oyun üst üste kapandı** | Telefonun belleği yetmiyor. Açık duran uygulamaları kapat, yeniden dene, sonra kaliteyi düşür. Kaydın durur. |
| Takılıyor, telefon ısınıyor | Oyunda **Ayarlar > Görüntü**: Kalite'yi bir düşüğüne al, Kare hızı'nı 30 yap. Telefonun pil tasarrufu kipi de oyunu yavaşlatır. Aynı ekrandaki **Son sürüşte ölçülen** satırı telefonun saniyede kaç kare çizdiğini söyler: bir geliştiriciye soracaksan önce o ekranın resmini yolla. |
| Düğmeler küçük ya da ters elde | **Ayarlar > Kontroller**: düğme boyu, görünürlük, zıpla düğmesinin yeri. |
| Titreşim yok | Oyunda **Ayarlar > Kontroller > Titreşim**. Açıksa telefonun kendi ses ve titreşim ayarlarında medya titreşimine bak. |
| Kaydı baştan başlatmak | **Ayarlar > Kayıt > Sıfırla**. Uygulamayı kaldırmak da kaydı siler. |

**Telefon değiştirirken** ya da tarayıcıdaki kaydını uygulamaya taşırken: **Ayarlar > Kayıt > Kopyala**, kodu kendine yolla, öbür telefonda mesajı kopyalayıp aynı yerde **Yapıştır** (uygulama kodu panodan kendi okur). Google yedeklemesi açıksa Android kaydı kendi de taşıyabilir ama buna güvenme.

## 3. Google Play'e koymak

Bu bölümün bilgisi Aralık 2026'da Google'ın sayfalarından denetlendi. Kurallar değişebilir; Play Console'da yazan geçerlidir.

### Önce bilmen gerekenler
- Geliştirici hesabı bir kerelik **25 ABD doları** ve kimlik doğrulaması ister.
- Yeni açılan **kişisel** hesaplarda oyun herkese açılmadan önce **en az 12 kişinin 14 gün aralıksız** katıldığı bir kapalı test şarttır. Birkaç kişi fazla çağır: ayrılan olursa sayı düşmesin.
- Mağazaya APK değil **AAB** dosyası yüklenir. Elden dağıttığın APK ile mağazadaki uygulama ayrı anahtarlarla imzalanırsa biri öbürünün üstüne kurulmaz.

### Adım adım
Elinde hazır **`junior-freeride.aab`** varsa 2-5. adımları atla, bilgisayar bile gerekmez: mağazaya o dosyayı yükle. **Onu imzalayan anahtar dosyasını (`junior-freeride-anahtar.keystore`) sakla:** sonraki sürüm de aynı anahtarla imzalanmalı. Play Console dosyayı kabul etmezse yazdığı iletiyi bana yapıştır ya da 2-5. adımlarla kendin üret.

1. [Play Console](https://play.google.com/console)'da hesabını aç ve kimliğini doğrula.
2. Bilgisayarına [Android Studio](https://developer.android.com/studio)'yu kur (2026.2.2 ya da daha yenisi). Projenin tamamını indir, Android Studio'da **Open** deyip içindeki `android` klasörünü seç. İlk açılışta eksik parçaları kendisi indirir.
3. Depo kökünde `npm install`, sonra `npm run app` çalıştır: oyunun paketlenecek dosyalarını `www/` klasörüne hazırlar. Android Studio bu klasörü paketler, onu kendisi üretmez. (İçindeki hazır dünya Playwright ister, aşağıda; onsuz oyun yine çalışır, yalnız daha geç açılır.) Bilgisayarda Node yoksa bu adımı atla: depodaki tek dosyalı `index.html` paketlenir, oyun aynıdır ama telefonda daha geç açılır. İkisinin başında da kaynakların özeti yazar; şimdiki kaynaklara uymuyorlarsa derleme durur ve bunu söyler.
4. **Build > Generate Signed App Bundle or APK** yolunu aç, **Android App Bundle**'ı seç, **Create new** ile anahtarını oluştur. Anahtar dosyasını ve parolasını iki ayrı yerde sakla, kimseye verme.
5. **release** seçip bitir. Çıkan `app-release.aab` mağazaya yüklenecek dosyadır.
6. Play Console'da **Uygulama oluştur**: ad Junior Freeride, varsayılan dil **English (United States) – en-US**, tür Oyun, ücretsiz.
7. Mağaza sayfasını doldur. Metinler `android/store/en-US.txt` dosyasında, görseller aynı klasörde hazır. Öteki diller için **Çevirileri yönet**'e bas, dili ekle, o dilin dosyasını yapıştır (Türkçe: `tr-TR.txt`). Eklemediğin dildeki oyuncular İngilizcesini görür.
8. **Uygulama içeriği** formlarını aşağıdaki tabloyla yanıtla.
9. Önce **Kapalı test** kanalına yükle, denemeyi tamamla, sonra yayın izni iste.

### Formların yanıtları

| Soru | Yanıt | Neden |
|---|---|---|
| Gizlilik politikası | Bir web adresi | `android/store/privacy.html` hazır (İngilizce, altında Türkçesi). İçindeki boşlukları (adın, e-postan; iki dilde de) doldurup herkesin açabildiği bir adrese koy. PDF kabul edilmez. |
| Veri güvenliği: veri topluyor ya da paylaşıyor mu? | **Evet, topluyor; paylaşmıyor** | Yalnız çevrimiçi süren için, kendi sunucumuza: sürücü adı ve kullanıcı kimliği, oyundaki ilerleme (kayıt, süreler). Ses: arkadaş odasında konuşurken canlı iletilir, saklanmaz (formda Ses: "geçici işlenir", uygulamanın işlevi için, isteğe bağlı). Aktarımda şifreli; silme yolu oyunda ve sunucunun `/delete` sayfasında. Reklam, ölçüm, konum yok. Tek başına oynayanınkinden hiçbir şey çıkmaz. |
| Reklam var mı? | Hayır | |
| Reklam kimliği kullanıyor mu? | Hayır | |
| Uygulama erişimi | Bütün özellikler herkese açık | Çevrimiçi sürmek için hesap gerekmez, misafir kimliği kendiliğinden açılır. |
| İçerik derecelendirmesi | Tür: oyun. Şiddet, korku, cinsellik, kumar, madde kullanımı, küfür: hayır. Oyuncular arası iletişim: **var**, yalnız kodla girilen arkadaş odasında sesli konuşma (susturma ve şikâyet var); yabancılarla yalnız hazır sözler, yazışma yok. Konum paylaşma, gerçek parayla alışveriş: hayır | Kazada sürücü düşer; kan ya da yaralanma gösterilmez. Oyundaki para yalnız oyunda kazanılır ve harcanır. |
| Hedef yaş | Sana kalmış; en az iş 13 ve üstünü seçmek | 13 yaş altını da seçersen Google'ın aile kuralları eklenir. Oyun reklamsız ve veri toplamadığı için onlara da uyar. |
| Haber, devlet, finans, sağlık uygulaması mı? | Hayır | |

### Yeni sürüm yayımlamak
Depo kökündeki `package.json` içinde `"version": "2.1.0"` satırını büyüt (düzeltme için `2.1.1`, yenilik için `2.2.0`). Android'in istediği sürüm numarası buradan hesaplanır ve her yüklemede büyümek zorundadır. Sonra `npm run app` ile oyunu, Android Studio ile AAB'yi yeniden üret. İmzalarken **ilk sürümde kullandığın anahtarı** seç: başka anahtarla imzalanan paketi Play kabul etmez, elden kurulan APK da eskisinin üstüne kurulmaz.

### Mağazaya koymadan elden dağıtmak
Bugün Türkiye'de APK'yı istediğine verebilirsin. Google 2027'den başlayarak mağaza dışından kurulan uygulamaların da kimliği doğrulanmış bir geliştiriciye kayıtlı olmasını isteyecek; bu kural Brezilya, Endonezya, Singapur ve Tayland'da 30 Eylül 2026'da başladı, Türkiye için kesin gün açıklanmadı. O gün gelince eş dost arasında dağıtmak için ücretsiz [sınırlı dağıtım hesabı](https://developer.android.com/developer-verification/guides/limited-distribution) ya da Play hesabın yeter.

---

## 4. Teknik bölüm

### Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run app` | `src/` ve `assets/` → `www/`: uygulamanın içine giren klasör (sayfa, `oyun.js`, `veri/`, hazır dünya `dunya-low.bin` ve `dunya-mid.bin`). Hazır dünyayı yalnız kaynak değişince yeniden pişirir; bunun için Playwright ister. Yoksa uygulama onsuz da çalışır, kasabayı telefon kurar ve geç açılır. |
| `npm run build` | `src/` → depo kökündeki tek dosyalı `index.html`: tarayıcıda deneme sayfası. `www/` yoksa Gradle onu paketler. |
| `cd android && ./gradlew assembleRelease bundleRelease` | Android Studio'suz, SDK ile APK ve AAB. Windows'ta `gradlew.bat`. |
| `npm run android` | Gradle ve SDK olmadan imzalı APK: `.preview/apk/junior-freeride.apk`. `www/` klasörünü önce kendisi yeniler. Paketi kendisi denetler. |
| `npm run android -- --magaza` | **Mağaza yapımı:** sınırsız para kapalı (denemede açık kalmış kayıtta da kapanır). APK ve Google Play'e yüklenen paket: `.preview/apk/stepdown-magaza.apk` ve `.aab`, ikisi aynı anahtarla. İçinde satış yoktur; satışlısı için [Mağaza paketi](#mağaza-paketi). |
| `npm run android -- --debug` | Aynısı, ama bilgisayardaki Chrome'dan `chrome://inspect` ile incelenebilir. |
| `npm run android:test` | WebView koşullarını başsız Chromium'da canlandırır: istekler, geri tuşu, duraklatma, ses, kayıt yedeği, eski WebView, birlikte sürüş (gerçek sunucuya, https üstünden). Paketin içindekini denemek için `-- --apk .preview/apk/junior-freeride.apk`. |
| `node tools/android/icons.mjs` | `tools/android/icon.svg` → bütün simge boyları, mağaza simgesi, sekme simgesi. |
| `node tools/play.mjs tools/android/store-shots.mjs …` | Mağaza görselleri. Modeller ya da arayüz değişince yeniden çek; seçenekler dosyanın başında. |

`npm run android` için Ubuntu'da: `apt-get install aapt android-framework-res apksigner zipalign dalvik-exchange` ve JDK. `ANDROID_HOME` tanımlıysa onun yerine SDK araçlarını kullanır.

`npm run app` (hazır dünya), `npm run android:test`, simgeler ve mağaza görselleri Playwright ister: `npm install --no-save playwright`, sonra `npx playwright install chromium`.

### Mağaza paketi
Google Play'e giden paketin iki ayrılığı vardır: sınırsız para kapalıdır (`src/main.js` `MAGAZA`) ve Google Play Billing ile Coin satar. İkisini birden Gradle yapar:
```
npm run app -- --magaza
cd android && ./gradlew bundleRelease -Pmagaza
```
`-Pmagaza` Billing kitaplığını (`com.android.billingclient:billing`) ve `src/play/java` altındaki satış sınıfını ekler. Paketleyen iki yol da yanlış klasörü geri çevirir: deneme oyunu mağaza paketine, mağaza oyunu deneme uygulamasına girmez; `-Pmagaza` verilmeden AAB üretilmez. Kitaplık yalnız Google'ın Maven deposundadır (`maven.google.com`, dosyaları `dl.google.com` verir): o adrese kapalı bir bilgisayarda satışlı paket derlenemez, `npm run android -- --magaza` satışsızını yapar.

### Sürümler
minSdk 24, compileSdk ve targetSdk 36 (Google Play 31 Ağustos 2026'dan beri yeni uygulama ve güncellemelerde 36 ister). Android Gradle Plugin 9.5.2, Gradle 9.6.1, JDK 17 ya da üstü. Sürüm kodu `büyük × 10000 + orta × 100 + küçük`: 2.0.0 → 20000.

### Anahtar ve imza
Anahtar **hiçbir zaman depoya konmaz**; `.gitignore` anahtar dosyalarını ve parola dosyasını dışarıda tutar.

- `npm run android`, `~/.junior-freeride/debug.keystore` dosyasını kullanır, yoksa üretir. Bu dosya kaybolursa sonraki APK eskisinin üstüne kurulamaz. Kalıcı bir anahtar için `JF_KEYSTORE`, `JF_KEYSTORE_PASS`, `JF_KEY_ALIAS` ortam değişkenlerini ver.
- Komut satırından anahtar üretmek:
  ```
  keytool -genkeypair -keystore junior-freeride-yayin.jks -alias junior -keyalg RSA -keysize 4096 -validity 10950
  ```
- Gradle'ın anahtarı bilmesi için `android/keystore.properties` (Windows'ta da yolu `/` ile yaz):
  ```
  storeFile=/güvenli/yer/junior-freeride-yayin.jks
  storePassword=…
  keyAlias=junior
  keyPassword=…
  ```
  Dosya yoksa `assembleRelease` imzasız APK üretir.
- Play'de uygulamayı kullanıcıya Google'ın sakladığı anahtar imzalar, seninki yükleme anahtarıdır; kaybedersen Google'dan sıfırlamasını isteyebilirsin. Elden dağıtılan APK'nın Play sürümüyle güncellenebilmesini istiyorsan ilk yüklemede uygulama imzalama anahtarı olarak kendi anahtarını seç.

### Nasıl çalışıyor
Tek `Activity`, içinde tek bir WebView. Üçüncü taraf kitaplık yok; Java 8 ve lambda'sız yazıldı ki SDK'sız derleme de okuyabilsin.

| Dosya (`android/app/src/main/java/com/juniorfreeride/game/`) | İşi |
|---|---|
| `MainActivity` | Yaşam döngüsü, geri tuşu, çizim süreci ölünce yeniden açma, hata ekranları |
| `GameWeb` | WebView ayarları, sayfayı `assets/www/` içinden verme |
| `Bridge` | `window.JFNative`: titreşim, çıkış, sürüm, kayıt yedeği, oyundaki telefonla çekilen dosyanın geçişi |
| `Shop`, `src/play/java/…/PlayShop` | Coin satışı. `Shop` sözleşmedir; Google Play Billing'i kullanan `PlayShop` yalnız mağaza paketindedir, `MainActivity` onu adıyla arar. Deneme uygulamasında yoktur, oyun "Satış daha açılmadı" der. |
| `Shots` | Çekilen fotoğraf ve video: önbellekte (`cache/paylas`) birleşir, Android'in paylaşma ekranına ya da galeride `Junior Freeride` albümüne gider. Aynı sınıf paylaşılan dosyayı okutan `ContentProvider`'dır (dışarıya kapalı, yalnız seçilen uygulamaya tek dosyalık okuma hakkı). İzin istemez: galeriye yazmak Android 10'dan beri serbesttir, daha eskisinde yalnız paylaşma ekranı vardır. |
| `GameWindow` | Tam ekran, çentik payı, yenileme hızı, ekranı açık tutma, kenar hareketleri, sistemin oyun kipi |
| `GameSound` | Ses odağı: başka müzik çalıyorsa oyununki susar; telefon çalınca ses kapanır, görüşme bitince açılır |
| `Notice` | Sayfa hiç açılamazsa görünen ekran |

- **Adres.** Sayfa `https://appassets.androidplatform.net/` kökeninden açılır: Google'ın uygulama içi içerik için ayırdığı, gerçek bir siteye gitmeyen ad. `file://` olsaydı depolama ve bazı web işlevleri kısıtlanırdı. **Bu adresi değiştirme:** oyunun WebView'deki kaydı ona bağlıdır.
- **Ağ.** İnternet izni yalnız birlikte sürüş içindir. Her istek `shouldInterceptRequest`'ten geçer: kendi dosyalarımız paketten verilir, `JFNative.reach` ile söylenen `https` kökenleri (herkese açık adres dosyasının sunucusu ve kullanılan sunucu) ağa çıkar, kalan her adres 404 alır. WebSocket oradan geçmez; onu sayfanın kuralı (`GameWeb.POLICY`) şifreli bağlantıyla sınırlar. Şifresiz trafik manifestte de kapalıdır. IP adresine verilmiş sertifikayı WebView alan adınınki gibi kabul eder; sertifika geçersizse bağlantı kurulmaz.
- **Davet.** `juniorfreeride://k/KOD?s=SUNUCU` uygulamayı açar (manifestteki ikinci süzgeç). Bağlantı `JFNative.link()` ile bir kez okunur; oyun açıkken gelince `JFHost.link()` haber verir. Paylaş düğmesi `JFNative.share(yazı)`. Denemek için: `adb shell am start -a android.intent.action.VIEW -d "juniorfreeride://k/ABCDE?s=ride.example.com"`.
- **Köprü.** Sözleşmenin tamamı `src/core/native.js` dosyasının başındadır. Kabuk sayfaya `window.JFHost`, sayfa kabuğa `window.JFNative` ile seslenir. İki taraf aynı adları kullanıyor mu, `tests/android-kopru.test.mjs` denetler.
- **Satın alma.** Ödenen Coin'i oyun verir (`src/game/till.js`), kabuk yalnız mağazayla konuşur. Sıra: ödendi, sunucu doğruladı, Coin verildi ve kaydın yedeği diske indi, sonra mağazaya "verildi" dendi (paket tüketilir, başlangıç paketi hesapta kalır). Uygulama arada ölürse satın alma mağazada bekler, açılışta ve öne gelişte yeniden sorulur; fişi (makbuzun SHA-256'sı) kayıtta olan ikinci kez verilmez. Play Console'da ürünlerin "çoklu adet" seçeneği kapalı kalmalıdır.
- **Kayıt yedeği.** Oyun `localStorage`'a yazar; duraklamada, çıkışta ve değiştiyse 30 saniyede bir aynı kayıt `SharedPreferences`'a da gider. Açılışta sayfanın kaydı yoksa, bozuksa ya da yedekten eskiyse yedek geri konur. Google yedeklemesiyle yalnız bu yedek taşınır.
- **Geri tuşu.** Önce sayfaya sorulur (`JFHost.back()`). `false` dönerse ya da 1,5 saniye yanıt gelmezse uygulama küçülür. Android 13 ve üstünde `OnBackInvokedCallback`.
- **Duraklama.** `onPause` oyunu molaya alır ve kaydı yedekler, `onStop` zamanlayıcıları da durdurur. Bildirim perdesi ya da telefonun oyun paneli açılınca da mola verilir.
- **Çentik ve kenarlar.** Paylar CSS pikseli olarak `JFHost.insets` ile verilir; `style.css` içindeki `--st --sr --sb --sl` değerlerinin yerine geçer.
- **Yenileme hızı.** Oyun 60 (ya da 30) kareye göre çalışır, ekrandan 60 Hz istenir: 90 Hz ekranda 60 kare eşit aralığa bölünmez ve titrer. Kare hızı ayarı "en yüksek" olursa ekranın en yükseği istenir. İstek sayfa açılmadan verilir (oyun ekranı açılışta ölçer); Android 15'ten beri dokununca hızlanma da kapatılır.
- **Sürekli başarım.** Destekleyen telefonda (`setSustainedPerformanceMode`) ilk ekranla birlikte açılır: telefon uzun süre koruyabileceği hızda kalır, oyun kare hızını o hıza göre seçer. `game_mode_config.xml` sistemin resmi küçültmesini kapatır: netliği oyun ayarlar.
- **Diller.** Oyunun sözleri sayfanın içindedir (`src/i18n`). Kabuğun kendi dört cümlesi `res/values/strings.xml` (İngilizce) ve `res/values-<dil>/strings.xml` dosyalarında durur. `res/xml/locales_config.xml` Android 13 ve üstünde telefon ayarlarındaki uygulama dili listesini doldurur; orada seçilen dil WebView'e de geçer, oyunda dil seçilmemişse oyun onu izler. Dil eklenince üçü birlikte büyür, eksik kalırsa `tests/dil.test.mjs` söyler.
- **Eski WebView.** `src/index.html` içindeki ön denetim Chrome 88'den eski WebView'i ya da WebGL 2 eksikliğini yakalar ve boş ekran yerine ne yapılacağını söyler. 88 ile 98 arasında olmayan birkaç işlevin yedeği de oradadır; oyuna daha yeni bir tarayıcı özelliği girerse `tests/android-kopru.test.mjs` uyarır.

### Telefonda hata aramak
```
adb install -r .preview/apk/junior-freeride.apk
adb logcat -s JuniorFreeride        # sayfadaki hatalar
```
`--debug` ile derlenen sürümde bilgisayardaki Chrome'da `chrome://inspect` oyunun konsolunu, belleğini ve kare sürelerini gösterir.

### GitHub'da kendiliğinden derlemek
`android/ci-android.yml` hazır bekliyor; `.github/workflows/android.yml` olarak kopyalanınca çalışır. Her değişiklikte testleri koşar, deneme APK'sını üretip çalışmanın sayfasına ekler. Kalıcı anahtar ve AAB için dosyanın başındaki açıklamaya bak.

### Yayından önce gerçek telefonda bakılacaklar
Bu ortamda telefon ya da emülatör yoktu. Kabuğun kodu Android 7, 10 ve 16'nın kendi sınıflarıyla masaüstünde (Robolectric), sayfa da WebView koşullarında başsız Chromium'da denendi; aşağıdakiler ancak gerçek telefonda görülür.

**Android Studio ile derleme de burada denenemedi.** Google'ın derleme eklentisi (AGP) `dl.google.com` üzerinden iniyor, o adres bu ortama kapalıydı. Gradle betikleri eklentinin taklidiyle çalıştırıldı; `npm run android` da aynı kaynaklardan, aynı bildirim dosyasından APK üretip denetliyor. `npm run android -- --magaza` paketi Google'ın elle derleme tarifiyle kurar: içindekiler bundletool'un kurallarına göre denetlenir, paketten geri çıkarılan uygulamanın bildirimi ve kaynakları APK ile bire bir karşılaştırılır. bundletool'un kendisi buraya inmediği için son denetimi Play Console yapacak.

- [ ] Play Console `junior-freeride.aab` dosyasını hatasız kabul ediyor
- [ ] Android Studio'da **Generate Signed App Bundle** hatasız bitiyor
- [ ] İlk açılış: mavi ekrandan oyuna geçerken beyaz ya da siyah parlama yok
- [ ] Telefon iki yatay yönde de: çentik düğmelerin üstüne gelmiyor
- [ ] Kenardan kaydırarak geri: sürerken istemeden tetiklenmiyor, menüde çalışıyor
- [ ] Gelen arama, ekranı kilitleme, başka uygulamaya geçme: oyun molada bekliyor, ses susuyor
- [ ] Sürerken bildirim perdesini indirme: oyun molaya geçiyor
- [ ] Uygulamayı son kullanılanlardan atıp yeniden açma: para ve bisikletler duruyor
- [ ] 90/120 Hz ekranda akıcılık; on dakika sürüşte ısınma
- [ ] Titreşimin şiddeti
- [ ] Bluetooth oyun kolu
