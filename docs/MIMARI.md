# Junior Freeride: mimari ve modül sözleşmeleri

Ege'de yamaca kurulu bir kasabada açık dünya freeride bisiklet oyunu. Tarayıcıda çalışır (masaüstü + telefon), harici model/doku/ses dosyası YOKTUR: her şey kodla üretilir. three r186, düz JavaScript ES modülleri, tek dosyalık `index.html` çıktısı (`npm run build`).

Dil: oyundaki tüm metinler, yorumlar ve hata mesajları **Türkçe** (doğru ç ğ ı İ ö ş ü). Kod adları İngilizce.

## Sanat yönü
Geç öğleden sonra Ege ışığı. Kireç beyazı ve sarı kesme taş (Sarımsak taşı) duvarlar, kiremit çatılar, mavi/yeşil panjurlar, begonvil, turkuaz deniz, zeytin ve kızılçam. Stilize ama ölçüler gerçek: kapı 2.1 m, kat 3 m, basamak 0.15-0.18 m, tekerlek 0.7 m.
Palet: kireç `#fbf7ee`, sarı taş `#d8b886`, kiremit `#c8502b`, emaye tabela mavisi `#1747a6`, deniz `#12a0a8`, begonvil `#c72a78`, güneş `#ffc629`, gece `#14202b`.
Arayüzün dili: mavi emaye sokak tabelaları (beyaz yazı, ince beyaz kontur, köşe vidaları), kiremit ve güneş sarısı vurgular. Mor degrade, neon, cam efektli kart, emoji ikon YOK.

## Eksenler
Metre, y yukarı, +x doğu, -z kuzey (dağ), +z güney (deniz). `yaw` = `Object3D.rotation.y`; ileri yön `(sin yaw, 0, cos yaw)`. Modeller +z'ye bakar; **+x modelin SOLUDUR**. yaw artınca sola döner.

## Ortak dosyalar (sahibi: ana geliştirici, başkası DEĞİŞTİRMEZ)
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
Her katı görselin çarpışma karşılığı olmalı ve ikisi milimetrik örtüşmeli. Çarpışması olmayan duvar ya da görünmez duvar hatadır.

## Dünya modülleri
Kurulum sırası `world/index.js`'te. Her bölge modülü (`town.js`, `mountain.js`):
- `plan()` → `{ mods:[{bounds, fn(x,z,y)→y}], surfaces:[{bounds, fn(x,z)→malzeme|null}], avoid:[fn(x,z)→bool] }`. Arazi 2 m hücrelidir: dik kenarları arazi ile değil duvar kutusuyla yap (araziyi duvarın arkasında 0.3-0.5 m alçak tut, üstünü kaplama kutusu/yüzeyle ört). plan() ucuz ve belirlenimci olmalı.
- `build(ctx)` → aşağıdaki listelerin kendi bölgesine ait kısmı. ctx: `{scene,batch,ground,quality,mats,kit,plans}`. Durağan geometri `batch` ile; tekrarlı ağaç/çim gibi şeyler InstancedMesh ile (parça parça, görüş elemesi çalışsın).
Bölge sınırları ve sabit bağlantı noktaları: `REGIONS`, `GATES`.

Dönen veri:
- `spawn {x,y,z,yaw}` (town), `places {shop, garage, shuttle, cafe, summit, park, harbor...: {x,y,z,yaw,name}}`
- `transfers [{id,name,desc,difficulty:1-5,reward, from:{x,y,z,yaw,w,d}, to:{x,y,z,yaw,w,d}, minSpeed}]`: `from` son temas kutusu (kalkış), `to` ilk temas kutusu (iniş), y yüzey yüksekliği. Transfer: bir merdivenden/terastan/çatıdan diğerine boşluğu atlayarak geçmek. Hız ve mesafe yukarıdaki formülle hesaplanıp DOĞRULANMIŞ olmalı ve iniş sonrası en az 8 m kaçış alanı olmalı.
- `races [{id,name,desc,points:[{x,y,z,yaw,w}],times:{gold,silver,bronze}}]` 12-30 m aralıklı kapılar
- `scoreZones [{id,name,x,y,z,r,target:{bronze,silver,gold}}]`, `deliveries [{id,name,x,y,z}]`, `simit [{x,y,z}]` (toplanabilir altın simit), `zones [{name,x,z,r}]` (mahalle adları)
- `walkPaths [[{x,y,z},...]]` yaya rotaları (kaldırım/meydan), `carPaths [{closed,points:[{x,y,z}]}]`, `shuttleStops [{id,name,x,y,z,yaw}]`
- `update(dt, view)` isteğe bağlı; `view={camera, player, time}`.

### `world/kit.js`: `createKit({scene,batch,ground,quality,mats})`
Bütün parçalar hem çizer hem çarpışma ekler. `y` taban yüksekliği. Dönüşlerde yaw, ön cephe yerel +z.
- `house({x,y,z,w,d,floors,yaw,seed,roof:'gable'|'hip'|'flat',wall:'plaster'|'stoneWall',color,foundation=1.5,shop:null|{sign,awning},balcony,ridge:'x'|'z',plain:[] })` → `{eaveY,ridgeY,topY}`. `plain`: 'front','back','left','right' cephelerinden penceresiz istenenler. Beşik çatı `ground.addProfile` ile üstünde sürülebilir, düz çatı teras olur (parapet 0.0 ya da 0.25 m; `parapet` seçeneği).
- Şehir eşyaları: `lamp bench planter pot bin cafeTable umbrella stall crate barrel bollard railing wall arch fountain well tree(kind) car scooter boat net sign streetSign clockTower windmill kiosk pergola laundry cable awning flag shuttleVan ramp(woodKicker) container billboard`. Hepsi `kit.ad({x,y,z,yaw,...})`. `railing({from:[x,y,z],to:[x,y,z],h=0.9})`, `wall({from,to,h,t,mat,cap})`, `kicker({x,y,z,w,d,h,yaw,curve})` (ahşap rampa, +z yönünde yükselir), `streetSign({x,y,z,yaw,text})` (mavi emaye tabela, gerçek Türkçe yazı).
- `kit.flush()` instance'ları sahneye ekler, `kit.update(dt,view)` bayrak/çamaşır sallar.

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
- Sürüş: `p = {dt, mode:'ride', bike, crouch:0..1, fore:-1..1 (+ öne), lean, steer, grounded, airTime, speed, pedaling, sprint, brake, trick:null|{id,k:0..1}, look:rad, impact:0..1, idle}`. Eller/ayaklar `bike.points`'e IK ile oturur.
- Hareket (`trick.id`) pozları: `barspin tailwhip nohander superman cancan nofoot tabletop xup onehand`. `k` uzanma miktarı. barspin'de eller, tailwhip'te ayaklar bırakılır.
- Yürüme: `mode:'walk'`, `walk:{speed, run, turn, grounded, vy}`; orijin iki ayak arası.
- `startRagdoll({matrix:Matrix4 (AÇ dünya), vel, spin, bike})` sonrası `group` sahne köküne taşınmış ve matrisi birim kabul edilir; `updateRagdoll` → `{settled, x,y,z (leğen)}`.

## Oyuncu durumu (physics çıktısı, herkes okur, kimse yazmaz)
`player = {mode:'ride'|'walk'|'crash', pos:Vector3, vel:Vector3, yaw, pitch, lean, speed, grounded, airTime, height, mat, onStairs, brake, pedaling, steer, crouch, charge, trick, spin, flip}`

## Olaylar (`bus`)
`takeoff {pos,vel,yaw}`, `land {pos,from,airTime,dist,drop,impact,quality:'perfect'|'clean'|'sketchy',tricks:[{name,points}],score}`, `crash {pos,impact,reason}`, `trick {id,name,points}`, `combo {items,total,mult,state:'add'|'bank'|'lost'}`, `respawn`, `mount {on}`, `transfer {id,name,reward,first}`, `simit {found,total}`, `money {amount,total,why}`, `level {level}`, `buy {id}`, `equip {id,slot}`, `zone {name}`, `checkpoint {i,n,time}`, `mission {state:'start'|'win'|'fail',id,name,medal,time,reward}`, `toast {text,sub,kind:'info'|'good'|'bad'}`, `ui {name:'click'|'open'|'close'|'error'|'buy'}`, `setting {key,value}`.

## `game/store.js`: `createStore(bus)`
`{ data, buy(id)→{ok,reason}, equip(id), owned(id), money(n,why), xp(n), setting(k,v), save(), reset() }`. `data = {v,money,xp,level,owned:[],loadout,done:{},best:{},found:[],stats:{},settings:{quality,sound,music,sens,invert,cam,hour}}`. localStorage erişimi try/catch içinde; yoksa bellekte çalışır.

## `game/missions.js`: `createMissions({scene,world,ground,store,bus})`
`{ list, active, update(dt,player), start(id), abort(), hud()→objective|null, blips()→[{x,z,type,label}], prompt(player)→{text,run()}|null }`. Dünya içi işaretler (kapı, ışık sütunu yerine boyalı bayrak/tak), yarış, transfer listesi, puan bölgesi, simit teslimatı, altın simit toplama, başlangıç öğretici zinciri.
`objective = {title, sub, time, progress:0..1, x, y, z}`.

## `ui/ui.js`: `createUI({root, store, bus, input, actions, missions, world, map})`
`{ update(hud), open(name), close(), screen, loading(p,text) }`. Ekranlar: `title pause shop garage map missions settings`. `hud = {mode, speed (km/h), grounded, airTime, combo, money, level, xpK, zone, prompt, objective, player:{x,y,z,yaw}, blips, charge, camYaw, touch}`. `map={canvas,x0,z0,x1,z1}` kuşbakışı görsel.
`actions = {play, resume, respawn, setMarker, gotoMarker, travel(stopId), startMission(id), abortMission, preview(loadout|null), focus(slot)}`. Satın alma/kuşanma `store` ile.
Dokunmatik kontrol DOM'u arayüzündür ve `input.touch = {steer:-1..1, pitch:-1..1, pedal, brake, jump, trick:null|id}` alanına yazar; anlık eylemler `input.press('interact'|'dismount'|'respawn'|'marker'|'goto'|'camera'|'map'|'pause'|'bell')`.
### `ui/showroom.js`: `createShowroom({renderer, quality})`
`{ setLoadout(l), focus(slot), drag(dx,dy), zoom(d), update(dt), render(), resize(w,h), setInset({left,right,top,bottom}) }`: dükkân/garaj arka planı; bisiklet ve sürücü döner platformda.

## `audio/audio.js`: `createAudio(bus)`
`{ unlock(), update(dt,{player,view,paused}), setVolume(k,v), play(name) }`. Tamamı WebAudio sentezi.
## `world/life.js`: `createLife({scene,world,ground,quality,mats})`
`{ update(dt, {player,camera,time}) }`: yayalar, kediler, martılar, araçlar, tekneler. Bisiklet yaklaşınca kaçışırlar.

## Tuşlar
W/↑ pedal, S/↓ fren, A D/← → yön, Boşluk (basılı tut-bırak) zıpla, Shift çömel/pompa, havada W/S takla, A/D spin; J tailwhip, K barspin, L superman, U ellersiz, I can-can, O tabletop, P x-up; E etkileşim, F bisikletten in/bin, R kalk/geri dön, T işaret koy, G işarete dön, C kamera, M harita, Esc duraklat, B zil.

## Bütçe
Orta telefon 30+ fps: karede low 160 çizim / 250 bin üçgen, mid 260 / 500 bin, high 420 / 1 milyon (gölgeler dahil, en kötü görüş), doku ≤ 1024², başsız yükleme ≤ 7 s, kare başına çöp üretme yok (Vector3'leri yeniden kullan). `quality = {level:'low'|'mid'|'high', shadows:bool, shadowSize, dpr, foliage:0..1, far}`.

Bütçeyi tutan düzen:
- `world/lod.js`: durağan ağlarda üçgenler kalından inceye dizilir, uzakta yalnız dizinin başı çizilir (`LodSet`, `drawRange`). Eşikler `PIXEL`. `userData.lod` taşıyan ağın `drawRange`'ine başka yerden dokunma.
- `Batch.flush(scene, mats, quality)`: hücre başına tek ağ, tek malzeme (`mats.uber`, doku dizisi). Yeni opak malzeme `materials.js` katman listesine eklenir.
- Araziler (`terrain.js`): fizik en yakın kademeyle birebir aynıdır; uzak kademeler yalnız görüntüdür.
- Gölge: yakın harita 72 m, her kare; uzak harita (`shadow.camera.userData.uzak`) 90 m yol, ışınlanma ya da saat değişiminde, yakın haritadan ayrı karede tazelenir. Hareketli gövdeler ve küçük eşya uzak haritaya girmez. low'da gölge yok, sürücünün altında yumuşak leke var.
- `createBike` / `createRider` `{quality, game:true}`: oyun içi sadeleştirilmiş ağ; vitrin bu seçeneği vermez.
- `world/minimap.js`: `renderMap()` hemen döner; karolar başlık ekranında `step()` ile, kalanı oyuna girerken `finish()` ile çizilir.
- Kare içinde nesne ve dizi üretme: `main.js` `hud`, `bp`, `rp` nesnelerini yeniden kullanır.

## Deneme
`node tools/preview.mjs dev/<ad>.js .preview/<ad>.png --size 960x600 --views 4` modülü başsız Chromium'da çizer; PNG'yi Read ile aç ve GÖZLE değerlendir. Saf mantık için `tests/*.test.mjs` + `npm test`. Kendi dev/test dosyalarına modül adınla başlayan adlar ver.
