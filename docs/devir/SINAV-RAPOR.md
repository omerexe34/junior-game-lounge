# Sınav raporu (ikinci sohbet, dal `yeni/sinav`)

Görev: `docs/devir/gorev-sinav.md`. Başlangıç: `2685857` (2.15.0). Her düzeltme ayrı commit; ana dala seçilerek alınabilir.

## 1. Tarama aracı

`dev/cizim-tara.mjs`: gerçek sayfada, dünyadan okunan yaklaşık 6.500 yere sürücü bırakır, oynatır, 0,3 saniyede bir çizdirir. Yerler: her merdiven (üç şerit, yandan, yukarı, yürüyerek), her dördüncü basamak (boş merdivenlerde, yani Maçka'da her basamak), 91 transfer (görevden, kısa, tam, uzun), her rampa, yarış hatlarının her noktası, bütün görevler, duraklar, oturaklar, yürüme yolları, 14 metrelik ızgara, kaza ve kalkma, yedi ekran.
İki tarayıcıda yan yana koşar (`PAY=1/2`, `PAY=2/2`), kaldığı yerden sürer. Kullanımı dosyanın başında. Yeni harita, bisiklet ya da karakter gelince değişmeden koşar.

## 2. Bulunan hatalar

| Hata | Nerede | Durum |
|---|---|---|
| Denize savrulan sürücüyü izleyen kaza kamerası suyun 3 m altına iniyordu | `src/game/camera.js` | düzeltildi: "Denize savrulan sürücüyü izleyen kaza kamerası suyun altına inmez"; sınaması `tests/kamera-yer.test.mjs` |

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

## 4. Akıcılık

Denetimde (telefon kabuğunda daha denenmedi, dalda yok): uygulamada üç işçi (`crew-worker`, `far-worker`, `pismis-worker`) kendi dosyasına alındı (`veri/isci-*.js`): ana betik 3.304 KB'tan 3.041 KB'a indi.
