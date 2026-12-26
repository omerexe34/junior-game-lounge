# Devir: işi yeni bir oturumda sürdürmek

Bu belge, projeyi başka bir hesapta ya da yeni bir oturumda sürdürecek kişi (ya da yapay zekâ) içindir. 26 Aralık 2026'daki durumu anlatır. Mimari `docs/MIMARI.md`, modeller `docs/MODELLER.md`, Android `docs/ANDROID.md`, sunucu `docs/ONLINE.md` içindedir; burada yalnız **ne istendi, ne bitti, ne yarım, sırada ne var** yazar.

## 0. İkinci oturumun durumu (26 Aralık, 04:00 UTC)

Bu bölüm en yenidir; aşağıdaki bölümlerle çelişirse bu geçerlidir. Dal: `claude/happy-cori-yyjnyj`. **Ara sürüm 2.9.5'in APK'sı oyuncuya verildi** (kabuk denemeleri temiz; imza anahtarı gelmediği için geçici anahtarla).

**Yarım işler:** ekiplerin ana dala alınmamış işleri ve notları `docs/devir/yarim/` klasöründedir (önce `OKU.md`). Birleşen her alanın dosyaları oradan silinir.

**Oyuncunun son iki sözü:** (1) bütün modeller 2025 ürünü gibi baştan, tek tek, canlı, downhill'e uygun; (2) gerçekteki parçaların hepsi oyunda olsun, adları ufak değişsin (Fox 34/36/38/40 Kashima, Lyrik, ZEB Ultimate … ; Magura MT7 Pro, MT5; Shimano SLX, Deore, Saint; Ice Tech ve Magura diskler). Kurallar `docs/devir/model-2025.md`, adlar `docs/devir/adlar.md`.

| Alan | Durum | Görev metni |
|---|---|---|
| Şehir: evler (ev), merdiven boyası (merdiven), duvar resimleri (resim), süs ve yarış havası (sus), hatlar (akis) | Hepsi ana dalda, cila sürüyor. Yarım: evlerin uzak hâli ve ufuk, sokak ve sahanlık döşemesi, Garden Steps'te art arda atlayış | `gorev-sehir.md`, `gorev-akis.md` |
| Bisikletler | Yeni kadro: DR Monday, Kubik 220, Kubik Scope, DR Ibex, DR Dirt Crush. Eski kadro: Santa Luz Drifter, Ravine Newton, Ravine Zeno, Trax Recess, Aspire Jackal, Ferrum Billy Goat. DR Ibex yüksek kalitede üçgen sınırını aşıyor (232 bin) | `gorev-bisiklet.md`, `model-2025.md` |
| Kasklar | Yeni: Rox Rampart, LT Design D5, Rox Swiftframe, Rox Openframe, Smythe Trunkline, Chime Transit, Smythe Vanguard, Chime Local, bere ve kep. Kalan: gözlükler | `gorev-kask.md`, `model-2025.md` |
| Çatallar (catal) | Atölye ve ilk gövde (Rox 40) ana dalda, oyuna bağlanmadı; raftaki çatallar eski iki gövdenin boyalarıdır | `gorev-catal.md` |
| Frenler ve diskler (fren) | Magma M7 Pro oyunda (`src/models/brake-kit.js`). Kalan: öteki frenler ve disk rafı (`rotor` yeri) | `gorev-fren.md` |
| Garaj ve öteki parçalar (parca) | Yeni garaj duvarı, kancalar, fiyat etiketleri, kart resimleri ana dalda | `gorev-parca.md` |
| Sürücünün üstü (koruma) | Başlamadı; dizgideki gözlük, zırh, dizlik, eldiven ve ayakkabı adları hâlâ Türkçe kaynak | `gorev-koruma.md` |
| Teleferik, Thousand Steps, taş ocağı (dag); kırmızılar (kirmizi); diller (dil) | Başlamadı; Türkçe tablo eksiksiz | `gorev-dag.md`, `gorev-kirmizi.md`, `gorev-dil.md` |
| Online'ın oyun yanı, iOS | Yarım, yamaları `yarim/` içinde, ana dala girmedi | `gorev-online.md`, `gorev-ios.md` |

Model araçları için: `pip install --target <klasör> embreex mapbox_earcut meshoptimizer`, sonra `PYTHONPATH=<klasör>`; kadro pişirme `python3 -W ignore tools/models/build.py bikes.<ad> --bake`.

**Kalan kırmızılar (26 Aralık 03:38):** `bike` (DR Ibex: üçgen, P5, teker payı), `binis` (Kubik Scope'ta takılan karede el ve ayak, çömelme), `feel-assist` (yardımsız sınırı, ilk fırın teslimatı 67/78 sn, 0,27 sn'lik parmak), `feel-ride` (191, -73'te merdivenin yanından toprağa giren sürüş), `rider` (ragdollda uyluk 0,56 esniyor), çatal dibinde Kubik Scope + Rokko Lance 1 mm, `bike-assets` yağmuru (bisiklet köşe uniformu 235), betik boyu sınırı (2,43 MB). `tools/harita.mjs` bozuk: `__game.map` artık yok, `src/world/harita.webp` eski şehri gösteriyor. Yüksek kalitede açılıştaki ısınma çizimleri 256 WebGL uyarısı veriyor (gölge dokusu bağlanmadan çizim); sürüşte sıfır.

## 1. Oyuncunun istediği (öncelik sırasıyla)
Oyunun sahibi Türkçe konuşur, teknik değildir, Android telefonda oynar. Soru sorulmasını istemez: karar ver, yap, kısa ve sade Türkçe anlat.

1. **Oynama hissi, harita ve modeller** her şeyden önce gelir. Harita bir merdiven şehri olacak; en sevilen şey merdivenden merdivene transfer atlamak. Bisiklet merdivene tam oturarak inmeli, bu bir zevk olmalı.
2. **Bütün modeller 2025 yılının downhill ürünleri gibi olacak** (oyuncunun 26 Aralık'taki sözü: "bisikletler ve kasklar iyi değil, eski model gibi duruyor, berbatlar; kask çok kalın; modellerin hepsini düzelt, tek tek, en iyi şekilde, canlı hoş olsunlar ve downhill'e uygun"). Gerçek büyük markalarınkine iyice benzeyecekler, hatta aynı duracaklar; yalnız ad değişir (Fox yerine ROX, YT yerine DR). Logolar kendi çizimimizdir. Ölçü ve kurallar: `docs/devir/model-2025.md`; adlar: `docs/devir/adlar.md`. Oyuncu biten modelleri isimleriyle resimli görmek istiyor ("bu Fox, bu YT"): gerçek marka adları yalnız ona gönderilen resimde ve sohbette geçer, depoda geçmez.
3. **Kasma ve donma olmayacak**, görüntü yine de çok iyi olacak.
4. **Global oyun:** Türkiye'ye özel hiçbir şey yok. Dil desteği var.
5. **Online oyun ve hesap açma.** Sunucuyu (VDS) oyuncu alacak.
6. **Uygulama olarak APK ve iOS.** İnternet sitesi yok. GitHub Pages ve eski yayın sayfası güncellenmez.
7. **Değiştirilebilir bisiklet parçaları:** maşa, amortisör, fren, lastik, jant, gidon, elcik, sele, pedal, kadro boyası (iki renk).
8. Arayüz yapay zekâ elinden çıkmış gibi durmayacak: emaye tabela, boyalı ahşap, kâğıt harita dili.

## 2. Kod nerede
- Tek dal: `claude/upbeat-newton-t1ig26`. **`main` eski siteyi tutar, dokunulmaz.** Son yayımlanan sürüm 2.3.0 (`c066214`). 26 Aralık'ta oyuncuya bu dalın **2.9.0 deneme APK'sı** da verildi (yeni şehir ve yeni kasklar, yarım hâliyle); sonraki sürümün numarası bundan büyük olmalı.
- İkinci oturum (26 Aralık 02:00 UTC sonrası) `claude/happy-cori-yyjnyj` dalında sürüyor ve o dal daha yenidir: önce onun ucuna bak. Yeni oturum kendine başka bir dal açabilir, en yeni uçtan başlar.
- İkinci oturumun ekipleri kendi dallarında (`yap/<alan>`, yalnız o bilgisayarda) çalışır, biten her parça ana dala alınıp gönderilir. Görev metinleri: `docs/devir/gorev-*.md`.
- İlk iş: `npm ci` (paketler depoda yoktur), sonra `npm test`.
- Dalın ucu bütün alanların birleşmiş hâlidir: yeni şehir, sürüş hissi, tempo, yeni yüz ve kasklar, pişmiş dünya, dil düzeni, sunucu. Alan dallarının (`yap/*`) uçları bu dalın geçmişinde ebeveyn olarak durur.
- Ortak iş kuralları ve alanların görev metinleri: `docs/devir/` (İngilizce; ekiplere verilen hâliyle; `ortak.md` kurallar, `gorev-*.md` alanlar, şehrin görünüşü `gorev-sehir.md`). İçlerindeki `$S`, geçici çalışma klasörüdür. Adlar: `docs/devir/adlar.md`.

## 3. Alanların durumu

| Alan | Bitti | Yarım ya da sırada |
|---|---|---|
| **Merdiven şehri** (`src/world/town-*.js`) | Yeni yerleşim: tepeden rıhtıma on iniş, 440 basamak, 108 merdiven, 34 şehir transferi; dört hat (The Cascade, Zipper, Overpass, The Elbows); 142 ev; dağ 24 m yükseldi. Dört hat acemiyle düşmeden iniyor, transferlerde acemi başarısı %92 | Bölüm 4 |
| **Sürüş hissi** | Merdivende tekerin gerçek basamağa değmesi, pedal ve fren ritmi, iniş, sayaç, duruş (`tests/his.test.mjs`) | Bağımsız denetim yapılmadı |
| **Tempo** (`src/core/tempo.js`) | Kare hızı ve netlik seçimi, yedek resim, kara kutu, ayarlarda "akıcılık" özeti (`flow.js`) | Bağımsız denetim; gerçek telefon ölçümü. `flow.js` sözleri `t()` ile çevrilecek |
| **Yüz, kask, gözlük** (`tools/models/gear/`) | Yüz ve saç baştan; altı kask kalıbı, iki gözlük, başa oturma ölçüsü | Boyalar, katalog adları ve açıklamaları, göğüslük, dizlik, eldiven, ayakkabı; dükkân kartları (`node tools/models/kart.mjs`); sözlü açılardan yeni resimler (`dev/harita/soz-acilari.mjs`) |
| **Pişmiş dünya** | `npm run app` klasör üretir, açılış kısaldı | Harita ya da kaynak değişince yeniden: bölüm 6 |
| **Dil** (`src/i18n`) | Kaynak dil İngilizce, bütün sözler `t()` içinde, Türkçe tablo, ayar, Android kabuğu, kalıcı sınama | Öteki diller: de, fr, es, pt, it, ru, pl, id, sonra ja, ko, zh; bu dillerin yazı tipleri; tuvale çizilen yazılar; taşma denetimi |
| **Sunucu** (`server/`, `docs/ONLINE.md`) | Odalar, durum iletimi, oda yarışı, hesap, bulut kaydı, dereceler, sınırlar, ad süzgeci, kurulum betiği | Oyun yanı hiç başlamadı: ağ istemcisi, öteki sürücülerin çizimi, hazır sözler, online ve hesap ekranları, `INTERNET` izni, adres süzgeci |
| **iOS** | Yalnız görev metni (`docs/devir/gorev-ios.md`) | Baştan sona |
| **Değiştirilebilir parçalar** | Tasarım (bölüm 5) ve taslak veri (`docs/devir/parca-taslak.js`, adları Türkçe: `adlar.md` ile değişecek) | Baştan sona |

## 4. Merdiven şehrinde sıradaki işler
Yerleşim `src/world/town-plan.js` (merdivenler, sokaklar, kotlar), transferler ve özel yapılar `town-data.js`, evler `town-houses.js`, taş işi `town-masonry.js`, süs `town-decor.js`, yayalar ve toplanan dişliler `town-routes.js`.

1. **Kapan:** Büyük Merdiven'in sağ üst kenarında kapalı cep (17,137), `tests/town.test.mjs` "kapana kısılma yok". Aç ya da doldur.
2. **Görünüş** (en büyük eksik; oyuncu ilk bunu görecek):
   - merdivenler uzaktan tek renk ve soluk: açık taş, boyalı ve çinili kollar (`BOYALI`), her basamağı nota çalan piyano merdiveni;
   - daha canlı ev renkleri, duvar resimleri, birkaç yüksek ev, evlerin arasında daha çok bitki, merdivenlerin üstünde çamaşır ipi ve flama;
   - ahşap rampalar, afiş, şerit, seyirci: şehir içi iniş yarışı havası;
   - teleferik (istasyonlar yaklaşık (−22,166) ve (−27,−111)); oyuncuyu yukarı taşır;
   - **The Thousand Steps:** zirveden şehre inen düz taş merdiven (x ≈ −29, z −488 … −172, yaklaşık 695 basamak);
   - taş ocağı parkına merdiven setleri;
   - havadaki ekmek halkasının yerine altın dişli modeli (adı değişti, modeli eski).
3. **Akış:** merdivenden merdivene art arda atlayışa ödül ve sayaç ("STAIR TO STAIR"); Zipper, Overpass ve Rooftops zincir gibi aksın. Dirsekler (%60–75), `dag_kutuk`, `dag_son` transferleri kolaylaşsın.
4. **Kamera:** tente ve pergola altından geçerken tek karede 2 m'ye varan sıçrama (`tests/feel-ride.test.mjs`).
5. **Yük:** mid kalitede üç bakış 260 bin üçgen sınırının biraz üstündeydi (269–283 bin), gizli yüzler atıldıktan sonra yeniden ölçülmedi; program sayısı 44, hedef 30.
6. **Yeniden üretilecek dosyalar** (yerleşim her değiştiğinde):
   `node --import ./tools/node-assets.mjs tools/yaya-yollari.mjs`, `… tools/layer-packs.mjs`, `… dev/teslim-yol.mjs`, `… tools/arayuz/pafta.mjs`, `tools/harita.mjs`; görev fotoğrafları `dev/ui-foto.mjs`.

## 5. Değiştirilebilir parçaların tasarımı
- Yuvalar: `bisiklet` öbeği (bisiklet, boya, ikinci boya) ve `parca` öbeği (maşa, amortisör, fren, lastik, jant, gidon, elcik, sele, pedal). Her yuvada bedava fabrika parçası `<önek>orj`.
- Uyum sınıfı: dh, enduro, patika, dirt. Çift taçlı maşa yalnız çift taçlı bisiklete; amortisör yalnız arkadan süspansiyonluya.
- Geometri `makeSpec(item, { fork, shock })`: baş borusu yerinde durur, yol değişmez, maşanın boyu ve eğimi değişir. Bisikletin model anahtarı parçaları da içerir.
- Her bisikletin kendi donanımı: kayıt sürümü 3, `data.builds[bikeId]`, `MIGRATE[2]`; aynı geçişte eski kasabanın yarış dereceleri silinir (harita değişti). Kayıt kodu, onarım ve deneme sürüşü birlikte güncellenir.
- Garajda uyanlar süzülür; ikinci boya renk kartı, fabrika parçası etiket resmi olur.

## 6. Komutlar
| İş | Komut |
|---|---|
| Sınama | `npm test` ya da tek dosya: `node --import ./tools/node-assets.mjs --test tests/<ad>.test.mjs` |
| Deneme sayfası | `node tools/build.mjs <çıktı.html>` (ilk söz çıktı yoludur, bayrak değil) |
| Tarayıcıda oynatma | `node tools/play.mjs <betik> --url <sayfa> --size 844x390 --touch --q low` |
| Uygulama klasörü | `npm run app` (`www/`; dünya da pişer) |
| Pişmiş dünya denetimi | `node tools/pismis-dene.mjs www` |
| APK ve AAB | `node tools/android/build-apk.mjs --aab --www www --out <dosya.apk>` |
| APK denemesi | `node tools/android/webview.mjs acilis kayit geri eski ses --apk <dosya.apk>` |
| Sunucu | `npm run sunucu`; kurulum dosyası `node server/derle.mjs` |

Harita araçları `dev/harita/` (kökten `node --import ./tools/node-assets.mjs dev/harita/<ad>.mjs <depo kökü> …`): `surus` hatları acemiyle iner, `tek` bir transferi yapar, `duz` dümdüz ineni izler, `zincir` art arda inişi dener, `yeralti` rastgele sürüşte zemin altını arar, `yarik` dar boşlukları, `hucre` yürünebilir cepleri, `katilar` ve `kim` bir noktadaki katıları bulur; `atlayis-foto`, `gez`, `yuk` `play.mjs` ile çalışır (`D=<klasör>`). Transfer başarısı: `dev/feel-olcum.mjs transfer --level kolay --n 8 --v`.

**İmza anahtarı.** APK'lar `~/.junior-freeride/debug.keystore` ile imzalanır (takma ad `junior`). Anahtar depoda yoktur, oyuncudadır; yeni oturumda aynı yere konur. Aynı anahtar olmazsa yeni APK eskisinin üstüne kurulmaz, oyuncu oyunu silmek zorunda kalır ve kaydı gider. **Anahtarı asla depoya koyma** (depo herkese açıktır).

## 7. Sınamaların durumu
Son tam koşuda 559 sınamanın 530'u geçti. Sonra eski yer adlarını arayan sınamalar yeni şehre çevrildi, `town.test.mjs` tümüyle yeşil. Kalanlar (ad: neden):
- **feel-ride (kamera):** tentelerin ve şemsiyelerin altından geçerken kamera on kadar yerde tek karede 0,5–2,7 m sıçrıyor. Bu gerçek bir kusur, önce o.
- **his:** 5 m/sn'de merdivende hız 120. karede düşüyor (iniş artık daha uzun, sahanlığa çıkıyor olabilir); arka teker basamak burnundan 47 mm'ye kadar açılıyor.
- **binis:** viraj sahnesinde bir kemik tek karede 0,18 m oynuyor; inişte çöküş az (0,77 → 0,72); pedalsız sola yatışta dış ayak alçalmıyor. Sahnelerin yeri yeni şehirde değişti, önce yerin uygun olup olmadığına bak.
- **life (güvercin):** bir konma yerinde kuş havada ya da gömülü kalıyor.
- **ilk-oturum:** son atlayış rıhtımın 1 m ötesine düşüyor (7 m/sn).
- **missions-economy:** teslimat süresi çok kısa bir rota (33 sn) ve ekonomi listesindeki transfer sayıları eski dünyaya göre.
- **feel-assist:** servis durağı sahnesi eski sokağa göre kurulu.
- **dil:** `src/core/flow.js` cümleleri hâlâ Türkçe.

## 8. Sonraki sürüm (3.0.0) için sıra
1. Bölüm 7'deki kırmızılar ve bölüm 4'ün 1., 4., 5. maddeleri.
2. Şehrin görünüşü (bölüm 4, madde 2), kask boyaları ve koruma modelleri. Her resme telefon boyunda bak; beğenmediğini geri gönder.
3. Diller, parçalar, online'ın oyun yanı, iOS.
4. Rastgele oynayan robot (`dev/maymun.mjs`), bağımsız denetim, bütün sınamalar.
5. APK ve AAB, iOS projesi, sunucu paketi, mağaza yazısı.
6. **Herkese açık yayından önce:** `src/main.js` `BOL_PARA` false yapılır. Oyunun sahibi sınırsız para istedi (26 Aralık), deneme sürümlerinde açık gelir; onun telefonunda açık kalır.

Oyuncuya verilmiş sözler: aynı açılardan yeni model resimleri; değiştirilebilir parçalar; gerçek sunucunun yük ölçümünden sonra VDS paketi önerisi; merdiven şehri ve yeni kaskların bir sonraki sürümde gelmesi.
Zamanı gelince söylenecekler: iPhone'a kurmak için Apple geliştirici hesabı (yılda 99 dolar) ve imza gerekir; Play'e koymak için Play Console hesabı gerekir; online için VDS ve alan adı gerekir.

Hiç denenmeyenler: gerçek telefonda kare hızı, sesin kulakla dinlenmesi, oyun kolu, gerçek Gradle derlemesi, iOS.
