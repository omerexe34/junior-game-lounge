# bis-en takımı: poyraz, sonra sahin ile kackar

- **poyraz (DR Ibex):** bitti, sanat yönetmeninden geçti. Gövde tek `Relief` (`side()` siluet, `W` yarı en, `flank` alt borunun sırttan iki yana kırılan yanağı, `valley` pencereden kafaya açılan vadi, `FLUTE` dipteki oluk). Alt boru dipte 66, kafada 78 mm: daha derini, büyük siyah diple birlikte elektrikli bisiklet gibi duruyordu. Zincir kolu `paintB` (siyah), salıncak `edged()` ile titan grisi (`steel`), çatal (`yoke`) amortisörün mil kemiğine bağlıdır ve sele borusunu iki yandan geçer.
- Yazı eksenleri (`bike-art.js` AX) `at_dt`, `top` ve P3 ile dingil arasından okunur: siluet değişirse yenilenir. Siyah dip, üst boruya koşut inen kesim çizgisi ve alt borunun sırt altındaki bir ton koyu yanağı (`'#005'`: B kanalı ikinci renge üçte bir karışır) `bike-art.js` `poyraz` içindedir.
- Tam sıkışmada arka lastik çatalın kuyruğuna 2.7 mm yaklaşır: `yoke` içindeki P5 yarıçapı (12.6 mm) büyütülmez, sele kelepçesinin cıvatası önde kalır.
- **sahin (Trax Recess):** baştan kuruldu, eski `jf/eski.py` silindi. 29/27.5, 180/180 mm, tek taç, DH aktarma (157 göbek, 7 vites, 34 aynakol). Ana mil P1 orta göbeğin 103 mm üstünde ve avara dişli (16 diş) onun ekseninde; dingil yolu düz yukarı (−.440'tan −.440'a, ortada 10 mm geri). `P2d: [0, 0]`: üst kol dingille aynı eksende döner, dingili alt kol taşır (`axleOn: 'arm'`), kaliper üst koldadır.
- Gövde üç düz borunun kabartmasıdır: `tubes()` her boru için sırtlı bir yüzey verir, `Relief.add` en yükseğini alır, gönye çizgisi kendiliğinden çıkar. Pah (`CC`, `CD`) bilerek doğrusal işlevdir: `field` eğrisi düz boruyu yakında kırık kırık gösteriyordu.
- Yay gözü alt borunun sırtındaki yuvada durur; `side()` içindeki `sa(...)` köşeleri yaya 31 mm yer açar, daraltılmaz. Tam sıkışmada P3 sele kelepçesinin yanından geçer: salıncağın arkasına boydan boya mil konmaz, kelepçe 3.2 mm kalır.
- Salıncak dolu levhadır, pencere açma: ince kollar limon borunun önünde çizgi gibi dağılıyordu. Üçgen payı dar: `br_pro` + `ti_dh` ile yüksek ayarda 100 binin 400 altında.
- `taklaci.py` poyraz.py'den araç alır.
- Sırada kackar. Kart, park ve harita resimleri yeni modelle yeniden üretilmelidir.
