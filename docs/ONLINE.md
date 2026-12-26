# Birlikte sürüş: sunucu ile oyunun anlaşması

Oyun internetsiz ve hesapsız eskisi gibi çalışır. Sunucu yalnız birlikte sürmek, hesabı başka telefona taşımak ve listeler içindir. Kurulumu ve bakımı `server/README.md` anlatır; bu belge sunucuyu ve oyunun ağ yanını (`src/net`) yazan içindir.

- Fizik her telefonda kendi hesabıdır. Sunucu durumları iletir, denetler, oda, hesap ve dereceleri tutar. Sürücüler birbirine çarpmaz.
- Sunucu haritayı bilmez. Hattın tanımı oyundan gelir (`courseOf`), dereceler tanımın özetine yazılır: harita değişince sunucu yenilenmez, yolu değişen hattın listesi baştan başlar.
- Oyuncuya görünen söz sunucuda yoktur; kod gider, oyun kendi dilinde söyler (en altta "Nedenler"). Serbest yazılan tek şey addır.
- Ortak dosyalar: `src/net/codec.js` (ikili durum, sabitler, hazır sözler, `courseOf`), `src/net/clock.js` (sunucunun saati, odanın günü).

| Dosya (`server/src`) | İşi |
|---|---|
| `main.js`, `app.js` | açılış, kapanış, ayarlar; parçaları birleştirir |
| `play.js` | WebSocket bağlantısı: tanıtma, hız sınırı, yavaş ve ölü hat |
| `rooms.js`, `race.js` | odalar, vuruş, yer tutma; odadaki yarış |
| `http.js`, `pages.js` | JSON API; durum, gizlilik ve hesap silme sayfaları |
| `accounts.js`, `names.js` | misafir, hesap, oturum, şikâyet; ad kuralları ve süzgeç |
| `saves.js`, `scores.js` | bulut kaydı; dereceler ve basamaklar |
| `db.js`, `limits.js`, `refusal.js` | veritabanı, kovalar ve adres, geri çevirme |
| `helper.js`, `yonet.js` | ayrı iş parçası (disk, takılma bekçisi); sahibin komutları |

Yerelde açmak: `npm run sunucu` (kapı 8080, veritabanı `junior.db`). Sınamalar: `tests/online-*.test.mjs`. Yük ölçümü: `server/yuk.mjs`. Kurulum dosyası: `node server/derle.mjs`.

## Bağlantı
`wss://sunucu/ride`. İlk ileti `hello` olmalıdır (8 saniye içinde); belirteç adreste değil iletide gider. Yazılı iletiler JSON'dur, `t` adıdır, en çok 4096 bayttır.

Bağlantı kopunca oyuncunun yeri 45 saniye durur; `away` yollayıp gidenin (kodu başka uygulamadan yollamaya çıkmıştır) 10 dakika. Oyun `hello` iletisine `back: true` koyarsa eski odasına, eski yerine döner. Yer kalmamışsa yalnız `hello` gelir; oyun odayı `join` ile kodundan bulur. `bye` nedeni `restart` ise sunucu yenileniyordur: birkaç saniye sonra yeniden bağlanıp `join { code, again: true, open, hour }` yollanır, ilk gelen odayı aynı kodla kurar, ötekiler oraya düşer.

Aynı hesap ikinci telefonda bağlanınca birincisi `bye elsewhere` alır ve **kendiliğinden yeniden bağlanmaz**, yoksa iki telefon birbirini sonsuza dek atar.

### Oyundan sunucuya
| `t` | Alanlar | |
|---|---|---|
| `hello` | `v` PROTOCOL, `map`, `token`, `wear`, `back` | `map`: haritanın sürümü, en çok 16 işaret. Yalnız aynı `map` olanlar bir odaya girer. |
| `quick` | `not`, `hour` | En kalabalık açık odaya girer, yoksa açar. `not`: bu kodlu oda olmasın ("başka oda"). `hour`: oda açılırsa günün saati. |
| `create` | `hour` | Özel oda. |
| `join` | `code`, `again`, `open`, `hour` | |
| `leave` | | Odadan çıkar, bağlı kalır. |
| `wear` | `wear` | Bisiklet ve giysi. Kısa adlar, renkler, sayılar; en çok üç kat iç içe, 64 parça, 1200 bayt. Boşluklu yazı geçmez. |
| `call` | `k` | Hazır söz: `CALLS[k]`. |
| `away` | `on` | Oyun arka planda. O sırada durum yollanmaz ve gelmez. |
| `race` | `course` | Yarış önerir: `courseOf(race)`. |
| `race-in`, `race-pass`, `race-go`, `race-out` | | Katıl, şimdi değil, beklemeden başlat (öneren), bırak. |
| `gate` | `i`, `ms`, `fine` | Yarışta geçilen kapı (0 başlangıç). |
| `end` | `ms`, `fine` | Bitiş. `ms`: başlangıç anından (`at`) beri sunucu saatiyle geçen + `fine`. `fine`: kaçan kapıların cezası. |

### Sunucudan oyuna
| `t` | Alanlar | |
|---|---|---|
| `hello` | `me { id, name, guest }`, `now`, `online` | |
| `room` | `code`, `open`, `seat`, `hour`, `at`, `now`, `tick { every, at }`, `riders`, `race`, `back` | Girilen oda. `seat` kendi yeri (0-15). |
| `in` | `r { s, id, name, wear, away, lost }` | Gelen ya da değişen sürücü: `s` yerindeki kart bütünüyle bununla değişir (geldi, koptu, döndü, giysisini ya da adını değiştirdi). |
| `out` | `s`, `why` | Yeri boşaldı: `left` ya da `lost`. |
| `call` | `s`, `k` | |
| `name` | `name` | Adını sunucu değiştirdi (kayıt ya da şikâyet). |
| `race` | `race` (ya da `null`), `why` | Yarışın son hâli, aşağıda. |
| `gate` | `s`, `i`, `ms` | Yarışta biri kapıdan geçti. |
| `no` | `to`, `why`, `wait` | `to` isteği geri çevrildi. |
| `bye` | `why` | Bağlantı kapanıyor. |

`id` oyuncunun değişmeyen kimliğidir: gizlenen oyuncular telefonda bununla tutulur, şikâyet bununla edilir.

### Durum (ikili)
Biçimi `codec.js`'tedir: 26 bayt, saniyede en çok 12 kez. Dururken `still` bayrağıyla bir kez, sonra iki saniyede bir yollanır. Oda saniyede 12 kez vurur; o ana dek gelen durumlar tek iletide gider. 120 metreden uzaktaki sürücünün durumu dörtte bir sıklıkta gelir, değişmeyen hiç gelmez.

Gecikmeyi azaltan ayrıntı: odanın vuruşu `(saat - tick.at) % tick.every == 0` anındadır. Durumunu vuruştan `rtt / 2 + 15` ms önce yollayan telefon odada ortalama 40 ms daha taze görünür.

Telefonun hattı yavaşsa sunucu durumu biriktirmez, atlar. Oyun da `socket.bufferedAmount` büyükse durum yollamasın.

### Saat ve gün
`createClock()`: bağlanınca 100 ms arayla dört `ping()`, sonra beş saniyede bir. `clock.now()` sunucunun saatidir (ms); durumların `t`'si, yarışın `at`'i ve odanın günü onunla okunur. Odanın günü `hourAt(room.hour, clock.now() - room.at)`; oyun bunu `env.setHour(saat, true)` ile saniyede bir uygular, odadan çıkınca `env.setHour(null)`.

### Yarış
`race { id, phase, by, gates, until | at, riders }`. `by`: önerenin yeri. `riders`: `{ s, id, name, g, ms, fine, end, out, best, rank }`; `g` geçtiği son kapı, `end` bitirdi, `out` neden bitirmedi (`left` bıraktı, `lost` koptu, `time` süre doldu, `void` sonuç inandırıcı değil), `best` kendi rekoru, `rank` dünyadaki sırası.

1. `open`: katılım 30 saniye sürer; odadaki herkes yanıtlayınca ya da öneren `race-go` deyince beklenmez. Kimse gelmezse `race: null, why: 'alone'`.
2. `count`: başlangıç `at` anındadır, 6 saniye sonra. Oyun oyuncuyu başlangıca koyar, sayar.
3. `run`: herkes kendi telefonunda iner. Birinci bitince ötekilere 45 saniye ya da birincinin süresinin yarısı kalır (uzun olan).
4. `done`: `riders` sonuç sırasındadır. Yeni yarış önerilebilir.

Yarışın ortasında kopan sürmeye devam eder; dönünce `room.race` ile yarışın son hâlini alır. Bitirmiş ama `end` iletisi yolda kalmışsa (kendi satırında `end` yoksa) oyun onu yeniden yollar.

## HTTP
JSON. Oturum `Authorization: Bearer belirteç`. Hata `{ error: neden, … }` ve uygun durum kodu; `slow` yanında `wait` (sn) gelir. Belirteç yalnız bir kez verilir, telefonda saklanır.

| İstek | Gövde → yanıt |
|---|---|
| `POST /api/guest` | → `{ token, id, name, guest }`. Oyuncu birlikte sürmek isteyince, bir kez. |
| `GET /api/me` | → `{ id, name, guest, steps, locked, save: { rev, at, money, time } \| null }` |
| `POST /api/name` | `{ name }` → kart |
| `POST /api/register` | `{ name, password }` → kart + `code` (kurtarma kodu, bir kez gösterilir) |
| `POST /api/login` | `{ name, password }` → kart + `token`. Misafirin belirteciyle yollanırsa misafirin dereceleri hesaba geçer, misafir silinir, açık bağlantısı `bye account` alır: oyun yeni belirteçle bağlanır. |
| `POST /api/recover` | `{ name, code, password }` → `token`, yeni `code`; açık bütün oturumlar kapanır |
| `POST /api/password` | `{ old, password }`; öbür telefonlar çıkar |
| `POST /api/logout`, `POST /api/delete` | silmede `{ password }` (misafirde gerekmez) |
| `GET /api/save` | → `{ rev, at, money, time, save }` ya da 404 `none` |
| `PUT /api/save` | `{ base, save }` → `{ rev, at, money, time }`. `base`: telefonun son gördüğü `rev` (hiç yoksa 0). Tutmuyorsa 409 `conflict` ve `save`: sunucudakinin `rev`, `money`, `time` değerleri. Oyuncu telefondakini seçerse o `rev` ile yeniden yollanır. En çok 400 KB, art arda 8, sonra 15 saniyede bir. |
| `POST /api/ride` | `{ course }` → `{ ride }`: tek başına inişin başı |
| `POST /api/ride/end` | `{ ride, ms, fine }` → `{ ms, record, rank }`. Her başlangıcın tek sonucu olur; telefon çekmiyorsa 15 dakika içinde yollanabilir. |
| `POST /api/board` | `{ course, of: 'room' }` → `{ top: [{ id, name, v }], of, me: { v, rank } }`. `of` verilmezse dünya (ilk 50); `v` ms |
| `POST /api/steps` | `{ total, time }` → basamak listesi. Oyunun saydığı toplam basamak ve toplam sürüş süresi (sn). |
| `POST /api/board/steps` | `{ of }` → aynı biçim; `v` basamak |
| `POST /api/report` | `{ id, why: 'name' \| 'cheat' }` |
| `GET /health` | → `{ ok, version, up, riders, rooms }` |
| `GET /privacy`, `GET /delete`, `GET /` | Mağazaların istediği gizlilik ve hesap silme sayfaları, küçük durum sayfası |

## Oyunun ağ yanı (`src/net`)
Oyunun geri kalanı yalnız `openNet(...)`'i çağırır (`index.js`, `main.js`'te `net`, araçlarda `__game.net`). Sunucu adresi yoksa `null` döner: katman yüklenmez, dinleyici kurulmaz, ekranlar birlikte sürüşü göstermez (`if (net)`). Adres varken de oyuncu birlikte sürmek isteyene ya da hesabı olana dek tek istek çıkmaz.

Adres: `src/net/config.js` `SERVER` ya da derlerken `ONLINE=wss://sunucu.adresi npm run app` (`tools/build.mjs` de okur). Denemek için kayda yazılır: `store.data.net = { server: 'ws://127.0.0.1:8080' }`, kaydet, yeniden yükle. Şifresiz adres yalnız kendi bilgisayarında geçer.

| Dosya | İşi |
|---|---|
| `index.js`, `config.js` | kapı; adres, haritanın sürümü (`mapOf`) |
| `online.js` | oda, sürücüler, hazır söz, yarış iletileri, kendi durumunu yollama |
| `line.js`, `clock.js` | tek WebSocket hattı: kurar, yoklar, aralığı açarak yeniden dener; sunucunun saati |
| `account.js`, `api.js`, `cloud.js` | kimlik ve hesap; HTTP; bulut kaydı |
| `remotes.js`, `pose.js`, `codec.js` | gelen sürücünün akıtılması; giden durum; ikili biçim |
| `wear.js`, `words.js` | giysi ve bisiklet tanımı; nedenlerin cümlesi |

Ekranların kullandığı:
- `net.enter({ t: 'quick' | 'create' })`, `enter({ t: 'join', code })`, `leave()`, `net.phase` (`off`, `busy`, `in`, `back`), `net.room`, `net.weak` (bağlı ama veri akmıyor), `net.look()` (sunucu ayakta mı, kaç kişi). Olaylar `bus` `'net'`: listesi `online.js`'in başında.
- `net.riders` (yer → sürücü): `{ s, id, name, wear, look, away, lost, hidden, call, track }`. Çizen her karede `r.track.view`'i okur: codec alanları + `speed`, `fresh` (ışınlandı, yaylar sıfırlansın), `hidden`; `r.track.shown` 0..1 saydamlık. Giysi `loadoutOf(r.wear)`; `r.look` değişince yeniden giydirilir. `r.track.behind(5)`: yanına gitmek için gerçekten geçilmiş bir yer. Koordinat gövdenin değil `P.pos`'un yeridir; yürüyenin bisikletinin yeri gelmez; `xup` gidonu `k * 2,5` döner (avatar.js gibi).
- `net.call(k)`, `net.hide(id, on)`, `net.others()`; yarış: `net.send({ t: 'race', course: courseOf(race) })`, `net.gate(i, fine)`, `net.finish(fine)`, `net.race`, `net.mine()`. Bitiş yolda kalırsa hat dönünce kendisi yeniden yollar.
- `net.account`: `me { id, name, guest, token, out }` (`out`: hesabın oturumu düşmüş, girmesi istenir), `register`, `login`, `recover`, `password`, `rename`, `logout`, `remove`, `report`. Hiçbiri atmaz: `{ ok, error, … }`; söz `sentence(error, yanıt)`.
- `net.cloud`: `'net' { what: 'conflict', phone, cloud }` gelince bir kez sorulur, `cloud.choose('phone' | 'cloud')`; `{ what: 'cloud', taken: true }`: kayıt buluttakiyle değişti. `{ what: 'cloud', old: true }`: buluttaki kayıt daha yeni bir oyunun, bu sürüm ona dokunmaz (Update the game).

Bilinmesi gerekenler:
- Hareket 110-420 ms (olağan hatta 150 dolayında) geriden akar. Durum gelmeyince çeyrek saniye hızıyla ve dönüşüyle sürer, sonra yavaşlar, 1,7 saniyede kaybolur. Duran sürücü iki saniyede bir yazar.
- Kareler `createBeat` saatiyle okunur (`clock.js`): ölçülen saat kareden kareye 0-10 ms oynar, sürücüyü 5-10 cm titretirdi. Kımıldayan bir şeyi `clock.now()` ile çizme.
- Hat 7 saniye susarsa kopmuş sayılır; daha kısa susmada bağlantı korunur, o sürede durum yollanmaz. Kopunca 0,4 saniyeden 15 saniyeye açılan aralıkla denenir; beş dakika dönemeyen odadan çıkar.
- Başlık filminde (`demo`) durum yollanmaz: odaya giren ama sürüşe geçmeyen oyuncu listede vardır, haritada yoktur.
- Bulut: iki telefonda birden ilerlenmişse sorulur; yalnız bir dakikadan az kazançsız sürüş ilerleme sayılmaz. Alınan kayıt menüde yerleşir, sürerken değil.

Sınamalar: `online-oyun` (hareket, giysi, adres), `online-hat` (gerçek sunucuya karşı oda, kopma, yenilenme, kapıda geri çevirme, saçma iletiler), `online-bulut` (hesap, kayıt). Tarayıcısız oyun ve kesilebilen ağ: `tests/online-oyuncu.mjs`.

## Öteki sürücülerin çizimi (`src/game/others.js`)
Yalnız `net` varsa yüklenir (`main.js`, araçlarda `__game.others`); ilk odaya girişte hazırlanır: gölgelendiriciler ve paketlerin uzak düzeyi o sırada açılır, sürerken program derlenmez.

| Kademe | Kim | Ne |
|---|---|---|
| tam | en yakın iki (low: bir) kişi, 15 m içinde | oyuncununkiyle aynı bisiklet ve beden (3 çizim). Yalnız oyuncu dururken ya da menüdeyken kurulur; o ana dek uzak ağ görünür, 5 m'den bile sırıtmaz |
| uzak | herkes (low 60, mid 95, high 150 m) | `models/far-model.js`: bisikleti, kaskı, giysisiyle tek ağ, tek çizim, 2900 üçgen (low 1900), 32 m'den sonra 1000. `lod 1` modelden kurulurken türetilir (`models/simplify.js`); parçalar değişince elle yapılacak iş yoktur. Yeni gelen, kendi giysisi kurulana dek (yavaş telefonda saniyeler) başlangıç donanımının ortak ağıyla görünür (`stand`) |
| işaret | modelin görünmediği yerde | ad levhası, 60 m'den sonra yerinin renginde iğne |

- Duruş `game/other-pose.js`: `track.view`'i `bike.update` ve `rider.update`'e çevirir (avatar.js'in kardeşi). Hattan gelmeyen krank, teker, yük ve düşen beden burada yürür. 15 m içinde teker gerçek basamağa oturur (`wheels.js`). Kare başına en çok 2 + 4 kişinin duruşu hesaplanır, herkesin yeri her karede akar.
- Kameranın önüne giren, oyuncunun içinden geçen ya da hattı kopan sürücü uzak ağla saydam çizilir (`clear`): arkadan gelen arkadaş yolu kapatmaz.
- `game/other-tags.js`: adlar, iğneler ve hazır sözlerin çizimleri tek çizimdir; levhalar üst üste binmez, aynı anda en çok sekiz ad yazılır (ötesi iğne), duvar arkasından da görünür. Yerin rengi `SEAT_COLOR` haritalarda ve listelerde de kullanılır. Söz çizimleri `ui/calls-art.js` `drawCall(g, k, x, y, s)`: düğmeler de bunu çizsin.
- Tek kişilik yarış da bunu kullanır: `others.source({ room, seats, riders })` sürücüleri başka yerden verir, `source()` odaya döner; biri girip çıkınca `bus.emit('net')`. Şekli dosyanın başında yazar.
- `others.marks` (`hud.others`): `{ x, y, z, yaw, color, name }`; köşedeki harita (kareden taşan kenarda küçük durur) ve büyük harita (ayrı tuval, pafta yeniden çizilmez) okur; menüde de akar. Başlık filminde sürücüler ve adları görünmez (`update`'in üçüncü sözü). Gölge lekeleri `view.others` ile `life.js`'in tek çizimindedir.

## Nedenler
Oyunun söyleyeceği İngilizce kaynak metin önerisiyle. Bilinmeyen neden: "Something went wrong. Try again."

| Kod | Anlamı | Söz |
|---|---|---|
| `name_short`, `name_long`, `name_chars` | 3-16 harf ya da rakam değil | Use 3 to 16 letters or numbers |
| `name_rude` | süzgece takıldı | Choose another name |
| `name_taken` | alınmış ya da çok benzeri var | That name is taken |
| `name_locked` | şikâyetle sıfırlandı, `until` | You can change your name again on {date} |
| `pass_short`, `pass_weak` | 8 harften kısa; çok kolay | At least 8 characters / Too easy to guess |
| `wrong` | ad, parola ya da kod yanlış | Wrong name or password |
| `slow` | çok sık, `wait` | Too many tries. Wait a little. |
| `auth` | oturum geçmiyor | misafirse yenisi sessizce alınır; hesapsa Log in again |
| `banned` | uzaklaştırıldı, `until` | You cannot play online until {date} |
| `version` | PROTOCOL başka | `v` büyükse Update the game, küçükse The server is being updated |
| `busy` | sunucu dolu | The server is full. Try again soon. |
| `no_room`, `full`, `map` | oda yok; dolu; haritanın sürümü başka | No room with this code / The room is full / Your friend has another version of the game |
| `race_on`, `no_race`, `late`, `not_yours`, `alone` | yarış sürüyor; yok; kaçtı; öneren başkası; kimse gelmedi | A race is already on / … / No one joined |
| `restart`, `idle`, `elsewhere`, `account`, `logout`, `deleted`, `flood`, `bad`, `server` | bağlantının kapanma nedenleri ve iç hatalar | `idle`: You were away for a while. `elsewhere`: Your account is open on another phone. Kalanı sessiz |
| `odd`, `none`, `conflict`, `registered`, `guest`, `big` | sonuç inandırıcı değil; yok; kayıt çakıştı; zaten hesap; misafirde parola yok; çok büyük | sessiz ya da oyunun kendi akışı |

## Sınırlar ve denetim
Durum: haritanın çok dışı atılır, saati 2,5 saniyeden çok şaşan durum o ana çekilir. İleti: saniyede 4 yazılı (birikimi 24), beş saniyede 600'den çok ileti bağlantıyı kapatır. İki saniyede bir yoklanır; yanıtı 2,5 saniye geciken telefona durum yollanmaz, 12 saniye susan kopmuş sayılır. 15 dakika kımıldamayan çıkarılır.

Derece: süre başlangıçtan beri geçenden uzun olamaz, altın süresinin 0,45'inden ve hattın uzunluğu / 22 m/s'den kısa olamaz. Basamak: saniyede en çok 25. Bunlar açık hileyi keser, ustaca yazılmış sahte bir oyunu kesmez: fiziği telefon hesaplıyor.

Parola scrypt (N 65536, 64 MB), sırayla; belirteç ve kurtarma kodu özet olarak durur. Giriş denemesi ad ve adres başına dakikada bir (birikimi 8). Adresler yalnız bellektedir, hiçbir dosyaya yazılmaz.
