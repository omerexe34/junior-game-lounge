# Ekonomi ve uygulama içi satın alma (fiyatlar oyuncuya soruldu; yalnız paketleri pahalı buldu, ucuzlatıldı)

26 Aralık, oyuncunun sözü: "Uygulama içi satın alma olacak; bisikletlerin güçleri ve fiyatları, ekonomi iyi ayarlansın, bisikletler çok kolay alınmasın; indirimli kampanyalar olsun; coin fiyatını belirle, bana iyi mi diye sor; ne kadar sürünce ne alınıyor yaz; kişi kaçmasın, oynasın ama para yatırmaya da teşvik etsin."

**Tek para: Coin.** Sürerek de kazanılır, parayla da alınır. Kazanç formülleri (`missions-econ.js`) değişmez, bisiklet fiyatları artar. Hesap: `tests/missions-economy.test.mjs` benzetimi, tempo 1 (orta) ve 0,6 (yavaş); gerçek insanla ölçülmedi.

| Bisiklet | Güç (altı değerin ortalaması) | Eski | Yeni | Yalnız onun için sürmek (sa) |
|---|---|---|---|---|
| Kubik Scope | 42 | 0 | 0 | baştan var |
| Ravine Zeno | 53 | 6.500 | 6.500 | 0,1-0,2 |
| Rockraider Street | 59 | 7.500 | 15.000 | 0,2-0,4 |
| Ferrum Billy Goat | 63 | 8.500 | 25.000 | 0,6-1 |
| Dartmoon Wasp | 64 | 24.000 | 32.000 | 0,8-1,4 |
| Aspire Jackal 24 | 67 | 11.000 | 42.000 | 1,1-2 |
| Trax Recess | 71 | 19.000 | 60.000 | 1,8-3,1 |
| Ravine Newton | 71 | 24.000 | 65.000 | 2-3,4 |
| DR Monday | 70, 74 olacak | 36.000 | 90.000 | 3-5,3 |
| DR Ibex (yeni hâli) | 76 | 14.000 | 100.000 | 3,3-5,8 |
| DR Dirt Crush | 77 | 31.000 | 110.000 | 3,6-6,4 |
| Santa Luz Drifter | 77 | 45.000 | 150.000 | 5-8,9 |
| Radion Loop | 78 | yok | 170.000 | 5,7-10,1 |
| Gigant Rein | 80 | 52.000 | 200.000 | 6,7-11,9 |
| Santa Luz V12 | 81 | 52.000 | 240.000 | 8,1-14,6 |
| Commensal FRX | 83 | 48.000 | 280.000 | 9,7-17,8 |
| Kubik 220 | 88 | 60.000 | 400.000 | 14,9-27,5 |

Hepsi (Skott Rambler ile Zerone G4 hariç) 1.985.500 Coin: yaklaşık 81-154 saat (DR Ibex ile Radion Loop'un saatleri komşu satırlardan ara değerdir). Bisikletlerin seviye kilidi kalkar, kilit fiyattır.

**Parçalar ve giysiler** (oyuncu: "parça fiyatlarını da enflasyona göre orantılı ayarla"): bisikletlerle aynı eğride artar. `parts.js` ve `catalog.js` içindeki sayılar kademedir, gerçek fiyat `catalog.js` sonundaki `SCALE` ile hesaplanır.

| Rafta | Eski | Yeni |
|---|---|---|
| Maşa | 900-8.200 | 1.850-46.500 |
| Şok | 1.900-6.200 | 4.800-29.000 |
| Fren | 1.500-7.800 | 2.500-19.000 |
| Lastik | 900-4.400 | 1.600-12.400 |
| Jant | 600-4.800 | 1.150-19.200 |
| Göbek | 200-4.200 | 350-15.500 |
| Tam yüz kask | 900-13.500 | 1.700-58.000 |
| Göğüslük, zırh | 1.100-8.200 | 2.100-33.500 |
| Forma, eldiven, gözlük, boya | 250-3.800 | 500-11.600 |

Parçaların seviye kilidi de kalktı (parası olan alır); yalnız ustalık boyası ve Stepdown forması seviyeyle açılır. Her şey: orta sürücüye 148 saat.

**Coin paketleri** (oyuncunun sözü: "Paketler çok pahalı olmasın, kişi 'ucuz zaten, alayım' desin"): 40.000 = 0,99 $ / 29,99 TL; 100.000 = 1,99 $ / 59,99 TL; 300.000 = 4,99 $ / 129,99 TL; 750.000 = 9,99 $ / 249,99 TL. 26 Aralık akşamı oyuncu Coin fiyatlarını "çok ucuz" buldu: etiketler aynı kaldı, paketlerdeki Coin azaldı (eskisi 60.000, 150.000, 400.000, 1.000.000) (oyuncu önce 100, sonra 200 dedi, sonra "sen öner" dedi: 130). En küçük fiyatların mağazada kabul edildiği Play Console'da doğrulanır.

**Oda geçişleri** (oyuncunun sözü: "odalar en çok 5 kişi, fazlası ücretli olsun; fiyatı ve sayıyı sen belirle", sonra "aylık yap"): arkadaş odası 5 kişiye bedava. `room_m` 12 kişi 0,99 $ / 29,99 TL; `room_l` 30 kişi 1,99 $ / 59,99 TL; `room_xl` 100 kişi 4,99 $ / 129,99 TL. Yalnız oda sahibi alır, 30 gün sürer, kendiliğinden yenilenmez (abonelik değil, tüketilen ürün). Açık şehir herkese bedava kalır. Kuralları docs/ONLINE.md "Oda geçişi"; sunucu, veri ve ekranlar bitti (`ui/odayeri.js`), Google ve Apple anahtarları konmadan satılmaz.

**Kampanyalar:** başlangıç paketi (bir kez; Trax Recess, tam yüz kask, 40.000 Coin; 0,99 $ / 19,99 TL; ilk saatten sonra görünür), ilk alımda iki kat Coin, hafta sonu bir bisiklet %30 indirimli, ayda bir hafta sonu büyük indirim (%40'a kadar). İndirim Coin fiyatındadır: sürerek kazanan da yararlanır.
**Kaçmasın diye:** günlük hediye (7 gün, 1.000'den 5.000'e; gün kaçınca sıfırlanmaz, bekler), günde üç küçük görev (toplam 6.000), biriktirilen bisikletin göstergesi hep açık.
**Dürüstlük kuralları:** indirimden önce fiyat şişirilmez, sahte sayaç yok, sürüşün ortasında satış penceresi yok, şans kutusu yok; oyunda para harcanmadan alınamayan bisiklet yok; toplu yarışta "herkes aynı bisiklet" seçeneği; çocuklar için mağazanın kendi onayı.
**Gerekenler:** Play Console hesabı ve Play Billing, App Store'da StoreKit; satın alma sunucuda doğrulanır, Coin hesapta saklanır; mağaza sürümünde `BOL_PARA` false.

## Durum
- **Bitti:** fiyatlar (`src/data/catalog.js`), paketler, indirim takvimi, hediye ve görevler (`src/data/market.js`), oyuncunun durumu ve satın alma fişi (`store.js`: `daily takeDaily tasks takeTask waiting starter grant`), Coin sayfası (`src/ui/coins.js`; başlıktaki Coin düğmesi, garajdaki kasa ve "Coin al"). Sınama: `tests/market.test.mjs`, `tests/missions-economy.test.mjs`.
- **Gerçek satışın yazılımı bitti, hiç gerçek satın alma yapılmadı.** Kasa `src/game/till.js` (köprü `native.buy, prices, shop`; Coin ve oda geçişi aynı kasadan), Android'de `Shop.java` ile mağaza paketine giren `src/play/java/…/PlayShop.java` (Play Billing 9.2.1), sunucuda `purchases.js` ve `receipt` tablosu (docs/ONLINE.md "Satış", docs/ANDROID.md "Mağaza paketi"). `PlayShop` gerçek kitaplıkla daha derlenmedi: `dl.google.com` bu ortama kapalı.
- **Kalan:** o adrese açık bir makinede `./gradlew bundleRelease -Pmagaza`; Google hizmet hesabının anahtarını sunucuya koymak (`yolla.mjs --satis`); yeni sunucuyu yüklemek; lisans sınayıcısıyla ilk deneme satın alması; iPhone'da StoreKit.
- **Mağaza hesapları oyuncuda hazır** (Google Play ve App Store). Sözleşme, banka ve yayınla düğmesi oyuncunun işi; paket, metin, resim, form cevapları bizim. Önce Google Play.
