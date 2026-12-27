# Ekonomi ve uygulama içi satın alma (dördüncü hâli: 1 Coin = 1 dolar)

26 Aralık, oyuncunun sözleri, sırayla: "Uygulama içi satın alma olacak… bisikletler çok kolay alınmasın; indirimli kampanyalar olsun… kişi kaçmasın, oynasın ama para yatırmaya da teşvik etsin." "Paketler çok pahalı olmasın." "Coin fiyatları çok ucuz olmuş gibi." "En pahalı bisiklet gerçekteki gibi olsun, gerçek fiyatı ne kadarsa ona göre sırala." "Fiyatları dolara göre ayarla, TL'ye göre çok sıfır oluyor."

**Tek para: Coin, 1 Coin = 1 ABD doları.** Sürerek de kazanılır, parayla da alınır. Bisikletler gerçekteki benzerinin fiyat sırasındadır; sekizincisinden sonra Coin fiyatı gerçek fiyatın kendisidir (en çok 50 yuvarlanır). İlk yedisi alışılsın diye gerçeğinden ucuzdur, pay %5'ten %68'e yükselir; oyunda "eski fiyatı" diye gösterilmez. Kazanç da yüze bölündü: ödüller tam ve küçük sayıdır (hat 15, tekrarı 3, madalya 3), sürüşün ve tekrarlanan transferin küsuratı kavanozda birikir (`missions-ride.js`). Hesap: `tests/missions-economy.test.mjs` benzetimi, tempo 1 (orta) ve 0,6 (yavaş); gerçek insanla ölçülmedi.

| Bisiklet | Güç (altı değerin ortalaması) | Gerçek fiyat ($) | Coin | Yalnız onun için sürmek (sa, tempo 1 / 0,6) |
|---|---|---|---|---|
| Kubik Scope | 43 | 1.200 * | 0 | baştan var |
| Rockraider Street | 59 | 1.250 * | 65 | 0,1 / 0,2 |
| Ravine Zeno | 55 | 1.999 | 180 | 0,3 / 0,5 |
| Dartmoon Wasp | 64 | 2.300 * | 350 | 0,8 / 1,3 |
| Ferrum Billy Goat | 63 | 2.325 * | 550 | 1,4 / 2,4 |
| Aspire Jackal 24 | 67 | 2.500 | 850 | 2,5 / 4,3 |
| DR Dirt Crush | 77 | 2.600 * | 1.300 | 4,1 / 7,2 |
| Ravine Newton | 71 | 3.249 | 2.200 | 7,1 / 12,9 |
| Radion Loop | 78 | 3.958 * | 3.950 | 14,4 / 26,9 |
| DR Ibex | 78 | 4.499 | 4.500 | 16,9 / 31,6 |
| Trax Recess | 79 | 5.500 | 5.500 | 21,3 / 39,9 |
| Skott Rambler | 80 | 5.899 * | 5.850 | 22,8 / 42,7 |
| Commensal FRX | 83 | 5.900 | 5.900 | 23,0 / 43,2 |
| Kubik 220 | 82 | 6.356 * | 6.350 | 24,9 / 47,0 |
| DR Monday | 83 | 6.394 | 6.400 | 25,2 / 47,4 |
| Gigant Rein | 80 | 6.800 | 6.800 | 26,9 / 50,7 |
| Zerone G4 | 85 | 7.329 | 7.350 | 29,3 / 55,3 |
| Santa Luz V12 | 87 | 8.899 | 8.900 | 36,0 / 68,3 |
| Santa Luz Drifter | 89 | 9.499 | 9.500 | 38,7 / 73,3 |

\* Kanıtı zayıf: fiyat arama özetinden ya da parçalardan tahmindir. Hiçbir fiyat satıcının canlı sayfasında doğrulanmadı; ucuzdan pahalıya sıra komşu iki bisiklet arasında yanılabilir. Jackal ile Dirt Crush'ın bulunan fiyatları aslında 2.600 ve 2.500 dolardı: fark hata payının içinde olduğu için yerleri oyun dengesine göre değiştirildi. DR Monday üç ayrı fiyatın (5.999, 6.394, 6.899) ortasıdır.

Hepsi 76.495 Coin. **Kural** (`tests/market.test.mjs`): sıra gerçek fiyatın sırasıdır; pahalı olan her ucuzdan en az iki değerde 4 puan iyidir; en pahalısının ortalaması en yüksektir. Bisikletlerin seviye kilidi yoktur, kilit fiyattır.

**Ne kadar sürer** (benzetim; eskisi 1,5 milyonluk ekonomi):

| | Yeni, tempo 1 / 0,6 | Eski |
|---|---|---|
| İlk bisiklet (Street) | 6 / en çok 20 dakika | ölçülmedi |
| İlk iyi freeride bisikleti (Newton), öğütlenen sırayla | 9,2 / 16,9 saat | 2,5 / 4,3 saat |
| En pahalı bisiklet, yalnız onun için | 38,7 / 73,3 saat | 14,8 / 27,4 saat |
| En pahalı bisiklet, öğütlenen sırayla | 69 / 131 saat | 22,5 / 42,3 saat |
| En pahalı, günde 20 dakika, hediye ve üç görevle | 55-70 gün | 22-28 gün |
| En pahalı, günde 45 dakika, hediye ve üç görevle | 35-50 gün | 14-20 gün |
| Bütün bisikletler | 344 / 665 saat | 83 / 157 saat |
| Bütün dükkân | 566 / 1.094 saat | 154 / 297 saat |

"Bütün bisikletler" benzer oyunların 170-200 saatinin iki katıdır: gerçek dolar kuralının sonucudur. Beş binin üstünde yeni bisiklet eklemeden önce bu sayıya yeniden bakılır. İlk saat 425 Coin, sonra saatte yaklaşık 229 (tempo 1), 183 (0,8), 120 (0,6).

**Parçalar ve giysiler:** `parts.js` ve `catalog.js` içindeki sayılar kademedir, fiyat `catalog.js` sonundaki `SCALE` ile hesaplanır ve okunaklı sayıya yuvarlanır (`tidy`: 100'ün altı 5'in, 1.000'in altı 10'un, üstü 50'nin katı). En iyi parçalar gerçek fiyatın yakınındadır.

| Rafta | Coin |  | Rafta | Coin |
|---|---|---|---|---|
| Maşa | 120-1.200 | | Gidon | 45-170 |
| Şok | 220-930 | | Elcik | 25 |
| Fren | 60-580 | | Sele | 45-80 |
| Disk | 35-110 | | Pedal | 50-160 |
| Lastik | 50-180 | | Kask | 15-580 |
| Jant | 45-890 | | Gözlük | 35-120 |
| Göbek | 25-480 | | Kamera | 90-400 |
| Göğüslük, zırh | 40-300 | | Dizlik | 25-80 |
| Forma | 10-65 | | Pantolon | 25-110 |
| Eldiven | 15-25 | | Ayakkabı | 35-160 |
| Boya | 20-190 | | İkinci boya | 10-35 |
| Aktarıcı takımı | 40-1.050 | | Zincir | 20-70 |

Toplam 66.450. Arananlar: en iyi karbon tam yüz kask yaklaşık 600 $, en iyi şok 845-930 $, en iyi arka göbek yaklaşık 470 $. Çift taçlı maşa gerçekte 1.850-2.000 $'dır, oyunda bilerek 1.200'de tutuldu; ötekiler tahmindir. Alınmış parçanın başka rengi dörtte bir fiyatadır; rengi daha pahalıysa aradaki fark ödenir.

**Yalnız kadro** (`src/data/kadro.js`): her ücretli bisikletin ikinci bir fiyatı vardır, kompleninin %40 ile %60'ı. Payı bulan sayı, fabrika maşasının, şokunun, freninin, tekerlerinin bizim dükkândaki değeridir. Komplesine sonradan çevirmek aradaki farktır: toplam hiçbir gün komplesinden pahalı, tek seferde almaktan ucuz değildir (`tests/topla.test.mjs`). Güç, altı sürüş değerinin ortalamasıdır; "eşdeğer", komplesinin gücüne ve frenine dükkândan alınan parçalarla yetişmenin en ucuzudur.

| Bisiklet | Komple | Kadro | Kadro + en ucuz parçalar | Güç: ucuz / komple | Kadro + eşdeğer parçalar |
|---|---|---|---|---|---|
| kaya | 65 | 30 (%46) | 255 | 56 / 59 | 535 |
| yoruk | 180 | 75 (%42) | 300 | 52 / 55 | 510 |
| ari | 350 | 140 (%40) | 365 | 59 / 64 | 1.200 |
| keci | 550 | 220 (%40) | 565 | 63 / 64 | 660 |
| cakal | 850 | 360 (%42) | 705 | 67 / 68 | 800 |
| taklaci | 1.300 | 520 (%40) | 1.185 | 79 / 78 | 1.405 |
| kartal | 2.200 | 880 (%40) | 1.735 | 67 / 71 | 2.200 |
| boran | 3.950 | 2.100 (%53) | 2.545 | 70 / 77 | 3.405 |
| poyraz | 4.500 | 2.700 (%60) | 3.145 | 69 / 77 | 3.860 |
| sahin | 5.500 | 3.300 (%60) | 3.745 | 70 / 78 | 4.575 |
| lodos | 5.850 | 3.500 (%60) | 4.355 | 73 / 79 | 5.005 |
| yaman | 5.900 | 3.350 (%57) | 4.205 | 76 / 82 | 5.025 |
| ida | 6.350 | 3.350 (%53) | 4.205 | 75 / 81 | 5.235 |
| firtina | 6.400 | 3.800 (%59) | 4.655 | 75 / 82 | 5.345 |
| devran | 6.800 | 4.050 (%60) | 4.495 | 71 / 79 | 5.435 |
| sis | 7.350 | 4.400 (%60) | 5.255 | 78 / 84 | 5.985 |
| kasirga | 8.900 | 5.300 (%60) | 6.155 | 79 / 86 | 7.005 |
| kackar | 9.500 | 5.700 (%60) | 6.145 | 79 / 88 | 7.125 |

Ucuz bisikletlerde (ilk yedi) kadroyu parayla donatmak komplesinden pahalıdır, kadro orada elindeki parçalar içindir. Pahalılarda eşdeğer kurulum %14-25 ucuzdur; karşılığında komplesinin fabrika parçaları gelmez, başka bisiklete takılamaz.

**Coin paketleri** (etiketler aynı kaldı): `coins_s` 400 = 0,99 $ / 29,99 TL; `coins_m` 1.000 = 1,99 $ / 59,99 TL; `coins_l` 3.000 = 4,99 $ / 129,99 TL; `coins_xl` 7.500 = 9,99 $ / 249,99 TL. En pahalı bisiklet parayla 13,97 $ / 369,97 TL (eskiden 189,98 TL). Kimlik artık miktarı söylemez: mağazada bir kez açılan kimlik değişmez, miktar değişebilir. En küçük fiyatların mağazada kabul edildiği Play Console'da doğrulanır.

**Oda geçişleri** (oyuncunun sözü: "odalar en çok 5 kişi, fazlası ücretli olsun; fiyatı ve sayıyı sen belirle", sonra "aylık yap"): arkadaş odası 5 kişiye bedava. `room_m` 12 kişi 0,99 $ / 29,99 TL; `room_l` 30 kişi 1,99 $ / 59,99 TL; `room_xl` 100 kişi 4,99 $ / 129,99 TL. Yalnız oda sahibi alır, 30 gün sürer, kendiliğinden yenilenmez (abonelik değil, tüketilen ürün). Açık şehir herkese bedava kalır. Kuralları docs/ONLINE.md "Oda geçişi"; sunucu, veri ve ekranlar bitti (`ui/odayeri.js`), Google ve Apple anahtarları konmadan satılmaz.

**Kampanyalar:** başlangıç paketi (bir kez; DR Dirt Crush, tam yüz kask, 400 Coin; toplam değeri 1.820; 0,99 $ / 19,99 TL; ilk saatten sonra görünür), ilk alımda iki kat Coin, hafta sonu bir bisiklet %30 indirimli, ayda bir hafta sonu büyük indirim (%40'a kadar). İndirim Coin fiyatındadır: sürerek kazanan da yararlanır. Fiyatlar yeni olduğu için ilk indirim 1 Şubat 2027'den sonradır (`SALES_FROM`): yeni konmuş fiyatın "indirimi" dürüst olmaz.
**Kaçmasın diye:** günlük hediye (7 gün, 10'dan 50'ye; gün kaçınca sıfırlanmaz, bekler), günde üç küçük görev (toplam 60), biriktirilen bisikletin göstergesi hep açık.

**Eski kayıtlar** (kayıt sürümü 4, `store.js` `MIGRATE[3]`): para, kazanılan ve harcanan toplam ve teslimat rekoru yüze bölünür, yukarı yuvarlanır (1 Coin 1 olur, 0 sıfır kalır); alınmış her şey, dereceler ve satın alma fişleri durur. Hangi kaydın çevrileceğine yalnız içindeki sürüm karar verir: telefon, yedek, kayıt kodu ve bulut aynı yoldan geçer, hiçbiri iki kez çevrilmez (`tests/para-gecis.test.mjs`). Sunucu kaydın sürümünü ayrı sütunda tutar (`schema.js` 5. adım). **Sunucu oyundan önce yüklenir:** eski sunucu sürümü söylemez, yeni oyun da buluttaki parayı sorarken yüzde biri gösterir; eski sunucu yeni paket kimliklerini de tanımaz.
**Dürüstlük kuralları:** indirimden önce fiyat şişirilmez, sahte sayaç yok, sürüşün ortasında satış penceresi yok, şans kutusu yok; oyunda para harcanmadan alınamayan bisiklet yok; toplu yarışta "herkes aynı bisiklet" seçeneği; çocuklar için mağazanın kendi onayı.
**Gerekenler:** Play Console hesabı ve Play Billing, App Store'da StoreKit; satın alma sunucuda doğrulanır, Coin hesapta saklanır; mağaza sürümünde `BOL_PARA` false.

## Beceriler (`src/data/skills.js`, `src/game/beceri.js`, `src/ui/beceri.js`)
Altı beceri, her biri 0'dan 5'e: tek teker, stoppie, zıplama, transfer, hareket, iniş. Garajın beşinci sekmesindedir.
- **Fiyat:** basamaklar 30, 90, 220, 430, 730 Coin; bir becerinin tamamı 1.500, altısı 9.000 (iki DR Ibex). İlk basamak ilk günün ilk yarım saatinde alınır.
- **Sürerek öğrenme:** iş çubuğu doldurur (arka tekerde metre, ön tekerde metre, konulan zıplama, transfer, hareketli iniş, bir metreden yüksekten kusursuz iniş). Çubuk doldukça fiyat aynı oranda düşer, dolunca basamak bedavadır. Kaza, geriye düşme, yerinde ya da yardımın zıplattığı zıplama sayılmaz.
- **Simülasyon** (`tests/missions-economy.test.mjs`, saat olarak 1.-5. basamağın hepsi): usta tempoda alan 0,2 / 1,2 / 3,7 / 8,3 / 18,4 (4.330 Coin öder), hiç ödemeyen 0,5 / 2 / 6 / 14,4 / 31,5. Yavaş tempoda alan 0,4 / 2 / 6,3 / 14,6 / 32,3, ödemeyen 0,8 / 3,4 / 10 / 23,9 / 52,5. İlk saatin kazancı değişmedi (425).
- **Dürüstlük:** beceri düz yolda hız ya da pedal gücü vermez. Arkadaşlarla yarışta herkes 3. basamakla sürer (`EVEN`). Dünya listeleri açıktır, çünkü her basamak para vermeden öğrenilir.
- **Sayılar tek yerde:** ekranın yazdığı ile fiziğin okuduğu `GAIN` tablosudur (`gain(id, basamak)`). Sınırsız parada öğrenmek bedavadır.

## Durum
- **Bitti:** dolar ekonomisi (26 Aralık), fiyatlar (`src/data/catalog.js`), paketler, indirim takvimi, hediye ve görevler (`src/data/market.js`), oyuncunun durumu ve satın alma fişi (`store.js`: `daily takeDaily tasks takeTask waiting starter grant`), Coin sayfası (`src/ui/coins.js`; başlıktaki Coin düğmesi, garajdaki kasa ve "Coin al"). Sınama: `tests/market.test.mjs`, `tests/missions-economy.test.mjs`.
- **Gerçek satışın yazılımı bitti, hiç gerçek satın alma yapılmadı.** Kasa `src/game/till.js` (köprü `native.buy, prices, shop`; Coin ve oda geçişi aynı kasadan), Android'de `Shop.java` ile mağaza paketine giren `src/play/java/…/PlayShop.java` (Play Billing 9.2.1), sunucuda `purchases.js` ve `receipt` tablosu (docs/ONLINE.md "Satış", docs/ANDROID.md "Mağaza paketi"). `PlayShop` gerçek kitaplıkla daha derlenmedi: `dl.google.com` bu ortama kapalı.
- **Kalan:** o adrese açık bir makinede `./gradlew bundleRelease -Pmagaza`; Google hizmet hesabının anahtarını sunucuya koymak (`yolla.mjs --satis`); yeni sunucuyu yüklemek; lisans sınayıcısıyla ilk deneme satın alması; iPhone'da StoreKit.
- **Mağaza hesapları oyuncuda hazır** (Google Play ve App Store). Sözleşme, banka ve yayınla düğmesi oyuncunun işi; paket, metin, resim, form cevapları bizim. Önce Google Play.
