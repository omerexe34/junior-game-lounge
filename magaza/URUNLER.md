# Coin paketleri

Play Console'da **tek seferlik ürün** olarak açılır. Ürün kimliği sonradan değişmez, harfi harfine yaz. Fiyatlar `src/data/market.js` ile aynıdır. Oyunda görünen fiyatı Google verir: burada değiştirirsen oyunda da değişir.

| Ürün kimliği | Ad (İngilizce) | Açıklama (İngilizce) | Ad (Türkçe) | Açıklama (Türkçe) | ABD | Türkiye |
|---|---|---|---|---|---|---|
| `starter` | Starter pack | An enduro bike, a full face helmet and 40,000 Coins. Once per account | Başlangıç paketi | Enduro bisiklet, full face kask ve 40.000 Coin. Hesap başına bir kez | 0,99 $ | 19,99 TL |
| `coins_60k` | 60,000 Coins | 60,000 Coins for bikes, parts and gear | 60.000 Coin | Bisiklet, parça ve giysi için 60.000 Coin | 0,99 $ | 29,99 TL |
| `coins_150k` | 150,000 Coins | 150,000 Coins for bikes, parts and gear | 150.000 Coin | Bisiklet, parça ve giysi için 150.000 Coin | 1,99 $ | 59,99 TL |
| `coins_400k` | 400,000 Coins | 400,000 Coins for bikes, parts and gear | 400.000 Coin | Bisiklet, parça ve giysi için 400.000 Coin | 4,99 $ | 129,99 TL |
| `coins_1m` | 1,000,000 Coins | 1,000,000 Coins for bikes, parts and gear | 1.000.000 Coin | Bisiklet, parça ve giysi için 1.000.000 Coin | 9,99 $ | 249,99 TL |

- **Çoklu adet kapalı kalsın.** Açılırsa iki paket ödeyen tek paket alır.
- Türkiye dışındaki ülkelerin fiyatını Google dolardan çevirir, Türkiye'ninkini elle yaz.
- Her ürünü **Etkinleştir**.
- İlk satın alınan Coin paketi oyunda iki kat gelir. Bunu oyun verir, Play Console'a yazılmaz.
- Google satıştan pay ve vergi keser, kalan sana gelir. Oranı ödeme profilinde yazar.
