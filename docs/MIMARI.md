# Stepdown: mimari ve modül sözleşmeleri

Ege'de yamaca kurulu bir kasabada açık dünya freeride bisiklet oyunu. Tarayıcıda ve Android uygulamasında çalışır (`docs/ANDROID.md`). three r186, düz JavaScript ES modülleri, iki yerleşim: uygulamanın içine giren `www/` klasörü (`npm run app`) ve deneme için tek dosyalık `index.html` (`npm run build`, ~15,9 MB).
Oyun hiçbir şey indirmez. Dünya, dokular ve sesler açılışta kodla üretilir; bisiklet, sürücü, ekipman, kasabalı, hayvan ve taşıt modelleri `assets/` içindeki sıkı paketlerden okunur. Paketlerin hepsi depodaki betiklerle üretilir (`docs/MODELLER.md`), dışarıdan alınan tek kaynak CC0 MakeHuman bedenidir. Yazı tipleri pakete gömülüdür (`src/fonts`).

Dil: oyundaki tüm metinler, yorumlar ve hata mesajları **Türkçe** (doğru ç ğ ı İ ö ş ü). Kod adları İngilizce.

## Sanat yönü
Geç öğleden sonra Ege ışığı. Kireç beyazı ve sarı kesme taş (Sarımsak taşı) duvarlar, kiremit çatılar, mavi/yeşil panjurlar, begonvil, turkuaz deniz, zeytin ve kızılçam. Stilize ama ölçüler gerçek: kapı 2.1 m, kat 3 m, basamak 0.15-0.18 m, tekerlek 0.7 m.
Palet: kireç `#fbf7ee`, sarı taş `#d8b886`, kiremit `#c8502b`, emaye tabela mavisi `#1747a6`, deniz `#12a0a8`, begonvil `#c72a78`, güneş `#ffc629`, gece `#14202b`.
Arayüzün dili kasabanın kendi eşyasıdır: emaye tabela (yer ve yol adları, beyaz iç çizgi), kâğıt (okunan her şey), ipte sallanan fiyat etiketi (garajın panosu). Sarı, ekranda basılacak tek şeydir; kiremit kötüleşen ve silinen, turkuaz iyileşendir. Köşe 4 px, çizgi 2 px, iki yazı tipi, beş boy. Bulanık gölge, ışıma, cam, neon, emoji, süs simgesi YOK (`tests/ui-cizim.test.mjs` bakar).

## Eksenler
Metre, y yukarı, +x doğu, -z kuzey (dağ), +z güney (deniz). `yaw` = `Object3D.rotation.y`; ileri yön `(sin yaw, 0, cos yaw)`. Modeller +z'ye bakar; **+x modelin SOLUDUR**. yaw artınca sola döner.

## Ortak dosyalar (birden çok kişi çalışırken tek sahibi olur)
`core/math.js` (rng, noise2, fbm2, clamp, damp...), `core/events.js`, `core/ground.js`, `core/input.js`, `data/catalog.js`, `world/layout.js`, `world/batch.js`, `world/index.js`, `game/physics.js`, `game/tricks.js`, `game/camera.js`, `main.js`, `tools/`. Bir hata ya da eksik görürsen dosyayı düzeltme, raporunda yaz.

## Sürüş yetenekleri (seviye tasarımı buna göre)
- Yerçekimi **g = 12**. Düzde pedalla 8 (başlangıç bisikleti) - 12 m/s (en iyi). Yokuş aşağı 20 m/s'ye kadar. Merdiven inişinde tipik 7-11 m/s.
- Bunny hop dikey hızı: 3.6 - 5.2 m/s (yaklaşık 0.55-1.1 m yükseklik). Rampa dudağındaki fırlamaya eklenir.
- Uçuş: `x = v·cosθ·t`, `y = v·sinθ·t - 6·t²`. Örnek: 10 m/s ile düz çıkıp 3 m aşağı inmek 0.71 s, 7.1 m yol. 30° rampa, 10 m/s, aynı yükseklik: 7.2 m.
- Düz zemine çarpma sınırı (yüzeye dik hız): başlangıç bisikletinde ~8 m/s (2.7 m'den düşme), en iyi donanımda ~14 m/s (8 m). Eğime inince sadece yüzeye dik bileşen sayılır: büyük atlayışların inişi 20-35° eğimli olmalı (merdiven kendisi bir iniş eğimidir, ~28-32°).
- Kendiliğinden çıkılabilen basamak: 0.28 m. Üstü bunny hop ister. Merdiven yukarı ancak hızla kısa süre çıkılır; her yere yukarı çıkan alternatif bir yol/rampa olmalı.
- Bisiklet genişliği 0.8 m; en dar geçit 1.6 m, akışlı hatlarda en az 2.5 m. Kapı/kemer altı en az 2.6 m.

## Zemin ve malzeme adları
Fizik malzemeleri (ground `mat`): `asphalt cobble stone concrete tile wood metal dirt trail grass gravel sand rock`. Çizim malzemeleri: `world/materials.js` içindeki `MATERIAL_KEYS`. Batch UV'leri metre cinsinden.
Üstünde sürülen dokular (`textures.js`) SAKİN olur: açıklığının (L*) standart sapması 7'yi geçmez (`tests/terrain.test.mjs`). Sert taş araları bisikletle giderken kaynaşır, basamak ve yol kenarı gibi okunması gereken çizgileri yutar. Karşıtlık desende değil şekilde durur: merdivende her sıranın burnu açık, alnı koyudur (`town-masonry.js` `stair`), kolun başında açık bir mermer eşik vardır.
Her katı görselin çarpışma karşılığı olmalı ve ikisi milimetrik örtüşmeli. Çarpışması olmayan duvar ya da görünmez duvar hatadır.
Tek ayrıcalık yol kaplaması gibi ince örtülerdir: arazi delmesin diye fizik zemininden 2-8 cm yukarıda çizilirler. Üçgenleri `ground.addCover(P, I)` ile bildirilir; görünen şeyler (teker, ayak, iz, gölge lekesi) `ground.cover(x, z, y)` kadar yukarı alınır, fizik bunu bilmez.
Şemsiye ve tente bezi `ground.addShade` ile ayrıca bildirilir: çarpışmaya katılmaz, yalnız takip kamerası bezin içine girmemek için `ground.shade` ile sorar.

## Dünya modülleri
Kurulum sırası `world/index.js`'te. Her bölge modülü (`town.js`, `mountain.js`):
- `plan()` → `{ mods:[{bounds, fn(x,z,y)→y}], surfaces:[{bounds, fn(x,z)→malzeme|null}], avoid:[fn(x,z)→bool] }`. Arazi 2 m hücrelidir: dik kenarları arazi ile değil duvar kutusuyla yap (araziyi duvarın arkasında 0.3-0.5 m alçak tut, üstünü kaplama kutusu/yüzeyle ört). plan() ucuz ve belirlenimci olmalı.
- `build(ctx)` → aşağıdaki listelerin kendi bölgesine ait kısmı. ctx: `{scene,batch,ground,quality,mats,kit,plans}`. Durağan geometri `batch` ile; tekrarlı ağaç/çim gibi şeyler InstancedMesh ile (parça parça, görüş elemesi çalışsın).
Bölge sınırları ve sabit bağlantı noktaları: `REGIONS`, `GATES`.

Dönen veri:
- `spawn {x,y,z,yaw}` (town), `places {shop, garage, shuttle, cafe, summit, park, harbor...: {x,y,z,yaw,name}}`
- `transfers [{id,name,desc,difficulty:1-5, from:{x,y,z,yaw,w,d}, to:{x,y,z,yaw,w,d}, minSpeed}]`: `from` son temas kutusu (kalkış), `to` ilk temas kutusu (iniş), y yüzey yüksekliği. Transfer: bir merdivenden/terastan/çatıdan diğerine boşluğu atlayarak geçmek. Hız ve mesafe yukarıdaki formülle hesaplanıp DOĞRULANMIŞ olmalı ve iniş sonrası en az 8 m kaçış alanı olmalı.
  `bare: true` boş duran merdivendir (Maçka): rampa, boya, bayrak konmaz, `w` merdivenin eni sayılır; çıplak kenardan hız ve zıplayışla uçulur. Deneyen robot: `dev/harita/macka.mjs in` (`Z=1` zıplaya kendisi basar). Maçka'nın yolu 10 m'dir (`UST`), yalnız son iki kol doğuya 2 m genişler (`ALT`); banklar bordürün dışındaki ceplerdedir (`CEP`), orta 9 m boş kalır. Üç merdiven tek dizidir: `game/zincir.js` aralarındaki terası uzun koşu sayar. Parkın içinde gök bulutlanır: `macka.skyAt` → `env.setClouds(0..1)`, doku yeniden pişmez.
- `races [{id,name,desc,points:[{x,y,z,yaw,w}],times:{gold,silver,bronze},sea?}]` 12-30 m aralıklı kapılar. `sea {x,y,z,yaw,w,shore:[x,z,yaw]}`: hat denize atlayarak biter, orası rampanın dudağıdır; `shore` kart kapanınca çıkılan yer
- `scoreZones [{id,name,x,y,z,r,target:{bronze,silver,gold}}]`, `deliveries [{id,name,x,y,z}]`, `simit [{x,y,z}]` (toplanabilir altın simit), `zones [{name,x,z,r}]` (mahalle adları)
- `walkPaths [[{x,y,z},...]]` yaya rotaları (kaldırım/meydan), `carPaths [{closed,points:[{x,y,z}]}]`, `shuttleStops [{id,name,x,y,z,yaw}]`, `yards [{x,y,z,out,x0,x1,back}]` duvarlı avluların kapıları (ok ağı içeriden dışarı yol bulsun)
- `update(dt, view)` isteğe bağlı; `view={camera, player, time}`.

### `world/kit.js`: `createKit({scene,batch,ground,quality,mats})`
Bütün parçalar hem çizer hem çarpışma ekler. `y` taban yüksekliği. Dönüşlerde yaw, ön cephe yerel +z.
- `house({x,y,z,w,d,floors,yaw,seed,roof:'gable'|'hip'|'flat',wall:'plaster'|'stoneWall',color,foundation=1.5,shop:null|{sign,awning},balcony,ridge:'x'|'z',plain:[] })` → `{eaveY,ridgeY,topY}`. `plain`: 'front','back','left','right' cephelerinden penceresiz istenenler. Beşik çatı `ground.addProfile` ile üstünde sürülebilir, düz çatı teras olur (parapet 0.0 ya da 0.25 m; `parapet` seçeneği).
- Şehir eşyaları: `lamp bench planter pot bin cafeTable umbrella stall crate barrel bollard railing wall arch fountain well tree(kind) car scooter boat net sign streetSign clockTower windmill kiosk pergola laundry cable awning flag shuttleVan ramp(woodKicker) container billboard`. Hepsi `kit.ad({x,y,z,yaw,...})`. `railing({from:[x,y,z],to:[x,y,z],h=0.9})`, `wall({from,to,h,t,mat,cap})`, `kicker({x,y,z,w,d,h,yaw,curve})` (ahşap rampa, +z yönünde yükselir), `streetSign({x,y,z,yaw,text})` (mavi emaye tabela, gerçek Türkçe yazı).
- `kit.flush()` instance'ları sahneye ekler, `kit.update(dt,view)` bayrak/çamaşır sallar.

### Kasabanın yüzü ve süsü
- `town-houses.js` `TONES`: badana renkleri, her birine yakışan panjur ve kapılar, kasabadaki payı. `paintHouses` komşu iki eve aynı rengi vermez; taş evin duvarı boyanmaz, yalnız doğraması renklenir. Düz dam kiremit döşelidir, kenarı 34 cm açık taştır (`kit-house.js`).
- `town-dressing.js`: `pave()` eşyalardan önce meydan döşemesini (tekerlek, güneş, kadran, rüzgâr gülü) ve hatların iki kıyısındaki kenar taşını serer; `dress()` bütün eşyalardan sonra merdiven başlarını, yol ve hat boyunu, ev köşelerini donatır. Kendi rastgele akışı vardır: buraya bir şey eklemek eski eşyaların yerini oynatmaz.
- Kurallar (`tests/town.test.mjs` denetler): katı eşya hat kıyısından en az 2 m ötede (`GERI`), hattın üstünden geçen ip en az 4,4 m yukarıda (`ALTI`). Döşeme `ground.addCover` örtüsüdür, fiziğe girmez, en çok 2 cm kalkıktır.
- Bütçe: bütün eşya iki çizim komutudur, süs yalnız üçgen harcar. En ucuzu begonvildir (uzakta beş küme bir küme olur); çalı ve çiçek çarpışmasızdır. Düşük ayarda hat boyunun yarısı konmaz ama yeri ayrılır (`spare`): katı eşya her ayarda aynı yerdedir, `town-walks.js` hepsine uyar. Sürü eşyayı 24 üçgenlik kayıtlarla çizer: tek ampul de koca bir kayıt yer, küçük şeyleri üçer beşer tek türde topla (`ampul`). Uzun şerit döşeme 8 m'lik parçalara bölünür (`PARCA`); yoksa karonun kutusu şişer, uzaktaki yapılar da en ayrıntılı hâliyle çizilir.

### `world/environment.js`: `createEnvironment({scene,renderer,quality})`
`{ sun, hour, setHour(h), update(dt,view) , nightFactor }`. Gökyüzü, güneş/gölge (oyuncuyu izleyen, texel'e oturtulmuş), deniz, uzak adalar/dağ silueti, sis, bulut. `materials.js` ve `terrain.js` de çevre modülünün sahipliğindedir; `terrain.js`'te yükseklik kurulumu ve üçgen bölünmesi korunmalı.

## Bisiklet ve sürücü
**Araç çerçevesi (AÇ)**: orijin, süspansiyon boştayken iki tekerin yere değdiği noktaların ortası; +z ileri, +x sol, y yukarı. `bike.group` ve (sürüşte) `rider.group` aynı AÇ grubunun çocuklarıdır.

### `models/bike.js`: `createBike(loadout, {lod=0})`
`{ group, points, update(s), apply(loadout), dispose() }`
- `points`: AÇ'de Vector3: `gripL gripR pedalL pedalR seat bb head axleF axleR` ve `barDir` (sol tutamaçtan sağa birim vektör), `pedalAngle`. `update` her çağrıda günceller.
- `update({dt, steer, barspin, whip, table, crank, wheelF, wheelR, compF, compR, brakeF, brakeR})`: `steer` rad (+ sola), `barspin` gidon+çatal+ön teker ek dönüşü, `whip` kadronun direksiyon ekseni çevresinde dönüşü (gidon ve ön teker sabit kalır), `table` bisikletin BB çevresinde +z ekseninde yatması, `crank` pedal açısı, `wheelF/R` teker açıları, `compF/R` 0..1 süspansiyon sıkışması.
- `BIKE.wheelbase`, `wheelR` katalogdaki `geo`'dan.

### `models/rider.js`: `createRider(loadout, {lod=0})`
`{ group, update(p), apply(loadout), dispose(), startRagdoll(o), updateRagdoll(dt, ground), stopRagdoll(), headPos }`. Boy 1.78 m.
- Sürüş: `p = {dt, mode:'ride', bike, crouch:0..1, lean, steer, grounded, airTime, speed, pedaling, sprint, brake, manual:0..1, trick:null|{id,k:0..1}, look:rad, impact:0..1, idle}`. Eller/ayaklar `bike.points`'e IK ile oturur.
- Gövde bir kütledir: `vel`, `yaw`, `pitch` (dünya) verilirse ivmenin gerisinde kalır, inişte çöker, burun aşağıyken kalça göbeğin arkasına geçer (verilmezse durur, vitrinde böyledir). `toLand` inişe, `lip` önündeki kenara kalan süredir (sn; yoksa 9): kenardan önce çömelir, inmeden yeri arar. `flipRate` taklanın hızı (rad/sn). `heave` (m) ve `shake` (rad) takırtının kadroyu oynattığı paydır: kollar ve bacaklar onu yutar, baş sakin kalır.
- Hareket (`trick.id`) pozları: `barspin tailwhip nohander superman cancan nofoot tabletop xup onehand`. `k` uzanma miktarı. barspin'de eller, tailwhip'te ayaklar bırakılır.
- Yürüme: `mode:'walk'`, `walk:{speed, run, turn, grounded, vy}`; orijin iki ayak arası.
- `startRagdoll({matrix:Matrix4 (AÇ dünya), vel, spin, vault, bike})` sonrası `group` sahne köküne taşınmış ve matrisi birim kabul edilir; `updateRagdoll` → `{settled, x,y,z (leğen)}`. Hızla savrulan beden 0,85 sn toplanır (dizler göğse, eller yüze) ve yuvarlanır, sonra gevşeyip kayar. `vault`: alçak engele takılanın ayaklarının engelden sıyrıldığı süre (sn).

### Birlikte sürenler: `game/others.js`, `game/other-pose.js`, `game/other-tags.js`, `models/far-model.js`
Yalnız sunucu adresi varsa yüklenir; kademeler, bütçe ve haritalar `docs/ONLINE.md` "Öteki sürücülerin çizimi". `lod: 1` bisiklet ve sürücü onların duruşunu hesaplar ve uzak ağın kaynağıdır.

### Odadaki arkadaşlar: `game/birlikte.js`, `game/apart.js`, `game/portre.js`
Yan yana durma, birinin yanına gitme, odadaki yarış, oda sayfasındaki resimler. Akışı ve ekranları `docs/ONLINE.md` anlatır.

### Görünen hareket: `game/avatar.js`, `game/wheels.js`, `game/impact.js`, `game/stair-beat.js`, `game/camera.js`
- Fizik gövdesi ile görünen bisiklet ayrıdır. Fizik pürüzsüz bir eğimde yürür; `wheels.js` her karede iki tekeri altındaki GERÇEK basamağa oturtur (burna değer, iki burnun arasına düşer, 1 cm'den çok gömülmez), kadro yayla onların üstünde durur. Çatal, amortisör, krank ve gidon yalnız burada ve `avatar.js`'te oynar.
- Tek ağırlık ölçeği `heft(v)` (`impact.js`): yüzeye dik çarpma hızından 0..1,2; düşüşün enerjisiyle büyür (0,8 m 0,33; 3 m 1). Süspansiyon, beden, kamera, ses, toz ve titreşim aynı sayıyı kullanır; inişe tepki veren yeni bir şey de bunu okusun, kendi eğrisini uydurmasın.
- Tek merdiven sayacı `P.stair` (`stair-beat.js`): fizik `countBeats` ile yürütür, `every` kaç basamakta bir vurulduğu, `next` ve `last` sıradaki ve son vuruşun sırasıdır; `accent(i)` o vuruşun gücüdür (rastgele ama herkese aynı). Ses, takırtı, toz, kamera ve titreşim aynı basamakta aynı güçte vurur; hiçbiri kendi saymaz. Kare hızı yetmezse görüntü vuruş atlar, hiç ara vuruş uydurmaz.
- Beden (`models/rider-pose.js`) hiçbir an donmaz: hedef duruş (düz, pedal, merdiven, fren, viraj, hava) yaylarla izlenir, üstüne yükün kendisi biner (`P.slam` iniş, `P.lift` zıplayış, basamak vuruşları). Diz ve dirsek çalışır, baş sakin kalır. Yeni bir duruş eklerken gövde ve baş bir karede 17 cm'den çok kaymamalı (`binis.test.mjs`).
- Virajda önce beden yatar, sonra teker döner; bisiklet sürücüden çok yatar, iç ayak yukarıdadır, derin yatarken pedal çevrilmez (`P.strike`). Gevşek zeminde sınıra gelen arka lastik salar (`P.slip`: burnun viraja fazladan dönüşü; çizilen yol değişmez).
- Takip kamerasında bir karede değişebilen her hedef (iniş noktası, yan açı, yükseklik, uzaklık) `ease` yayından geçer; ayrıca görüntünün dönüşü ve sürücüye göre yükselişi saniyede sınırlıdır (`TURN_MAX`: 60 karede kare başına 1,36°, `RISE_MAX`): engel ne yaparsa yapsın görüntü kesilmez. Merdivende ve hareketlerde boş yana açılır (`berth`, `SHOW`), yanı kapalıysa arkada kalır. Hızla alçalır ve yaklaşır, virajda birkaç derece yatar, dudaktan önce inişi gösterir. `kick(v)` 0..1 darbedir ve yalnız döndürür.
- Kazada sürücü `P.fling` hızıyla savrulur, bisiklet `P.vel` ile geride kalır; devrilirken hızlanır, yere vurur, bir kez seker, sürtünürken kendi çevresinde döner (`P.crashSpin`).

### Kask kamerası: `game/camera.js` `helmet()`, `models/rider-own.js`
Görüntü sürücünün gözündendir. Ayrı kol modeli yoktur: `createRider(…, {own: true})` aynı iki ağın dizinini `[siperlik, gözlük süngeri | kollar, bacaklar | geri kalan beden | gölge]` diye sıralar, `rider.see(camera)` yalnız çizilen aralığı değiştirir (yeni çizim, yeni gölgelendirici yok; `see(null)`: bütün beden).
- Siperliğin ucu ve gözlüğün süngeri takılı parçanın kendisidir; iskeletin dışındaki iki deri matrisiyle (`VISOR`, `RIM`, `rider-rig.js`) kameraya bağlanır. `BONE_COUNT` iskelettir, `SKIN_COUNT` gölgelendiriciye giden matris sayısı.
- Omuzlar yalnız bu görünümde ekranın hemen altına alınır, dirsek yeniden çözülür (`Own.arms`); eller elcikte, harekette nerede ise orada kalır. Gövde, boyun, baş çizilmez. Gölge bütün bedenindir.
- Eller ekranda kalsın diye baş gidona göre yer bulur: elcikler gözün çok altındaysa göz en çok 36 cm geri durur, bakış en çok `LOOK` kadar iner (`HANDS`, `head.bar`). Yavaş izler; havada, numarada ve tek tekerde son yerinde bekler. Bakışın eğimi her karede sarılır (takladan sonra tam tur birikmez).
- Başın yeri (`avatar.headWorld`) o karenin yeridir, göz hızla `LAG` kadar geriden gelir; kare süresine bağlı değildir.
- Gözden çıkılırken kamera kaskın içindeyken (`CLEAR`) sürücü çizilmez (`cam.near`).
- `cam.inside`: kamera gözün içinde mi; `view.inside` ile ses yaklaşır (`audio/ride.js`, `ear`). Görünüm değişince, yayaya inince, kazada görüntü 0,4 sn'de süzülür.
- Ayar `bas` (0..100, olağanı 50, Settings > More > Camera "Head movement"): basamak titremesi, iniş çöküşü, yatış ve salınım. Sıfırda ve "az hareket" isteyen telefonda baş sakindir.
- Bakış: `dev/kask-kamera.mjs` (sekiz an, `SERIT=1` merdiven, `KASKLAR=` takımlar). Deneme: `tests/kask-kamera.test.mjs` (`OLC=1`: sallanma, °/sn).

### Çenedeki kamera: `models/gear/aksiyon.js`, `game/kask-kayit.js`
- Yuva `camera` (`data/catalog.js`; `ca_yok` boş hâli). `kamerali(kuşanım)` tek ölçüdür: kamera yalnız tam kaskla vardır, açık kaskta sahibinde kalır. Odadakiler de görür (`net/wear.js`, protokol değişmedi).
- Modelin paketi yoktur, üçgenleri kurulur: yapışkan (`tutamak`) takılı kaskın kendi kabuğuna oturur. Yeni bir tam kask ek iş istemez, `tests/kask-kayit.test.mjs` hepsine bakar.
- Kaydeden ve albüm telefonundur (`telefon-kayit.js`, `telefon-album.js`), filmde `from: 'kask'` yazar. En uzun 3 dakika; yer azsa film baştan kısadır. Kaydedici yazdığı baytı da sayar (`space`), albüme sığmayacak kadar uzamaz. Menü, telefon, arama, uygulamadan çıkış ve kask değişimi filmi bitirir ve saklar.
- Film geçici bir yüktür: `pacer.film(true)` iken (`core/tempo.js`) telefon için hız ve kalite öğrenilmez, bitince önceki kare hızına dönülür.
- Ses `audio.tap()`'tır: arkadaşların sesi (`net/voice.js`) doğrudan hoparlöre gider, filme girmez. Mikrofon da girmez.
- Ayarlar (Settings > More > Camera, `kayit` ayrıca garajda kameranın künyesinde): `kayit` ('gor' ekranda görünen, 'kask' çekim boyunca ekran çeneye geçer: `cam.chin`), `kayitsayi` (filmde hız ve yükseklik), `anlar` (arkada dönen film, iyi bir andan sonra dört saniye saklama düğmesi; olağanı kapalı, oyunu yavaşlatırsa kendini kapatır, düşük kalitede hiç yoktur).
- Bakış: `CENE=1` ile `dev/kask-kamera.mjs`, garaj ve gerçek kayıt `dev/kask-kayit.mjs`.

## Oyuncu durumu (physics çıktısı, herkes okur, kimse yazmaz)
`player = {mode:'ride'|'walk'|'crash', pos:Vector3, vel:Vector3, yaw, pitch, lean, speed, grounded, airTime, height, mat, onStairs, brake, pedaling, steer, crouch, charge, trick, spin, flip}`
- `stair = {on, k:0..1, n, drop, step (kesirli basamak sayacı), rate (basamak/sn), t}` merdiven inişi; `every, next, last` ortak vuruşun sayacı; `landing = {t, x, y, z, ...}` havadayken inilecek yer (0,1 sn'de bir yenilenir); `fling:Vector3` son kazada sürücünün savrulduğu hız.
- `slam = {n, v, f, air}` son yere çarpış: n sayaç (değişince yeni çarpış), v yüzeye dik hız, f ön tekerin payı, air uçuştan mı; `lift = {t, k}` zıplayıştan beri geçen süre ve gücü; `slip` arka lastiğin saldığı açı (rad); `hold` lastiğin virajda tuttuğu en büyük yanal ivme (m/s²), `stop` tam frenle yavaşlama, `turnMax` en hızlı dönüş: yardım ve robotlar sınırı buradan okur, sabit yazmaz; `strike` bu yatıştan sonra pedal çevrilmez.

## Olaylar (`bus`)
`takeoff {pos,vel,yaw}`, `land {pos,from,airTime,dist,drop,impact,quality:'perfect'|'clean'|'sketchy',tricks:[{name,points}],score}`, `crash {pos,impact,reason}`, `trick {id,name,points}`, `combo {items,total,mult,state:'add'|'bank'|'lost'}`, `respawn`, `mount {on}`, `transfer {id,name,reward,first,link}` (link: kaçıncı halka, 0: değil), `chain {phase:'link',n,stair,pos,best}` ve `{phase:'end',n,money,fell,quiet}` (merdivenden merdivene zincir), `simit {found,total}`, `money {amount,total,why}`, `level {level}`, `buy {id}`, `equip {id,slot}`, `zone {name}`, `checkpoint {i,n,time}`, `mission {state:'start'|'win'|'fail',id,name,medal,time,reward}`, `toast {text,sub,kind:'info'|'good'|'bad'}`, `ui {name:'click'|'open'|'close'|'error'|'buy'}`, `setting {key,value}`, `result {…}` (koşu bitti, kart açılacak; biçimi `missions.js` `result`), `lesson {id,done}` (oyuncu dersi kendi yaptı), `leap` `dive` `plume` (finalin uçuşu, suya girişi, yükselen su), `jump {k, auto}` (basıldığı an), `stairs {phase:'in'|'tens'|'floor'|'end', n, v, stair}` (merdivene giriş, her on basamak, tekerin düzlüğe vurduğu an, bitiş; `v` girişte hız, düzlükte çarpma hızı), `skid {k}` (arka lastik gevşek zeminde saldı), `bump {impact}`.

## `game/store.js`: `createStore(bus)`
`{ data, buy(id)→{ok,reason}, equip(id), owned(id), money(n,why), xp(n), setting(k,v), save(), reset(), adopt(kayıt) }`. `data = {v,money,xp,level,owned:[],loadout,done:{},best:{},found:[],stats:{},settings:{quality,sound,music,sens,invert,cam,hour}}`. localStorage erişimi try/catch içinde; yoksa bellekte çalışır.
Sınırsız para (`settings.bol`: 'acik' | 'kapali', boşsa oyuncu seçmemiştir): `store.rich`, ekranda yazan `store.purse` (açıkken `Infinity`, ∞ yazılır) ve seviye kilidi `store.open(ürün)` buna bakar; satın alma kasadan eksiltmez, kazanılan para arkada birikir. `main.js` `BOL_PARA` açık gelip gelmeyeceğini belirler; oyuncu Ayarlar > Diğer > Kayıt'ta değiştirir.

## `game/missions.js`: `createMissions({scene,world,ground,store,bus})`
`{ list, active, update(dt,player), start(id), fly(id), rollPoint(id), nextLine(), lines, rides(id), abort(), due, result(sessiz), settle(), earned, lift, piggy, hud()→objective|null, blips()→[{x,z,type,label}], prompt(player)→{text,run()}|null }`. Dünya içi işaretler (kapı, ışık sütunu yerine boyalı bayrak/tak), yarış, transfer listesi, puan bölgesi, simit teslimatı, altın simit toplama. Döngüyü kuran kısmı aşağıda "Döngü" başlığında.
`objective = {title, sub, time, progress:0..1, x, y, z}`.

### `game/zincir.js`: merdivenden merdivene
Halka, bir merdivenden gelip uçarak BAŞKA bir merdivene inmektir; kalkış basamaktan, sahanlıktan ya da merdivenden çıkalı `REACH` (2,2 sn) geçmeden sokaktaki rampadan olabilir. Zincir yerde `LIFE` (7 sn; uçuş sayılmaz) içinde yeni halka gelmezse, durunca, inince ya da kazada biter; parası (`stairPay`) o zaman keseye girer, kazada `P.rules.keep` payı kalır. Açılan ekran ve kart zinciri bitirmez: `bank` o ana kadarkini öder, sonrası yalnız artanı getirir. `missions.js` kurar: `missions.chain` süren halka sayısı, `missions.beat(gerçek dt)` üçüncü halkadan sonra inişte dünyayı 0,12 sn ağırlaştıran çarpan (main ve `tests/feel-bots.mjs` çağırır), `stats.stairRun` en uzunu. Halkada HUD'da puanın yerine `×n` çıkar, transferin kendi sesi ve sözü susar, kamera `open(k)` ile açılır, çevredekiler coşar. Yeni bir atlayış zinciri kurarken `dev/harita/halka.mjs usta|tek|acemi` ile ölç.

## `ui/ui.js`: `createUI({root, store, bus, input, actions, missions, world})`
`{ update(hud), open(name, arg), back(), close(), screen }`. Ekranlar: `title pause quick stops garage map missions settings more kart online` (`online` birlikte sürüş, sunucu yokken de açılır: docs/ONLINE.md; `quick` "Yukarı çık", `stops` servis durakları, `more` ayarların "Diğer"i, `kart` sonuç fişi). `shop` ayrı ekran değildir: `garage`'ı "Dükkân" tabelasıyla açar. `arg`: görevlerde ad (`hat meydan transfer teslimat altin hedef`), `more`'da bölüm (`ctl cam flow save`), haritada yer `{id,x,z}`. `hud = {mode, speed (km/h), grounded, airTime, combo, money, level, xpK, zone, prompt, objective, player:{x,y,z,yaw}, blips, charge, camYaw, touch}`.
`actions = {play, resume, respawn, setMarker, gotoMarker, travel(stopId), startMission(id), abortMission, lift(id?), liftList(), garage(), where(), preview(loadout|null), focus(slot)}`. Satın alma/kuşanma `store` ile.
Dokunmatik kontrol DOM'u arayüzündür ve `input.touch = {steer:-1..1, pitch:-1..1, pedal, brake, jump, trick:null|id}` alanına yazar; anlık eylemler `input.press('interact'|'dismount'|'respawn'|'marker'|'goto'|'camera'|'map'|'pause'|'bell')`.
### `ui/showroom.js`: `createShowroom({renderer, quality})`
`{ setLoadout(l), focus(slot), drag(dx,dy), zoom(d), update(dt), render(), resize(w,h), setInset({left,right,top,bottom}) }`: dükkân/garaj arka planı; bisiklet ve sürücü döner platformda.
- Oda geri çekilir, ürün öne çıkar: arka duvar koyu, soluk ve maviye çalar; ışık önden ılık bir ana spot, arkadan iki soğuk kenar ışığıdır. Odanın kendi ışığı (bisikletin ardındaki havuz, iki lamba, kararan köşeler) `showroom-set.js` `bake` ile köşe rengine işlenir, gerçek ışık harcanmaz.
- Yere basma: her tekerin ve ayağın altında iki katman gölge vardır (geniş yumuşak + dar koyu). Dar olanın resmi ortada düzdür, yoksa koyu yeri lastiğin altında kalır ve görünmez.
- Yeni eşya rengi seçerken bak: ürünle aynı parlaklıkta ya da aynı doygunlukta hiçbir şey arkada durmamalı.

## `audio/audio.js`: `createAudio(bus, {level, bike, ...})`
`{ unlock(), update(dt,{player,view,paused}), setVolume(k,v), play(name) }`. Müzik, ara yüz ve ortam WebAudio sentezidir; sürüşün sesleri gerçek kayıttır (`assets/ses.bin`, 773 KB). Örnekler açılışta ayrı işçide açılır ya da üretilir. `bike()` binilen bisikletin katalog kaydıdır: arkası sert kadro takırdar, uzun süspansiyon tok ve derin çalar.
- Telefon hoparlörü 450 Hz'in altını çalmaz: her sesin asıl gücü 500-1500 Hz'dedir, altı yalnız kulaklık içindir. Yeni sesi `dev/ses-olcum.mjs` ile ölç; "hoparlör" sütunu telefonda duyulanı verir.
- Gerçek kayıtlar: `ornek.js` açar (4 bitlik ADPCM, 32 kHz), `tools/ses-paketi.py <ham klasör>` yazar (vuruşları ayıklar, tayfını hedefe çeker, döngüleri dikişsiz yapar; varyant sayısı `bank.js` ile aynı olmalı). Döngünün kodu bir tur ısınmış başlar (başlıktaki son iki sayı), yoksa her başa sarışta çıtlar. Pakette olan ad üretilmez; paket açılmazsa bankanın sentezi çalar. Paketi elle değiştirme, betiği koş.
- Basamağın malzemesi `stairs.js` `KIT`: taş `tac tok toc`, tuğla `tugon tugar`, ahşap `ahson ahsar`, saç `izgon izgar`. Fizik Maçka'nın tuğlasına taş der; `floorOf(P)` onu yerinden tanır, yuvarlanan lastik de (`brick`) bunu kullanır. Aradaki basamakların tıpırtısı da aynı malzemedendir. Takırtı (`takir`) yalnız ucuz bisiklettedir (`looseness`: fiyat 13 000'de sıfır).
- `view.wet` 0..1 yolun ıslaklığıdır (yazan: yağmur; yoksa kuru): lastik su serper (`islak`), taşta kayarken ciyaklamaz. Kayma: sert zeminde `ciyak`, yumuşakta `kazi`; derin virajda ve sonuna dek frende kaymadan önce de fısıldar.
- `mixer.front(k)`: merdivende ve hızda şehir 6 dB'ye, müzik 3,6 dB'ye kadar geri çekilir. Yolun dinlenme düzeyini yalnız `rest()` değiştirir: iniş kısması (`dip`) sürerken yeni düzey kısmanın dönüşüne yazılır.
- Önce ve sonra dinletisi: `node dev/ses-film.mjs <audio-engine.js yolu> çıktı.wav` (merdiven yavaş ve hızlı, tuğla, ahşap, saç, bütün zeminler, kayma, iniş; eski sürümün ağacındaki motor da verilebilir).
- `ride.js` süren sesler (rüzgâr 7 m/s'de başlar ve hızla büyür, lastik, gövde, göbek), `stairs.js` merdiven, `moves.js` havadaki hareketler, `shots.js` tek vuruşluklar ve olay bağları, `mixer.js` yollar, ses sınırı (zayıf 22, dokunmatik 30, masaüstü 56), iniş kısması (`dip`: 4 dB, 120 ms) ve havada açılan müzik süzgeci (`sky`). Ödül ve kombo notaları müziğin o anki makamındandır.
- Arka göbek (`hub.js`, sesleri `data/parts.js` VOICE): sıklık = teker hızı × diş / 2,1 m. Kuru vuruşların 13 döngüsü (0,25-16 m/s, √2 aralıkla) ve ardında kovanın üç sabit süzgeci; hız sıklığı değiştirir, tınıyı değiştirmez. Bacaklar dönerken susar; tuş basılı olsa da bacakların durduğu yerde (basamak, dik iniş, tek teker, hava) öter, kavrayınca `clack` (duraklama kısaysa hafif), havada öndedir; Oniks'in dişi yoktur. Garajda `actions.spinHub(id)` arka tekeri kaldırıp döndürür ve ara yüz yolundan çalar; odada 12 m içinde kayan en yakın arkadaşınki kısık duyulur (`view.others` hub, v, free). Ayarı `settings.hub` 0-1,5. Yeni bisikletin fabrika göbeği `HUBS` tablosuna yazılır (yoksa 24 dişli).
- Ortak basamak vuruşu (`game/stair-beat.js`): tekerler saniyede 17-37 basamağa vurur, tek tek çalınsa uğultu olur. Ses, görünen takırtı ve toz her n'inci basamakta birleşir (saniyede en çok 10,5), arka teker 0,4 vuruş sonra gelir. Merdivene tepki veren her şey bunu kullanır, kendi saatini kurmaz.
- Arkadaş konuşurken `audio.under(true)` bütün oyunu 6 dB indirir. Konuşmanın kendi ses bağlamı vardır (`src/net/voice.js`, docs/ONLINE.md "Konuşmanın oyun yanı"); sürüşte düğmesi duraklatın solundadır (`ui/ses.js`).
- Ağırlık sessizlikten doğar: uçuş boyunca süren sesler kısılır, iniş `heft` ile büyür (0,8 m ile 3 m arasında ~7 dB). Rüzgâr 7 m/s'den önce yoktur, 13'te lastikle eşittir, 17'den sonra öne geçer; pedal her vuruşta bir çekiş, fren bastıkça büyüyen bir sürtünme, sınırdaki lastik tutup bırakan bir hışırtıdır.

## `game/fx.js`: `createFx({scene, renderer, ground})`
`{ burst(p,mat,k,P), splash(p,k), sparks(...), scrape(...), update(dt,P,light), setDetail(0..2) }`: iniş halkası, patika tozu, basamak tozu, taş kırıntısı, ot, su, kıvılcım ve lastik izi. İki çizim çağrısı, en çok 420 tane, kare başına nesne yok. Zayıf telefonda pahalı olan tane sayısı değil kapladığı alandır: en sert inişte bile ekranın yarısını geçmez; tozu büyütmek yerine yerini ve anını doğru seç.

## `world/life.js`: `createLife({scene,world,ground,quality,mats})`
`{ update(dt, {player,camera,time}) }`: yayalar, kediler, martılar, araçlar, tekneler. Bisiklet yaklaşınca kaçışırlar.

## Tuşlar
W/↑ pedal, S/↓ fren, A D/← → yön, Boşluk zıpla (kolayda basınca, havada tutunca hareket; öbür düzeylerde ve klasikte basılı tut, bırak), Shift çömel/pompa, havada W/S takla, A/D spin; J tailwhip, K barspin, L superman, U ellersiz, I can-can, O tabletop, P x-up; E etkileşim, F bisikletten in/bin, R kalk/geri dön, T işaret koy, G işarete dön, C kamera, M harita, Esc duraklat, B zil.

## İki çizim yolu
Aynı dünya iki yoldan çizilir; hangisi olacağına `quality.level` karar verir (`materials.js` `patchChunks`).
- **Masaüstü (high):** three'nin standart malzemeleri, iki kademeli gölge haritası, PMREM yansıması.
- **Telefon (low, mid):** `world/lite-*.js`. Piksel başına iş yükleme anına taşınmıştır. `?gpu=0` telefon kademesini masaüstü yoluyla çizer, kıyas içindir.
  - `lite-glsl.js`: bütün malzemelerin okuduğu ortak `uPk` dizisi, ton eğrisi, sis, güneş ve lamba okuması. `lite-light.js` bu diziyi doldurur.
  - `lite-uber.js` yapılar, `lite-ground.js` + `lite-terrain.js` arazi, `lite-sky.js` gök, deniz, uzak kara. `lite-chunks.js` three'nin hazır malzemelerini (sürücü, bisiklet, kit, canlılar) aynı ışığa bağlar.
  - `contact-bake.js`: temas gölgesi. Duvar, ev, ağaç ve set diplerinin loşluğu işçide bir kez hesaplanır (iş `temas`, kasaba ve dağ yerleşince), zemin haritasının rengine çarpılır; mid'de döşeme ve basamaklar aynı haritayı `SHARED.uContact`'tan okur. Üstünde yürünen katı (`tag: YOL`) kendi üstünü karartmaz. Aynı iş otun bitmeyeceği yerleri de çıkarır (`bare`).
  - `lite-grass.js`: kameranın çevresindeki çim, tek örnekli çizim (low en çok 5.200, mid 15.500 üçgen). Otun yeri, boyu ve rengi zemin haritasından İŞLEMCİDE okunur, yalnız yeni girilen öbekler hesaplanır; köşe gölgelendiricisi doku okumaz. Yol ve patika kenarında kısalıp biter. Üstü çimli duvar `ground.addBox({ tag: LAWN })` ile bildirilir. Tempo ayrıntıyı düşürünce (`setDetail`) önce çim seyrelir, 0'da çizilmez.
  - Uzak kara (`environment.js` `farLandGeometry`): normaller ağdan değil yüksekliğin kendisinden çıkar, köşede ağaçlık, kaya, dere loşluğu ve pus payı vardır (`aLand`); ışığı ve pusu iki yolda da `GLSL_LAND` verir. Telefonda bütün uzak kara 8.000 üçgeni geçmez.
  - `sun.js` + `sun-casters.js`: dünyanın gölgesi her karede çizilmez, iki derinlik dokusuna dilim dilim yazılır. Güneş 32 dereceden alçakken yakın karenin ekseni güneşin yatay yönüne döner; yoksa direk ve bina köşelerinin duvardaki gölgesi tarak gibi dişlenir. Yalnız mid'de sürücü ve bisikletin kendi küçük gölge haritası vardır.
  - `lod-tiles.js` + `weave.js` (`lite-batch.js`): karo ağacı ve onu ören hesap. Uzak kademede duvarlar baktıkları yöne göre dizilidir, arkası dönükler ekran kartına gitmez.
- `world/swarm.js`: kitin binlerce küçük eşyası TEK çizim komutudur (köşeler veri dokusundan okunur). Sürü ağı `normal` özniteliğini duyurmak ZORUNDADIR: yoksa three bütün eşyayı düz yüzeyli boyar. `add` aynalanmış matris kabul etmez, aynalı parça ayrı biçim (`_b`) ister.

- Ton eğrisi tektir: `lite-glsl.js` `GRADE` ve `pkOut` telefonda, `glslGrade` masaüstünde (`CustomToneMapping`) aynı eğriyi uygular; güneş ılık, gölge serindir (`environment.js` `TINT`). Dünyaya giren yeni bir malzeme kendi eğrisini uydurmaz, yoksa sürücü ile yol ayrı ışıkta durur.
- Yaprak kenarı ve yakın/uzak ağaç geçişi: tuval çok örnekliyse (`SHARED.msaa`) `alphaToCoverage`, değilse eşik kesimi. Nokta deseni (dither) KULLANMA: telefonda görünür. Geçişin ortasında iki sürüm de tam durur, biri tamamlanmadan öbürü çekilmez (`nature.js` `lodMaterial`). Çalı ve ot kameranın üç metre yakınında toprağa çekilir ki takip kamerası çalıya girince sürücü yaprağın arkasında kalmasın.

## Açılış
Kuruluş adımları `world/index.js`'te: arazi planı ve malzemeler, çevre ve arazi, kasaba, dağ, birleştirme, canlılar, ön ısıtma. Ana iş parçacığı kimseyi beklemez, ağır hesap işçilerde sürer. Dünyayı iki işçi kurar (`world/crew.js`); ikisi de açılışın başında açılır, çünkü tarayıcı işçiyi ancak ana iş parçacığı soluk alınca başlatır:
- Boyacı: bütün dokular (`tex-set.js`). Malzemeler dokuları beklemeden kurulur, katman renkleri `world/layer-packs.js` tablosunda hazırdır (`tools/layer-packs.mjs` üretir); dokular gelince yerine oturur. Ardından kitin eşya listesini alır, biçimleri yontar, uzak hâllerini türetir ve iki sürünün verisini hazırlar (`kit-gather.js`, `kit-sculpt.js`, `swarm-build.js`); ağlar ve malzemeler o sırada kuruludur, veri gelince dolar.
- Dokumacı: telefon arazisinin ağları ve zemin haritası (`terrain-set.js`, `ground-bake.js`), sonra durağan yapıların karolu ağları (`weave.js`), en son temas gölgesi (`contact-bake.js`). O sırada ana iş parçacığı kasabayı, canlıları, sürücüyü ve arayüzü kurar.
- `world.ready` hepsinin yerinde olduğunu söyler; ilk çizimden önce beklenir. `buildTerrain(...).ready`, `batch.flush(...).ready` ve `kit.flush()` tek tek de beklenebilir (`dev/` betikleri).
- Yaya yolları da hazır tablodadır (`town-walks.js`, `tools/yaya-yollari.mjs` yazar, `tests/town.test.mjs` denetler): sokak değişince yeniden üretilir.
- Yükleme çubuğu (`ui/load-bar.js`, resmin altındaki basamaklardan inen binici) her cihazın son açılışında ölçülen sürelerle akar; `STAGES` yalnız ilk açılış içindir. Yeni bir aşama eklenince oraya da eklenir.
- İşçide çalışan dosyalar (`crew-worker.js`'ten ulaşılanlar) three'den yalnız `core/three-math.js`'teki matematik sınıflarını kullanabilir: işçi paketinde `'three'` adının yerine o dosya geçer, başka bir şey istenirse derleme durur. Model arşivleri (`.bin`) işçi paketine girmez, işle birlikte gönderilir (`park-bikes.js` `archive`/`feed`). `tests/isci-esya.test.mjs` işçinin ana iş parçacığıyla aynı veriyi ürettiğini denetler.
- `audio/bank-load.js`: ses bankası.
- `import kod from './x.js?isci'` dosyayı bağımlılıklarıyla yazı olarak getirir (`tools/build.mjs` `workers`); işçi bundan kurulur, ayrı dosya gerekmez. Node'da boş yazı gelir.
- İşçi açılmaz ya da susarsa bekçi (`core/worker.js` 4 sn, ses 12 sn) işi ana iş parçacığına alır; oyun her durumda açılır.
- **Veri betiğin dışında durur** (`tools/build.mjs` `crates`, `core/crate.js`): model paketleri ve resimler uygulamada sayfanın yanındaki `veri/` dosyalarıdır, tek dosyalık sayfada kendi `<script type="text/plain">` kutularında base64 yazısıdır. Betik 2,2 MB ve düz ASCII kalır. Kaynakta ikisi için de `import veri from './x.bin'` yazılır; resim `core/crate.js` `picture()` (içerik) ya da `pictureUrl()` (`<img>` adresi) ile okunur, uygulamada içe aktarılan yalnız adrestir.
- **Uzun iş dilimlenir** (`core/slice.js`): iş bir üreteçtir, yükleme `finish` ile bir kerede, oyun `advance` ile karede birkaç milisaniye sürer. Bisiklet ve sürücü böyle giyinir (`dressing`): yenisi hazır olana dek eskisi yerinde durur. Dükkân odası da oyun sürerken böyle hazırlanır.
- `core/prewarm.js` bütün gölgelendiricileri ve tamponları yükleme çubuğunun ardında bir kez çizer. Oyun sırasında ilk kez görünen yeni bir malzeme takılma demektir: prewarm'a girmesini sağla, `tools/hitch.mjs` ile denetle.
- `core/device.js` telefonun gücünü kestirir, `core/quality.js` kare temposunu tutar (`pacer`): çözünürlük, 30/60 seçimi, gerekirse bir kademe aşağısı. Tuvalin boyu yalnız `main.js` içindeki `size()` ile, çizimin hemen önünde değişir; çizimden sonra değişirse ekran bir kare kararır.

## Pişmiş dünya (`world/pismis.js`)
Telefon kademelerinde (low, mid) kasaba ve dağ her açılışta yeniden hesaplanmaz: kurulmuş hâli sayfanın yanındaki `dunya-low.bin` ve `dunya-mid.bin` dosyalarından gelir. Dosya yoksa, başka derlemeninse, bozuksa ya da ağ yavaşsa dünya yukarıdaki yolla kurulur; tek dosyalık sayfa her yerde çalışır.
- **Üretmek:** `npm run app` (`tools/app.mjs`; pişiren `tools/pisir.mjs`). Araç sayfayı bir kez açar, kurucuların `keep(ad, veri)` ile verdiği parçaları paketler. Dosya sayfanın kaynak özetini taşır (`meta[name=kaynak]`): `src/` ya da `assets/` değişince eskisi kullanılmaz, komut YENİDEN pişirir; değişmediyse eldekini bırakır (`--yeniden`: yine de pişirir). Paketler depoya girmez.
- **Okumak:** dosya indikçe iki işçide açılır (`pismis-oku.js`, `pismis-worker.js`; biçim `core/paket.js`), `createWorld` parçaları `hot` nesnesinde bulur. Uygulamada okumayı oyunun betiği değil sayfanın içindeki küçük betik (`src/erken.js`) başlatır: 2 MB'lık `oyun.js` okunup derlenirken dosya gelir, işçiler açar; oyun kaldığı yerden sürdürür (`openBaked`). Kademeyi ikisi de `core/quality.js` `knownLevel` ile seçer; ilk açılışta kart tanınmıyorsa (ölçü gerekir) okuma oyuna kalır. Kurucularda kalıp hep aynıdır: `hot ? hot.ad : keep('ad', hesapla())`. Sonucu yalnız düz veri olabilir (tipli dizi, dizi, nesne, sayı, yazı); sınıf örneği pişirmeyi durdurur. İşçi açmakla kalmaz, ana iş parçacığını oyalayacak dizmeyi de yapar: zeminin üçgenleri ve hücre listeleri (`ground.js` `meshed`), arazinin ağları (pakette yalnız tohumu durur: boya, yükseklik, bölünme kararları; `terrain-set.js` `regrow`). Yaprak ve uzak ağaç dokuları da pakettedir (`yaprak`): tuvale çizilmezler.
- **Eşitlik:** çarpışma ve oyun verisi bit bit aynıdır (zemin bunun için ızgaraya oturur, `core/ground.js` `GRAIN`). Çizilenlerde köşe en çok 0,5 mm, doku yeri 1 mm, renk 255'te 1 oynar (`tools/pisir.mjs` `RULES`). `tests/pismis.test.mjs` iki dünyayı karşılaştırır: yeni bir ağ ya da görev noktası `hot`'tan okunmayı unutursa orada görülür.
- **Haritayı değiştirirken:** var olan kurucuların içindeki değişiklik (ev, merdiven, yol, eşya) için yapılacak bir şey yoktur, paket yeniden pişer. Yeni bir hesap adımı `hot` / `keep` kalıbıyla yazılır; yeni bir oyun listesi (`transfers`, `races` gibi) `world/index.js` `LISTS`'e eklenir. Pakete çevrilmiş söz girmez: yazı kaynak dilde saklanır, ekrana ya da tabelaya basan çevirir. Adı `.position`, `.uv`, `.normal`, `.index` gibi biten diziler `RULES`'a göre yuvarlanır; bit bit kalması gereken veriye başka ad ver.
- **Denetlemek:** `node tools/pismis-dene.mjs www` paketli ve paketsiz açılışı beş bakışta karşılaştırır; eksik, eski, yarım ve bozuk dosyayı dener. `node tools/load-profile.mjs --q low --paket klasör --ozet` süreyi, uzun işleri ve belleği yazar.
- **Yayımlamak:** iki dosya sayfayla aynı klasörde, `www/` içinde durur; APK, AAB ve Gradle bu klasörü olduğu gibi alır (`docs/ANDROID.md`). iOS kabuğu da aynı klasörü paketler: dosyalar kendi adresinden (`WKURLSchemeHandler`) ve doğru türle (`text/html`, `text/javascript`, `image/webp`, kalanı `application/octet-stream`) verilmelidir; `file://` olmaz, orada sayfa komşu dosya okuyamaz.

## Canlılar ve taşıtlar (`world/life*.js`)
- `life-rig.js`: bütün canlılar TEK `SkinnedMesh`, bütün araç ve tekneler ikincisidir. Kemik matrisleri doğrudan dokuya yazılır. `Rig.ready(kök, kademeler, tint)` hazır modeli üç kademesiyle ekler; dizin tamponu yalnız görünenlerden yeniden dizilir.
- `life-pack.js` kasabalı, kedi ve martı paketini (`assets/halk.bin` + `halk.webp`) açar; `life.ready` dokusu çözülünce biter, yükleme bunu bekler. `life-people.js` yürüyüş ve jestler, `life-animals.js` kedi ve martı, `life-walkers.js` davranış, `life-talk.js` söz balonları. Yürüyen kişinin tabanı yere bağlıdır (`crowd-pose.js` `plant`): evre `stride(D, P)` ile ilerler, ikisi birlikte değişir, yoksa ayak kayar.
- **Yarış seyircisi:** `town-race.js` öbek öbek yerleştirir (ikizler uzak düşer, yaslananlar şeridin dibinde), donmuş hâli kitin sürüsündedir (`park-people.js`, `kit.fan`). Yaklaşınca yerini `life-fans.js`'teki canlısı alır: aynı pozda belirir, başıyla sürücüyü izler, numarada coşar, kazada irkilir. Her görünümden (LOOKS) tek canlı vardır, çizimi kasabalılarınkiyle birdir.
- Kasaba sürüşe karşılık verir; hepsi eldeki iki çizimin içindedir. `life-walkers.js` `gaze` (uçan bisiklete dönüp kollarını kaldırır), `applaud` (iyi iniş, numara, uzun merdiven), hızla geçenin ardından bakış; `life-animals.js` kedinin yana sıçrayışı. `life-flock.js` tek güvercin sürüsü: hızla gelen bisikletin önünde havalanır, başka meydana konar; gözden ırakken oyuncunun gideceği yere taşınır.
- `life-pass.js` yandan geçişleri duyurur (duvar ucu, direk, insan, araç: `gec`) ve dar sokağın yakınlığını verir (`view.wall`, `ride.js` sürüş sesini duvardan geri yansıtır).
- `park-cars.js` taşıt paketini (`assets/arac.bin`) açar; park edenler kit eşyası, trafiktekiler `life-traffic.js`'te canlıdır. Araç kemikleri: 0 kasa, 1-4 teker (ön sol, ön sağ, arka sol, arka sağ), 5 gövde. Plaka ve hat tabelası çizgi yazıdır, doku bağlanmaz. Çarpışma ölçüsü `kit-vehicles.js` `CARS`.
- `park-bikes.js`: askıdaki, dükkân önündeki, minibüsteki bisikletler; oyunun kendi modellerinden türetilir (`assets/park.bin`).

## Gece
`environment.js` `setLamps` sokak lambalarını kuşbakışı bir dokuya yazar (R güç, G yükseklik). Işığın yere düşüşü `lite-glsl.js` `lampPool`'dadır; gölgelendirici ile işlemcideki eşi (`env.lampAt`) aynı eğriyi kullanır. Lambanın altı ekran beyazını geçmez: taşın dokusu gece de okunur. Dünya, kit ve canlılar bunu kendi okur. Sürücü ve bisiklet için harita işlemcide bir kez okunur (`env.lampAt`), yön ve güç `models/lamp-light.js` ile malzemeye verilir; güç yalnız dünya çizilirken açıktır, dükkân odası lambasız kalır.

Aynı dosya oyuncunun gündüz ışığını da verir (`HERO`): kamera arkada, güneş çoğu kez öndedir; yukarıdan ılık bir dolgu ve gök renginde ince bir kenar ışığı sırtı düz leke olmaktan çıkarır. Gece (`env.nightFactor`) söner. Değer 0 iken de gölgelendirici aynıdır, `core/prewarm.js` hepsini açılışta derler. Vernik katmanı olmayan düşük ayarda verniğin parıltısını `COAT_LIGHT` ekler: yalnız vernikli piksellerde bir çevre okuması.

Hava kararınca bisikletin lambaları kendiliğinden yanar (`models/headlamp.js`): gidonda beyaz far, sele borusunda kırmızı arka lamba. Farın ışığı `env.setBeam(yer, yön, güç)` ile bütün malzemelere gider (`lite-glsl.js` `GLSL_BEAM`: geniş yaygın koni ve parlak orta; telefonda `uPk`, hazır malzemelerde `SHARED.uBeam`). Yalnız gece dalında hesaplanır, gündüz piksel maliyeti yoktur.

## Kumanda ve göstergeler (`ui/touch.js`, `ui/hud.js`)
İlke: tek kelime okumayan biri on saniyede oynar. Dünya resimdir, arayüz görünmeye yakın durur.

**Parmaklar.** `ui/fingers.js` karar verir (DOM'suz, saatsiz, denenebilir), `ui/pads.js` çizer, `ui/padlayout.js` yerleri hesaplar. Diskler ve halkalar yalnız resimdir: dokunuşu ekranı kaplayan tek katman alır. Basit düzende ekran ikiye bölünür, sol elde aynalanır:
- **Yön yarısı:** çubuk boştayken soluk durur, parmağın değdiği yere gelir, yana 62 px'te tam kırar, ötesine geçen parmağı taban izler. **Bisiklet kendi pedallamaz:** 14 px ileri itmek pedaldır (6 px'e dönünce bırakır), orta süzülmedir, 38 px aşağı çekmek frendir (26 px'in altında bırakır), dururken çekmek geri geri çıkarır. Taban ileri giden parmağın en çok 44 px gerisinde kalır, fren hep yakındır. Taban rahat duran eli ağır ağır aşağı izler (yorulan el ne fren yapar ne pedalı bırakır) ama yana kıran parmakta ve basılı frende yerinde kalır. Oklarda pedalın diski okların üstündedir. Ayar `pedal: 'oto'` eski hâli geri getirir (`input.auto`).
- **Kolayda pedal ve yardım** (`assist.js` `lead`): ayak oyuncunundur, yardımın elinde yalnız fren parmağı kalır (viraj, su, engel, atlayışın hızı, yarış kapısı). Frenle duran bisiklet yeni bir girdiye dek bekler. Robotlar (`tests/feel-bots.mjs`) girdileri başka bir şey demedikçe çubuğu ileri tutar (`push`).
- **Zıpla yarısı** (üst 56 px'in altı): her yeri aynı iştir. Yerde değince zıplar, kalkışta basılı kalan parmak havada harekettir, bırakınca toplanır; 22 px kaydırmak hareketi seçer (`SWIPES`). İnişte basılı kalan parmak yeniden zıplatmaz. Dururken sürüklemek bakışı çevirir, dokunmak zıplatır. Düşünce ekranın her yeri kaldırır.
- **Diskler** yuvarlak emaye levhadır: sarı Zıpla (88 px), mavi tek teker, kırmızı fren (el). Basit düzende yarının boş yeri yine zıplatır, küçük diskler yalnız üstlerine basan parmağındır; frenden Zıpla'ya kayan zıplar. **Havada** Zıpla hareket diskine döner (`HAREKET`), frenin yerine Superman, köşeye Tailwhip gelir, hepsi beklemeden başlar; tek teker diski yerinde kalır. Hareket diskinden başlayan kaydırma da yön seçer.
- **Kendi düzeni** (`ui/duzen.js`, ayar `own`): JSON yazısı `{ basit: { jump: [x, y, boy] } }`, x diskin kendi kenarından, y alttan, güvenli ekranın kesri: el değişince aynalanır, başka ekranda yeniden sığar. `padlayout.js` `settle`/`freeSpot` hiçbir diski ötekinin, çentiğin ya da üst 56 px'in üstüne bırakmaz. Öbür yarıya konan disk çubuktan önce gelir.
- **Eğerek yönlenme** (`ui/tilt.js`, `steerBy: 'egim'`): beta/gamma'dan yerin yukarısı bulunur, ekranın sağına izdüşürülür (iki yatay yönde ve dik tutuşta sıçramaz). Sıfır her sürüş başında ve dururken alınır, 2° ölü bölge, 24°'de tam kırma, `steerPower` kısaltır. Yalnız yerde yön verir: çubuk o zaman pedal ve frendir, havada ve yayan dört yön. Algılayıcısı olmayan telefonda seçenek görünmez, veri gelene dek çubuk çalışır.
- **Avuç içi** (`fingers.js` `rival`): yön yarısına değen ikinci parmak sırada bekler; çubuğu tutandan 7 px çok yol alınca direksiyon ona geçer. Kıpırdamayan avuç önce de değse sonra da değse başparmak kazanır.
- **Fren ve havalanma:** disk harekete döndükten sonraki 0,25 sn'de frenin yerine basan parmak freni görmüştür: Superman değil fren olur ve inince tutar. Hareket diskindeki parmak inişten 0,4 sn sonra da kalkmadıysa frene döner.
- **Doğrudanlık** ölçüsü `node --import ./tools/node-assets.mjs dev/dogrudan.mjs kolay`: olaydan sonraki ilk karede kıpırdar; dönüşün üçte ikisi 100, yatışın 133 ms (parmağın 33 ms'lik yolu içinde), kamera 650 ms.
- **Oyun kolu:** bağlar `core/input.js`, resmi `ui/kol.js`; biri değişirse öteki de. Sayfası açıkken (`input.trying`) düğmeler menüde gezdirmez, B basılı tutulunca kapanır.
- Zıplama kolayda basınca olur (`rules.pop`; tuş ve oyun kolunda da). Klasik düzende ve normal/pro düzeylerinde basılı tutup kurulur (`charge`), bırakınca zıplar.
- `ui/haptics.js` titreşimin tek kapısıdır: aynı karede gelen olaylardan yalnız en önemlisi kabuğa gider, basamaklar tek tek değil birkaç vuruşluk desen olarak yollanır (her köprü çağrısı ana iş parçacığını bekletir); desen ortak sayacın sıradaki vuruşlarıdır, zayıf vuruş atlanır, iniş `heft` kadar uzundur. `native.buzz`: süre (ms), desen dizisi ya da 0 (sus).

**Göstergeler.** Sürerken yalnız duraklat düğmesi, hedefin oku ve uzaklığı (yarışta ok ve süre), kısa süren puan ve seyrek tek bir söz vardır. Harita, para, sıradaki iş, "Yukarı çık" ve "Garaj" oyuncu 1,2 saniye durunca açılır (`.sees`), yola çıkınca çekilir. Kazanç sürerken yazılmaz; bildirim (`toast`) da çıkmaz: üç kelimeye kadarı söz olur, uzunu durmayı bekler, `good` hiç yazılmaz. Hız sayısı isteyene (`kmh` ayarı).
- Sınırlar: sürerken kaplama 844x390'da en çok %6, 740x340'ta %7, en çok 3 kelime. Yeni bir yazı ya da levha eklemeden önce: bunu dünya ya da durunca açılan bölüm söyleyebilir mi?
- `update()` her karede çalışır ama DOM'a yalnız değer değişince dokunur (`dom.js` `writer/toggler/shower/styler/mover`), yazılar saniyede en çok on kez değişir. Canlandırma yalnız `transform` ve `opacity` ile.
- Okuduğu alanlar (hepsi eksik olabilir): `lesson` 'steer' | 'hop' | 'trick' (yazısız ders: `ui/hints.js` parmağı çizer, oyuncu yapınca `lesson {id,done}` gönderir), `lift {name,drop}`, `stuck`, `way`, `trial`, `beat` (basamak sayacı), `charge`. Yazdığı tek alan `still`: oyuncu duruyor.

## Oyundaki telefon (`game/telefon*.js`, `models/phone.js`, `ui/telefon*.js`)
Duran sürücü telefonunu çıkarır (gösterge düğmesi, duraklatma ekranı, P, pad 11), arkadaşını çeker. `tel` (`createTelefon`) durumun tek sahibidir: `phase` off, raise, lens, lower. Telefon açıkken sürücü yaya kipindedir, bisikletine kapanınca döner; bisiklete binen ya da düşen elinden bırakır.
- **Göz** (`telefon-goz.js`): yalnız sayı, kare başına nesne üretmez. İzlenenin açı hızını biraz geç öğrenir, gittiği yana pay bırakır, çerçeveden kaçırmaz; dibinden geçerken objektifi kendisi açar. 0.5x, 1x, 3x ve arası; el sallanması durdukça azalır. 0.5x'te sürücü çömelir.
- **İzlenenler**: `others.list` (arkadaş, rakip, dublör), kasabalı, kedi, martı. `others.js` kaynağına (`source`) giren her sürücü kendiliğinden izlenebilir.
- **Dublör** (`telefon-dublor.js`): "Ride for me" Kai'yi en yakın transferden oyunun fiziğiyle yeniden yeniden atlatır; oyuncu iyi bir yerde değilse çekim yerine alınır. Yakında (170 m) bir sürücü varken önerilmez; uzaktaki oda arkadaşları o atlarken de görünür. Modeli kurulana dek (telefonda birkaç saniye) yola çıkmaz, `view.hurry` kurulumu çabuklaştırır.
- **Çekim**: fotoğraf `stage.photo` ile ekrandan büyük çizilir (1600x900, 1920x1080, 2560x1440). Video `stage.tap` ile her çizilen kareden 16:9 tuvale kopyalanır (`telefon-kayit.js`: 720p, yetişemeyen telefonda 540p, 30 kare, en çok 30 sn), sesi `audio.tap()`; albümdeki küçük resim izlenenin en iyi göründüğü andır. Mikrofon ve gerçek kamera yoktur.
- **Albüm** (`telefon-album.js`, IndexedDB `junior-freeride-album`): en çok 240 MB ve 80 çekim. Dolunca yalnız paylaşılmış ya da kaydedilmiş eskiler silinir. Dışarı çıkış `native.files` (`share`, `keep`).
- `view.zoom` ve `world.setZoom` ayrıntı uzaklığını objektife göre yaklaştırır, geniş objektifte kısaltır. `view.star` izlenen sürücüdür: `others.js` ona uzakta da tam model verir. `view.filming` iken ad levhası ve yön okları çizilmez.

## Tek teker (`game/wheelie.js`, `ui/denge.js`)
Bisikletin yüzeye göre açısı kendi hızıyla yaşar: denge noktası 47°, önünde ağırlık indirir, arkasında devirir. `physics.js` yerde her adımda `wheelie.step`, havada `wheelie.air`, inişte `wheelie.land` çağırır; durum `P.wheelie` (W), eski `P.manual` onun 0..1 varlığıdır.
- **Kumanda:** ön tekeri yalnız disk (`touch.manual`, Q, oyun kolu) kaldırır. Sonra basılı disk ya da ileri itili çubuk tutar (`W.latch`: disk bir kez bırakıldı, çubuk da tutar). Diski ne kadar basılı tutmuş olursa olsun, çubuğu ileri iten bırakınca tekerin üstünde kalır; geriye kaçmışsa önce denge noktasına iner (`ease`). İleri tutup yalnız diske dokunmak bu yüzden bir dengedir. İkisi de bırakılınca denge noktasından 0,6 sn'de iner, fren 0,2 sn'de. Diskten Zıpla'ya kayan ya da öbür parmakla zıplayan havalanır, havada disk basılıysa arka tekere iner. Pedalsız tutulan düz yolda ağırlaşır, 2,6 m/s altında iner. `out.gas` oyuncunun pedal niyetidir: yardım ayağı durdursa da geçer.
- **Düzeyler** (`LEVELS`): kolay bölgeyi 4,5 sn tutar, sonra yalpa büyür, kısa dokunuş yeniden dinlendirir, arkaya hiç düşürmez; normal ve proda fazla çeken bisikletin ardına iner ve koşar (`stepoff`, kaza değildir). Hep ileri iten normalde 1,9 sn, uyarıdan (titreşim) 0,6 sn sonra iner. Süre uzadıkça yalpa büyür (`grow`). Kısa bisiklet çabuk kalkar (`nimble`).
  Ayar yaparken ölçü insan elidir (`human`, tekteker.test.mjs: 0,3 ile 0,5 sn gecikme, eksik kestirim, her 0,4 sn'de değişen şaşma), kusursuz robot değil: o hep geçer.
- **Olay:** `wheelie` { phase: 'start' | 'edge' | 'mark' | 'end', how, m, good, n, tail }. Puan `tricks.js`, rekor ve para `missions.js`, taşlar (`MARKS`) ekranda, seste ve elde. Tek teker sürdükçe kombo beklemez: hareketleri birbirine o bağlar.
- **Ağda** yalnız `manual` ve `pitch` gider; öteki sürücünün yol eğimini `other-pose.js` kendisi bulur, `wheels.js` `raise` arka tekeri yere oturtur.
- **İşaret** (`ui/denge.js`) disklerden uzak yanda durur, sözü üstündedir: 640x320'de Zıpla'nın üstüne binmesin.
- **Sınama:** `tests/tekteker*.test.mjs` (tepkisi gecikmeli baş parmaklar), gerçek dokunuş `dev/ui-touch.mjs`.

### Tek teker yolları (`game/mile.js`, `mile-marks.js`)
- **Dünya verisi:** `world.miles` [{ id, name, w, pts }]: `mil_liman` (rıhtım, düz) `town-routes.js`'te, `mil_tepe` (şehrin üstündeki inen servis yolu) `mountain-data.js`'te. Görev türü `mile`, resmi `assets/foto/<id>.webp`.
- **Koşu:** ön tekeri havada başlangıç çizgisini geçen başlatır, ön tekeri yere değen bitirir. Metre yerdeki çizgilerindir; yolun sonunu geçende tekerin kendi sayacı sürer. Madalya metreleri yardım düzeyine göre `MILE_AIM`. Kart yalnız yeni madalyada açılır, yoksa sıradaki madalya söylenir ve "Start again" düğmesi çizginin gerisine döndürür.
- **İşaretler:** yerde on metrede bir çizgi ve sayı, solda elli metrenin tabelası, sağda madalyaların yuvarlak levhası, rekorun indiği yerde yıldızlı bayrak. Yol başına bir ağ; rekor ya da yardım düzeyi değişince yalnız o yolun ağı yeniden kurulur.
- **Ek puanlar** (`tricks.js`): `tekbasamak` merdiveni baştan sona arka tekerde inmek, `tekucus` geçişe ya da 1,2 m'den büyük düşüşe tek tekerden kalkmak, `tailbig` öyle bir uçuştan arka tekere inmek.
- **Dünya listesi:** en uzun tek teker (her yerde, `stats.wheelie`) rekor kırılınca `src/net/scores.js` ile gider; sunucu geçen süreye sığmayanı geri çevirir (`docs/ONLINE.md`).
- **Sınama:** `tests/mil.test.mjs`; liste `tests/online-kayit.test.mjs`.

## Kolay sürüş (`game/assist*.js`, `game/guide*.js`)
`assist.filter(girdi, dt)` oyuncunun girdisini fizik okumadan düzeltir: iniş açısı, denge, hıza göre dönüş, transfer yönü, tek düğmeli hareket seçimi. Düzey: `kolay` (varsayılan), `normal`, `pro`. `guide` hedefe giden yolu yere boyalı oklarla çizer. Ölçü: `dev/feel-olcum.mjs` (robot sürücüler: acemi, özensiz, usta; `ilk` Oyna'dan sonraki iki dakikayı ve her hattın baştan sona inilişini, `para` bir saatlik geliri, `avlu` duvarlı avludan çıkışı ölçer; `--tepki 0.5` acemilerin elini yavaşlatır, ortam değişkeni `KARE=30` zayıf telefonun kare hızıyla ölçer). Telefonda el geç kalır: yola doğru kıran çubuk o yöne varınca bir an daha tutulsa da bisiklet yolu geçmez (`late`), tam kırılan çubuk dönüşün tamamını ister (`turn`), kararlı parmak yardımı yener (`give`). Öneri okları yalnız onları izleyene yardım eder (`guide.js` içinde `HEED`): serbest gezen çekilmez.

| dosya | işi |
|---|---|
| `assist-lines.js` | bilinen hatlar: merdiven eksenleri, transfer kalkışları, dağ yolları; sahanlıktan yana kırılan kalkışlarda (`imam`, `ikiz`) basamakları çapraz inen yol (`side`), ona yalnız isteyen çekilir; `stairRun`: oraya "git" deyince başlanan yer |
| `assist-look.js` | bu hız ve direksiyonla önümüzdeki saniyelerde ne olur (deniz ve uçurum dahil) |
| `assist-fly.js` | uçuşu inişin içine getiren küçük hız düzeltmesi |
| `assist-trick.js` | tek "Hareket" düğmesi: kalan havaya sığan hareketi seçer; yerdeyken ya da geç basılan istek borç yazılır, kolayda yardım kendiliğinden zıplatır |
| `assist-comeback.js` | kazadan dönüş yeri: hatanın az öncesi, sağlam zemin, denize bakmayan yön; beş saniye içinde aynı yere ikinci dönüş geriye bakar (`physics.js` `respawn`) |
| `assist-hint.js` | takılan oyuncuya kısa ve seyrek ipucu |
| `guide-net.js`, `guide-paint.js` | dilimli yol ağı ve arama; okların tek çizimlik boyası |
| `teslim-yol.js` | teslimat noktaları arasındaki sürüş yolu (m), teslimat süresi bundan hesaplanır. Elle yazılmaz: dünya değişince `node --import ./tools/node-assets.mjs dev/teslim-yol.mjs` (eskidiyse test söyler) |

Okları izletme: hedefi olan oyuncuya (görev, haritadaki işaret) `guide.lead(d)` yolun biraz ilerisini verir, `assist` oraya hafifçe kırar. Bilerek sapan ya da ters yöne asılan bırakılır; öneriler (`soft`) hiç kırmaz. Bu sürerken yol kenarındaki merdiven ve transferler ancak oklar o yana gidiyorsa çeker (`lines.road`). Seçilen transferde hedef, oyuncu havalanana dek kalkıştır; iniş yeri ondan sonra gösterilir. Yarışta yoldan kopan (`run.astray`) son geçtiği kapıya geri alınır, proda alınmaz.

Hız ve kenar (kolay): yardım yalnız bir nedenle fren yapar (su, viraj, yoldan kopma, durak); yokuşun verdiği hız 14,5 m/s'ye dek oyuncunundur (`FREE`). Fren insan gibidir: geç ve kararlı basar, işi bitince bırakır (`BRAKE`: 1 m/s fazlada başlar, 0,1'de biter; dakikada 50 kısa dokunuş yerine 14 uzun). Viraja giriş hızı lastiğin o zeminde tuttuğundan hesaplanır (`P.hold * 0.9`); viraj içinde fren 0,48'i geçmez, geçerse arka kayar. Pedal da vuruş vuruş: tepe hızının biraz altına düşünce basar, üstünde süzülür. Suyun üstünden geçen transfere hızı yetmeyecek oyuncu rıhtım kenarındaymış gibi durdurulur (`short`). Nedeni olan her sınır `cap()` ile girer: hem pedal hem fren ona uyar. Rıhtımın altındaki kayalık da su sayılır (`ledge`: oraya inen geri çıkamaz), kenarda sıkışan bisiklet dönmeden önce geri alınır, zıplayan da önünde yol bitiyorsa durabileceği yere iner (`assist-fly.js` `ahead`). Frenle duran bisiklet 6 saniye bekler, kıran ya da zıplayan hemen kalkar.

Yeni bir merdiven, transfer ya da dağ yolu eklenince hatlar kendiliğinden tanınır. `game/markers.js`: yerde tek renk kireç boya durur (kalkış oku, iniş işareti ve yanında zorluk çentikleri); bez yalnız oynanan ya da sıradaki önerilen hedefte açılır, yarış takı yalnız o yarış sürerken. Bezin altı en az 5 m'dir, takip kamerasını kesmez; direkler merdiven eksenlerinden ve yarış hatlarından uzağa dikilir (`onLine`). Kalıcı bayrak ekleme: manzara onlarla doluydu.

## Döngü: in, yukarı çık, in
Oyun hat hat oynanır: tepede yuvarlanarak başla, in, sonuç kartı, "Yukarı çık" ve sıradaki hattın tepesindesin. Kural: oyuncu Oyna'ya bastıktan bir iki saniye sonra yokuş aşağıdadır, hiçbir öneri yukarıyı göstermez, sürerken ekranda para konuşulmaz.

- **Hat** = kasabadaki ve dağdaki yarış (`races`), tepeden inenler. Sıra ve öneri `missions-lines.js`'te (`nextLine`: önce inilmemiş, sonra en kötü madalyalı; ilk üçü sabit: `tepedenLimana`, `dag_slalom`, `dag_sarikiz`). `rollPoint(id)` ilk kapının 7 m gerisi, 6,5 m/s; `fly(id)` geri sayımsız başlatır. İlk üç inişte kapı cezası ve "Kapı kaçtı" yazısı yoktur.
- **Oyna**: sürücü başlık filminde sıradaki hattın tepesinde bekler (`cinema.js` `still`), kararma olmadan kamera arkasına süzülür (`shots.js` `glide`). Aynı oturumda kaldığın yerden devam eder (`resumeAt`).
- **Dersler** (`lessons.js`): `hud.lesson` = 'steer' | 'hop' | 'trick'. Yazı yok; resmi kumanda tarafı çizer. Son ikisinde zaman ağırlaşır ve iş gerekirse kendiliğinden yapılır. Bir işi kendi yapan dersi görmez; bilinen ders `done['ders:…']`.
- **Final** (`finale.js`): koşu bitince bisiklet kendiliğinden durur, kart birazdan açılır. Hattın `sea` alanı varsa rampa, ağır çekim, yan plan, suya giriş. Rampaya 12 m yandan gelen de yardımla ortaya alınır. Suda yardım da fizik adımı da çalışmaz (`step` false).
- **Ağır çekim**: `main.js` `frame(real)` içinde tek çarpan (ders ile finalin yavaş olanı): fizik, sürücü, iz ve toz, takip kamerası, görevin süresi ve canlılar aynı `dt`'yi alır. Girdi, ses, arayüz, dersler ve kamera çekimleri (`shots.js`) gerçek zamanla işler.
- **Fiş** (`ui/kart.js`): `result` olayının yazdığını gösterir, kendi hesabı yoktur. İlk 0,45 saniyede dokunuş sayılmaz (sürerken basılı parmak kartı geçmesin), sonra büyük düğme her an basılır; sayım bitmeden de.
- **Kese** (`missions-purse.js`): kombo, transfer, simit ve kilometre taşı parası sürerken yazılmaz, birikir: koşunun sonunda kartta satır satır, serbest sürerken durunca tek yazıyla ödenir. Bir kombodan en çok bir kez para çıkar.
- **Öneri** (`missions-aim.js`): serbest sürerken 40-250 m önde, aşağıda ya da aynı kotta olan iş. Aşağıda iş kalmayınca ya da 6 m rakımın altında `hud.lift` dolar: yukarı çık. Yavaşlamadan (3 m/s) çıkmaz.
- **Teslimat** da iniştir: simitçi tepede, garajın önündedir (`places.simitci`); kapılar yukarıdan aşağıya sıralanır, biri hep aşağı mahallededir (`planDelivery`). Sürelerin yol tablosu `teslim-yol.js` (`dev/teslim-yol.mjs` yazar).
- **Ekonomi** tek yerde: `missions-econ.js` (hat, madalya, transfer, kombo, bölge, teslimat) ve `missions-data.js` (kilometre taşları, hediyeler), sürüşün kuruşları `missions-ride.js` `RIDE_PAY`. Dünya verisinde ödül yazmaz. Hedef: ilk bisiklet üç dört hatta, kapalı kask ikide, dükkânın tamamı saatler sonra; `tests/missions-economy.test.mjs` ve `dev/feel-olcum.mjs para` bakar.
- Yeni hat eklerken: `node --import ./tools/node-assets.mjs dev/feel-olcum.mjs ilk` hepsini acemi robotla baştan sona iner; bitmeyen ya da düşüren hat orada görünür. `tests/ilk-oturum.test.mjs` aynısını denetler.

## Ekranlar ve kayıt
- **Kurallar.** Ekranda en çok sekiz şey ve bir sarı düğme olur. Bir yerin fotoğrafı, haritası ya da kesiti varsa onu anlatan cümle yazılmaz. Yapılamayan işin düğmesi durmaz, yerine nedeni yazılır ("7. seviyede açılır"). Her şeyin tek adı vardır: hat, meydan, transfer, simit teslimatı, altın simit, hedef; hatta "Yukarı çık", öbür yerlere "Git".
- **Ölçü.** Bütün boylar `rem`'dir; kök yazı ekrandan hesaplanır (`style.css` `html`), her boyda aynı düzen kalır. En dar sınama 640x320. Basılan yer en az 48x48 px.
- **Asıl iş hep aynı yerde.** Başlıkta "Sür", molada "Devam", sonuçta "Yukarı çık" (madalya gelmediyse "Bir daha") ekranın sağ alt köşesinde, sağ başparmağın altındadır: sarı `.ok`, eni `--yan`. Öteki yollar mavi emaye `.levha`, hesap, dil, ayar, ana ekran ve çık sağ üstte `.simge` (48 px), geri sol üstte `.geri`. Yeni ekran bu dört parçadan kurulur.
- **Yazı ve hareket.** Beş boy: `--y1` açıklama, `--y2` gövde ve düğme, `--y3` levha ve başlık, `--y4` ekranın adı, `--y5` derece. İki süre: `--kisa` (120 ms) durum değişir, `--orta` (180 ms) bir şey yerine oturur; hiçbir düğme canlandırmanın bitmesini beklemez.
- **Oyunun adı** `ui/logo.js`: `tools/arayuz/logo.py` yazı tipinden üretir, elle değiştirilmez. Yükleme ekranına `tools/build.mjs` `opening` koyar; yükleme resmi `assets/acilis.webp` başlığın ilk karesidir (`dev/acilis-foto.mjs`), bisiklet, sürücü ya da basamaklar değişince yeniden çekilir.
- **Basma** (`ui.js`): düğme parmak değdiği karede renk değiştirir ve ses çıkarır (`bas` sınıfı); kayan listede 60 ms bekler ki kaydırma basma sayılmasın.
- **Fotoğraflar** (`assets/foto`, 15 kare, 79 KB) oyunun içinden çekilir: `dev/ui-foto.mjs`. Yeni hat ya da meydan eklenince oraya kadrajı yazılır.
- **Garaj** (`ui/garaj.js`) `SLOTS` üzerinden kendiliğinden dolar. Yeni bölmenin sözü `VERB`/`WORN`, sürüşte neyi değiştirdiği `DIFF` tablosuna bir satırdır.
- Oyunun üstüne açılan ekranlarda (mola, harita, görevler, ayarlar) dünya uyur: sahne saniyede bir çizilir. Sahneyi menü ardındayken değiştiren kod `wake()` çağırmalıdır, yoksa değişiklik en geç bir saniye sonra görünür (`main.js` `frame`).
- **Başlık filmi** (`game/cinema.js`): `HERO` üç merdivende duran sürücü, `JUMPS` arada gösterilen transferler. Transferin adı `world/town-data.js` ile aynı olmalıdır, bilinmeyen ad sessizce atlanır (`tests/ui-cizim.test.mjs` denetler). Sür deyince 160 ms perdeyle hattın başına kesilir. Film boyunca görev işaretleri (`isaretler`) çizilmez (`main.js` `signs`): 9 bin üçgen, ağır bisikletle de bütçede kalır.
- `ui/padlayout.js` kumandanın yerini hesaplar (sağ/sol el, basit/klasik, çentik payı); Ayarlar, Diğer, Kontroller'deki resim de aynı hesabı çizer. Öbür levhalara çarpmamalı: `node dev/ui-tour.mjs` çakışanı ve taşanı yazar.
- Yer değiştirme isteği `bus.emit('goto', { stop } | { x, y, z, yaw })` ile gider, ışınlamayı `main.js` yapar.
- Kaydın sürümü `store.js` `SAVE_VERSION`; kaydın biçimi ya da bedava parçalar değişince artar, eski kayıt `MIGRATE` adımlarından geçer (2: beş adımlı öğretici kalktı, yolu değişen "Tepeden Limana"nın derecesi ve hayaleti gitti, madalyası durur; başlangıç kıyafeti yenilendi). Para, eşya, madalya ve para harcanarak seçilmiş hiçbir şey hiçbir adımda eksilmez. `savecode.js` ile gelen eski kod da aynı yoldan geçer.
- **Kaldığı yerden dönüş** (`ui/donus.js`): Android arkadaki sayfanın ekran kartı bağlamını geri alabilir ya da sayfayı kapatabilir. Köşelerin kopyası tutulmadığı için (`core/release.js`) dünya yerinde kurtarılamaz: durum yazılır, sayfa yenilenir, açılış başlığa uğramadan "Mola"da ve aynı yerde açılır. Yazılan: yer, yön, hız, denenen bisiklet ve süren görev (`main.js` `ride`, `missions.keep()`/`load()`; havadayken kalkış yeri, denizdeyken kıyı). Yeni bir görev türü eklenince koşusu `keep()` ile durumunu verir, `load(s)` ile geri alır; `tests/donus.test.mjs` ve `tests/missions-play.test.mjs` denetler. İki dakikada üç kez koparsa kendiliğinden yenilemez, düğme gösterir.
- `game/savecode.js` kaydı tek satırlık koda çevirir (`JF1.<base64>.<sağlama>`, hayalet ve ayarlar dışında). `store.adopt` okunanı süzer: bilinmeyen parça ya da bozuk sayı kayda giremez. Android'de `core/native.js` aynı kaydı kabuğa da yedekler.

## Yarıştaki rakipler (`game/rivals.js`, `rivals-cast.js`, `rivals-data.js`)
Her yarışta beş rakip (düşük ayarda üç) oyuncuyla iner: Juno, Dex, Moss, Zola, Kit. Çizimleri `others.js`'indir (`source`), sesleri `audio/company.js`'indir (en yakın iki kişinin lastiği ve cırcırı, sağdan soldan). Ayar: Settings, More, Races.

- **Kayıt** `assets/yaris.bin` (150 KB): `dev/rakip.mjs` usta robota her hattı on kadar hızda, zıplayarak ya da düzgün indirir; saniyede on örnek ve iki yandaki boşluk yazılır. Duvara dayanan iniş seçilmez: araç köşeyi bulur, sonraki inişler orada önceden yavaşlar. Yarıştan önce tarayıcının kendi çözücüsü ayrı iş parçacığında açar, bir yarışın inişleri ilk istendiğinde çözülür. Hatlar değişince `tests/rakip.test.mjs` söyler: `node --import ./tools/node-assets.mjs dev/rakip.mjs [yarış]`.
- **Sıra madalyadır.** İlk üç rakibin sınırı altın, gümüş, bronz süresidir; dördüncünün daha geniş, beşincinin yoktur. Oyuncunun varacağı süre kestirilir: sınırın altındaysa rakip hemen arkasında, üstündeyse önünde bitirir. Hemen öndeki, farkın yarısı kadar önde gider: gözden kaybolmaz ama oyuncu hızlandıkça sınırına iner, altın yine altındır. Madalyayı yalnız oyuncunun saati verir.
- **Yakınlık:** kayıt en çok birkaç yüzde hızlı ya da yavaş oynar, havada oynamaz (arkada görülmeyen hariç), hattın son üçte birinde yakınlık payı yoktur. En güçlü rakip önden çıkar ve hattın yarısını geçene dek az ileride kalır; altından hızlı inen onu ikinci yarıda yakalar. Oyuncu durur ya da düşerse rakipler belirgin yavaşlar: sıra bitişte de gözle görülendir, yalnız kıl payı farkta liste madalyaya uyar. Arkada görülmeyen rakip daha çabuk yetişebilir ya da başka kayda geçer.
- **Kimse kimsenin içinden geçmez:** rakip geniş yerde yana açılır, dar yerde arkada bekler, kaçamıyorsa arkaya düşer. Oyuncuya hiç dokunmaz.
- Listeden yarış ışıkla (üç kırmızı, yeşil; rakipler tepki süresi kadar geç, bacakla hızlanarak çıkar; yeşilde zıplayan iyi çıkar), "Yukarı çık" ve Oyna yuvarlanarak başlar. İlk inişte rakip yoktur, çizimleri de yüklenmez.
- Odadaki arkadaşlarla yarış aynı göstergeyi kullanır: `game/race-room.js`, docs/ONLINE.md.
- Bedeli: orta ayarda en çok 6 çizim ve 15 bin üçgen, düşükte 4 ve 6 bin; karar karede 0,1 ms.

## Bütçe
| kademe | çizim | üçgen | gölge |
|---|---|---|---|
| low | ≤ 80 | ≤ 140 bin | dünya gölgesi tek doku okuması; sürücünün gölgesi güneşin tersine uzanan yumuşak bir leke, iki tekerin değdiği yerde koyu birer leke (`life.js`) |
| mid | ≤ 120 | ≤ 260 bin | aynısı + sürücü ve bisiklet için küçük gölge haritası (inince ve düşünce sürücüyle gider, `view.fallen`; geride kalan bisikletin altına leke konur) |
| high | ≤ 420 | ≤ 1 milyon | iki kademeli gölge haritası |

Orta telefon 60, zayıf telefon 30 kare. Kare başına çöp üretme yok (Vector3'leri ve dizileri yeniden kullan). `quality = {level, shadows, shadowSize, dpr, px, foliage:0..1, far}`.
- Eşyanın uzak hâli (`kit-props.js`, `kit-plants.js`): `far: true` diyen türün `build(S, far)`'ı elle yontulmuş sade sürümü de verir (`far2`: en uzaktaki, `far === 2`); ötekilerinki `kit-lod.js` ile türetilir. Türetirken ince ayak, direk ve tel düşer: uzaktan eksik görünecek eşyaya `far` yazılır.
- Patika uçları (`mountain-mesh.js`) yuvarlak burunla 12 cm toprağa gömülür, yan etekler ışığını araziye karıştırır. Havada kesilen uç (köprü önü, kütük ya da taş yüzlü boşluk, masa dudağı) `seal()` ile dik toprak yüze döner ve arazinin 15 cm altına iner; bu yüz yalnız çizilir, fizik `g.solid` köşelerini alır. Çakışık iki yüz bırakma: telefonda titrer; ya biri çizilmez ya da birkaç milimetre ayrılır.
- Hatların derisi `mountain-skin.js` içindedir (hat başına renk, cilalı çizgi, viraj duvarının kili, ot sınırı `fringe`), pürüzü ve kıyısı `mountain-rough.js` içinde (kaya bahçesi, kökler, viraj kütükleri, bant, yön tahtaları, slalom kapıları, ikiz slalomun ocak taşları ve flamaları `quarryDress`). Hattın iki yanındaki uzun çam koridorları `nature.js` "Uzun çam koridorları"ndadır. Yer boyası (`markers.js`) toprakta dar ve soluk kireçtir (`LIME`), taşta yağlı boya. Taş ve kök çizildiği üçgenle çarpışır; yüzler yukarı bakacak sırada verilir, ters sıra hem ekranda hem fizikte görünmez olur. Ot sınırındaki tutamlar `nature.js` "Toprağın ot sınırı"ndadır. Resim: `dev/harita/dag-foto.mjs`.
- `world/lod.js`: durağan ağlarda üçgenler kalından inceye dizilir, uzakta yalnız dizinin başı çizilir (`LodSet`, `drawRange`). `userData.lod` taşıyan ağın `drawRange`'ine başka yerden dokunma.
- `Batch.flush(scene, mats, quality)`: hücre başına tek ağ, tek malzeme (`mats.uber`, doku dizisi). Yeni opak malzeme `materials.js` katman listesine eklenir.
- Araziler (`terrain.js`): fizik en yakın kademeyle birebir aynıdır; uzak kademeler yalnız görüntüdür.
- high'da yakın gölge haritası 72 m, her kare; uzak harita (`shadow.camera.userData.uzak`) 90 m yol, ışınlanma ya da saat değişiminde, yakın haritadan ayrı karede tazelenir.
- `createBike` / `createRider` `{quality, game:true}`: oyun içi sadeleştirilmiş ağ; vitrin bu seçeneği vermez.
- Harita çizgi çizgi çizilir: `ui/pafta-veri.js` evleri, bahçeleri, merdivenleri, yolları, eş yükselti eğrilerini ve hatların kesitini 8 KB'de taşır. Kasaba, dağ ya da arazi PLANI değişince `node --import ./tools/node-assets.mjs tools/arayuz/pafta.mjs` (unutulursa `tests/ui-cizim.test.mjs` söyler). Büyük harita, köşedeki küçük harita, moladaki ve görevlerdeki parçalar aynı çizeri kullanır (`ui/pafta.js`, `ui/parca.js`). Eski hazır resim (`world/map-image.js`, `world/minimap.js`, `harita.webp`, `tools/harita.mjs`) artık kullanılmaz.

## Deneme
`node tools/preview.mjs dev/<ad>.js .preview/<ad>.png --size 960x600 --views 4` modülü başsız Chromium'da çizer; PNG'yi Read ile aç ve GÖZLE değerlendir. Saf mantık için `tests/*.test.mjs` + `npm test`. Sürüş hissi `tests/his.test.mjs`'tedir: merdivende kazanılan hız, tekerin basamağa değişi, bedenin canlılığı, inişin ölçeği, kameranın kesilmeyişi. Robot sürücülü sınama tek yolculuğa bakmasın: başlangıçtaki 30 cm sonucu değiştirir; birkaç yolculuğun ortalamasını ya da ortancasını denetle. Kendi dev/test dosyalarına modül adınla başlayan adlar ver.

Derlenmiş oyunu başsız tarayıcıda sınayan araçlar (`node tools/play.mjs <betik> --size 844x390 --touch --q mid [--url dosya.html]`):
| betik | ne ölçer |
|---|---|
| `tools/perf.mjs` | sabit bakışlarda çizim ve üçgen, sürüşte JS süresi ve çöp |
| `tools/hitch.mjs --part dongu\|kasaba\|dag\|ekran` | takılan her kare ve nedeni |
| `dev/ui-foto.mjs` | arayüzün fotoğraflarını oyunun içinden çeker |
| `dev/ui-touch.mjs`, `dev/ui-flow.mjs`, `dev/ui-play.mjs`, `dev/ui-perf.mjs` | parmakla kullanım, ekran akışı, arayüzün yükü ve kare başına DOM yazması |
| `dev/life-play.mjs` | kasabalılar ve araçlar oyun içinde |
| `dev/duyarlik.mjs` | telefon çiplerinin 16 bit `mediump` hesabı görüntüyü bozuyor mu (`--mesa`) |

Kendi başına çalışanlar: `node tools/load-profile.mjs` (açılışın dökümü), `node dev/ui-tour.mjs` (bütün ekranlar, altı ekran boyu), `node dev/ses-olcum.mjs` (seslerin yüksekliği; telefonun küçük hoparlöründe hangisi duyulmaz), `node tools/android/webview.mjs` (Android kabuğunun benzetimi), `node --import ./tools/node-assets.mjs dev/feel-olcum.mjs kasaba --level kolay` (sürüş kolaylığı), `node --import ./tools/node-assets.mjs dev/kamera-olcum.mjs hepsi` (sürücü ne kadar görünüyor, kamera ne kadar sıçrıyor; `kesik`: dakikada, eğimi 1,5 dereceden ya da sürücüye göre yüksekliği 20 cm'den çok değişen kare). Başsız tarayıcı yazılım GPU'su kullanır: milisaniyeler yalnız kıyas içindir.
