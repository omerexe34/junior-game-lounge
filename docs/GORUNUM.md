# Görünüş

Oyuncunun onayladığı tasarım: tek fikir adın kendisidir, **basamak**. Kalın yatık harf, mürekkep, beyaz, tek sarı, sert köşe. Bütün parçalar tek resimde: `node dev/ui-oge.mjs .preview/oge.png`. Ekranlar: `node dev/ui-tour.mjs`.

## Dosyalar
`src/ui/css/` bu sırayla birleşir (`tools/stil.mjs` `stil()`; derleme, sınama ve araçlar oradan okur):
`temel` (boyalar, sıfırlama, ortak parçalar), `baslik` (başlık, yükleme, mola, sonuç, coin, güncelleme, iki kayıt), `garaj`, `online` (oda, hesap, telefon, galeri, dereceler), `hud` (sürüş, düğmeler, ipuçları), `harita` (harita, görevler, Yukarı çık, ayarlar, dil).
Ortak parçanın görünüşü yalnız `temel.css`'te değişir; ekran dosyası yerini ve boyunu verir. Dik telefon ve alçak ekran kuralları her dosyanın sonundadır. Tek başına yazılan bir sınıf (`.ad { }`) yalnız bir ekran dosyasında durur: iki ekranda aynı ad biri ötekini ezer, `tests/ui-cizim.test.mjs` yakalar.

## Boya
- Sabit: `--ink` #14202b, `--ink2`, `--ak`, `--sari` #ffc629, `--hata` (silen, yanlış), `--mavi` (nadir).
- Zemine göre: `--zemin`, `--metin`, `--hafif` (soluk yazı), `--cizgi` (ince çizgi), `--hucre` (düğme, kutu dolgusu). `.koyu` beşini tersine çevirir; içindeki düğme, seçim, çizelge kendiliğinden uyar. `.geri .kose .gsol .raf .kunye .mkart .toast .plaka .simge` hep koyudur. Ekran dosyasında önce bu beş ad kullanılır.
- **Sarı iki şeydir:** ekranın tek asıl işi ve oyuncunun kendisi (çizelgede `.sen`). Seçili, açık, yeni, puan, başlık sarı değildir.

## Yazı
- `--iri` (Sofia Sans Extra Condensed Black Italic): ad, sayı, asıl iş. `font: 700 var(--d3)/.9 var(--iri)`. `italic` yazılmaz (yüz zaten yatıktır).
- `--yazi` (Sofia Sans Condensed 600, 700, 800): okunan her şey. En ince 600.
- Metin boyları: `--y1` 14 açıklama, `--y2` 16 düğme ve gövde, `--y3` 17 satırın adı.
- İri boylar: `--d1` 22 çizelge ve fiyat, `--d2` 27 ad, `--d3` 33 ekranın adı ve sayı, `--d4` 42 büyük ad, `--d5` 58 asıl iş, `--d6` 88 derece. (844x390'da px; hepsi rem.) Büyük ile küçük yan yana durur, arası doldurulmaz.
- Tuvalde: `700 40px "Sofia Dar"` (iri), `700 20px "Sofia"`. Para işareti yazı tipindedir (`coins()`). Yeni harf ya da dil: `tools/fonts.py`; dördü birden 60 KB'yi geçmez.

## Ölçü
`--sol`, `--sag`: sayfanın kenar payı (28 px, çentik payı içinde). `--ust`: üst şeridin boyu. `--yan`: sağ sütun. `--adim`: basamağın boyu, `--at`: yüksek basılan yerin eni. Şeritler, asıl iş ve kartlar ekranın kenarına yapışır; ortada yüzen kutu olmaz. Basılan yer en az 44 px.

## Hangi iş için hangi sınıf
| iş | sınıf |
|---|---|
| ekranın asıl işi | `.ok` > `b` adı, `small` yanındaki söz (sığmazsa alta iner) |
| sayfa içindeki asıl iş | `.btn.yellow` |
| öteki yollar | `.levha` > `b`, `small`; koyusu `.levha.koyu` |
| sıradan iş, silen iş, resmin üstündeki iş | `.btn`, `.btn.red`, `.btn.bos` |
| basamaklı herhangi bir levha | `.basamak` (`--at`, `--adim` verilir; yazı `--adim`'ın altında başlar) |
| koyu yüzey | `.koyu` |
| beyaz sayfa, üst şerit, geri ve ad | `.sayfa` > `.ust` > `.geri` > `span` (`ctx.page`) |
| sağ üst küçük işler | `.kose` içinde `.simge` ya da `.btn`; sayfada `.ust` > `.kose` |
| yan yana sekme | `.raf` > `.rad[aria-selected]` |
| alt alta sekme | `.gsol` > `.gad[aria-selected]` > `b`, `span`; koyu sütun: `--kolon` (`.gorev`, `.diger`) |
| parçalı seçim, aç kapa | `.segs` > `.seg[aria-pressed]`, alt satırı `small` |
| ayar satırı, sürgü | `.sat` > `.sad` + seçim; `input[type=range]` (`--p`) |
| yazı kutusu, altındaki söz, kod | `.kutu`, `.uyari` (`.iyi`), `.kodu` |
| zaman çizelgesi | `.cizelge` > `*` > `b` yer, ad, `small`, `b` süre; oyuncu `.sen` |
| sayı ve birim, değişim | `sayi(n, birim, fark)` (`ui/oge.js`): `.sayi`, `.fark`, `.fark.az` |
| yan yana ölçüler | `olculer([[ad, sayı, birim]])` (`ui/oge.js`): `.olculer` |
| ilerleme | `ilerle(k)` (`ui/oge.js`): `.ilerle` (`--k`) |
| kutusuna sığmayan iri yazı (uzun dil, iri para) | `sigdir(el…)` (`ui/oge.js`), ekran açılınca ve boy değişince |
| yarış bandı | `bant()` (`ui/oge.js`): `.bant`, asıl işin hemen üstünde ya da bitişte |
| cüzdan, fiyat, parçanın hâli | `.cuzdan`, `.fiyat` (`.az` parası yetmez), `.takili`, `.senin`, `.kilit` |
| raf gözü | `.asili` > `.urun[aria-selected]` (`garaj.css`) |
| derece | `.para.gold` `.silver` `.bronze`, kazanıldıysa `.var` |
| resim, resim üstünde ad, seçilenin kartı | `.foto`, `.plaka`, `.mkart` |
| soru, bildirim | `.soru.basamak`, `ctx.toast` (`.toast`, `.bad`) |

Hâller: basılı `.bas` (`ui.js` koyar; yazılı olan ters döner, resimli olan çerçeve alır), seçili ters renk, kilitli soluk resim ve nedeni, kapalı `:disabled` gri. Klavye odağı iki renkli iç çerçevedir; `clip-path` keseceği için dışarı çizilmez.

## Başlık, mola, sonuç, Coin (`baslik.css`)
- Başlık: üç levha 84, 72, 60 px boyunda basamak basamak iner, sonunda "Sür": yanında hattın adı ve kaç metre indiği.
- Mola: solda kenardan kenara harita, sağda beyaz sütun; yollar satır satır, durumu sağa yaslı.
- Sonuç: rakip varsa takozda dev derece ve çizelge (ilk gelenin süresi, ötekilerin farkı); yoksa takoz genişler, içinde süre, altında koşunun dökümü; levha yazısı kadar uzar, altında yer görünür. Madalya ve para sağ üstten iner. Kart açıkken kamera sürücüyü sağdaki açıklığa alır (`main.js` `yana`).
- Coin: yedi günün hediyesi yükselen merdivendir. Sayfanın tek sarı işi hediyeyi almaktır, satış mürekkeple yazılır.

Kaydırma: yalnız `.scroll` kayar. `#app` `overflow: clip`tir; ekran içinde `scrollIntoView` yerine şeridin kendi `scrollLeft`i verilir. Uzayabilen liste (`.sduraklar`) `align-content: safe center` ile ortalanır, sığmayınca baştan başlar.

## Yasak
- Yuvarlak köşe (yalnız başparmak çubuğu, derece ve kayıt noktası yuvarlaktır), gölge, ışıma, bulanıklık, cam, renk geçişi, çift çerçeve.
- Kâğıt, kontur çizgisi, tahta, etiket, ok biçimli tabela, mavi levha; anlamı olmayan süs.
- Hap rozet, emoji, her satıra simge, resmin üstünde zeminsiz yazı, kimsenin okumadığı açıklama.
- Her şeyi ortalamak: yazı sola yaslanır, sayı sağa.
- İkinci sarı düğme. Ekranda birden çok iş aynı ağırlıkta duruyorsa biri küçülür.

**Harita** (`ui/pafta.js`): zemin gri tonları, basamak koyu, hat mürekkep, seçili hat ve oyuncu sarı; işaret yatık levhada beyaz çizim. Sürüşte köşedeki harita aynı çizimin koyu boyasıdır (`koyu`).

Kuralları `tests/ui-cizim.test.mjs` denetler. Ad ve simge: `tools/arayuz/logo.svg` → `node tools/arayuz/logo.mjs`; `tools/android/icon.svg` → `node tools/android/icons.mjs`. Yalnız dolgu, yazı öğesi yok. Simgeler `src/ui/icons.js`: iki kutu (100 büyük resimler, 24 küçükler), çizgi ucu düz, parçalar arasında tek genişlikte boşluk, tek renk (`currentColor`). Sürüş düğmesi eğik, iki köşesi kesik levhadır; sarı zıpla ve takla, kırmızı fren, ötekiler koyu. Basılı düğme beyaz dolar, kurulan zıplama basamak basamak dolar. Olağan boyda resim ile levhanın kenarı arasında 3 px kadar ya da daha çok pay kalır; en küçük düğme boyunda pay 2 px'e iner. Her hareket en okunur anında çizilir, `dev/poz.mjs` duruşundan: barspin yandan (gidon çapraz, teker maşanın arasında), table top önden (gidon, maşa ve ön teker tek yatay çizgi), whip arkadan (arka teker savrulan yanda), tailwhip önden. Şekillerin hepsi bizimdir, hazır simge takımından alınan yoktur.
