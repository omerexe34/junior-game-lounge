# Ekip bis-ht

## kaya, Rockraider Street (bitti)
Oyuncunun siyah hardtail fotoğrafından. Kamera fotoğraftan çözüldü: 26 inç teker, dingil arası 1.09 m, kafa açısı 65 derece.
- `tools/models/bikes/kaya.py` kadronun yanında şunları da kurar: `far`, `sele`, `gidonYazi`, `masa` (35 serisinin bacakları, köşeli kemer), `halka` (iç borudaki kırmızı lastik). `bike-build.js` bunları yalnız fabrika parçası takılıyken koyar, far hep durur.
- `masa` ve `tac`, `parts/forks_rokko.py` kalıbıyla kurulur, kemer (`KEMER`) ve taç kolu (`KOL`) bu bisikletindir: o kalıp değişirse pişmiş paket aynen çalışır, yalnız yeniden pişirince resme bakılır. `elcik`: blok desenli elcik.
- Fren `br_guild`: kolu `parts/fren_stram.py` (`fren_stram.bin`), kaliperi ortak pakettendir (`brake-kit.js` `kal`). 180 mm disk 189 mm çizilir (`bike-build.js` `thin`). `rotor`: STYLE'da diskin rengi.
- `hawker` dişinin yalnız tepesi aşınık renktedir, yanları lastiktir.
- Fotoğrafla yan yana resim `"room":true` ile çekilir: düz beyaz stüdyo siyah boyayı gri gösterir.
- Yeni genel alanlar: spec `gap` (kemerin tekerle arası) ve `bare` (vites kolu yok); STYLE `tubeOwn gloss nylon bar stem hub ring`; lastikte `rear` `rearInk` `worn`; diş türü `hawker`.
- Üretilen dosyalar yenilenecek: `node --import ./tools/node-assets.mjs tools/models/kart.mjs`.
- Eksik kalan: ses satırı yok; bant fotoğrafta daha buruşuk; aktarıcı orada kısmen gümüş.

## ari
Bu ekibin öteki işi, burada başlamadı.
