# Mağaza klasörü

| Dosya | Ne |
|---|---|
| `OYUNCU-NE-YAPACAK.md` | Oyuncunun Play Console'da basacağı yerler, sırayla |
| `en-US.txt`, `tr-TR.txt` | Ad, kısa ve tam açıklama, yenilikler. Uzunluklarını `tests/dil.test.mjs` denetler |
| `FORMLAR.md` | Veri güvenliği, içerik derecelendirmesi, hedef yaş |
| `URUNLER.md` | Coin paketleri ve fiyatları |
| `gizlilik.html`, `hesap-silme.html` | Sunucunun `/privacy` ve `/delete` sayfalarının kopyası. `node tools/android/gizlilik.mjs` yeniden yazar |
| `icon-512.png` | Simge, 512x512. `node tools/android/icons.mjs` |
| `kapak.jpg` | Öne çıkan görsel, 1024x500 |
| `ekran-1.jpg` ... `ekran-8.jpg` | Telefon ekranları, 1920x1080 |

Son ikisini `tools/android/store-shots.mjs` oyunun kendisinden çeker, komutlar dosyanın başındadır. Modeller ya da ekranlar değişince yeniden çekilir.

Paketin kendisi buraya konmaz: `docs/ANDROID.md` "Mağaza paketi".
