# Sınav raporu (ikinci sohbet, dal `yeni/sinav`)

Görev: `docs/devir/gorev-sinav.md`. Başlangıç: `2685857` (2.15.0). Her düzeltme ayrı commit; ana dala seçilerek alınabilir.

## 1. Tarama aracı

`dev/cizim-tara.mjs`: gerçek sayfada, dünyadan okunan yaklaşık 6.500 yere sürücü bırakır, oynatır, 0,3 saniyede bir çizdirir. Yerler: her merdiven (üç şerit, yandan, yukarı, yürüyerek), her dördüncü basamak (boş merdivenlerde, yani Maçka'da her basamak), 91 transfer (görevden, kısa, tam, uzun), her rampa, yarış hatlarının her noktası, bütün görevler, duraklar, oturaklar, yürüme yolları, 14 metrelik ızgara, kaza ve kalkma, yedi ekran.
İki tarayıcıda yan yana koşar (`PAY=1/2`, `PAY=2/2`), kaldığı yerden sürer. Kullanımı dosyanın başında. Yeni harita, bisiklet ya da karakter gelince değişmeden koşar.

İlk tam tarama (2.15.0, orta kalite) bitti: **6.514 yerin 6.514'ü sürüldü.** Sayfa hatası, donma, bozuk sayı, ekran kartı hatası ve sürüşün ortasında derlenen gölgelendirici çıkmadı; Maçka'nın her basamağı içinde.

İkinci tarama (yüksek kalite, ayarlar düzeltmesinden önceki derleme, keskinleşen ölçütler) bitti: **6.434 yerin 6.434'ü sürüldü.** (Duvarın içine düşen 80 başlangıç noktası çıkarıldı.) Donma, bozuk sayı, ekran kartı hatası yok; tek gerçek bulgu aşağıda, merdivenin yanından sarkan sürücü.

Rastgele robot (`dev/maymun.mjs`, düşük kalite): 201-208 tohumlarının her biri 7 dakika, 846-928 adım; menüler, garaj, harita, görevler, online ekranı, dil değiştirme, telefonu çevirme. Hata yok. Bellekte birikme yok: doku 48 → 50-66, ağ 79 → 81-100, program 46 → 49. Başka ayarlar da hatasız: 301 (orta, 915x412), 302 (yüksek, 844x390), 303 (orta, 640x360), 304 (orta, tablet 1180x820).

## 2. Bulunan hatalar

Düzeltilenler (her biri tek başına alınabilir):

| Hata | Nerede | Commit | Kanıt |
|---|---|---|---|
| Ayarlarda resim kalitesi değişince oyun hata veriyor, yarım kalan işte kare hızı yöneticisi eski kalitede kalıyordu: `hall` adı hiçbir yerde tanımlı değil (adı `full` olmuş). **Ana dalda hâlâ var** | `src/main.js:234` | `901aea3` | rastgele robot, tohum 101; `tests/adsiz.test.mjs` bütün kaynakta tanımsız ad arar, düzeltmesiz kırmızı |
| Denize savrulan sürücüyü izleyen kaza kamerası suyun 3 m altına iniyordu | `src/game/camera.js` | `b1d33d2` | tarama, `merdiven:0,120.8,…`; `tests/kamera-yer.test.mjs` |
| Duvar dibine düşeni izleyen kaza kamerası duvarın içine giriyordu | `src/game/camera.js` | `e54eac5` | tarama, `rampa:107.7,117.4,22.9/1`; 1.948 duvar dibinde 10 kötü yerden 1'e indi; aynı sınama dosyası |

Bakıldı, hata değil:

| Belirti | Neden |
|---|---|
| Garaj ve dükkân açılırken 430-520 ms'lik kare | yalnız elle adımlanan sınamada: oda tek seferde kurulur. Oyunun kendi döngüsünde kuruluş karelere bölünür, en uzun iş 72-108 ms ve yükleme ekranının arkasında (`dev/ekran-acilis.mjs`) |
| Düşen sürücü iki yerde "yerin 1,1 m altında" | başının üstündeki tente ve pazar masası yer sanıldı; sürücü hiçbir katının içinde değil. Ölçüt düzeltildi |
| Bank ve masa yanında sıkışma | araç bisikleti oturağın içine bırakıyordu. Yine de sıkışanı yardım 5. saniyede yerine, 10. saniyede başka yola koyuyor; ustada kurtarma düğmesi 1,2 saniyede çıkıyor |

Başka ekibin dosyasında, düzeltilmedi:

| Hata | Nerede | Nasıl oluyor | Çare önerisi |
|---|---|---|---|
| Merdivenin açık yanından aşağı sarkan sürücü kalkarken bir anda 2,6 m yukarı, merdivenin üstüne sıçrıyor (19,54'ten 22,17'ye, 0,3 saniyede) | `src/models/rider-ragdoll.js` `getUp`, `src/models/rider-getup.js` | tarama, `YER='merdiven:95,95.7,16.3/yan' IZ=1`: bisiklet basamağa yandan girip düşüyor, beden kenarda 92.5, 96.4'te sallanırken kalkış başlıyor; ayakların zemini üstteki basamaktan okunuyor. İki koşuda da çıktı. Benzeri `merdiven:-18.8,118,9.8/yan`, bir kez, yalnız 0,3 m | kalkış, leğen altındaki yerden yarım metreden çok yüksekteyken ya da basılacak yer leğenden bir metre yukarıdayken beklemeli (denenmedi) |

Küçükler: `src/i18n/tr.js` 1520 ve 1614-1624'te on bir söz ikinci kez yazılmış; üçünün çevirisi değişik (`Tan`: Bej / Taba, `Raw`: Ham / Ham metal, `Gum`: Sakız / Kauçuk), sonuncusu geçerli oluyor.
`tools/android/webview.mjs acilis` içinde iki beklenti eskimiş, oyunda kusur yok: yazı tipi artık üç değil dört (satır 157); telefon ters çevrilince kenar payı 28/56 oluyor, sınama 44 fark bekliyor (satır 170).

## 3. Başlangıçta kırmızı olan sınamalar (1294'te 7)

| Sınama | Neden | Kimin işi |
|---|---|---|
| `android-kopru` "Chrome 88 sonrası" | gerçek kusur: `src/ui/css/hud.css:38` `:has(` kullanıyor, Chrome 105 ister. Eski WebView'da hedef yazarken küçük harita küçülmez. Çare: üst öğeye sınıf koymak | ekranlar ekibi |
| `bike` "üçgen bütçesi" | gerçek aşım: `devran` yüksek ayarda 242.549 üçgen, sınır 242.000 | modeller ekibi |
| `gobek` "29 göbek" | sınama eski: rafta sesi olan göbek 28 değil 36 | parçalar ekibi |
| `gobek` "telefonda 32 kHz" | `hu_dt54_gumus` aynı sesi paylaşan ilk göbekten 3,16 dB ayrışıyor (sınır 1,4) | parçalar ekibi |
| `oturma` "yaprak" | gerçek küçük kusur: 38.4, 74.6, -102.7'deki masada oturanın ilk bakışının %33'ü yaprak (sınır %30) | yeni mahalleler ekibi |
| `ui-cizim` "harita planla aynı" | dosya yenilenecek: `node --import ./tools/node-assets.mjs tools/arayuz/pafta.mjs` | birleştiren |
| `ui-yardimci` "kart resmi" | dosya yenilenecek: `br_guild_gumus` resmi yok, `node tools/models/kart.mjs` | birleştiren |

Çalışma sonunda bütün sınamalar yeniden koştu: 1.299 sınama, kırmızı olanlar yine yalnız bu yedi; yeni kırmızı yok. (14'ü bu bilgisayarda atlanır.)

## 4. Akıcılık

Ölçüm bu bilgisayarın işlemcisiyledir; ekran kartının kendisi (doldurma hızı) burada ölçülemez, telefonda bakılmalıdır.

- **Ana betik 3.304 KB'tan 3.041 KB'a indi** (`5bdaaaf`): üç işçi (`crew-worker`, `far-worker`, `pismis-worker`) uygulamada `veri/isci-*.js` dosyalarına alındı, tek dosyalı sayfada gömülü kaldı. Telefon kabuğu denendi (`webview.mjs acilis eski kayit`, hazır dünyayla ve hazır dünyasız, Chrome 88 ile): konsolda hata yok. iPhone kabuğunda denenmedi; dosyayı öteki veri dosyalarıyla aynı yoldan okur.
- **Kare başına işlemci: 1,2-1,4 ms** (orta kalite, 844x390, sürerken), 144 Hz'in payı 6,9 ms. 39 yerde ortalama 1,0 ms, en ağır yer 1,2 ms; liman (1,1), Maçka (1,1) ve kalabalık öne çıkmıyor (`dev/yer-olcum.mjs`).
- **Kare başına 397 GL çağrısı**, bunun yaklaşık 28'i çizim; aynı değeri yeniden yollayan 9 (`dev/gl-say.mjs`).
- Kare başına yaklaşık 90 KB geçici bellek, tamamı tarayıcının kutuladığı ondalık sayılar; kodda her karede kurulan nesne yok (`dev/cop.mjs`).
- Denenip bırakılan: görünen karoları seçen hesap (`lod-tiles.js`) aynı sonucu veren ikinci bir yolla yazıldı, 1.560 gerçek bakışta 12,1 yerine 15,8 mikrosaniye sürdü.
- **Sivri kareler** (`dev/sivri.mjs`, 39 yerde 9.750 kare, orta kalite; o sırada bir tarayıcı daha çalışıyordu): ortanca 1,5 ms, %99'u 4,7 ms, %99,9'u 8,9 ms altında. 39 yerde iki ölçümde de geri gelen iki neden:
  - Öteki sürücülerin model paketleri sürerken açılıyor. Bir düzeyin bütün kanalları tek adımdaydı, artık kanal kanal (`8c454e2`): açma adımlarının uzunları 5-6 ms'den 3 ms'ye indi. Paketin dizinini açmak (en uzunları 5-7 ms, oturumda bir kez) hâlâ tek adım; bölünecekse yer `src/models/pack.js` `Pack` kurucusu.
  - Oturumun ilk kazası 15-20 ms: kaza kodu ilk kez koşuyor. Oyun o anda zaten 50 ms durduğu için dokunulmadı.

## 5. Denenmeyenler

Gerçek telefon ve gerçek ekran kartı, iPhone, sunucuyla birlikte online sürüş, uzun süreli ısınma.
