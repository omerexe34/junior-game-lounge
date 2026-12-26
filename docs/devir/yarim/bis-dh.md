# bis-dh takımı: ida, kartal, kackar

- **ida (Kubik 220):** bitti (iki tur). **kartal (Ravine Newton):** bitti; ölçü, süspansiyon, kadro, boya baştan yapıldı.
- kartal `tools/models/bikes/kartal.py`: gövde tek `Relief` (`side()` siluet, `W` yarı en, `carcass()`), dikişler `bead` ile gövdenin yüzünü izleyen alçak sırt, gölge `OCCLUDERS` ile lastik takozlar sayılmadan pişer. Çizgi eksenleri (`bike-art.js` AX) `at_dt`, `top`, `ss` işlevlerinden okunur: siluet değişirse onlar da yenilenir.
- `jf/eski.py`: eski kartal yardımcıları, yalnız `sahin.py` için; `sahin` yenilenince dosya ile kartal.py'deki içe aktarma satırı silinir.
- Kart, park ve harita resimleri (`assets/kart`, `park.bin`) yeni modelle yeniden üretilmelidir.
- **kartal denetimi (bitti):** kule boşluğu üçgen, salıncak iki kabartma (çıplak pahlı `alloy` halka ile siyah gövde), ön pencereden kafaya `valley`, dipte `FLUTE`. Çatal takozu ile kamyonet yastığı bilerek yok: yüzü kirletiyordu. `FAR(P)` uzak düzeyin gölgesini kendi ağından alır (`build.py` okur); `ida` ile `kackar` da kendi `OCCLUDERS`ını kullanır, orta düzeyde kara leke görülürse aynısı eklenir.
- **kackar (Santa Luz Drifter, bitti):** ölçü, alt kollu süspansiyon, kadro, boya baştan yapıldı (`kackar.py`: yan çizim `TT_AX DT_AX MAST_AX`, sırtlar `W`, tünel `TUN` tavanı kemerli, `fade` tünel duvarının kenarında pahı söndürür). Tünel yaylı amortisöre (yarıçap 31 mm) göre açıktır. Zincirlik lastiği uzak düzeyde ayrı ve kalındır (keep 4). Eski tan yanaklı lastik fabrika donanımından çıktı.
