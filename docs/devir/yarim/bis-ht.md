# Ekip bis-ht

## kaya, Rockraider Street (bitti)
Oyuncunun siyah hardtail fotoğrafından. Kamera fotoğraftan çözüldü: 26 inç teker, dingil arası 1.09 m, kafa açısı 65 derece.
- `tools/models/bikes/kaya.py` kadronun yanında şunları da kurar: `far`, `sele`, `gidonYazi`, `masa` (35 serisinin bacakları, köşeli kemer), `halka` (iç borudaki kırmızı lastik). `bike-build.js` bunları yalnız fabrika parçası takılıyken koyar, far hep durur.
- `masa`, `parts/forks_rokko.py` içindeki `altin35_lowers` ile kurulur: o işlev değişirse `kaya` yeniden pişirilir.
- Yeni genel alanlar: spec `gap` (kemerin tekerle arası) ve `bare` (vites kolu yok); STYLE `tubeOwn gloss nylon bar stem hub ring`; lastikte `rear` `rearInk` `worn`; diş türü `hawker`.
- Üretilen dosyalar yenilenecek: `node --import ./tools/node-assets.mjs tools/models/kart.mjs`.
- Eksik kalan: disklerin rengi fotoğrafta koyu tunç, fren gövdeleri orada daha uzun, gidon elcikleri orada baklava desenli.

## ari
Bu ekibin öteki işi, burada başlamadı.
