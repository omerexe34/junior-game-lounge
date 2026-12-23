# Model atölyesi

Üç aile vardır: bisiklet ve parçaları, sürücü ve ekipman (ikisi de `assets/models/*.bin`), dünyanın sakinleri ve eşyası (`assets/halk.*`, `arac.bin`, `park.bin`; en sondaki bölüm).

Bisiklet, sürücü ve ekipman modelleri `tools/models/` içindeki Python betikleriyle üretilir, `assets/models/*.bin` olarak pakete girer, `src/models/` içinde birleştirilir. Hedef: gerçek bir DH/FR/enduro/hardtail bisikletin fotoğrafıyla yan yana konunca oranı, kesiti ve ayrıntısı tutan modeller. Oyuncak görünüm (düz borular, dev yazılar, bombe parçalar) istemiyoruz.

## Akış
1. `node tools/models/spec.mjs` eklem noktalarını `.preview/models/spec.json` dosyasına yazar (kaynak: `src/models*/bike-spec.js`).
2. `python3 tools/models/build.py bikes.firtina [parça] --view [--level 2] [--bake] [--jobs 2]`: parçaları kurar (değişmeyen önbellekten gelir), `.preview/models/<ad>.png` çizer, `--bake` ile dört ayrıntı düzeyini, köşe gölgesini (AO) ve ikili paketi yazar.
3. Örnek modül: `tools/models/bikes/firtina.py`. `PARTS` (ad → işlev, işlev `Part` döner), `META` (JS'in okuyacağı noktalar), `VIEWS`, isteğe bağlı `SCENE(P)`, `OCCLUDERS(P)`, `LOOK`, `GROUND`. Modülde `ID` varsa yalnız o bisikletin ölçüleri önbellek anahtarına girer; `SPEC = True` hepsini katar.

## Araçlar (`tools/models/jf`)
- `sdf.py`: `Tube` (kesiti yol boyunca değişen hidroform boru), `cyl box sphere ellipsoid slab tube_ring`, `union(.., k=yumuşak geçiş)`, `cut`, `inter`, `.mirror()`, `.move()`, `.grow()`; `curve`, `spread`. `union(k=0.010)` kaynak/karbon geçişi, `k=0.0006` frezelenmiş kenar pahı verir.
- `mesh.py`: `solid(sdf, h)` (h örnekleme adımı: kadro 1.8 mm, küçük parça 0.6-1.1 mm), `lathe`, `plate` (pahlı levha, shapely çokgeni), `rod`, `ring`, `sweep`, `helix`, `weld` (TIG dikişi), `bolt` (alyan yuvalı), `hexa`, `mirror/move/rot/join`. `Part.add(mesh, malzeme, keep)`: keep 0 her düzeyde, 1 yalnız vitrin+yüksek, 2 yalnız vitrin, 3 telefon ortaya kadar, 4 yalnız telefon düzeyleri (2-3), 5 yalnız düzey 3, 6 yalnız düzey 1, 7 yalnız düzey 2. Sadeleştirme delikleri kapatamaz: delikli parçanın (disk, ruble, dişli) yakın sürümünü keep=1, deliksiz karşılığını keep=4 ile ekle.
- `frame.py`: `head_tube headset bb_cups pivot_cap bearing seat_clamp port strip post_mount warp_x` ve çokgen yardımcıları.
- `view.py`: hızlı ışın izleme önizlemesi. `bake.py`: `simplify`, `Occluder.ao`, `write` (ara biçim). `pak.py`: `write`ın çıktısını düzeyine yetecek duyarlığa indirip sıkıştırır (JFM2, yaklaşık yarı boy); okuyan `src/models/pack.js`, biçim dosyanın başında yazılıdır.
- `fast.py`: numba ile hızlanmış uzaklık alanı ve eğri levha (`sheet`: çokgeni bir yüzeye serer; `rings_in` kenardan içeri ek köşe sıraları koyar, pah düzgün gölgelenir). Değişirse `.preview/models/cache-gear/` altındaki ilgili önbelleği sil.

## Eksenler ve malzeme
Metre. **+x bisikletin solu**, +y yukarı, +z ileri. Aktarma sağda, yani **−x**. Malzeme adları `mesh.py` `MATS` listesindedir; renk JS tarafında seçilir. `paint` ana boya (üstüne yandan izdüşümle yazı/desen gelir), `paintB` ikinci renk, `weld` boyalı dikiş, `link` CNC salıncak, `anoC` vurgu renkli eloksal, `ano` siyah eloksal, `alloy` ham alüminyum, `steel` çelik cıvata/mil, `rubber` lastik koruma.

## Üçgen bütçesi (düzey 0 vitrin / 1 yüksek / 2 telefon orta / 3 telefon düşük)
Kadro takımı (4 parça) ≤ 50 / 17 / 6 / 2.8 bin. Çatal ≤ 20 / 7 / 2.4 / 1 bin. Amortisör ≤ 12 / 4 / 1.4 / .6 bin. Gidon takımı (gidon boğazı + iki kol + kumandalar + elcikler) ≤ 26 / 9 / 3 / 1.1 bin. Aktarma (krank, dişli, kılavuz, rublesi, aktarıcı, pedallar) ≤ 40 / 13 / 4.5 / 1.6 bin. İki kaliper + iki disk + iki göbek ≤ 24 / 8 / 2.8 / 1 bin. Sele + boru ≤ 6 / 2.4 / 1 / .5 bin. Aşan parçada ayrıntıyı `keep` ile üst düzeylere ayır; `BAKE = {'scale': 0.7}` küçük parçada hatayı daraltır. Paketlerin toplamı 7 MB'ı geçmemeli (kadro başına ≤ 420 KB).

## Parça sözleşmesi
**Kadrolar** `bikes/<id>.py`: `frame arm stay rock` (hardtail'de yalnız `frame`), araç çerçevesinde, süspansiyon boşta. Kemik adı parça adıdır; eklem noktaları `o.P1..P6` (P1 kadro-alt kol, P2 alt kol-üst parça, P3 üst parça-salıncak, P4 salıncak-kadro, P5 amortisörün hareketli ucu, P6 kadro ucu), `o.axR` arka dingil, `o.hub` göbek yarı genişliği. `axleOn` dingili hangi parçanın taşıdığını, `shockOn` amortisörü hangi parçanın ittiğini söyler (`rock` ya da `arm`). META: `ports` (hortum giriş noktası+yönü: `rear`, `gear`, varsa `drop`), `exit` (`rear`, `gear`: kemik, nokta, yön), `caliper` (arka kaliper açısı, dingilden, +z'den +y'ye rad), `caliperBone`, `post` (`r`, `top`, `dir`), `shock` (`body`: gövdenin bağlı olduğu uç 'P5'|'P6', `pig`: piggyback haznesinin amortisör ekseninin hangi yanında durduğu; +1 eksenden +z'ye dönük yan, −1 öteki yan, 0 yok).
  - Boşluklar: lastik yarı genişliği 32 mm, yarıçap `o.Rr` + 6 mm pay (dingil çevresinde; arka parça için dingille birlikte hareket eder). Zincir dişlisi x = −chainX, yarıçap `toothR(ring)`; sağ maşa dişli ile lastik arasından geçer (|x| 36-50 mm). Ruble x −0.048…−hub, yarıçap `toothR(cogs[0])`: kollar onun dışından. Disk düzlemi `F.rotor_x(o.hub)` (sol), kaliper ±17 mm. Amortisör gözü yarı genişliği 14 mm, yarıçapı 11.5 mm; yay yarıçapı 31 mm, hava haznesi 27 mm: kadro, sele borusu ve salıncak bunlara bütün hareket boyunca değmemeli (`spec.json` içindeki `sweep` konumlarıyla denetle).
**Çatallar** `parts/forks.py` → `<id>.lowers`, `<id>.crown`, çift taçta `<id>.top` (id'ler: `FORKS`, `bike-spec.js`). Çatal çerçevesi: x sol, y direksiyon ekseni boyunca yukarı, z ileri. `lowers`: y=0 dingil hizası, dingil z=rake, ayaklar (±legX, legZ). `crown`: y=0 kafa borusunun alt ucu (yatak kapağı −7.5 mm'ye iner, tacın üst yüzü y=−7.8 mm). `top`: y=0 kafa borusunun üst ucu (yatak kapağı +7.8 mm, tacın alt yüzü y=+9 mm). İç borular ve gidon borusu JS'te silindirdir; taçta delikleri vardır. META: `sealTop` (alt bacak ağzının y'si), `caliper` açısı (fren sol bacağın arkasında: 2.39), kulaklar `post` yarıçapında.
**Amortisörler** `parts/shocks.py` → `coil.body coil.shaft coil.spring air.body air.shaft airs.body airs.shaft`. Eksen +y, her parçanın kendi gözü (0,0,0)'da ve öbür göze doğru uzanır; hazne +z yanında. META: `coil: {seat0, seat1, len}` (yayın gövde gözünden ve mil gözünden başlama uzaklığı, modellenen boyu).
**Kokpit** `parts/cockpit.py`: `stem_dm` (çift taç: y=0 üst tacın üst yüzü, gidon merkezi (0, 0.022, 0.050)), `stem_trail`, `stem_dj`, `stem_basic` (y=0 yatak kapağının üstü, gidon merkezi (0, 0.022, stem)); `grip_lock grip_dj grip_basic` (eksen +x, iç uç x=0, boy 0.130); `lever_mech lever_h2 lever_h4` `.body/.blade` (sol taraf; kelepçe merkezi gidon ekseninde (0,0,0), +x dışarı, +z ileri; META'da `pivot`, `axis`, `hose` noktası+yönü); `shifter` (sağ), `dropper` (sol): aynı çerçeve; `saddle_dh saddle_trail saddle_dj saddle_basic` (üst yüzü (0,0,0)'dan geçer; altında ray ve kelepçe, sele borusu ekseni (0,−0.045,0)'dan), `collar` (dropper boğazı, y=0'da).
**Aktarma** `parts/drive.py`: orta göbek merkezli: `crank_dh`(165 mm) `crank_trail crank_dj crank_basic`(170 mm) iki kol + mil (sıfır açıda sol kol +z, sağ kol −z); `ring_25 ring_28 ring_30 ring_32 ring_34` (düzlem x=0); `guide_dh guide_trail` (zincir düzlemi x=0). Arka: `cass_dh7 cass_12 cass_9 cog_11 cog_13 cog_14` (eksen x, seçili dişli x=0 düzleminde, dişliler `cogX` diziliminde); `mech_dh mech_12 mech_basic` `.body/.cage` (orijin dingil, x=0 zincir düzlemi, eksenler araç eksenleri; makaralar spec'teki `jock0`,`jock1` noktalarında). `pedal_alloy pedal_comp pedal_basic` (mil +x, x=0 krankın dış yüzü, platform merkezi x=0.055, üst yüz y=0.0125). META: krank dış yüzü `face`.
**Fren ve göbek** `parts/brakes.py`: `cal_h4 cal_h2 cal_mech` (orijin disk düzleminde balata merkezi; +x sol, +y dingilden dışarı, z teğet; ayaklar z=±0.037, oturma yüzü y=−0.0125, cıvata eksenleri disk düzleminden 10.5 mm dışarıda: x=+0.0105, çatal ve kadro kulakları da aynı x'te (`F.POST_X`); META `hose`), `rotor_160 rotor_180 rotor_203 rotor_220` (eksen x, düzlem x=0, 1.9 mm; kulaklar 203 mm diske göre sabit olduğundan JS 160 ve 180 desenlerini 203'e büyüterek kullanır, 220'de kulakla kaliper arasına ara parça girer), `hubF_110 hubF_100 hubR_157 hubR_148 hubR_135` (eksen x, göbek merkezi 0; META: flanş x'leri ve yarıçapları).

## Kalite denetimi
Her parçayı en az dört yakın bakıştan, ayrıca `--level 2` ile çizip gözle eleştir: oran gerçek parçayla tutuyor mu, kenarlarda pah var mı, cıvata/yatak/kablo gibi inandırıcı ayrıntı yeterli mi, parçalar birbirine geçiyor ya da havada duruyor mu, arka yüzler kapalı mı. Marka adı ve logo kopyalama; biçim özgün, mühendislik gerçek olsun.

# Sürücü ve ekipman

Gövde, giysi ve korumalar derili parçadır: `tools/models/gear/<modül>.py` üretir, `assets/models/<modül>.bin` + `<parça>_n.webp` olarak pakete girer, `src/models/rider.js` kuşanıma göre iki ağda birleştirir (**kumaş**: forma + pantolon; **takım**: geri kalan her şey). Örnek modüller: `gear/forma.py` (kumaş), `gear/govde.py` (ten).

## Akış
1. `node tools/models/rig.mjs` iskeleti ve örnek duruşları `.preview/models/rig.json` dosyasına yazar (yalnız iskelet değişirse).
2. `python3 tools/models/gear.py gear.kask [parça] [--view] [--level L] [--pose atak|bind|dur|otur|...] [--views a,b] [--size 760x720] [--out ad] [--bake] [--jobs 2]`. Modül: `PARTS {ad: işlev(H) -> SPart}`, isteğe bağlı `META(P)` (JSON olur, JS'te `pack(modül).meta`), `VIEWS {ad: (göz payı, bakılan nokta | None = göğüs, görüş açısı[, kemik])}`, `WITH` (yanında çizilecek parçalar), `HIDE`, `SKIN`, `LOOK`, `MAPS(P)` (doku yazar).
3. `node tools/models/packs.mjs` içe aktarma listelerini yeniler (yeni .bin/.webp eklenince). Ten pişirmek için `TEN=<ara3d-data>/assets` gerekir (aşağıda, Kasabalılar).
4. **Asıl denetim oyunun kendi çizim hattında:** `node tools/models/look.mjs .preview/x.png '{"wear":{"helmet":"he_dh","goggles":"go_mavi"},"cams":["on","bas","basYan","basArka"]}' --cell 520x520` (yaklaşık 20 s). Alanlar dosyanın başında yazılı; `"lv":"mid","game":true` telefondaki düzeyi, `sets` yan yana birden çok kuşanımı gösterir.

## Bağlama uzayı
Metre, +x sürücünün **solu**, +y yukarı, +z ön. Ayakta, kollar yatayın 40° altında. Eklemler: pelvis (0,.95,0), chest (0,1.2,−.018), neck (0,1.478,−.026), head (0,1.55,−.008), arm.L (.187,1.418,−.02), fore.L (.405,1.235,−.011), hand.L (.596,1.072,.032), thigh.L (.092,.925,0), shin.L (.141,.503,.004), foot.L (.17,.089,−.014). Yer y=0; pedala basan taban düzlemi **y=−.012**. Göz (±.030,1.641,.121). `H = B.Human()`: `V N F FT UV W region rig` (region: 250 ve üstü göz/ağız içi; 6 el). `H.rig.pos('arm', 0)` eklem, `H.rig('arm', 1)` sağ kemik numarası, `H.rig.poses['atak']` sürüş duruşu.

## Araçlar
- `jf/soft.py`: `SPart(ad, H.rig).add((v, n, tri), 'malzeme', keep, w=..., uv=..., flex=..., alt={...})`. `w`: kemik adı (`'head'`), `(kemik, yan)` ya da (nv, kemik) ağırlık dizisi. `.both(...)` sol parçayı sağa aynalar; `uvr` sağ yanın kendi uv'si (yoksa yazı ters okunur), `alt` da aynalanır. `keep` bisiklettekiyle aynı. `p.opt = {'scale': sadeleştirme payı (büyük = az üçgen), 'floor': en koyu gölge, 'calm': gölge yumuşatma turu, 'alone': gövdeden gölge almasın, 'own': her düzey yalnız kendi ağından gölge alsın (yakın ve uzak ağ ayrı kurulduysa), 'morph': oyunda duruşa göre karışan biçimler}`. `scale` tek sayı, düzey başına dört sayı ya da `(konum payı, normal payı)` çiftleri olabilir. `write` içindeki `agree`, sadeleşince yönü yüzeyinden kopan köşeyi düzeltir (kara leke bundan çıkar). Malzeme adları `MATS` listesindedir.
- `jf/sdf.py`, `jf/mesh.py`: sert parçalar (kask kabuğu, plaka, taban, toka) bisikletteki gibi SDF + `mesh.solid` ile kurulur; kemiğe `w='head'` gibi tek ağırlıkla bağlanır.
- `jf/cloth.py`: `base(H)` sadeleşmiş gövde, `shell` (gövdeden kumaş kalıbı), `boxy` (kutu kesim), `hemline curve_smooth spread snap`, `weights(H, X, it, F)` (kumaş ağırlıkları gövdeden), `split` + `unwrap` (panolar ve uv), `lip` (kıvrılmış kenar), `band` (fitilli yaka/manşet), `unfold` (keskin plileri açar), `clampd(H, v, lo, hi, F)` (gövdeye uzaklığı sınırlar), `normal_map(V, T, uv, Nhi, Nlo, (g, y), yol, ...)`.
- `jf/pbd.py`: `drape(kalıp, başlangıç, F, (gövde v, tri), frames, sub, gap, scale, goal, goal_k, ...)` kumaş çözücü. Kumaş **sürüş duruşunda** (`atak`) serilir, `B.unskin` ile bağlama uzayına geri alınır: böylece sürüşte kusursuz durur.
- numpy 2.5'te iki boyutlu `np.cross` yoktur; derin ağlarda döngü yerine numba kullan.

## Malzeme ve boya (`src/models/gear/<yuva>.js`, sözleşme `gear/index.js`)
`mats(item, g)` her malzeme adına bir kayıt verir: `{ color, rough, metal, coat (cila 0..1), kind, freq, second }`. `kind`: 0 düz renk · 1 takım atlasındaki resim, alfası taban rengi üstüne kaplama · 2 karbon örgü + resim · 3 ten dokusu × renk · 4 fitilli örgü · 5 delikli kumaş · 6 ten dokusu olduğu gibi. 1 ve 2'de uv yuvanın kendi karesidir (0..1; `box` atlastaki yerine taşır), 2'de `freq` atlas genişliğindeki iplik sayısıdır (≈ 300). 4 ve 5'te **uv metredir**, `freq` 1/metre (≈ 250-500).
Resim gereken yüzeyler (kabuk, plaka, bilek kapağı, ayakkabı yanı, kayış) `paint(c, item, W, H, meta, g)` ile 2B tuvalde çizilir; yer bulmak için Python tarafı `META` ile atlas noktalarını yazar. Karelerin yeri (x, y, g, y; sol alt köşeden): kask ve kaskyarim [0,.5,.5,.5] (yarım kaskta kabuğun solu ve sağı karenin iki yarısıdır), koruma [.5,.5,.5,.25], gozluk [.5,.75,.5,.25], ayak [0,.25,.5,.25], eldiven [.5,.25,.5,.25], diz [0,0,.5,.25]. Atlas 1024² (telefonda 512²): ince yazı ve çizgi 512'de de okunmalı.

## Parça sözleşmesi (yuva → paket, parçalar)
- **forma** `uzun kisa`: ayakta duruş `dur` biçimidir (sürüşten duruşa karışır), başka biçimleri (alt) `yelek` (altındaki yelek kabartır), `gogus`, `zirh` (plakanın altında ezilir). Boya kılavuz çizgilerle çizilir: `META` her panonun iki kenarını ve orta çizgisini `[ölçü, u, v]` dizisi olarak verir (ölçü gövdede yükseklik, kolda omuzdan uzaklık); desen her panoda aynı ölçüden geçtiği için dikişte buluşur. Kısa kolun içi astarlıdır.
- **ten** (`gear/govde.py`) `bas boyun el kol bacak`: yalnız kuşanımda görünen parçalar çizilir. `icte` giysinin örttüğü teni içeri çeker, sadeleşen ağda kumaştan ten çıkmaz. Saç çizgisi `SAC` tablosudur. Tam kaskta başın yalnız açıklıktan görünen yüzü alınır (`ten.js`: `face`, aynalı camda `blind`).
- **pantolon** `jean sort dh`, alt `diz` (sert) ve `dizy` (yumuşak dizlik; dizliğin altında bacağa ≤ 4 mm yaklaşır: dizden 15 cm yukarısı ile bilekten 10 cm yukarısı arası). Bel formanın altında kalır (y ≈ .97), paça: kot y≈.085, dh bilekte lastikli y≈.115, şort diz altı y≈.47.
- **ayak** `spor bez flat dh` (çift; bağcık ayrı parçadır: `<ad>.bag`; taban altı y=−.012, bükülme `toe` kemiğiyle), `corap` (bilekten y≈.24'e; şortta ve kotun altında görünür).
- **eldiven** `eldiven`: çıplak elin (`region 6`) yerine geçer; bilek ucu formanın manşetinin altında, tenden ≤ 4 mm. Parmaklar gidonu tutarken de ayrı ayrı bükülür (gövdenin el ağırlıkları).
- **kask** `siper zirve karbon` (tam kask) ve `<ad>.kayis` (kaskın üstünden geçen gözlük kayışı); **kaskyarim** `yarim bere kep` ve `yarim.kayis bere.kayis kep.kayis`. Baş ağına değmez (saçlı deri dahil ≥ 2 mm), içi astar, yanak ve boyun yastığıyla kapalıdır; açıklıktan yüz ve yanak yastıkları görünür. Tam kaskın kabuğu sadeleştiriciden değil yan resim düzlemindeki üçgenlemeden gelir (basamaklar ve delik ağızları üçgen kenarına oturur); boyanın çizgileri ve yazıları deliklere denk gelmez. Gözlükle kep ters giyilir (alt `ters`). Çene koruması göğüs plakasına ve formaya değmemeli (baş 35° öne eğikken de).
- **gozluk** `cerceve` (çerçeve + köpük; yüze oturur) ve `cam` (tek katlı bombeli cam, malzeme `lens`; `go_seffaf`'ta gerçekten saydam: paletteki parıltı saydamlık sayılır, takım ağı aynı çizimde karışır). Bütün kasklarla aynı yerdedir: cam yüzeyi z ≈ .165, genişlik ≈ 178 mm, yükseklik ≈ 86 mm, merkez y ≈ 1.632.
- **koruma** `gogus` (ön ve arka sert plaka, omuz askıları, yan tokalar), `kol` (zırhta gogus'a eklenen omuz, üst kol, dirsek ve önkol plakaları), `yelek` (formanın altından görünen yaka ve kenar). Plakalar `levha(...)` ile kurulur: yakında pahlı ve kalın, uzakta aynı çizgiden seyrek levha. Formanın **üstüne** giyilir: iç yüzü gövdeden ≥ 16 mm (forma payı).
- **diz** `yumusak` (örgü kılıf + köpük diz) ve `sert` (diz kapağı + kaval plakası, kayışlar): pantolonun ya da çıplak bacağın üstüne; kenarda iç yüz tenden 5 mm, plaka altında ≥ 8 mm.

## Üçgen bütçesi (düzey 0 / 1 / 2 / 3, çiftler birlikte)
baş 5.5 / 3.4 / 1.4 / .5 bin · forma 16 / 10 / 4 / 1.4 · pantolon 12 / 7 / 3 / 1 · ayakkabı 7 / 4 / 1.5 / .45 · eldiven 6 / 3.6 / 1.5 / .5 · tam kask 11 / 6 / 2.2 / .6 · yarım kask 7 / 4 / 1.5 / .45 · gözlük 3 / 1.6 / .7 / .2 · göğüslük 8 / 4.5 / 1.8 / .5 (zırh 16 / 9 / 3.5 / 1) · dizlik 6 / 3.4 / 1.3 / .4. Paket başına ≤ 350 KB. Düzey 1 oyun kamerasında (4-6 m) ve düzey 2-3 telefonda görünür: siluet ve ana ayrım (vizör açıklığı, plaka kenarı, taban çizgisi) her düzeyde kalmalı.

## Dükkân kartları
`node tools/models/kart.mjs` katalogdaki her ürünü gerçek modelinden çeker (`assets/kart/<bölüm>.webp`, `src/ui/kartlar.js`). Model, boya ya da katalog değişince yeniden çalıştır.

# Dünyanın sakinleri ve eşyası

Hepsinde aynı kural: üç kademe (yakın, orta, uzak), silueti kademeler arasında tutan sadeleştirme, gölgesi köşede ya da dokuda pişmiş. Marka, logo ve gerçek kişi yoktur.

## Kasabalılar ve hayvanlar (`assets/halk.bin`, `assets/halk.webp`)
`TEN=<paket>/assets python3 -W ignore tools/models/halk.py --bake --isin 40 --jobs 4` (iki dakikayı aşar: arka planda, günlükle çalıştır). `--yalniz amca,teyze` yalnız o kişileri kurar, önizleme `.preview/halk/<ad>.glb`.
- **Kaynak:** `TEN`, npm'deki `ara3d-data@1.4.0` paketinin `assets` klasörüdür (CC0 MakeHuman gövdesi, giysi ve saç ağları). Depoda durmaz; indirilen paket ayrı bir klasöre açılır, oradan yalnız okunur.
- `jf/insan.py`: `Beden(sürgüler)` gövdeyi kurar (yaş, kilo, kas, boy), `giy` hazır giysiyi oturtur, doğal duruş verir, metreye çevirir. Beden yalnız giysili çizilir ve pişirilir.
- `halk_esya.py`: kaynakta olmayan giysi ve eşya (yemeni, şalvar, yelek, takke, sakal, simit tablası, çanta, top). `halk_kisi.py`: on altı kişinin tanımı. `hayvan.py`: kediler (`TUY` tüy desenleri) ve martı.
- `jf/pisir.py`: `Yuksek` ayrıntılı parça → `gorunur` (hiç görünmeyen yüzü atar) → `azalt` (üçgen hedefi) → `ac` (xatlas, herkes tek atlas) → `pisir` (renk, AO, kıvrım gölgesi). `yalniz='ust'` olan parça gölge düşürmez. Uzak kademe `kabuk` ile kapalı tek kabuktur, ince uzuvlar kaybolmaz.
- İskelet 13 kemiktir ve `src/world/life-people.js` / `life-animals.js` ile aynı sırada olmalıdır.

## Taşıtlar (`assets/arac.bin`)
`python3 -W ignore tools/models/arac.py [--yalniz sahin,hatch] [--jobs 4] [--dok]`. `--dok` üçgen dökümünü yazar.
- Gövde yan, üst ve ön görünüşün yumuşak kesişimi olan bir uzaklık alanıdır; soldaki yarısı ağa çevrilir, aynası oyunda kurulur.
- **Bölgeler** (cam, far, ızgara, karakter çizgisi) eğri boyunca ağdan kesilir: `(malzeme, g, seçim[, son kademe])`. `kilit` bölge köşelerini sadeleşmeden korur: cam çerçevesine her kademede oturur.
- `ger`: gerçek yüzey normalinin payı. 0 olunca düz saclar keskin, 1 olunca yuvarlak gövde pürüzsüz görünür.
- Tekerlek bir kez yazılır, dingillere kopyalanır; böylece trafikte döner ve direksiyonla kırılır.
- Ölçüyü değiştirirsen `src/world/kit-vehicles.js` `CARS` (çarpışma ve plaka yeri) ile birlikte değiştir; `tests/tasit.test.mjs` ikisini karşılaştırır.

## Duran bisikletler (`assets/park.bin`)
`node --import ./tools/node-assets.mjs tools/models/park.mjs`: oyunun kendi bisikletlerinden türetilir. Bisiklet modelleri değişince yeniden çalıştır.
