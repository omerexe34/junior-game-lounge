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

## ari, Dartmoon Wasp (bitti)
Oyuncunun gri hardtail fotoğrafından. Yandan fotoğrafın kamerası tekerlerden çözüldü: 27.5 inç (0.358 m), dingil arası 1.203 m, kafa açısı 63 derece, arka maşa 0.423 m, 180 mm çatal.
- `tools/models/bikes/ari.py`: kadro, alt borunun karnındaki dev ad (`karin_yazi`), kafadaki iki satır (`kafa_yazi`), sağ maşanın sargısı (`sargi`), dışarıdan giden iki hat, aynakol siperi (`TACO`). Yandan bakınca kadroda yazı yoktur, fotoğrafta da öyledir. Selesi `kaya.py` içindeki `sele(sade=True)`.
- Çatalı ortak `zek` gövdesidir: `WEARS` serisi `plus`, baskısı `fork-art.js` rokko içinde (gri bacakta siyah ZEK). Gövde değişirse yalnız resme bakılır.
- Yeni parçalar: `br_pro_gumus`, `ti_kendo` (yanakta yalnız marka: `whole: 'marka'`). Fabrika takımında disk de var (`KIT` üçüncü sıra: `di_faith_gumus`).
- Yeni genel alanlar: STYLE `hose` (fren hortumunun rengi, vites kablosu siyah kalır) ve `hubs` (fabrika göbeğinin rengi); spec `loop` sayı olabilir (ön hortumun öne açılması).
- Denetimde yenilenenler: lastik dişi `hellcat` (çok seyrek, 10 mm yüksek), aynası `ring_ari` ve aktarıcısı `mech_ari` kendi paketinde (`parts/drive.py` kalıbıyla; `MECH`te isteğe bağlı `bakla`, `kol`, `kafes`), küt burunlu sele, düz kama kulak. Kadro paketinde `kit.ring` ya da `kit.mech + '.body'` adlı parça varsa `bike-build.js` ortak paketinki yerine onu koyar.
- Alanlar: spec `low` (çatalın kemeri ortak kalıptan ne kadar aşağıda; 29'luk kalıp 27.5 tekere iner), KIT `eye` (krankın renk değişimi) ve `roll` (tekerin duruşu, 45 derecelik adım: yanak yazısı fotoğraftaki yerinde), STYLE `spokeR` (arka tel) ve `hide` (sele derisinin pürüzü).
- Eksik kalan: ses satırı yok, dükkân ve park resimleri üretilecek; kaliperin mor kapakları iç yüzde de görünür (ortak kalıp bakışımlıdır); ön hortum fotoğrafta daha geniş kavis yapar.
