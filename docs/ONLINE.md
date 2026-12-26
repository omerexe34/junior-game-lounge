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
