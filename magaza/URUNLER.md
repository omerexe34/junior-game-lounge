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
