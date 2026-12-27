# Birlikte sürüş: sunucu ile oyunun anlaşması

## Oyuncu nasıl kullanır
1. Başlıkta (ya da molada) **Çevrimiçi**'ye bas. Kurulacak bir şey yok, sunucuyu oyun kendisi bulur.
2. **Birlikte sür**: açık şehre girersin, orada o an kim varsa birliktesiniz. Çevrendekileri görürsün, uzaktakiler haritada noktadır. **Arkadaşlara yeni oda**: yalnız kodu bilen gelir; **Arkadaş çağır** kodu ve bağlantıyı WhatsApp ya da başka bir uygulamayla yollar. Arkadaşın bağlantıya basar ya da beş harfi yazıp **Katıl** der.
3. Odadaki resmine basınca adını değiştirirsin. Arkadaşının resmine basınca **Yanına git** dersin.
4. **Yarışı başlat**: odadaki herkes yan yana dizilir, 3 2 1, aynı anda kalkılır. Başka hat için hattın yanındaki **Değiştir**. Katılmak istemeyen **Ben yokum** der. Sonuçta **Bir daha** ya da **Sırada bu olsun** yenisini başlatır. Yabancıların da olduğu açık odada herkese önce sorulur.
5. Odayı kuran odanın sahibidir: günün saatini ve havayı yalnız o seçer (oda sayfasında **Oda ayarları**), herkes aynı göğü görür. O giderse sahiplik en eski sürücüye geçer. Açık şehirde kimse seçmez, saat da hava da akar.
6. Sürerken duraklat düğmesinin yanındaki el resmi hazır sözleri açar.
7. **Hesap** istersen: ad ve parola yeter, ilerlemen başka telefona gelir. Bir kez gösterilen kurtarma kodunu yaz.
8. Kendi sunucun varsa: Çevrimiçi sayfasında altta **Sunucu**'ya bas, adresini yaz, **Bağlan** de.

## Anlaşma
Oyun internetsiz ve hesapsız eskisi gibi çalışır. Sunucu yalnız birlikte sürmek, hesabı başka telefona taşımak ve listeler içindir. Kurulumu ve bakımı `server/BENIOKU.md` anlatır; bu belge sunucuyu ve oyunun ağ yanını (`src/net`) yazan içindir.

- Fizik her telefonda kendi hesabıdır. Sunucu durumları iletir, denetler, oda, hesap ve dereceleri tutar. Sürücüler birbirine çarpmaz.
- Sunucu haritayı bilmez. Hattın tanımı oyundan gelir (`courseOf`), dereceler tanımın özetine yazılır: harita değişince sunucu yenilenmez, yolu değişen hattın listesi baştan başlar.
- Oyuncuya görünen söz sunucuda yoktur; kod gider, oyun kendi dilinde söyler (en altta "Nedenler"). Serbest yazılan tek şey addır.
- Ortak dosyalar: `src/net/codec.js` (ikili durum, sabitler, hazır sözler, `courseOf`), `src/net/clock.js` (sunucunun saati, odanın günü).

| Dosya (`server/src`) | İşi |
|---|---|
| `core.js` | evden bağımsız yarı: parçaları birleştirir; aşağıdaki kuralların hepsi |
| `main.js`, `app.js`, `node.js` | Node'daki ev: açılış, kapanış, ayarlar; HTTP ve WebSocket'i düz değerlere çevirir |
| `bulut/src/isci.js`, `depo.js`, `gun.js` (`server/bulut`) | Cloudflare'deki ev (aşağıda "Bulut") |
| `play.js` | WebSocket bağlantısı: tanıtma, hız sınırı, yavaş ve ölü hat |
| `rooms.js`, `race.js` | odalar, sahibi ve göğü, vuruş, yer tutma; odadaki yarış |
| `city.js` | açık şehir: çevre, ızgara, haritanın noktaları, orada kurulan yarışlar |
| `http.js`, `pages.js` | JSON API; durum, gizlilik ve hesap silme sayfaları |
| `accounts.js`, `names.js` | misafir, hesap, oturum, şikâyet; ad kuralları ve süzgeç |
| `saves.js`, `scores.js` | bulut kaydı; dereceler ve basamaklar |
| `passes.js` | arkadaş odasının yeri ve otuz günlük oda geçişleri (aşağıda "Oda geçişi") |
| `purchases.js`, `apple.js` | mağazada ödenen Coin'in ve oda geçişinin makbuzu; App Store'un imzası (aşağıda "Satış") |
| `schema.js`, `db.js`, `limits.js`, `refusal.js` | veritabanının adımları, Node'daki dosyası, kovalar ve adres, geri çevirme |
| `helper.js`, `yonet.js`, `sahip.js` | ayrı iş parçası (disk, takılma bekçisi); sahibin komutları (`sahip.js` iki evde ortak) |
| `tasi.js`, `kilit.js` | bütün verinin bir evden ötekine taşınması; yedeğin parolası |

Yerelde açmak: `npm run sunucu` (kapı 8080, veritabanı `junior.db`). Sınamalar: `tests/online-*.test.mjs`; `SUNUCU=bulut` ile aynı sınamalar bulut sunucusuna karşı koşar. Yük ölçümü: `server/yuk.mjs`. Kurulum dosyası: `node server/derle.mjs`.

## Bağlantı
`wss://sunucu/ride`. İlk ileti `hello` olmalıdır (8 saniye içinde); belirteç adreste değil iletide gider. Yazılı iletiler JSON'dur, `t` adıdır, en çok 4096 bayttır.

Bağlantı kopunca oyuncunun yeri 45 saniye durur; `away` yollayıp gidenin (kodu başka uygulamadan yollamaya çıkmıştır) 10 dakika. Oyun `hello` iletisine `back: true` koyarsa eski odasına, eski yerine döner. Yer kalmamışsa yalnız `hello` gelir; oyun odayı `join` ile kodundan bulur. `bye` nedeni `restart` ise sunucu yenileniyordur: birkaç saniye sonra yeniden bağlanıp `join { code, again: true, open, hour }` yollanır, ilk gelen odayı aynı kodla kurar, ötekiler oraya düşer.

Aynı hesap ikinci telefonda bağlanınca birincisi `bye elsewhere` alır ve **kendiliğinden yeniden bağlanmaz**, yoksa iki telefon birbirini sonsuza dek atar.

### Oyundan sunucuya
| `t` | Alanlar | |
|---|---|---|
| `hello` | `v` PROTOCOL, `map`, `token`, `wear`, `back`, `voice`, `sky`, `city`, `rooms`, `friends` | `rooms: true`: on altıdan kalabalık arkadaş odasını bilir (`pass` ve `size` iletileri, seyrek gelen durumlar); demeyen öyle odaya giremez (`map`). `map`: haritanın sürümü, en çok 16 işaret. Yalnız aynı `map` olanlar bir odaya girer. `voice: true`: ses iletilerini bilir ve dinler; demeyene (eski oyun) ses gitmez. `sky: true`: `sky` iletisini bilir; demeyene gök değişince odanın bütünü yeniden gider. `city: true`: açık şehri bilir; demeyen (eski oyun) 16 kişilik açık odalara girer. `friends`: en çok 32 kimlik, şehirde uzaktan da görmek istedikleri (`quick` ve `join` da taşır). |
| `quick` | `not`, `hour` | En kalabalık açık odaya girer, yoksa açar. `not`: bu kodlu oda olmasın ("başka oda"). `hour`: oda açılırsa günün saati. |
| `create` | `hour` | Özel (arkadaş) oda. Kaç kişilik olacağı istenemez, sunucu belirler. |
| `join` | `code`, `again`, `open`, `hour` | |
| `leave` | | Odadan çıkar, bağlı kalır. |
| `sky` | `hour` ya da `run: true` ya da `rain` | Yalnız odanın sahibi: saat bu değerde durur, yeniden akar, hava (`RAINS`: `auto`, `dry`, `rain`). Başkasına `not_owner`. |
| `wear` | `wear` | Bisiklet ve giysi. Kısa adlar, renkler, sayılar; en çok üç kat iç içe, 64 parça, 1200 bayt. Boşluklu yazı geçmez. |
| `call` | `k` | Hazır söz: `CALLS[k]`. |
| `away` | `on` | Oyun arka planda. O sırada durum yollanmaz ve gelmez. |
| `race` | `course`, `all` | Yarış önerir: `courseOf(race)`. `all: true` arkadaş odasında sormadan başlatır: odadaki herkes yarıştadır, `open` atlanır, hemen `count` gelir. Açık odada `all` sayılmaz, yabancı kimse yarışa çekilmez. |
| `hear` | `on` | Arkadaşların sesi duyulsun mu; sesi sıfıra indirene yollanmaz. |
| `race-in`, `race-pass`, `race-go`, `race-out` | | Katıl, şimdi değil, beklemeden başlat (öneren), bırak. |
| `gate` | `i`, `ms`, `fine` | Yarışta geçilen kapı (0 başlangıç). |
| `end` | `ms`, `fine` | Bitiş. `ms`: başlangıç anından (`at`) beri sunucu saatiyle geçen + `fine`. `fine`: kaçan kapıların cezası. |

### Sunucudan oyuna
| `t` | Alanlar | |
|---|---|---|
| `hello` | `me { id, name, guest }`, `now`, `online`, `pass` | `pass`: oda geçişi (yalnız `rooms: true` diyene), aşağıda "Oda geçişi". |
| `room` | `code`, `open`, `owner`, `seat`, `hour`, `at`, `hold`, `rain`, `now`, `tick { every, at, pack }`, `riders`, `race`, `back`, `voice`, `size`, `count` | Girilen oda. `size` kaç kişilik, `count` içinde kaç kişi var (kopup yeri tutulanlar da, sen de). `voice`: burada konuşulabilir (kodla girilen oda ve sunucunun hakkı yeterli). `seat` kendi yeri (0-15, geçişli odada 0-99). `pack`: telefonun bir iletiye koyacağı durum sayısı (kiralık sunucuda 1, bulutta 2). `owner`: sahibin yeri, açık odada -1. `hold`: saat duruyor. Şehirde ayrıca `city` (kaç kişilik), `n` (şehirdeki numaran); `seat` hep 0, `riders` yalnız çevren. |
| `sky` | `hour`, `at`, `hold`, `rain` | Odanın göğü değişti. |
| `owner` | `s` | Odanın yeni sahibi. |
| `size` | `size` | Arkadaş odası artık bu kadar kişilik: sahibi geçiş aldı, geçişi bitti ya da sahibi değişti. İçeridekiler kalır. |
| `pass` | `pass` | Kendi oda geçişin değişti (alındı, iade edildi). |
| `knock` | | Odan dolu olduğu için biri giremedi. Yalnız sahibine, yarım dakikada en çok bir kez; kim olduğu söylenmez. |
| `near` | `out: [yer]`, `in: [kart]` | Yalnız şehirde: çevrenden çıkanlar, girenler ve kartı değişenler. Yerler (1-24) sana özeldir. |
| `in` | `r { s, id, name, wear, away, lost }` | Gelen ya da değişen sürücü: `s` yerindeki kart bütünüyle bununla değişir (geldi, koptu, döndü, giysisini ya da adını değiştirdi). |
| `out` | `s`, `why` | Yeri boşaldı: `left` ya da `lost`. |
| `call` | `s`, `k` | |
| `voice` | `on` | Odanın konuşması kapandı ya da açıldı (günün hakkı). |
| `name` | `name` | Adını sunucu değiştirdi (kayıt ya da şikâyet). |
| `race` | `race` (ya da `null`), `why` | Yarışın son hâli, aşağıda. |
| `gate` | `s`, `i`, `ms` | Yarışta biri kapıdan geçti. |
| `no` | `to`, `why`, `wait` | `to` isteği geri çevrildi. `join` için `full` yanında `size` ve `count` vardır. |
| `bye` | `why` | Bağlantı kapanıyor. |

`id` oyuncunun değişmeyen kimliğidir: gizlenen oyuncular telefonda bununla tutulur, şikâyet bununla edilir.

### Durum (ikili)
Biçimi `codec.js`'tedir: 26 bayt, saniyede en çok 12 kez. Dururken `still` bayrağıyla bir kez, sonra iki saniyede bir yollanır. Oda saniyede 12 kez vurur; o ana dek gelen durumlar tek iletide gider. 120 metreden uzaktaki sürücünün durumu dörtte bir sıklıkta gelir, değişmeyen hiç gelmez.

Bir iletide `pack` durum gider; kalkış ve duruş beklemez. Herkes 150 metreden uzaktaysa telefon dört vuruşta bir yazar (sunucu zaten fazlasını geçirmez); odada bakan yoksa yarım dakikada bir.

Gecikmeyi azaltan ayrıntı: odanın vuruşu `(saat - tick.at) % tick.every == 0` anındadır. Durumunu vuruştan `rtt / 2 + 15` ms önce yollayan telefon odada ortalama 40 ms daha taze görünür.

`DOTS` (yalnız şehirde, üç saniyede bir): şehirdeki herkesin numarası ve yeri, kişi başına altı bayt. Telefon yanındakileri ayıklar, ötekiler haritada nokta olur (`net/crowd.js`).

Telefonun hattı yavaşsa sunucu durumu biriktirmez, atlar. Oyun da `socket.bufferedAmount` büyükse durum yollamasın.

### Konuşma (ikili)
`VOICE` ve `VOICES`, biçimleri `codec.js`'te: 60 ms'lik Opus çerçeveleri (tek kanal, 20 kbit/s), üçü bir iletide, yaklaşık 400 bayt, konuşurken saniyede 5,6 ileti. **Susarken tek ileti gitmez.**
- Yalnız kodla ya da davetle girilen odada (`room.open` değil) ve yalnız o odaya. Açık odada yabancılar konuşamaz; bunu sunucu denetler. Sunucu olduğu gibi iletir: saklamaz, günlüğe yazmaz.
- Aynı anda en çok dört konuşan geçer (0,6 sn susanın sırası boşalır). Sürücü başına saniyede 8 ileti ve 4500 bayt; aşan sessizce atlanır. 1000 bayttan büyük ya da bozuk ses, bozuk durum gibi sayılır.
- Hattında 4 KB birikene, arka plandakine ve yedi saniye susana ses gitmez: yavaş hatta yer durumlarındır.
- Bulutta günün hakkının %55'i harcanınca konuşma kapanır (`gun.js` `TALK`), sürmek sürer; gün dönünce açılır.

### Saat ve gün
`createClock()`: bağlanınca 100 ms arayla dört `ping()`, sonra beş saniyede bir. Yarış sayımı başlayınca `line.sync()` üç soru daha sorar ve düzeltmeyi yumuşatmadan uygular: ışıklar her telefonda aynı anda yansın. `clock.now()` sunucunun saatidir (ms); durumların `t`'si, yarışın `at`'i ve odanın günü onunla okunur. Odanın günü `hourAt(room.hour, clock.now() - room.at)`; oyun bunu `env.setHour(saat, true)` ile saniyede bir uygular, odadan çıkınca `env.setHour(null)`.

### Yarış
`race { id, phase, by, gates, until | at, riders }`. `by`: önerenin yeri. `riders`: `{ s, id, name, g, ms, fine, end, out, best, rank }`; `g` geçtiği son kapı, `end` bitirdi, `out` neden bitirmedi (`left` bıraktı, `lost` koptu, `time` süre doldu, `void` sonuç inandırıcı değil), `best` kendi rekoru, `rank` dünyadaki sırası.

1. `open`: katılım 30 saniye sürer; odadaki herkes yanıtlayınca ya da öneren `race-go` deyince beklenmez. Kimse gelmezse `race: null, why: 'alone'`.
2. `count`: başlangıç `at` anındadır, 6 saniye sonra. Oyun oyuncuyu başlangıca koyar, sayar.
3. `run`: herkes kendi telefonunda iner. Birinci bitince ötekilere 45 saniye ya da birincinin süresinin yarısı kalır (uzun olan).
4. `done`: `riders` sonuç sırasındadır. Yeni yarış önerilebilir.

Yarışın ortasında kopan sürmeye devam eder; dönünce `room.race` ile yarışın son hâlini alır. Bitirmiş ama `end` iletisi yolda kalmışsa (kendi satırında `end` yoksa) oyun onu yeniden yollar.

### Açık şehir (`server/src/city.js`)
Tek haritada yüzlerce kişi. Kaç kişilik olduğu sunucunun ayarıdır (kiralık sunucuda `JF_CITY`, varsayılan 300, `junior sehir N`; bulutta `isci.js` `CITY`, 64; 16 ya da azı: şehir yok, açık oda 16 kişilik) ve oyuna `room.city` ile söylenir: sunucu değişince yeni sürüm gerekmez. Dolunca ikincisi açılır; gelen, arkadaşının olduğu şehre, yoksa en kalabalık olana girer.

- **Çevre.** Her telefona aynı anda en çok 24 kişi tanıtılır: önce arkadaşlar (kodlu odada birlikte sürdükleri) ve aynı yarıştakiler, sonra en yakınlar. Saniyede bir bakılır, sürücüler o saniyeye yayılır; en çok beş kişi değişir ve yanında olan biraz daha yakın olana yerini vermez, sınırda titremesin.
- **İş.** Herkes 32 metrelik ızgaradaki gözündedir. Bir bakışta en çok 96 kişiyle karşılaştırılır: bin kişi tek meydanda olsa da kişi başına iş aynıdır (`tests/online-sehir.test.mjs` ölçer).
- **Hat.** En yakın sekizin her durumu, ötekilerin üçte biri, 120 metreden uzağın dörtte biri gider. Telefon başına iniş 6 KB/sn dolayındadır, şehir büyüyünce artmaz (yalnız noktalar: 300 kişide 0,6 KB/sn).
- **Yalnız süren** de iki saniyede bir yerini yazar: sunucu kime yaklaştığını bilsin.
- **Yarış.** Hattın başındaki 90 metrede ve önerenin 60 metre çevresinde duranlar çağrılır, en çok 16 kişi; kimse yoksa `nobody`. Aynı anda birkaç yarış sürebilir. Katılmayan bir şey görmez.
**300 kişi neye mal olur** (26 Aralık, `server/yuk.mjs 300 --sure 300 --sehir hat | meydan`, beşer dakika; sürerler, kopup dönerler, yarışırlar, kayıt yollarlar. Gecikmeye internet yolu girmez, bilgisayar o sırada başka işlerle doluydu):

| | İşlemci (tek çekirdeğin) | Bellek | Telefon başına inen / çıkan | Toplam ağ | Görünme gecikmesi p50 / p95 / p99 |
|---|---|---|---|---|---|
| haritaya dağılmış | %11 | 157 MB | 5,4 / 0,8 KB/sn | 15 Mbit/sn | 48 / 100 / 127 ms |
| hepsi 60 metrelik meydanda | %12 | 164 MB | 6,5 / 0,8 KB/sn | 18 Mbit/sn | 49 / 89 / 100 ms |
| Caddy ile, `wss` (20 sn) | %12, Caddy %9 | 156 + 114 MB | 5,4 / 0,8 KB/sn | 15 Mbit/sn | 60 / 125 / 153 ms |

Üç kat pay ile: bir çekirdeğin %65'i, 1 GB'tan az bellek, 55 Mbit/sn. Trafik: dolu şehir saatte 7 GB, gece gündüz hiç boşalmasa ayda 5 TB, olağanı (ortalama üçte bir dolu) 1,7 TB. Öneri: **2 çekirdek, 4 GB (2 GB yeter), ayda en az 5 TB.** İşlemci sürücü sayısıyla düz artar, tek süreç tek çekirdektir: ikincisi Caddy, yedek ve sistem içindir.

- **Eskiyle uyum.** Şehri bilmeyen oyun yeni sunucuda 16 kişilik açık odaya girer; şehri bilen oyun eski sunucuda da öyle. İkisi de sınanır. Haritanın sürümü başka olanlar zaten aynı yerde süremez.

## HTTP
JSON. Oturum `Authorization: Bearer belirteç`. Hata `{ error: neden, … }` ve uygun durum kodu; `slow` yanında `wait` (sn) gelir. Belirteç yalnız bir kez verilir, telefonda saklanır.

| İstek | Gövde → yanıt |
|---|---|
| `POST /api/guest` | → `{ token, id, name, guest }`. Oyuncu birlikte sürmek isteyince, bir kez. |
| `GET /api/me` | → `{ id, name, guest, steps, locked, save: { rev, at, money, time, v } \| null }` |
| `POST /api/name` | `{ name }` → kart |
| `POST /api/register` | `{ name, password }` → kart + `code` (kurtarma kodu, bir kez gösterilir) |
| `POST /api/login` | `{ name, password }` → kart + `token`. Misafirin belirteciyle yollanırsa misafirin dereceleri hesaba geçer, misafir silinir, açık bağlantısı `bye account` alır: oyun yeni belirteçle bağlanır. |
| `POST /api/recover` | `{ name, code, password }` → `token`, yeni `code`; açık bütün oturumlar kapanır. Girişteki gibi: istek misafirin belirteciyle gelirse makbuzları, dereceleri ve açık odası hesaba geçer |
| `POST /api/password` | `{ old, password }`; öbür telefonlar çıkar |
| `POST /api/logout`, `POST /api/delete` | silmede `{ password }` (misafirde gerekmez) |
| `GET /api/save` | → `{ rev, at, money, time, v, save }` ya da 404 `none`. `v` kaydın sürümüdür: 4'ten küçükse `money` eski birimledir (100 eski Coin = 1 Coin). Sunucu çevirmez, oyun çevirir; bu yüzden yeni sunucu oyundan önce yüklenir |
| `PUT /api/save` | Yalnız hesap (misafire 409 `guest`). `{ base, save }` → `{ rev, at, money, time, v }`. `base`: telefonun son gördüğü `rev` (hiç yoksa 0). Tutmuyorsa 409 `conflict` ve `save`: sunucudakinin `rev`, `money`, `time`, `v` değerleri. Oyuncu telefondakini seçerse o `rev` ile yeniden yollanır. En çok 400 KB, art arda 8, sonra 15 saniyede bir. |
| `POST /api/purchase` | `{ id: ürün, token: mağazanın makbuzu, store }` → `{ receipt, pass? }`; oda geçişiyse `pass` yeni hâlidir. `store: 'apple'` App Store'un imzalı yazısıdır (en çok 16 KB), yoksa Google'ın makbuzu. Sunucu doğrular, hesaba yazar (misafire de). Aynı hesap yeniden sorabilir. 409 `used`, `unpaid`, `pending`, `test`; 503 `shop`. |
| `GET /api/purchases` | → `{ list: [{ id, receipt }], pass, sells }`, eskiden yeniye; iade edilenler listede yoktur. `sells`: bu sunucunun oda geçişi sattığı mağazalar (bedava bulutta hep boş), `google` ve `apple` |
| `POST /api/ride` | `{ course }` → `{ ride }`: tek başına inişin başı |
| `POST /api/ride/end` | `{ ride, ms, fine }` → `{ ms, record, rank }`. Her başlangıcın tek sonucu olur; telefon çekmiyorsa 15 dakika içinde yollanabilir. |
| `POST /api/board` | `{ course, of: 'room' }` → `{ top: [{ id, name, v }], of, me: { v, rank } }`. `of` verilmezse dünya (ilk 50); `v` ms |
| `POST /api/steps` | `{ total, time }` → basamak listesi. Oyunun saydığı toplam basamak ve toplam sürüş süresi (sn). |
| `POST /api/board/steps` | `{ of }` → aynı biçim; `v` basamak |
| `POST /api/wheelie` | `{ m, time }` → `{ v, rank, record }`. En uzun tek teker (tam metre). Bir önceki rekordan beri geçen zamana (ilk seferde `time`, sürüş süresi) 16 m/s ile sığmayan 422 `odd`. |
| `POST /api/board/wheelie` | `{ of }` → aynı biçim; `v` metre |
| `POST /api/report` | `{ id, why: 'name' \| 'cheat' }` |
| `GET /health` | → `{ ok, game: 'junior-freeride', protocol, version, up, riders, rooms, sells, used }`. `sells`: oda geçişi hangi mağazalardan alınabilir (boşsa oyunda satın al düğmesi çıkmaz). Oyun sunucuyu bununla tanır. `used`: yalnız bulutta, günün hakkının yüzde kaçı harcandı. |
| `GET /k/KOD` | Davet sayfası: Android'de oyunu o odada açar, oyun yoksa kodu gösterir. |
| `GET /privacy`, `GET /delete`, `GET /` | Mağazaların istediği gizlilik ve hesap silme sayfaları; `/` sunucunun çalıştığını ve adresini yazar, düğmesi oyunu açar (`juniorfreeride://k/?s=SUNUCU`). |

## Oyunun ağ yanı (`src/net`)
Oyunun geri kalanı yalnız `openNet(...)`'i çağırır (`index.js`, `main.js`'te `net`, araçlarda `__game.net`). Sunucu adresi bilinmese de `net` vardır (açılıştan sonra bir an `null`); oyuncu birlikte sürmek istemeden, hesabı ya da daveti yokken tek istek çıkmaz.

### Oyun sunucusunu nasıl bulur (`src/net/server.js`, ekranlara `net.server`)
Üç kaynak, bu sırayla; her biri kullanılmadan önce `/health` ile yoklanır, yanıt vermeyen atlanır:
1. **Yazılan:** oyuncunun "Server address" kutusuna yazdığı.
2. **Herkese açık dosya:** bu deponun kökündeki `online.json` (`{ "server": "" }`). Sahibi sunucuyu alınca yalnız bunu değiştirir, kurulu bütün oyunlar bulur. Yeri tek yerdedir: `config.js` `POINTER`, derlerken `POINTER=https://…`. Son görülen adres kayıtta durur; internet yoksa, dosya bozuksa ya da araya giren bir giriş sayfası çıkarsa o kalır. Dosyada adres boşsa sunucu kapanmış demektir, bilinen adres de unutulur. Dosya telefonda elle düzeltilir: kıvrık, eksik tırnak ve fazla virgül bağışlanır (`readPointer`).
3. **Derlenen:** `config.js` `SERVER` ya da `ONLINE=wss://sunucu.adresi npm run app`.

Yazılan adres dosyadakinin (dosya boşsa derlenenin) aynısıysa kutudan silinir, onunki sayılır: sahibi taşınınca o telefon da ötekilerle gider.

Ardından davetten öğrenilen adres gelir (bilinen başka sunucusu olmayan telefon için).

| `net.server` | |
|---|---|
| `state` | `idle` daha bakılmadı · `busy` bakılıyor · `on` sunucu yanıt verdi · `none` bilinen sunucu yok ("daha açılmadı") · `down` adres var, yanıt yok |
| `why` | `none`, `down` ve geri çevrilen `set` için neden (`none` yanında `net`: dosyaya ulaşılamadı, açılıp açılmadığı bilinmiyor): `typo` adres değil · `offline` telefonun interneti yok · `net` bilinen sunucu yanıt vermiyor · `silent` yazılan adreste yanıt veren yok · `other` orada başka bir site var · `restart` adresin kapısı (Caddy) açık, arkasındaki sunucu yenileniyor; kapı hata yanıtına da `access-control-allow-origin: *` koymalıdır, yoksa `other` sanılır · `version` (yanında `v`) sürüm tutmuyor · `''` |
| `address`, `name` | kullanılan `wss://…` adresi; ekranda gösterilecek kısa hâli (`ride.example.com`). Yoksa `''` |
| `from` | `typed`, `public`, `built`, `invite` ya da `''` |
| `typed` | oyuncunun kayıtlı adresinin kısa hâli ya da `''` (kutunun içi ve "Clear" düğmesi için) |
| `riders` | son yoklamada süren kişi sayısı |
| `find(again, quiet)` | Online ekranı açılınca çağrılır; `sunucu.js` açık durdukça 30 saniyede bir `find(true, true)` ile sessizce yine bakar. Aynı anda bir kez koşar, taze sonucu (1 dk) yeniden sormaz; `again: true` ("Try again") sorar. → `{ ok, why, … }` |
| `set(yazı)` | yazılan adresi yoklar. Tutarsa saklar ve ona geçer (odadaysa çıkar); tutmazsa hiçbir şey değişmez. → `{ ok, why, … }`; söz `sentence(why, yanıt)`. Boşluk, büyük harf, virgül, `http(s)://`, `ws(s)://`, kapı, davet bağlantısı bağışlanır |
| `clear()` | yazılanı siler, öbür kaynaklara döner. → `find` gibi |

Her değişimde bus `'net' { what: 'server' }`. `net.enter(...)` sunucuyu kendisi de arar: ekran `find`'ı beklemek zorunda değildir; bulamazsa `no` olayının nedeni `closed` (hiç sunucu yok) ya da yukarıdakilerdir. Atmaz, oyunun açılışını bekletmez.

Bilinen adres sürüş ortasında susarsa oyun dosyaya kendisi bakar; sahibi başka sunucuya geçmişse aynı oda koduyla oraya taşınır. Yazılan adreste ve davetle gidilen başka sunucuda bakmaz. Her sunucunun kimliği ayrı saklanır: başka sunucuya giden belirteç yoktur, eskisine dönen aynı adla döner. Yalnız herkese açık dosyanın gösterdiği iki sunucu arasında (sahibi aynıdır) belirteç de denenir: yedekten kurulan yeni sunucuda kimse yeniden giriş yapmaz.

### Davet
- `net.invitation()` → `{ code, link, text }` (odada değilse `null`): `text` paylaşılacak hazır söz, `link` `https://SUNUCU/k/KOD`. Düğme: `ctx.native.share(text)` → `'shared'` telefonun paylaş sayfası açıldı, `'copied'` panoya kondu (tarayıcı), `''` olmadı.
- Bağlantıya basan telefonda oyun açılır (`juniorfreeride://k/KOD?s=SUNUCU`), `main.js` onu `net.invited(link)`'e verir. Sunucu bilinenle aynıysa ya da telefon hiç sunucu bilmiyorsa oyun odaya doğrudan girer. Başka bir sunucuysa sorulur: `net.invite` `{ code, name }` olur ve bus `'net' { what: 'invite' }` gelir; ekran `name`'i göstererek sorar, `net.accept()` ya da `net.refuse()` çağırır. Davetle gelince arayüz `online` ekranını `'davet'` ile açar (`main.js` `arrive`); odaya girilince sürüş başlar (`ctx.ride()`).

### Arkadaşlarla yarış oyunda (`src/game/race-room.js`)
Ekran yalnız öneriyi yapar, gerisi kendiliğinden yürür: `ctx.act('raceTogether', id)` (`id`: `missions.list` içindeki `kind: 'race'` hatlardan biri; ekranlar aynı işi `ctx.missions` listesiyle resimli gösterebilir). Açık odada soru ekranı `net.send({ t: 'race-in' | 'race-pass' | 'race-go' })` yollar.

- `count` gelince hangi ekranda olursa olsun menü kapanır, katılanlar başlangıçta yan yana dizilir (yer, `race.riders` sırasıdır: her telefonda aynı), son üç saniye ışıklar yanar. Saat sunucunundur: telefon beklese, oyun ağırlaşsa da süre herkes için aynı akar.
- Yarışta sıra (`2/6`), kapıda en yakındakine fark, bitince sonuç kartında liste: yoldakiler `Still riding`, bırakanlar `Out`; ötekiler geldikçe liste yenilenir (`bus` `'table'`; `result.table` hep aynı dizidir, kart açılmadan gelen de içindedir). Karttaki `Again` aynı hattı odaya yeniden önerir. Kapıyı, cezayı ve bitişi bu dosya yollar, ekran yollamaz.
- Gösterge, tek kişilik yarışın rakipleriyle (`rivals.js`) aynıdır; "yarıştaki sürücüler"in biçimi `race-room.js`'in başındadır. Kayıtlı rakipler odada yarışmaz: her telefon onları kendi oyuncusuna göre sürer, sıra iki telefonda ayrı çıkardı.
- Yarış sürerken bağlantı koparsa yarış silinmez: oyuncu sunucunun son saatiyle bitirir, sıra gizlenir, sonuç kartı son bilinen listeyi gösterir. `Again` odasız kalınca tek başına yarışı açar.
- Madalya ve para yine oyuncunun kendi süresinden gelir.
- Sınama: `tests/yaris-oda.test.mjs` (iki, üç oyun ile sunucunun yarışı), gerçek sayfa ve sunucu: `dev/arkadas-yaris.mjs`.

### Ekranlar
Başlıkta ve molada **Online** hep vardır (`ctx.open('online')`). Ekranlar ağa kendileri dokunmaz: `net`, `net.account`, `net.scores`, `net.cloud` ve `together` (`game/birlikte.js`) üstünden konuşur, bus `'net'` olayında yeniden çizilir.

| Ekran | Dosya | |
|---|---|---|
| `online` | `ui/online.js` | sunucu yokken `sunucu.js`'in gövdesi; girişte birlikte sür, oda kodu, yeni oda; odada herkes yarış numarasının yerinde (numara herkeste aynıdır), konuşan levhasında belli olur, alt şeritte davet, sür, mikrofon (`ui/ses.js` `row`), sağ altta hat ve yarış. Zemin `ui/zemin.js` (`assets/oda.webp`). Sunucunun adresi alt şeritteki küçük düğmedir |
| `person` | `ui/kisi.js` | sürücü: yanına git, sesini kıs, gizle, şikâyet et. `open('person', '')` kendisi: adını değiştirir, hesap gerekmez |
| `racepick` | `ui/yarissec.js` | yarışılacak hattı fotoğrafından seç: `together.propose(hat)`. Yarış düğmesi de (`createRaceButton`) buradadır |
| soru levhası | `ui/davet.js` | açık odada biri yarış önerince her ekranın üstünde: katıl, şimdi değil; öneren beklemeden başlatabilir. Arkadaş odasında sayım sürerken altta: ben yokum |
| sonuç | `ui/kart.js` | tek başına yarışın kartı; `result.table.friends` ise sıra odanınki, düğmeler herkes için yeni yarış başlatır |
| `board` | `ui/liste.js` | hat başına dünya ve oda listesi, inilen basamak |
| `roomsize` | `ui/odayeri.js` | arkadaş odası kaç kişilik olsun, oda geçişi satın alma, kalan gün ("Oda geçişi") |
| `account` | `ui/hesap.js` | hesap aç, gir, kurtar, parola, çık, sil, gizlilik sayfası; misafir de sunucudaki adını ve sürelerini siler. Kurtarma kodu ekrandayken yarış başlarsa kod ilk sakin ekranda geri gelir, `Yazdım` denene dek |
| `saves` | `ui/kayitsec.js` | iki telefonda da ilerlenmişse hangisi kalsın. Başlıkta, molada, Online ve hesap sayfasında sorulur; geri dönene o açılışta bir daha sorulmaz |
| hazır sözler | `ui/sozler.js` | sürerken duraklatın yanındaki düğme, odada başkası varken |

Sürücülerin resmi `game/portre.js`'ten gelir (`ctx.act('portrait', wear)`): uzak model, kendi ışığıyla, bir kez çekilip saklanır. Yalnız menüdeyken çekilir: sürüş başlayınca yarım kalan iş bırakılır.

### Odadaki yarış (`game/birlikte.js`, `game/race-room.js`)
- Akış sunucunundur. `race-room.js` yarışı oyundaki yarışa bağlar: `count` gelince ekranlar kapanır, sürücü çizgide yerine konur, ışıklar ve 3 2 1 sunucunun saatiyle yanar, süre de o saatten okunur (molaya basan zamanı durduramaz). Sıra, kapı farkı ve sonuç listesi (`result.table`, bus `'table'`) oradan gelir.
- Arkadaş odasında yarış sorulmaz: **Yarışı başlat** (oda sayfası, mola) son yarışılan ya da sıradaki hattı herkes için hemen sayıma alır, hattın adına basmak (**Değiştir**) başkasını başlatır. Sayım sürerken ötekilerde **Ben yokum** düğmesi durur (`together.quit()`). Açık odada levha sorar, katılmak isteyen katılır.
- `birlikte.js` (`ctx.together`): `propose(hat)`, `quit()`, `next`, `last`, `busy`, `still`, `points(kimlik)`, `visit(sürücü)`, `spot(yer)`. Puan 10 8 6 5 4 3 …, odadan çıkana dek toplanır, ikinci yarıştan sonra sonuçta yazılır; her telefon kendisi sayar, sonradan gelen yalnız gördüklerini bilir.
- Yan yana yerler: yarışta `race-room.js`, öteki zamanlarda `game/apart.js` (odadaki yere göre). Aynı harita herkeste aynı yerleri verir, telefonlar konuşmaz. Odadayken bütün ışınlanmalar (`main.js` `beside`) buradan geçer.
- Bırakan kimseyi bekletmez. Yarış sürerken gelen odada kalır, birinin yanına gidip onunla inebilir, sayılmaz.
- Kimliği olan oyuncunun tek başına inişleri de dünya listesine yazılır (`net/scores.js`). Hiç birlikte sürmemiş oyuncudan istek çıkmaz.
- Üç gerçek sayfa ve gerçek sunucuyla deneme: `dev/uc-telefon.mjs`; sürüşteki, garajdaki ve moladaki oyuncunun 3, 2, 1 ve yeşil anlarını duvar saatiyle yazar.

Denemek için kayda yazılır: `store.data.net = { server: 'ws://127.0.0.1:8080' }`, kaydet, yeniden yükle. Şifresiz adres yalnız kendi bilgisayarında geçer.

| Dosya | İşi |
|---|---|
| `index.js`, `config.js` | kapı; adresin yazılışı, `POINTER`, haritanın sürümü (`mapOf`) |
| `server.js`, `invite.js` | sunucuyu bulma; davet bağlantısı |
| `online.js` | oda, sürücüler, hazır söz, yarış iletileri, kendi durumunu yollama |
| `line.js`, `clock.js` | tek WebSocket hattı: kurar, yoklar, aralığı açarak yeniden dener; sunucunun saati |
| `account.js`, `api.js`, `cloud.js`, `scores.js` | kimlik ve hesap; HTTP; bulut kaydı; listeler |
| `remotes.js`, `pose.js`, `codec.js` | gelen sürücünün akıtılması; giden durum; ikili biçim |
| `wear.js`, `words.js` | giysi ve bisiklet tanımı; nedenlerin cümlesi |

Ekranların kullandığı:
- `net.enter({ t: 'quick' | 'create' })`, `enter({ t: 'join', code })`, `leave()`, `net.phase` (`off`, `busy`, `in`, `back`), `net.room`, `net.weak` (bağlı ama veri akmıyor), `net.look()` (sunucu ayakta mı, kaç kişi). Olaylar `bus` `'net'`: listesi `online.js`'in başında. Odadan düşen oyuncu (günün hakkı, başka telefon, uzun ara, dönmeyen hat) `no` olayını `to: 'join'` ile alır; kendi çıkışında `to` boştur, ekran susar.
- `net.riders` (yer → sürücü): `{ s, id, name, wear, look, away, lost, hidden, call, track }`. Çizen her karede `r.track.view`'i okur: codec alanları + `speed`, `fresh` (ışınlandı, yaylar sıfırlansın), `hidden`; `r.track.shown` 0..1 saydamlık. Giysi `loadoutOf(r.wear)`; `r.look` değişince yeniden giydirilir. `r.track.behind(5)`: yanına gitmek için gerçekten geçilmiş bir yer. Koordinat gövdenin değil `P.pos`'un yeridir; yürüyenin bisikletinin yeri gelmez; `xup` gidonu `k * 2,5` döner (avatar.js gibi).
- `net.sky` (`{ hour, hold, rain, mine }`), `net.setSky({ hour } | { run: true } | { rain })`; `net.count` odada kaç kişi (şehirde çevrendekilerden çoktur), `net.dots` haritadaki noktalar.
- `net.call(k)`, `net.hide(id, on)`, `net.others()`; yarış: `net.send({ t: 'race', course: courseOf(race) })`, `net.gate(i, fine)`, `net.finish(fine)`, `net.race`, `net.mine()`. Bitiş yolda kalırsa hat dönünce kendisi yeniden yollar.
- `net.account` (`register` kimliği olmayana önce misafir açar: yeni sunucuda eski hesap yoksa oyuncu yenisini açabilir): `me { id, name, guest, token, out }` (`out`: hesabın oturumu düşmüş, girmesi istenir), `register`, `login`, `recover`, `password`, `rename`, `logout`, `remove`, `report`. Hiçbiri atmaz: `{ ok, error, … }`; söz `sentence(error, yanıt)`.
- `net.cloud`: `'net' { what: 'conflict', phone, cloud }` gelince bir kez sorulur, `cloud.choose('phone' | 'cloud')`; `{ what: 'cloud', taken: true }`: kayıt buluttakiyle değişti. `{ what: 'cloud', old: true }`: buluttaki kayıt daha yeni bir oyunun, bu sürüm ona dokunmaz (Update the game).

### Konuşmanın oyun yanı
| Dosya | İşi |
|---|---|
| `src/net/voice.js` | `net.voice`: mikrofon, Opus (WebCodecs), gönderme, çalma, yaşam döngüsü |
| `src/net/speech.js` | konuşma var mı: gürültünün 10 dB üstü ve insan sesi gibi titreşen ses kapıyı açar, son 120 ms de gider, 360 ms susunca üçlünün sonunda kapanır |
| `src/net/speaker.js`, `ses-ip.js` | ses ipinde arkadaş başına tampon: 120 ms payla başlar, 50-450 ms arasında uyar; titreşim atıp ekleyerek hızlanır, yavaşlar; boşluğu sönerek kapatır; herkesi aynı yüksekliğe getirir |
| `src/ui/ses.js` | `ctx.voice` `{ btn, ask, row }`: sürüşteki düğme, ilk oda sorusu, oda sayfasının alt şeridindeki mikrofon (tek arkadaşı susturmak `ui/kisi.js`'te). Soru yarış sürerken (`open`, `count`, `run`) bekler, yerini yarışın levhasına bırakır; o sırada satırdaki düğme sorar |

- `net.voice.state`: `none`, `ask` (daha sorulmadı), `off`, `wait`, `on`, `blocked` (`why`: `denied`, `none`, `busy`). `set(açık)`, `toggle()`, `mute(id, on)`; `speaking` kendi sesi gidiyor, `r.talks` arkadaş konuşuyor, `r.muted` susturuldu. Olaylar: `{ what: 'voice' }`, `{ what: 'talk', rider }`; konuşurken giden, susturulan ya da gizlenen için de `talk` gelir (oyunun sesi onunla geri açılır).
- Mikrofon yalnız oyuncu evet dediyse, odada başka biri varken ve oyun öndeyken açıktır; öbür türlü bırakılır. Ayarlar: `talk` ('' sorulmadı, 'on', 'off'), `voices` 0..1. Susturulanlar `store.data.net.quiet`'tedir.
- Arkadaş konuşurken oyunun sesi 6 dB iner (`audio.under`). O sırada kendi sesinin eşiği 9 dB yükselir: hoparlörden dönen ses geri gitmesin.
- WebCodecs'i olmayan motorda (`voice.able` yanlış) hiçbir şey görünmez. iOS'ta AudioEncoder Safari 26 iledir; notu `docs/devir/yarim/ses-ios.md`.
- Android: WebView mikrofonu açınca telefonu görüşme kipine alır (`AudioManagerAndroid`), müzik incelir, Bluetooth kulaklık telsiz sesine düşer. `native.mic(true)` kabuğa kipi geri aldırır (`GameSound.mic`). Kabuğun kökeni ve kuralıyla (https, CSP) mikrofon ve ses ipi `tools/android/webview.mjs online` ile sınanır. Yalnız gerçek telefonda görülür: yan yana duran iki telefonun birbirinin sesini alıp geri yollaması, yankının kesilip kesilmediği, Bluetooth'ta oyunun sesi, ses tuşları, yeşil noktanın sönmesi.

Ölçüm (`dev/konusma-olcum.mjs`, gerçek tarayıcı sayfaları, sahte mikrofonda konuşma kaydı; aygıtların kendi gecikmesi, telefonda 50-100 ms, dışında):

| Hat | Ağızdan kulağa | Boşluk |
|---|---|---|
| iyi hat, iki kişi | 310 ms (bulutun motoru 310) | 20 saniyede en çok 1 |
| iyi hat, dört kişi birden konuşur | 360-410 ms | 0; alan ana ipte saniyede 2,6 ms |
| 200 ms gidiş dönüş, kayıpsız | 490 ms | 0 |
| 200 ms gidiş dönüş, yüzde 5 kayıp (her kayıp 300 ms bekletir) | 600 ms | 30 saniyede 3 |
| ortasında 3 sn kopma | 340 ms, kendiliğinden döner | 2 |
| kimse konuşmuyor | | 0 ses iletisi |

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
| tam | en yakın iki (low: bir) kişi, 15 m içinde; telefonda çevrede sekizden çok kişi varken hiç kimse | oyuncununkiyle aynı bisiklet ve beden (3 çizim). Yalnız oyuncu dururken ya da menüdeyken kurulur; o ana dek uzak ağ görünür, 5 m'den bile sırıtmaz |
| kendi | çevrede en çok 12 kişi varken (arkadaş odası; 15'e çıkana dek bozulmaz) HERKES; açık şehrin kalabalığında en yakın 5 kişi (2 GB telefon 3, high 10); 46 m içinde | `models/far-model.js`: bisikleti, kaskı, giysisiyle tek ağ, kişi başına bir çizim; en yakın üç kişi (low 2, high 10) 2900 üçgen (low 1900), ötekiler ve 22 m'den sonrası 1000. `lod 1` modelden kurulurken türetilir (`models/simplify.js`; 1000 ve altındaki düzeylerde lastik çökertilmez, yuvarlak kurulur, çatal ve gidon en son silinir); küçük tuvale çizilen takım deseninde bir pikselden ince ayrıntı düz tondur (`ayak.js` `tiny`, `boya.js` `grain`); ağır yarısı ayrı çekirdektedir (`far-soup.js`, `far-worker.js`), işçi açılamazsa karelere bölünür. Arkadaş kendi ağı kurulana dek (en çok 4 sn) yalnız ad levhasıyla durur, başkasının bisikletiyle görünmez. Alan ağı en az 6 sn tutar ve gözün önünde ancak 15 m'den uzakta bırakır; geçiş 0,4 sn'de solarak olur |
| kalabalık | kalan herkes (en çok 24, 2 GB telefon 16), low 80, mid 130, high 160 m içinde | `models/far-crowd.js`: beş ortak biçim (`SHAPES`: sert kuyruklu, enduro, iniş bisikleti; tam ve yarım kask), kişiye en yakını seçilir (`shapeOf`), biçim başına bir çizim (800 üçgen), CROWD metreden (low 14, mid 22, high 60) sonrası bisiklet başına bir çizim daha (400 üçgen): 300 kişide de en çok 5 + 3 çizim. Renkler kişinindir: 16 renk yuvası (`tonesOf`). Kemikler bir doku satırında gider. Kurulmaz, beklenmez: gelenler kare başına ikişer alınır, yirmisi altıda bir saniyede yerindedir |
| işaret | modelin görünmediği yerde | ad levhası, 60 m'den sonra yerinin renginde iğne; model sınırı dolduğu için çizilmeyen yakındakinin iğnesi de yoktur |
| nokta | şehirde 24 kişinin ötesi | yalnız haritalarda (`hud.dots`) |

- Duruş `game/other-pose.js`: `track.view`'i `bike.update` ve `rider.update`'e çevirir (avatar.js'in kardeşi). Hattan gelmeyen krank, teker, yük ve düşen beden burada yürür. 15 m içinde teker gerçek basamağa oturur (`wheels.js`). En yakın üç kişinin (low 2, high 4) duruşu her karede (100 Hz üstünde iki karede bir, sırayla: 144 Hz'de saniyede 72) hesaplanır; ötekilere saniyede toplam 420 duruş (low 360, high 600) uzaklığa göre bölüşülür, ekranda olmayana hiç. Arada kemikler `other-flow.js` ile akar; tekerler, krank ve pedallar akıtılmaz, her karede açılarından kurulur (akıtılan matris yarım turda büzülür, teker zıplar).
- Kareler yetişmezse (`view.lag`: çizilen karenin süresi, istenenin kaç katı) bütçe dört basamakta kısılır (`others.tired`): 2 sn sonra üçgen ve duruş; tempo (`core/tempo.js`) kare hızını indirdikten sonra da (20 sn) yetişmiyorsa en uzaktan dörder kişi, en yakın 12'ye dokunulmaz. Geri açmak denemedir: 60 sn sonra, tutmazsa her seferinde iki katı (en çok 16 dk); 120 m öteye gidilince yeniden denenir. Kalabalık gidip gelmez.
- Yerler (duruşu hesaplayan çift, renk, kemik dizileri) odaya girilince önden kurulur: yirmi kişi birden gelince yalnız renk hesaplanır.
- Kameranın önüne giren, oyuncunun içinden geçen ya da hattı kopan sürücü saydam çizilir (`clear`): arkadan gelen arkadaş yolu kapatmaz.
- `game/other-tags.js`: adlar, iğneler ve hazır sözlerin çizimleri tek çizimdir; levhalar üst üste binmez, aynı anda en çok sekiz ad yazılır (on beşten çok kişi varken beş; ötesi iğne), dokuda on beş ad durur, kalabalıkta en eskisinin yeri yenisine geçer, duvar arkasından da görünür. Yerin rengi `SEAT_COLOR` haritalarda ve listelerde de kullanılır. Söz çizimleri `ui/calls-art.js` `drawCall(g, k, x, y, s)`: düğmeler de bunu çizsin.
- Tek kişilik yarış da bunu kullanır: `others.source({ room, seats, riders })` sürücüleri başka yerden verir, `source()` odaya döner; biri girip çıkınca `bus.emit('net')`. Şekli dosyanın başında yazar.
- `others.marks` (`hud.others`): `{ x, y, z, yaw, color, name }`; köşedeki harita (kareden taşan kenarda küçük durur) ve büyük harita (ayrı tuval, pafta yeniden çizilmez) okur; menüde de akar. Başlık filminde sürücüler ve adları görünmez (`update`'in üçüncü sözü). Gölge lekeleri `view.others` ile `life.js`'in tek çizimindedir.

- Ölçmek: `dev/kalabalik-tablo.mjs` (0-300 kişi, sunucusuz; `HZ=144` ile 6,9 ms'ye sığan karelerin payı da yazılır, `KAT=4` süreleri telefonun işlemcisine göre çarpar, `IZ=1` en uzun beş karenin yığını; dolu makinede `--throttle` kullanılmaz, aynı kareyi 40 ms gösterir), `dev/kalabalik-yakin.mjs` (aynı dört kişi kendi ağıyla ve ortak ağla, 5, 8, 12 ve 22 metrede), `tests/online-oteki.test.mjs`. Ekran kartının süresini, ısınmayı ve gerçek ağı yalnız telefon gösterir (`kara kutu`).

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
| `day` | bedava sunucunun günlük hakkı bitti, `until` | Online is full for today. It opens again at {time}. |
| `busy` | sunucu dolu | The server is full. Try again soon. |
| `typo`, `offline`, `net`, `silent`, `other`, `closed` | sunucu aranırken (yukarıda `net.server`); sunucudan gelmez | This does not look like an address / You are not connected to the internet / No connection to the server / Nobody answers at this address / No Stepdown server at this address / The server is not open yet |
| `no_room`, `full`, `map` | oda yok; dolu; haritanın sürümü başka | No room with this code / The room is full. It holds {n} riders. (`size` yoksa: The room is full) / Your friend has another version of the game |
| `race_on`, `no_race`, `late`, `not_yours`, `alone` | yarış sürüyor; yok; kaçtı; öneren başkası; kimse gelmedi | A race is already on / … / No one joined |
| `not_owner` | odanın sahibi değil | Only the owner of the room can choose |
| `nobody` | açık şehirde hattın başında kimse yok | No rider is near the start |
| `restart`, `idle`, `elsewhere`, `account`, `logout`, `deleted`, `flood`, `bad`, `server` | bağlantının kapanma nedenleri ve iç hatalar | `idle`: You were away for a while. `elsewhere`: Your account is open on another phone. Kalanı sessiz |
| `used`, `unpaid`, `pending`, `test`, `shop` | makbuz başka hesabın; mağaza tanımıyor, iptal ya da sahte; ödeme bekliyor; Apple'ın deneme alışverişi; Google'a sorulamadı ya da sunucuda o mağazanın anahtarı yok | kasa kendi akışında (`src/game/till.js`) |
| `odd`, `none`, `conflict`, `registered`, `guest`, `big` | sonuç inandırıcı değil; yok; kayıt çakıştı; zaten hesap; misafirde parola yok; çok büyük | sessiz ya da oyunun kendi akışı |

## Satış
Coin'i Google Play ya da App Store satar, oyun verir, sunucu doğrular ve hesapta saklar: telefon değişince alınan Coin oradan geri gelir. Makbuzun kendisi değil SHA-256'sı durur (`receipt` tablosu); hesap silinince satır sahipsiz kalır, aynı makbuz bir daha geçmez.

- **Google'ın anahtarı.** Google Cloud'da bir hizmet hesabı açılır, JSON anahtarı indirilir, Play Console'da o hesaba yalnız "finansal verileri görme" yetkisi verilir (tüketmeyi telefon yapar). Bulutta `node server/bulut/yolla.mjs --satis anahtar.json` (gizli değişken `PLAY_KEY`). Kiralık sunucuda `/etc/junior-freeride/satis` dosyasına tek satır `JF_PLAY_KEY=` ve `base64 -w0 anahtar.json` çıktısı, sonra `kur.sh` yeniden: dosya varken sunucunun Google'a çıkmasına izin verir. Anahtar depoya, günlüğe, yedeğe girmez.
- **Anahtar yokken ya da Google susunca** yanıt `shop`tur: oyun ödeyene Coin'i hemen verir, makbuzu saklar, sonra yeniden sorar.
- **App Store.** iPhone'un makbuzu Apple'ın imzaladığı yazıdır (JWS). Sunucu Apple'a hiçbir şey sormaz, imzaya bakar (`apple.js`, WebCrypto, iki evde aynı): üç sertifikanın zinciri Apple'ın kök sertifikasına varmalı, Apple'ın iki mağaza işareti olmalı, imzalandığı gün geçerli olmalı; sonra `bundleId`, `productId`, `environment`, `revocationDate`. Bir satın alma `transactionId` ile tanınır: Apple aynısını her soruşta yeniden imzalar, yazısı değişir. Fiş `apple:` ve numaranın özetidir, oyun da aynısını hesaplar.
  - **Satıştan önce konacak tek değer: `APPLE_ROOT`** (`server/src/apple.js`), Apple Root CA G3'ün SHA-256 parmak izi. `www.apple.com` geliştirme ortamına kapalı olduğu için **boştur ve boşken Apple satışı doğrulanmaz** (`shop`). Dosyadaki komutla Apple'ın kendi sayfasından alınır. Yanlış yazılırsa gerçek alıcılar geri çevrilir: konunca önce deneme ayarında bir TestFlight alışverişi yap, hesaba yazıldığını gör.
  - **Deneme alışverişi** (Sandbox: TestFlight ve Apple'ın incelemesi) sıradan sunucuda `test` yanıtını alır: oyun Coin'i verir, hesaba yazılmaz, bir daha yollanmaz. Sunucuyu deneme ayarına almak: bulutta gizli değişken `APPLE_TEST` = `1`, kiralık sunucuda `JF_APPLE_TEST=1`. Satışta kapalı olmalıdır.
  - Geri çevrilen (`unpaid`, `used`) Apple makbuzunu telefon bir daha yollamaz, yalnız oyuncunun kimliği değişince yeniden sorar. İptal edilmiş sertifika (OCSP) sorulmaz.
- **Başlangıç paketi** tüketilmez, Google hesabında durur: misafirken telefon değiştiren onu yeni kimliğine alır. Coin paketleri tüketilir: misafirin telefonu kaybolursa hesapla birlikte gider, hesap açan kaybetmez.
- **Yapılmayan.** İade edilen satın almanın Coin'i geri alınmaz (Google'ın `voidedpurchases` listesine, Apple'ın bildirimlerine bakılmaz). Oda geçişinin iadesi, aynı makbuz yeniden sorulursa görülür (Google yanıtından ya da Apple'ın `revocationDate` yazan imzasından) ve geçiş düşer; kendiliğinden aranmaz. Oyun kaydının sahibi telefondur: kaydını elle değiştiren kendine para yazabilir, satış bunu önlemez.
- **Sınama.** `tests/online-satis.test.mjs` sahte Google'a, `tests/online-apple.test.mjs` kendi yaptığımız sertifika zincirine karşı iki evde de koşar. Gerçek Google Play'e hiç sorulmadı, Apple'ın gerçek imzası hiç görülmedi: ilk gerçek deneme satın alması Play Console'un "lisans sınayıcısı" hesabıyla yapılmalıdır.

## Oda geçişi
Arkadaş odası sahibiyle birlikte **5 kişiliktir**, bedavadır. Büyüğü için **yalnız odanın sahibi** geçiş alır, gelenler ödemez: `room_m` 12, `room_l` 30, `room_xl` 100 kişi (fiyatlar `src/data/market.js` `ROOMS`). 30 gün sürer, kendiliğinden yenilenmez. Açık şehir bununla ilgisizdir.

- **Kararı sunucu verir** (`passes.js`, `rooms.js` `measure`): telefonun yolladığı sayıya bakılmaz. Geçiş ayrı tabloda durmaz, hesaptaki makbuzlardan hesaplanır; süresi makbuzun hesaba yazıldığı an, sunucunun saatiyle başlar.
- `pass { now, free, size, until, list: [{ size, until }] }`: `free` geçişsiz yer, `size` açacağın odanın yeri, `until` işleyen geçişin bitişi (unix sn, 0: geçiş yok), `list` işleyen ve arkasında bekleyenler, büyükten küçüğe.
- **Üst üste.** Aynısı alınınca 30 gün eklenir. Büyüğü hemen işler, küçüğün kalan günü durup arkasını bekler.
- **Açık odada.** Geçiş alınınca oda hemen büyür (`size`). Bitince kimse çıkarılmaz, yer 5'e iner; oda beşin altına inmeden yenisi giremez. Yeri 45 saniyede düşen de giremez.
- **Sahip odadan düşerse** (kopma, uygulama kapanması, çıkma) geçişi o odada 10 dakika daha işler, yeri boş tutulur, dönünce oda yine onundur. O arada başka oda açarsa eskisi hemen beşe iner. Geçişi olmayan yeni sahip odayı büyütmez.
- **Sunucu yenilenince** geçişli oda, sahibi dönmeden de eski yeriyle kurulur (`user.room`, son 20 dakika).
- **Misafir** geçiş alabilir; kaydolunca aynı hesaptır, var olan hesaba girince makbuzuyla oraya taşınır. Hesap silinince biter.
- **Kalabalık arkadaş odasında** (16'dan çok) durumlar seyrelir: en yakın 8 kişi her vuruşta, 24'e dek üçte bir, ötekiler sekizde bir. Telefon en yakın 24 kişiyi çizer (`net.near`), ötekiler haritada noktadır (`net.dots`). Yarış burada da en çok 16 kişidir: önerenin en yakınındakiler.
- **Deneme ayarı, satışta kapalı:** kiralık sunucuda `/etc/junior-freeride/ayar` dosyasına `JF_ROOM_TEST=30` (12, 30 ya da 100) yazıp servisi yeniden başlat; bulutta gizli değişken `ROOM_TEST`. Her arkadaş odası geçişsiz o büyüklükte açılır. Başka değer sayılmaz. `kur.sh` yeniden koşunca `ayar` baştan yazılır, ayar kapanır. `/health` yanıtındaki `room` geçişsiz yeri söyler: 5 değilse ayar açıktır.
- **Ekranı** `ui/odayeri.js` (`roomsize`): dört boy kart, seçilenin altında ne alındığı (30 gün, yenilenmez, yalnız sen ödersin) ve satın al düğmesi; solda şimdiki hak, kalan gün, arkasında bekleyenler. Oraya oyuncu kendisi gelir: girişte "New room for friends" (oda oradan açılır), odanın sahibine üstte "Room settings" (boy, saat ve hava tek sayfada, `gok.js`). Satın al düğmesi her boyda görünür, kayan kartlardır. 30 ve 100 kişide yarışın 16, çizilenin 24 kişi olduğu ödemeden önce yazar; misafire hesap açması önerilir. Fiyatı mağaza söyler (`till.prices`); kasa kapalıysa satın al düğmesi yoktur, "Not on sale yet" yazar.
- **Oda dolunca** oda sayfasında çağırma düğmesi gider, neden yazılır; sahibine aynı yerde "Bigger room" çıkar, biri giremediyse (`knock`, `net.room.knock`) o da yazar, moladaki "Online" levhasında "The room is full" durur. Sürerken hiçbir şey çıkmaz, bildirim yoktur. Girmek isteyen "The room is full. It holds 5 riders." görür.
- **Bedava bulutta satılmaz.** Günlük hakkı olan evde (`core.js` `day`) `sells` boştur, satış anahtarı konsa da: dolu bir 100 kişilik oda günün hakkını 80 dakikada bitirip sunucuyu herkese kapatır, oradaki adres sınırı da 24 bağlantıdır. Geçiş kiralık sunucuda satılır. Daha önce ödenmiş makbuz yine yazılır.
- **Aynı internetten kalabalık.** Kodla girişte adres başına yalnız tutmayan kod sayılır (40, sonra üç saniyede bir): 100 kişilik oda tek adresten de dolar, kod denemek yine kapalıdır.
- **Google ve Apple ile giriş** gelince o yol da `http.js` `moved`'dan geçmeli, misafirin makbuzu taşınmalıdır (`accounts.js` `absorb`).
- **Sınama.** `tests/online-gecis.test.mjs` (iki evde de), makbuzlar `online-satis` ve `online-apple`, kasa `kasa.test.mjs`.

## Bulut: bedava ev (`server/bulut`)
Bütün sunucu Cloudflare'de tek bir Durable Object'tir: tek oda listesi, tek SQLite. Kuralların hepsi `server/src/core.js`'ten gelir, ikinci kopya yoktur; burada yalnız taşıma, depo ve saatler vardır.

| | |
|---|---|
| Bir kez | `npm ci --prefix server/bulut` |
| Yüklemek | `node server/bulut/yolla.mjs`: hesabı bulur, sunucuyu önce burada açıp sınar, yükler, yanıtını bekler, adresi ekrana yazar (dosyaya yazmaz: adres sahibinin hesap adını taşır). `--sina`, `--durum`, `--geri`, `--yedek`, `--yukle`, `--satis`, `--eposta` (gizlilik sayfasının altındaki adres), `--yonet`. Her aksilik tek Türkçe cümledir, `AYRINTI=1` Cloudflare'in kendi sözünü de yazar. Sınaması sahte Cloudflare'e karşı: `tests/bulut-yolla.test.mjs` |
| Bu bilgisayarda açmak | `node server/bulut/yerel.mjs 8787`: Cloudflare'in kendi motoru (`workerd`) |
| Sınamak | `SUNUCU=bulut node --import ./tools/node-assets.mjs --test tests/online-*.test.mjs` |

- **Bellek ve depo.** Bağlı kimse yokken nesne uyur, ilk istekte saniyenin altında açılır. Hesap, kayıt, derece ve süren iniş depodadır; odalar bellektedir. Cloudflare nesneyi taşırsa ya da yeni sürüm yüklenirse bağlantılar kopar, telefonlar odayı aynı kodla kendileri kurar; o sıradaki yarış biter.
- **Yavaş hat.** Cloudflare'in soketinde yoklama ve bekleyen bayt sayısı yoktur. Telefon tıkanan hattı kendisi anlar ve durum yollamayı keser; altı saniye durum yollamayana durum gitmez.
- **Parola özeti** burada 16 MB ve 40 ms'dir (`COST`): kiralık sunucudaki 64 MB nesnenin 128 MB'lık belleğine sığmaz.
- **Yedek.** `yolla.mjs --yedek` bütün veriyi (hesap, oturum, kayıt, derece, şikâyet) tek parolalı dosyaya indirir; içi kiralık sunucunun yedeğiyle aynıdır (sıkıştırılmış SQLite, `kilit.js`, `tasi.js`). `--yukle DOSYA` onu ya da kiralık sunucunun `.db.gz` yedeğini geri koyar: önce sunucudaki hâl saklanır, parçalar varınca hepsi tek hamlede değişir, oturumlar da taşındığı için kimse yeniden giriş yapmaz. Kiralık sunucuya taşımak: `junior geri-yukle dosya.db.gz.kilit`. Ayrıca Cloudflare deponun son 30 gününü kendisi tutar. `--geri` yalnız kodu geri alır; veritabanına adım ekleyen bir sürümün gerisine dönmez. Dönülmüş sürüme Cloudflare yeni gizli değişken koydurmaz: o hâldeyken anahtarı olmayan bir bilgisayardan yedek alınamaz, önce yeni sürüm yüklenir (yolla.mjs bunu söyler). Yükleyen bilgisayarın ağ geçidi sunucunun adresine izin vermelidir (`--durum`, `--yedek`, `--yukle`, `--yonet`).
- **Sahibin kapısı.** `POST /yonet` (`isci.js` `owner`): yedek, geri yükleme ve `--yonet sikayetler | ad-sil | yasakla | affet | hesap-sil`. Anahtar yükleyen bilgisayarda (`~/.junior-freeride`), özeti Cloudflare'de gizli değişkendir (`YONET`); kaybolursa `yolla.mjs` yenisini kendisi koyar.
- **Günü koruyan kurallar** (`gun.js`, `isci.js` `HOME`; kiralık sunucuda yoktur). Gün yarılanınca, tek başına %30'unu harcamış adres kapanır (istek, ileti, okunan ve yazılan satır birlikte); gün boşken pay sorulmaz, çünkü aynı evde sekiz arkadaş dört saatte %36 harcayabilir. %60'tan sonra yeni misafir ve bugün açılmış hesap alınmaz, %75'ten sonra içerideki yeniler de çıkar: kalan, dünden beri oynayanlarındır. %97'de herkes nedenini duyarak kapanır. Bir adresten 24 bağlantı, açık odada (kodla da) 8 sürücü, 20 misafir (sonra beş dakikada bir), 10 hesap (sonra on dakikada bir). Bağlantı başına saniyede 14 ileti (birikimi 300): çoğu `flood`. Bilinmeyen yollar ve ön sorular nesneyi uyandırmaz. Kapının geri çevirdikleri de Cloudflare'in saydığı istektir: kapı sayısını nesneye `x-kapi` ile bildirir, `/health` `used` ikisinden çok olanı söyler. Kapının hakkı bitince içeride sürenler atılmaz, onların iletileri nesnenin hakkından gider. Gövdesini yirmi saniyede bitirmeyen istek kapanır.
- **Korunamayan:** `workers.dev` adresine hiç durmadan boş istek yağdıran biri 100 bin isteği kapıda bitirebilir; Cloudflare bedava katta bunu önleyen bir ayar vermez. O gün yeni bağlantı açılmaz (içeridekiler sürer), para istenmez, veri gitmez, 00:00 UTC'de yeniden açılır. Sürerse kiralık sunucuya geçilir (`--yedek`, `junior geri-yukle`).
- **Günün hakkı bitince** (istek, süre ya da deponun satırları) kapı `day` der, oyun saatini söyler ve yalnız sürmeye devam eder. Haklar 00:00 UTC'de tazelenir (Türkiye'de 03:00).

Bedava planın günlük hakları (26 Aralık'ta araştırıldı): 100 bin istek, 13 bin GB-sn. Gelen WebSocket iletileri 20'si bir istek sayılır, gidenler sayılmaz. GB-sn sürücü sayısına değil açık kalınan saate bağlıdır: saati 461, gün boyu açık kalırsa 11 bin.

Bir telefon saniyede yakında 6,2, uzakta 3,2, dururken 0,7, odada yalnızken 0,3 ileti yollar (`tests/online-ev.test.mjs` ölçer; eskiden hep 12,2'ydi). Bedeli karşıda 76 ms daha geriden görünmektir, akış aynı düzgünlüktedir. Aşağıda bir saatin %60'ı yakında, %15'i uzakta, %25'i durarak geçer; ayraçtakiler hiç durmadan yan yana sürülürse.

| Bir günde | İleti | 20'ye 1 sayılırsa hakkın | 1'e 1 sayılsaydı | GB-sn |
|---|---|---|---|---|
| 2 kişi, 1 saat | 32 bin (45) | %1,6 (2,2) | %32 (45) | 461 |
| 4 kişi, 1 saat | 63 bin (89) | %3,2 (4,5) | %63 (89) | 461 |
| 4 kişi, 3 saat | 190 bin (268) | %10 (13) | yetmez | 1 382 |
| 8 kişi, 4 saat | 507 bin (714) | %25 (36) | yetmez | 1 843 |
| 16 kişi, 8 saat | 2 milyon | %100 | yetmez | 3 686 |

**Açık şehir bedava evde.** Şehirde telefon üç durumu bir iletide yollar (`CITY_PACK`): yakında saniyede 4,2 ileti, yalnız sürerken 0,8, dururken 0,6. Yukarıdaki karışımla sürücü saati 10 bin iletidir, günün hakkı 190 sürücü saatine yeter:

| Şehirde aynı anda | Günün hakkı ne kadar sürer |
|---|---|
| 8 kişi | bütün gün |
| 45 kişi | 4 saat |
| 64 kişi (bu evin sınırı, `CITY`) | 3 saat, hiç durmadan yan yana sürülürse 2 |
| 300 kişi | 40 dakika, hiç durmadan yan yana sürülürse 26 |

Sınır işlemci değildir (64 sürücü bu bilgisayardaki motorda bir çekirdeğin %4'ü), gelen iletidir. 300 kişi saniyede 1 250 ileti yazar; tek nesnenin saniyede bin istek dolayındaki yumuşak sınırı da aşılır (bu sınır belgeden yeniden doğrulanamadı, oturumun ağı Cloudflare'in belgelerine kapalıydı). Yani 300 kişilik şehrin yeri kiralık sunucudur.

Kodlu odalarda bedava ev günde yaklaşık 125 sürücü saatine yeter: her gün dört saat oynayan 30 kişi. Konuşma ayrıca sayılır: hiç susmadan konuşan bir saatte 20 bin ileti (hakkın %1'i) ve 9 MB yollar; dört arkadaşın bir saatlik olağan sohbeti (toplam bir kişilik söz) hakkın %1'i, telefon başına en çok 9 MB indirmedir. Gidenler sayılmaz. İşlemci sınır değildir (160 sürücü bir çekirdeğin onda birinden azını kullanır). Bunu aşınca ya da 1'e 1 sayıldığı görülürse kiralık sunucuya geçilir; önce `isci.js` `PACK` 3 yapılabilir (ileti üçte bire iner, gecikme bir 76 ms daha artar).

## Sınırlar ve denetim
Durum: haritanın çok dışı atılır, saati 2,5 saniyeden çok şaşan durum o ana çekilir. İleti: saniyede 4 yazılı (birikimi 24), beş saniyede 600'den çok ileti bağlantıyı kapatır (bulutta daha dar), oda kodu üç saniyede bir denenir (birikimi 40, adres başına). İki saniyede bir yoklanır; yanıtı 2,5 saniye geciken telefona durum yollanmaz, 12 saniye susan kopmuş sayılır. 15 dakika kımıldamayan çıkarılır.

Derece: süre başlangıçtan beri geçenden uzun olamaz, altın süresinin 0,45'inden ve hattın uzunluğu / 22 m/s'den kısa olamaz. Basamak: saniyede en çok 25. Bunlar açık hileyi keser, ustaca yazılmış sahte bir oyunu kesmez: fiziği telefon hesaplıyor.

Parola scrypt (N 65536, 64 MB), sırayla; belirteç ve kurtarma kodu özet olarak durur. Giriş denemesi ad ve adres başına dakikada bir (birikimi 8). Adresler yalnız bellektedir, hiçbir dosyaya yazılmaz.
