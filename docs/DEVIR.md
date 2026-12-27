# Devir: işi yeni bir oturumda sürdürmek

Bu belge, projeyi başka bir hesapta ya da yeni bir oturumda sürdürecek kişi (ya da yapay zekâ) içindir. 26 Aralık 2026'daki durumu anlatır. Mimari `docs/MIMARI.md`, modeller `docs/MODELLER.md`, Android `docs/ANDROID.md`, sunucu `docs/ONLINE.md` içindedir; burada yalnız **ne istendi, ne bitti, ne yarım, sırada ne var** yazar.

## 00. En yeni durum (27 Aralık 2026, 17:30 UTC)

Bu bölüm en yenidir; aşağıdakilerle ya da `HAFIZA.md` ile çelişirse bu geçerlidir. Kararların tamamı `docs/HAFIZA.md`, Google Play işi `docs/PLAY-GOREV.md`.

Oyuncu işi yeni bir oturumda sürdürüyor. Eski oturumun ekipleri durduruldu; yarım işleri dallara kaydedildi ve oyuncunun **`stepdown-devir-2a.zip`** ve **`stepdown-devir-2b.zip`** dosyalarındadır (imza anahtarı da orada, depoya konmaz).

### İlk on dakika
1. Oyuncudan zip'i al, `OKU-BENI.txt`'i oku. Anahtarı `~/.junior-freeride/debug.keystore` yerine koy.
2. `claude/happy-cori-yyjnyj` dalına geç, `npm ci`.
3. Yarım dallar: önce depo sığsa `git fetch --unshallow`, sonra `git fetch <2b zip>/dallar.bundle 'refs/heads/yeni/*:refs/heads/yeni/*'`. Her dal için ayrı `git worktree`; `node_modules` bağlantısı ve `.preview` klasörü aç.
4. Zip'teki `ekip/ORTAK.md` (ekip kuralları) ve `ekip/PLAN27.md` (oyuncunun sözleri, birleştirme notları) baştan sona okunur. `ekip/bulgular/<iş>.json` o işin ekiplerinin bütün raporları ve sınayanların bulgularıdır; `ekip/wf-*.js` görev metinleridir (yollar eski bilgisayarındır, değiştir).

### Oyuncunun son sözleri (hepsi geçerli)
- **"Herşey bitmeden verme"**: APK ya da AAB tek tek verilmez. Hepsi bitince tek APK (2.16.0) ile yeni AAB birlikte verilir. 2.15.1 AAB'yi yok say.
- **"Mor renk pembe vs kullanma ux ui de"**: hiçbir ekranda, hiçbir ayda mor, pembe, eflatun yok (ton 250-345). Dükkândaki pembe ve mor ürünler kalabilir.
- **Bir parça aynı anda TEK bisiklette durur.** Başka bisiklete takılınca öbüründen sökülür: ona kendi fabrika parçası döner, yalnız kadroysa yuvası "Eksik" kalır. İkisinde de isteyen ikincisini alır. Takmadan önce sorar. Boya renkleri hepsinde açık kalır.
- Fizik: merdivende arka teker kayabilsin, kayıp düşülebilsin; stoppie, bunny hop, sürücünün bedeni iyi hissettirsin. Kolay ayara yeni düşme eklenmez.
- Kız ve erkek karakter seçimi, kambur durmasınlar, yüzler güzel olsun; ilk kurulumda Pro, yardım kapalı, botlar kapalı.
- Ödül yolu ekranı çok iyi olsun, oyuncu ödüllerin ne olduğunu görsün. Bilet 99,99 TL.
- Fiyatlar yükselsin (kamera, forma, parça, bisiklet ucuz kalıyordu).
- İnsanlar över, kızar, takılır ama **az** konuşur. Video yapılmaz, **resim** gönderilir. Logoyu oyuncu ChatGPT'ye yaptıracak, gelince temizlenip konur.
- Oyuncuya soru sorulmaz; kısa, sade Türkçe yazılır.

### Bu dalda bitmiş olanlar
Ekranların yeni görünümü, simgeler ve tuşlar, 1/3 şahıs göz düğmesi, ücretli oda, beceriler, whip ve table top, pankartlar, film indirme, kırılan bisiklet, aktarıcılar, göbek sesleri, yeni ekipman ve kameralar, bankta oturma, insanların bedeni ve yüzü, Maçka 3-2-3 (donma düzeldi), **kendi bisikletini toplama** (kayıt sürümü 6), **19 bisiklet gerçek ölçüyle** (Recess çift taçlı, Newton tek taçlı), öteki sohbetin iki kamera düzeltmesi.
Son birleşmeden sonra koşulan yakın sınamaların hepsi yeşil (bike 23, topla 17, stoppie 34, zipla 7, binis 13, rakip 11…). Bütün takım 2.15.0'dan beri koşulmadı. Bilinen kırmızılar: `gobek` 2, `oturma` 1 (kahve sandalyesi 38.4 74.6 -102.7), `ui-cizim` 1 (`tools/arayuz/pafta.mjs` ile üretilecek), `ui-yardimci` 1 (`tools/models/kart.mjs` ile kartlar pişecek), `sayfa` 1 (sayfa 230.260 bayt, sınır 230.000: sınır ya da sayfa ayarlanacak).

### Yarım dallar, birleştirme sırasıyla
Hepsi temiz kaydedildi. Son iletisi "Yarım:" olan dalların son kaydı sınanmamıştır. `laf`, `hesap`, `fiyat`, `oda-resim`, `tek-parca`, `bmx`, `kiz-erkek` ana dalın güncel hâlini almıştır; `masa2`, `gogus`, `his`, `sezon` ile birleşirken çakışma çıkar (en çok `sezon`, 13 dosya).

| Dal | Ne | Durduğu yer |
|---|---|---|
| `yeni/laf` | İnsanların sözleri | Sınandı, son düzeltmedeydi |
| `yeni/masa2` | Fox 36 ve ZEB tarzı maşalar, sonra ailelerin kalanı | Sınandı, son düzeltmedeydi |
| `yeni/gogus` | Göğüs korumaları (dört fotoğraf) | Sınandı, son düzeltmedeydi |
| `yeni/hesap` | Google ve Apple ile giriş, hesap, profil resmi (kayıt 8, şema 7) | Sınandı, son düzeltmedeydi. `src/ui/cerceve.js` `s1` çerçevesindeki mor ve pembe değişecek |
| `yeni/fiyat` | Yeni fiyatlar (`src/data/fiyat.js`) | İki sınaması da bitti, son düzeltme yeni başlıyordu |
| `yeni/oda-resim` | Oda ekranında gerçek modelle çizilen sürücü ve bisiklet | Sınandı, son düzeltmedeydi |
| `yeni/tek-parca` | Bir parça tek bisiklette | Kurulum bitmek üzereydi, sonra sınama ve düzeltme |
| `yeni/bmx`, `yeni/bmx-fren` | Sarı frensiz BMX (`zoik`), ayakla durma | İki dal ve ana dal `yeni/bmx` içinde birleşti, oyunda resmi çekiliyordu; sınama ve düzeltme kaldı |
| `yeni/harita` (har-a…d) | Büyük harita: skate park, havuz, bisiklet yolu, bisiklet parkı ve teleferik, müze, kale, liman | Dört parça `yeni/harita` içinde birleşti, ana dal da alındı ama sınanmadı; sınama ve düzeltme kaldı |
| `yeni/canli`, `yeni/ruh` | Canlı renkler; yarış havası, seyirci, bayrak, toz | Renk ve ruh bitti, `yeni/canli` içinde birleşti; sınama ve düzeltme kaldı. **Liman zemini mavi, başlangıç terası turuncu duruyor: taş gibi olacak** |
| `yeni/sezon` | Aylık sezon bileti (kayıt 7, şema 8) | Kurallar, kıyafetler ve boyalar bitti. Ekranın yeni tasarımı seçildi, daha KURULMADI: `ekip/wf-sezon2.js` tam bu iş içindir (mor ve pembesiz) |
| `yeni/kiz-erkek` | Kız ve erkek, duruş, yüzler, ilk kurulum | Duruş, seçim ekranı, beden ve yüzler bitti; ana dalla birleşmesi kaydedildi ama sınanmadı; sınama ve düzeltme kaldı |
| `yeni/his` | Fizik: kayma, stoppie, bunny, beden | Ölçüm bitti; kayma, hareketler ve beden kurulumlarının üçü de sona yakındı; sınama ve düzeltme kaldı |
| `yeni/mod-b` | Araba, tekne, hayvan modelleri | Yalnız bunlar alınacak |
| `origin/yeni/sinav` | Öteki sohbetin işi: sınama, hata avı, hız | `67952b8`'e kadar alındı. `5bdaaaf` (işçiler ayrı dosyada) Android kabuğunda denenip alınacak. Orada çalışan oturum var, o dala yazma |

Kayıt sürümü sırası: 5 Maçka, 6 toplama ve tek parça, 7 sezon, 8 hesap. Sunucu şeması: 6 oda, 7 hesap, 8 sezon. Her birleşmede yakın sınamalar koşulur, gizli bilgi taranır, bu dala gönderilir ve oyuncuya **resmi** atılır.

### Birleşmeler bitince
Kartlar ve `gear.diz`, dünya paketleri, harita çizimi, `yaris.bin` ve rakip kayıtları, mağaza ve görev resimleri yeniden üretilir. Pankart yerleri (zipper 0,6 m yukarı, saat direkten uzağa), sandalye, `tr.js` yinelenen anahtarlar, Maçka pro ayarında üçlünün biraz zorlaşması. Bütün merdivenler gerçek sayfada sürülür (`dev/cizim-tara.mjs`). Hız turu (liman, 144 kare), hata avı, bütün takım, belgeler. Oyuncuya öteki sohbete "yeniden tara" yazması söylenir. En son 2.16.0 APK ve AAB birlikte. Oyuncuya söylenen gün 29 Aralık.
Oyuncuya söz verilen resimler: BMX oyunda, karakterler, sezon ekranı, son harita, insanların sözleri, yeni fiyatlar, kayma ve düşme ile stoppie ve bunny kareleri, tek parça sorusu.

### Oyuncunun açık onayı olmadan yapılmaz
Yeni sunucuyu buluta kurmak, uzaktan güncelleme yayınlamak, mağazada yayınlamak, para harcamak, bu dalın dışına göndermek, haftalık yarışma.

## 0. Durum (26 Aralık 2026, 18:30 UTC)

**Oyuncunun kararları, 26 Aralık akşamı:** mağazada hedef yaş **13+** (13 altı seçilmez, `magaza/FORMLAR.md` böyle). Arkadaş odası 5 kişiye kadar bedava; 12, 30 ve 100 kişilik oda 30 günlük ve ücretli, kendiliğinden yenilenmez. Açık şehirde sesli konuşma yok. 1 Coin = 1 dolar, bisikletlerin sırası gerçek fiyata göre. Seslendirme kapalı. Ferrum Billy Goat'ın fiyatı benzerlerine göre kalır. Oyuncunun telefonu 144 Hz, 2400x1080 (Adreno 650); Mac'i var, iPhone sürümü ilk orada denenebilir. **Onayı beklenen iki iş:** uzaktan güncellemeyi yayına açmak, yeni sunucuyu buluta kurmak; sorulmadan yapılmaz.


Bu bölüm en yenidir; aşağıdaki bölümlerle çelişirse bu geçerlidir. **Dal: `claude/happy-cori-yyjnyj`.** Oyunun adı artık **Stepdown** (paket adı `com.juniorfreeride.game`, `juniorfreeride://`, kayıt anahtarları ve depo adı bilerek eski kaldı: değişirse yeni sürüm eskisinin üstüne kurulmaz, kayıt silinir). Oyuncuya verilen son sürüm **2.11.0**: iki kat uzun Maçka (220 m, merdivenler boş, üçlü zor), kaska takılan kamera, yeni merdiven ve lastik sesleri, yeni düzenli ekranlar, oyuncunun kendi logosu. Mikrofon düzeltmesi (2.10.2) gerçek telefonda henüz doğrulanmadı.

**Başka hesaptan sürdürmek için**
1. Oyuncu yeni oturuma `junior-freeride-devir.zip` dosyasını yükler: içinde **imza anahtarı**, bisiklet ve Maçka fotoğrafları, ekip betikleri, ekiplerin notları vardır. Bunların hiçbiri depoya konmaz.
2. Anahtarı `~/.junior-freeride/debug.keystore` yerine koy (takma ad `junior`). 2.9.5'ten beri bütün APK'lar onunla imzalı; başka anahtarla yapılan APK eskisinin üstüne kurulmaz.
3. `npm ci`, sonra yarım dallar: `git fetch docs/devir/yarim/dallar.bundle 'refs/yedek/*:refs/heads/yap/*'`. Liste ve son commit iletileri `docs/devir/yarim/DALLAR.txt` içindedir. "Yapıldı" yazan iş ikinci göz bekler, "Bitti" yazan ana dala alınabilir, "Yarım" sürer.
4. Sunucu ve ses için ağ sırları hesaba bağlıdır, yeni ortamda oyuncudan güvenli kutuyla yeniden istenir: `api.cloudflare.com` (Bearer; izin: Workers Scripts düzenle, Account Settings oku) ve `api.elevenlabs.io` (başlık `xi-api-key`). Sunucu bu anahtarlar olmadan da çalışır; yalnız yenisini yüklemek ister. Sunucunun adresini oyuncu bilir (zipteki `ADRES.txt`), depoya yazılmaz; APK'ya `ONLINE=wss://…` ile girer.
5. APK: `package.json` ve `package-lock.json` numarasını artır, zipteki `betik/ara2.sh` ile `betik/yayin.sh` ne yapıyorsa onu yap (`docs/ANDROID.md`).

**Sıradaki işler, sırasıyla** (yarım dalların hepsi `docs/devir/yarim/dallar.bundle` içinde; ekip betikleri, notlar, taslaklar ve raporlar zipte)
1. **Görünüm:** "Logoyu daha iyi yap; sayfalar, UI çok iyi olmalı; yapay zekâ işi gibi durmamalı." Ekranların yeri ve işi iyi ve sınanmış, görünüşü değişecek: krem kâğıt, yuvarlak tahta yazı ve emaye tabela gider; logonun dili gelir (basamak, eğim, sert kenar, koyu, beyaz, tek sarı; gerçek oyun resimleri, büyük sayılar). Aşağıdaki "emaye tabela, kâğıt harita dili" sözü bununla geçersizdir. Görev metni zipte `gorunum/IS.md`; üç yön ile bir seçici planlandı (`gorunum/tasarim.js`), birinci yönün altı ekranı çizildi (`gorunum/a/`), öteki ikisi ve seçim yarım. Logo: çizgileri düzeltilmiş üç hâli zipte `gorunum/logo/`.
2. **Oyuncu mekanikleri** (`gorev-mekanik.md`, `yap/mekanik`): zıplama basış süresine bağlandı, beden ve kamera düzeldi; iniş, düşme ve son denetim kaldı. Ana dal bu dala birleştirildi (`7ccfde5`), birleşmiş hâli henüz sınanmadı. Ana dala alınınca Maçka'nın üçlüsü yeniden ölçülür: `dev/harita/macka.mjs insan` (kolay %10'dan az, normal %15-30, usta %50-75, kısa basış %0; sayılar `AYAR`, `src/world/macka-plan.js`), sonra `dev/rakip.mjs`.
3. **Seslendirme** (`gorev-seslendirme.md`, son bölümü geçerli; `yap/seslendirme`): ses **Tugay**, spiker değil kenardan çeken arkadaş, "dur dur" demez. Türkçe ve İngilizce sözler kaydedildi, çalan bölüm ve ayar yarım. ElevenLabs hakkı 3 Ocak'ta biter.
4. **Işık, renk, yağmur, çamur** (`gorev-hava.md`, `yap/hava`): altın kaplama ve gölge yapıldı, yağmur ve çamur başlamadı.
5. **Teker kaldırma yolları** (`yap/kumanda`): çoğu yazıldı, denetim bekler. **Maçka** (`yap/macka`): son denetim yarım; uzakta ağaçların arasında deniz görünüyor.
6. **Dört fotoğraf bisikleti** (`gorev-birebir2.md`; fotoğraflar ve ekip betikleri zipte): DR Ibex yeniden, Radion Loop, Skott Rambler, Zerone G4. Başlamadı.
7. Trax Recess (`yap/bis-en`); insanlar (`yap/insan`); harita ekranı (`yap/yol`); çekime puan (`yap/telefon`); yarış gösterisi (`yap/yaris`).
8. Diller (`gorev-dil.md` sonu, yaklaşık 20 dil). Sunucu 18:22 UTC'de 2.11.0 ile yenilendi; yeni sürüm yalnız süren yokken yüklenir.
9. Bekleyen eski ekipler: akis, catal, fren, disk, koruma, karakter, merdiven, detay. Sonra jant, lastik, gidon, aktarma, şehrin süsleri ve uzak evler, iOS (`yap/ios`), betik 2,7 MB sınırının üstünde (`sayfa` sınaması 2 kırmızı), son denetim ve 3.0.0.
**Mağazalar (26 Aralık, 19 UTC sonrası):** oyuncu "Google Play ve App Store'a sen ekler misin, hesaplarım aktif" dedi; iş bu oturumda. Başka oturum `claude/magaza` dalında `magaza/` klasörü açarsa onun yazı ve resimleri kullanılır, dal yoksa burada hazırlanır. Oyuncunun payı: sözleşme, banka, son "Yayınla" düğmesi; Google hesabı yeni ve kişiselse 12 kişi 14 gün denemeli (oyuncuya söylendi). Mağaza sürümünde sınırsız para (`BOL_PARA`) kapanır, AAB gerekir. Önce Google Play, iPhone sürümü (`yap/ios`) sonra.
**Ekonomi:** dolar ekonomisi bitti, `yeni/toplu` dalındadır (`gorev-ekonomi.md`, sonunda "Durum"): 1 Coin = 1 dolar, bisikletler gerçek fiyat sırasında (kayıt sürümü 4, eski para yüze bölünür; **sunucu oyundan önce yüklenir**), hafta sonu indirimi (1 Şubat 2027'den sonra), günlük hediye ve görevler, Coin sayfası. Gerçek satış (Play Billing, StoreKit, fişin sunucuda doğrulanması) kaldı.
**Ücretli büyük oda:** arkadaş odası 5 kişiye bedava; 12, 30, 100 kişilik için oda sahibi 30 günlük geçiş alır (`docs/ONLINE.md` "Oda geçişi"). Dal `yeni/oda`'da sunucusu, verisi ve ekranları (`src/ui/odayeri.js`) bitti; sunucunun yenilenmesi, mağaza anahtarları ve mağazada üç ürünün açılması kaldı.
**Zip gelmediyse:** oyuncunun `stepdown-devir.zip` dosyası bu hesaptaki oturuma ulaşmadı; imza anahtarı, görünüm taslağı ve fotoğraflar onun içindedir. O gelene kadar APK `--yanina` ile yapılır (`tools/android/build-apk.mjs`): "Stepdown Deneme" adıyla asıl oyunun yanına kurulur, kaydına dokunmaz.

Oyuncu tarayıcı sürümü **istemiyor**, yalnız APK. Biten her parça beklemeden APK ile verilir, modeller ve ekranlar resimle gösterilir.

**Oyuncunun en yeni sözleri (26 Aralık), öncelik bunlarda:**
1. "Oyun iyi ama harita, yarışlar, bisiklet yolu, teker yapma, kontroller çok ama çok iyi olsun; online için her şeyi hazırla, VDS alınca direkt girelim."
2. "Telefon yap, arkadaşımız hareket yaparken kameradan çekebilelim; yarış yap, arkadaşlarla toplu girebilelim."
3. "Otomatik pedallama olmasın, soldaki joystik ileri itince pedal yapsın." **Yapıldı** (`MIMARI.md`, Kumanda): çubuk ileri pedal, orta süzülme, geri fren; ilk ders çubuğu ileri iten parmak; eski hâl ayarda (`pedal: 'oto'`).
4. "VDS almak yerine daha kolay, bedava yol var mı? … Yapalım onu." **Sunucu 26 Aralık 11:54 UTC'den beri Cloudflare'in bedava katında yayında** (`server/bulut/`, tek Durable Object, Doğu Avrupa); iki gerçek oyun aynı odada birlikte sürdü. Yeni sürümünü yüklemek: `npm ci --prefix server/bulut && node server/bulut/yolla.mjs`. Anahtar oyuncunun kendi hesabınındır ve `junior-game-lounge` adlı çalışma ortamında durur; ağ geçidi isteğe kendisi koyar, dosyaya ya da sohbete yazılmaz. Hesapta oyuncunun iki eski sitesi vardır: onlara ve hesabın workers.dev adına dokunma. Adres bu depoya yazılmaz (oyuncunun takma adını taşır): `yolla.mjs --durum` söyler, APK'ya `ONLINE=wss://adres` ile derlenir; `online.json` boş kalır.
5. **En yeni istek (26 Aralık, 12:02 UTC), fotoğraflarıyla:** beş bisiklet birebir (yalnız marka değişik), havalı şokların ve enduro çatallarının oranı düzelsin, kırmızı çatal eklensin, eldeki bisikletler en gerçekçi hâle gelsin. Ayrıntı: `gorev-birebir.md`; ekipler bis-dh, bis-ht, bis-en, amor, catal2.
6. **26 Aralık, 12:28 UTC:** "Ses de ekle, odadakiler sesli konuşsun; odadakilerle direkt yarışa başlama ekle, 3 2 1 diye herkes aynı anda başlasın." Ses: `gorev-ses.md`, ekip ses. Yarış: sunucuda `race … all: true` hazır, düğmesi ekip online'da (iş ekran).
7. **26 Aralık, 12:40 UTC:** hub sesi belirgin ve modele göre seçilebilir (`gorev-gobek.md`, ekip gobek); haritaya Maçka merdiveni, üçlü, tekli, üçlü transfer (`gorev-macka.md`; resmi 12:44'te geldi, ekip macka); kask kamerası gerçekçi olsun (`gorev-kaskgoz.md`, ekip kaskgoz); 13:31: Maçka için yedi fotoğraf daha, birebir aynısı istendi (`gorev-macka.md`, ikinci yarı); oyundaki insanların yüzü, duruşu, oranı düzelsin (ekip insan); 14:22: gölge ve renk canlansın, kashima soluk durmasın, arada yağmur yağsın, ıslakta lastik daha çok kaysın, çamur bulaşsın (`gorev-hava.md`, ekip hava); 14:20: Maçka'nın merdivenlerinde rampa olmasın, boş kalsın; 14:34: tam kapalı kasklara kamera takılsın, kamerayı alan sürüşünü kaydedebilsin (`gorev-kaskkam.md`, ekip kaskkam); 15:22: ElevenLabs ile seslendirme (tanıtım, eğitim, atlayış, yarış, sözsüz ifadeler; `gorev-seslendirme.md`, anahtar ortamın ağ sırrıdır) ve dünyanın çoğu dili (`gorev-dil.md` sonu).
8. Daha önce: bütün modeller 2025 ürünü gibi; gerçekteki parçaların hepsi, adları ufak değişik; sınırsız para; modeller telefonda ayrıntılı.

| Ekip (dal `yap/<ad>`) | İş | Görev metni |
|---|---|---|
| kumanda | tek teker (telefonda hiç yoktu), kumandanın tümü, Wheelie Mile | `gorev-kumanda.md` |
| yaris | canlı rakipler, başlangıç, kupa, kürsü; arkadaşlarla da çalışan ortak yarış | `gorev-yaris.md` |
| yol | dağ pistleri, Thousand Steps ve teleferik, harita ekranı | `gorev-yol.md`, `gorev-dag.md` |
| vds | oyunun sunucuyu bulması, davet bağlantısı, tek komutla kurulum, rehber | `gorev-vds.md` |
| bulut | bedava sunucu yayında; denetim, yedek, rehber, güvenlik sürüyor | `gorev-bulut.md` |
| telefon | oyundaki telefon: fotoğraf, video, galeri, arkadaşı izleme | `gorev-telefon.md` |
| online | ağ katmanı bitti; öteki sürücüler, sonra ekranlar ve toplu yarış | `gorev-online.md` |
| akis, merdiven, insan | hatlar ve kamera; zemin ve basamak; insanlar ve açılış ekranı | `gorev-akis.md`, `gorev-sehir.md` |
| karakter, koruma, detay | yüz ve beden; kıyafet ve zırh; telefonda ayrıntı ve netlik | `gorev-koruma.md`, `model-2025.md` |
| catal, catal2, amor, fren, disk | maşa, şok, fren, disk rafı | `gorev-catal.md`, `gorev-fren.md`, `gorev-parca.md` |
| bis-en | son eski kadro: Trax Recess | `gorev-bisiklet.md` |

Bitenler ana daldadır: Rox 40/38/36/34 ve 36 DJ, altı Rokko çatalı, Rox, Rokko ve Nordin şokları, Magma ve Saynt frenleri, disk yuvası, on yeni kadro, kasklar, gözlükler, merdivenden merdivene zinciri, ağ katmanı.
Sırada, ekibi henüz yok: jant ve lastikler, gidon, elcik, sele, pedal, aktarma; şehrin üstündeki süsler (`sus`), uzaktaki evler (`ev`); iOS; öteki diller; son denetim ve 3.0.0.

**Bilinen kırmızı sınamalar:** feel-assist 1, 8, 32 ve feel-ride 5 (ekip akis bakıyor).

**Yarım işler:** `docs/devir/yarim/` (önce `OKU.md`; `ekipler.tar.xz` ana dala alınmamış bütün ekip işlerinin yedeğidir). Birleşen her alanın dosyaları oradan silinir.

Model araçları için: `pip install --target <klasör> embreex mapbox_earcut meshoptimizer`, sonra `PYTHONPATH=<klasör>`; kadro pişirme `python3 -W ignore tools/models/build.py bikes.<ad> --bake`.

## 1. Oyuncunun istediği (öncelik sırasıyla)
Oyunun sahibi Türkçe konuşur, teknik değildir, Android telefonda oynar. Soru sorulmasını istemez: karar ver, yap, kısa ve sade Türkçe anlat.

1. **Oynama hissi, harita ve modeller** her şeyden önce gelir. Harita bir merdiven şehri olacak; en sevilen şey merdivenden merdivene transfer atlamak. Bisiklet merdivene tam oturarak inmeli, bu bir zevk olmalı.
2. **Bütün modeller 2025 yılının downhill ürünleri gibi olacak** (oyuncunun 26 Aralık'taki sözü: "bisikletler ve kasklar iyi değil, eski model gibi duruyor, berbatlar; kask çok kalın; modellerin hepsini düzelt, tek tek, en iyi şekilde, canlı hoş olsunlar ve downhill'e uygun"). Gerçek büyük markalarınkine iyice benzeyecekler, hatta aynı duracaklar; yalnız ad değişir (Fox yerine ROX, YT yerine DR). Logolar kendi çizimimizdir. Ölçü ve kurallar: `docs/devir/model-2025.md`; adlar: `docs/devir/adlar.md`. Oyuncu biten modelleri isimleriyle resimli görmek istiyor ("bu Fox, bu YT"): gerçek marka adları yalnız ona gönderilen resimde ve sohbette geçer, depoda geçmez.
3. **Kasma ve donma olmayacak**, görüntü yine de çok iyi olacak.
4. **Global oyun:** Türkiye'ye özel hiçbir şey yok. Dil desteği var.
5. **Online oyun ve hesap açma.** Sunucuyu (VDS) oyuncu alacak.
6. **Uygulama olarak APK ve iOS.** İnternet sitesi yok. GitHub Pages ve eski yayın sayfası güncellenmez.
7. **Değiştirilebilir bisiklet parçaları:** maşa, amortisör, fren, lastik, jant, gidon, elcik, sele, pedal, kadro boyası (iki renk).
8. Arayüz yapay zekâ elinden çıkmış gibi durmayacak (yeni dil: bölüm 0, iş 1).

## 2. Kod nerede
- En yeni dal: `claude/happy-cori-yyjnyj` (eskisi `claude/upbeat-newton-t1ig26`). **`main` eski siteyi tutar, dokunulmaz.** Son yayımlanan sürüm 2.3.0 (`c066214`). 26 Aralık'ta oyuncuya bu dalın **2.9.0 deneme APK'sı** da verildi (yeni şehir ve yeni kasklar, yarım hâliyle); sonraki sürümün numarası bundan büyük olmalı.
- İkinci oturum (26 Aralık 02:00 UTC sonrası) `claude/happy-cori-yyjnyj` dalında sürüyor ve o dal daha yenidir: önce onun ucuna bak. Yeni oturum kendine başka bir dal açabilir, en yeni uçtan başlar.
- İkinci oturumun ekipleri kendi dallarında (`yap/<alan>`, yalnız o bilgisayarda) çalışır, biten her parça ana dala alınıp gönderilir. Görev metinleri: `docs/devir/gorev-*.md`.
- İlk iş: `npm ci` (paketler depoda yoktur), sonra `npm test`.
- Dalın ucu bütün alanların birleşmiş hâlidir: yeni şehir, sürüş hissi, tempo, yeni yüz ve kasklar, pişmiş dünya, dil düzeni, sunucu. Alan dallarının (`yap/*`) uçları bu dalın geçmişinde ebeveyn olarak durur.
- Ortak iş kuralları ve alanların görev metinleri: `docs/devir/` (İngilizce; ekiplere verilen hâliyle; `ortak.md` kurallar, `gorev-*.md` alanlar, şehrin görünüşü `gorev-sehir.md`). İçlerindeki `$S`, geçici çalışma klasörüdür. Adlar: `docs/devir/adlar.md`.

## 3. Alanların durumu

| Alan | Bitti | Yarım ya da sırada |
|---|---|---|
| **Merdiven şehri** (`src/world/town-*.js`) | Yeni yerleşim: tepeden rıhtıma on iniş, 440 basamak, 108 merdiven, 34 şehir transferi; dört hat (The Cascade, Zipper, Overpass, The Elbows); 142 ev; dağ 24 m yükseldi. Dört hat acemiyle düşmeden iniyor, transferlerde acemi başarısı %92 | Bölüm 4 |
| **Sürüş hissi** | Merdivende tekerin gerçek basamağa değmesi, pedal ve fren ritmi, iniş, sayaç, duruş (`tests/his.test.mjs`) | Bağımsız denetim yapılmadı |
| **Tempo** (`src/core/tempo.js`) | Kare hızı ve netlik seçimi, yedek resim, kara kutu, ayarlarda "akıcılık" özeti (`flow.js`) | Bağımsız denetim; gerçek telefon ölçümü. `flow.js` sözleri `t()` ile çevrilecek |
| **Yüz, kask, gözlük** (`tools/models/gear/`) | Yüz ve saç baştan; altı kask kalıbı, iki gözlük, başa oturma ölçüsü | Boyalar, katalog adları ve açıklamaları, göğüslük, dizlik, eldiven, ayakkabı; dükkân kartları (`node tools/models/kart.mjs`); sözlü açılardan yeni resimler (`dev/harita/soz-acilari.mjs`) |
| **Pişmiş dünya** | `npm run app` klasör üretir, açılış kısaldı | Harita ya da kaynak değişince yeniden: bölüm 6 |
| **Dil** (`src/i18n`) | Kaynak dil İngilizce, bütün sözler `t()` içinde, Türkçe tablo, ayar, Android kabuğu, kalıcı sınama | Öteki diller: de, fr, es, pt, it, ru, pl, id, sonra ja, ko, zh; bu dillerin yazı tipleri; tuvale çizilen yazılar; taşma denetimi |
| **Sunucu** (`server/`, `docs/ONLINE.md`) | Odalar, durum iletimi, oda yarışı, hesap, bulut kaydı, dereceler, sınırlar, ad süzgeci, kurulum betiği | Oyun yanı hiç başlamadı: ağ istemcisi, öteki sürücülerin çizimi, hazır sözler, online ve hesap ekranları, `INTERNET` izni, adres süzgeci |
| **iOS** | Yalnız görev metni (`docs/devir/gorev-ios.md`) | Baştan sona |
| **Değiştirilebilir parçalar** | Tasarım (bölüm 5) ve taslak veri (`docs/devir/parca-taslak.js`, adları Türkçe: `adlar.md` ile değişecek) | Baştan sona |

## 4. Merdiven şehrinde sıradaki işler
Yerleşim `src/world/town-plan.js` (merdivenler, sokaklar, kotlar), transferler ve özel yapılar `town-data.js`, evler `town-houses.js`, taş işi `town-masonry.js`, süs `town-decor.js`, yayalar ve toplanan dişliler `town-routes.js`.

1. **Kapan:** Büyük Merdiven'in sağ üst kenarında kapalı cep (17,137), `tests/town.test.mjs` "kapana kısılma yok". Aç ya da doldur.
2. **Görünüş** (en büyük eksik; oyuncu ilk bunu görecek):
   - merdivenler uzaktan tek renk ve soluk: açık taş, boyalı ve çinili kollar (`BOYALI`), her basamağı nota çalan piyano merdiveni;
   - daha canlı ev renkleri, duvar resimleri, birkaç yüksek ev, evlerin arasında daha çok bitki, merdivenlerin üstünde çamaşır ipi ve flama;
   - ahşap rampalar, afiş, şerit, seyirci: şehir içi iniş yarışı havası;
   - teleferik (istasyonlar yaklaşık (−22,166) ve (−27,−111)); oyuncuyu yukarı taşır;
   - **The Thousand Steps:** zirveden şehre inen düz taş merdiven (x ≈ −29, z −488 … −172, yaklaşık 695 basamak);
   - taş ocağı parkına merdiven setleri;
   - havadaki ekmek halkasının yerine altın dişli modeli (adı değişti, modeli eski).
3. **Akış:** merdivenden merdivene art arda atlayışa ödül ve sayaç ("STAIR TO STAIR"); Zipper, Overpass ve Rooftops zincir gibi aksın. Dirsekler (%60–75), `dag_kutuk`, `dag_son` transferleri kolaylaşsın.
4. **Kamera:** tente ve pergola altından geçerken tek karede 2 m'ye varan sıçrama (`tests/feel-ride.test.mjs`).
5. **Yük:** mid kalitede üç bakış 260 bin üçgen sınırının biraz üstündeydi (269–283 bin), gizli yüzler atıldıktan sonra yeniden ölçülmedi; program sayısı 44, hedef 30.
6. **Yeniden üretilecek dosyalar** (yerleşim her değiştiğinde):
   `node --import ./tools/node-assets.mjs tools/yaya-yollari.mjs`, `… tools/layer-packs.mjs`, `… dev/teslim-yol.mjs`, `… tools/arayuz/pafta.mjs`, `tools/harita.mjs`; bütün resimler `node tools/cekim.mjs`.

## 5. Değiştirilebilir parçaların tasarımı
- Yuvalar: `bisiklet` öbeği (bisiklet, boya, ikinci boya) ve `parca` öbeği (maşa, amortisör, fren, lastik, jant, gidon, elcik, sele, pedal). Her yuvada bedava fabrika parçası `<önek>orj`.
- Uyum sınıfı: dh, enduro, patika, dirt. Çift taçlı maşa yalnız çift taçlı bisiklete; amortisör yalnız arkadan süspansiyonluya.
- Geometri `makeSpec(item, { fork, shock })`: baş borusu yerinde durur, yol değişmez, maşanın boyu ve eğimi değişir. Bisikletin model anahtarı parçaları da içerir.
- Her bisikletin kendi donanımı: kayıt sürümü 3, `data.builds[bikeId]`, `MIGRATE[2]`; aynı geçişte eski kasabanın yarış dereceleri silinir (harita değişti). Kayıt kodu, onarım ve deneme sürüşü birlikte güncellenir.
- Garajda uyanlar süzülür; ikinci boya renk kartı, fabrika parçası etiket resmi olur.

## 6. Komutlar
| İş | Komut |
|---|---|
| Sınama | `npm test` ya da tek dosya: `node --import ./tools/node-assets.mjs --test tests/<ad>.test.mjs` |
| Deneme sayfası | `node tools/build.mjs <çıktı.html>` (ilk söz çıktı yoludur, bayrak değil) |
| Tarayıcıda oynatma | `node tools/play.mjs <betik> --url <sayfa> --size 844x390 --touch --q low` |
| Uygulama klasörü | `npm run app` (`www/`; dünya da pişer) |
| Pişmiş dünya denetimi | `node tools/pismis-dene.mjs www` |
| APK ve AAB | `node tools/android/build-apk.mjs --aab --www www --out <dosya.apk>` |
| APK denemesi | `node tools/android/webview.mjs acilis kayit geri eski ses --apk <dosya.apk>` |
| Sunucu | `npm run sunucu`; kurulum dosyası `node server/derle.mjs` |

Harita araçları `dev/harita/` (kökten `node --import ./tools/node-assets.mjs dev/harita/<ad>.mjs <depo kökü> …`): `surus` hatları acemiyle iner, `tek` bir transferi yapar, `duz` dümdüz ineni izler, `zincir` art arda inişi dener, `yeralti` rastgele sürüşte zemin altını arar, `yarik` dar boşlukları, `hucre` yürünebilir cepleri, `katilar` ve `kim` bir noktadaki katıları bulur; `atlayis-foto`, `gez`, `yuk` `play.mjs` ile çalışır (`D=<klasör>`). Transfer başarısı: `dev/feel-olcum.mjs transfer --level kolay --n 8 --v`.

**İmza anahtarı.** APK'lar `~/.junior-freeride/debug.keystore` ile imzalanır (takma ad `junior`). Anahtar depoda yoktur, oyuncudadır; yeni oturumda aynı yere konur. Aynı anahtar olmazsa yeni APK eskisinin üstüne kurulmaz, oyuncu oyunu silmek zorunda kalır ve kaydı gider. **Anahtarı asla depoya koyma** (depo herkese açıktır).

## 7. Sınamaların durumu
Son tam koşuda 559 sınamanın 530'u geçti. Sonra eski yer adlarını arayan sınamalar yeni şehre çevrildi, `town.test.mjs` tümüyle yeşil. Kalanlar (ad: neden):
- **feel-ride (kamera):** tentelerin ve şemsiyelerin altından geçerken kamera on kadar yerde tek karede 0,5–2,7 m sıçrıyor. Bu gerçek bir kusur, önce o.
- **his:** 5 m/sn'de merdivende hız 120. karede düşüyor (iniş artık daha uzun, sahanlığa çıkıyor olabilir); arka teker basamak burnundan 47 mm'ye kadar açılıyor.
- **binis:** viraj sahnesinde bir kemik tek karede 0,18 m oynuyor; inişte çöküş az (0,77 → 0,72); pedalsız sola yatışta dış ayak alçalmıyor. Sahnelerin yeri yeni şehirde değişti, önce yerin uygun olup olmadığına bak.
- **life (güvercin):** bir konma yerinde kuş havada ya da gömülü kalıyor.
- **ilk-oturum:** son atlayış rıhtımın 1 m ötesine düşüyor (7 m/sn).
- **missions-economy:** teslimat süresi çok kısa bir rota (33 sn) ve ekonomi listesindeki transfer sayıları eski dünyaya göre.
- **feel-assist:** servis durağı sahnesi eski sokağa göre kurulu.
- **dil:** `src/core/flow.js` cümleleri hâlâ Türkçe.

## 8. Sonraki sürüm (3.0.0) için sıra
1. Bölüm 7'deki kırmızılar ve bölüm 4'ün 1., 4., 5. maddeleri.
2. Şehrin görünüşü (bölüm 4, madde 2), kask boyaları ve koruma modelleri. Her resme telefon boyunda bak; beğenmediğini geri gönder.
3. Diller, parçalar, online'ın oyun yanı, iOS.
4. Rastgele oynayan robot (`dev/maymun.mjs`), bağımsız denetim, bütün sınamalar.
5. APK ve AAB, iOS projesi, sunucu paketi, mağaza yazısı.
6. **Herkese açık yayından önce:** `src/main.js` `BOL_PARA` false yapılır. Oyunun sahibi sınırsız para istedi (26 Aralık), deneme sürümlerinde açık gelir; onun telefonunda açık kalır.

Oyuncuya verilmiş sözler: aynı açılardan yeni model resimleri; değiştirilebilir parçalar; gerçek sunucunun yük ölçümünden sonra VDS paketi önerisi; merdiven şehri ve yeni kaskların bir sonraki sürümde gelmesi.
Zamanı gelince söylenecekler: iPhone'a kurmak için Apple geliştirici hesabı (yılda 99 dolar) ve imza gerekir; Play'e koymak için Play Console hesabı gerekir; online için VDS ve alan adı gerekir.

Hiç denenmeyenler: gerçek telefonda kare hızı, sesin kulakla dinlenmesi, oyun kolu, gerçek Gradle derlemesi, iOS.
