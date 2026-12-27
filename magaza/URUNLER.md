# Coin paketleri

Play Console'da **tek seferlik ürün** olarak açılır. Ürün kimliği sonradan değişmez, harfi harfine yaz (`s m l xl`: küçükten büyüğe; miktarı söylemez). Fiyatlar `src/data/market.js` ile aynıdır. Oyunda görünen fiyatı Google verir: burada değiştirirsen oyunda da değişir.

| Ürün kimliği | Ad (İngilizce) | Açıklama (İngilizce) | Ad (Türkçe) | Açıklama (Türkçe) | ABD | Türkiye |
|---|---|---|---|---|---|---|
| `starter` | Starter pack | A full suspension trick bike, a full face helmet and 400 Coins. Once per account | Başlangıç paketi | Tam süspansiyonlu numara bisikleti, tam yüz kask ve 400 Coin. Hesap başına bir kez | 0,99 $ | 19,99 TL |
| `coins_s` | 400 Coins | 400 Coins for bikes, parts and gear | 400 Coin | Bisiklet, parça ve giysi için 400 Coin | 0,99 $ | 29,99 TL |
| `coins_m` | 1,000 Coins | 1,000 Coins for bikes, parts and gear | 1.000 Coin | Bisiklet, parça ve giysi için 1.000 Coin | 1,99 $ | 59,99 TL |
| `coins_l` | 3,000 Coins | 3,000 Coins for bikes, parts and gear | 3.000 Coin | Bisiklet, parça ve giysi için 3.000 Coin | 4,99 $ | 129,99 TL |
| `coins_xl` | 7,500 Coins | 7,500 Coins for bikes, parts and gear | 7.500 Coin | Bisiklet, parça ve giysi için 7.500 Coin | 9,99 $ | 249,99 TL |

- **Çoklu adet kapalı kalsın.** Açılırsa iki paket ödeyen tek paket alır.
- Türkiye dışındaki ülkelerin fiyatını Google dolardan çevirir, Türkiye'ninkini elle yaz.
- Her ürünü **Etkinleştir**.
- İlk satın alınan Coin paketi oyunda iki kat gelir. Bunu oyun verir, Play Console'a yazılmaz.
- Google satıştan pay ve vergi keser, kalan sana gelir. Oranı ödeme profilinde yazar.

# Oda geçişleri

Bunlar da **tek seferlik ürün**dür (App Store'da "Consumable"), **abonelik değildir**: 30 gün sürer, kendiliğinden yenilenmez, yeniden alınınca 30 gün eklenir. Yalnız odayı açan alır, arkadaşları ödemez.

| Ürün kimliği | Ad (İngilizce) | Açıklama (İngilizce) | Ad (Türkçe) | Açıklama (Türkçe) | ABD | Türkiye |
|---|---|---|---|---|---|---|
| `room_m` | Room for 12, 30 days | Your friend rooms hold 12 riders for 30 days. Does not renew | 12 kişilik oda, 30 gün | Açtığın arkadaş odaları 30 gün 12 kişilik. Yenilenmez | 0,99 $ | 29,99 TL |
| `room_l` | Room for 30, 30 days | Your friend rooms hold 30 riders for 30 days. Does not renew | 30 kişilik oda, 30 gün | Açtığın arkadaş odaları 30 gün 30 kişilik. Yenilenmez | 1,99 $ | 59,99 TL |
| `room_xl` | Room for 100, 30 days | Your friend rooms hold 100 riders for 30 days. Does not renew | 100 kişilik oda, 30 gün | Açtığın arkadaş odaları 30 gün 100 kişilik. Yenilenmez | 4,99 $ | 129,99 TL |

- Çoklu adet bunlarda da kapalı kalsın.
- **App Store'da açıklama kısa ister** (45 harfi geçme). Adlar aynı, açıklamalar şöyle:
  - `room_m`: "Friend rooms for 12 riders. Does not renew" · "12 kişilik arkadaş odası. Yenilenmez"
  - `room_l`: "Friend rooms for 30 riders. Does not renew" · "30 kişilik arkadaş odası. Yenilenmez"
  - `room_xl`: "Friend rooms for 100 riders. Does not renew" · "100 kişilik arkadaş odası. Yenilenmez"
- App Store'un inceleme notu (İngilizce, üçüne de): "Online > New room for friends. The player who opens the room buys it, friends join for free. The pass works for 30 days and never renews by itself. Rooms for 5 riders are free."
- Satış **kiralık sunucuda** açılır: bedava bulut sunucusu geçiş satmaz, oyun orada "Not on sale yet" yazar (`docs/ONLINE.md` "Oda geçişi"). İlk gerçek deneme alışverişi de oraya karşı yapılır.
- App Store inceleme için bir ekran resmi ister: oyunda Online > "Arkadaşlara yeni oda" sayfası.
- Sunucuda o mağazanın anahtarı yokken oyun bunları satmaz (docs/ONLINE.md "Satış").
