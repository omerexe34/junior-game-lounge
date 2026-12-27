# Play Console formlarının cevapları

Cevaplar oyunun ve sunucunun kendi kodundan çıkarıldı (26 Aralık 2026). Google'ın soruları değişebilir. Bu oturumda Google'ın yardım sayfaları kapalıydı: soruların sözü ezberden yazıldı, burada olmayan bir soru çıkarsa resmini at.

## Gizlilik politikası
Sunucunun adresi, sonuna `/privacy`. Metnin kopyası `gizlilik.html`. Sunucunun adresini sana ayrıca yazarım, depo herkese açık olduğu için burada durmaz. Önce yeni sunucu yüklenmeli ve `MAIL` konmalı, yoksa sayfada iletişim adresi görünmez.

## Reklamlar
Reklam ağı, araya giren reklam ve reklam kimliği yok. Ama oyunun şehrinde senin kendi uygulamanın (FREERIDERX APP, freeriderx.com) durağan pankartları asılı: yalnız yazı, dokunulmaz, bağlantı açmaz, hiçbir şey ölçmez.

**Konsolda bak:** Google'ın "Uygulamanız reklam içeriyor mu?" sorusunun altındaki açıklamayı oku. Geliştiricinin kendi öbür uygulamasını tanıtması da reklam sayılıyorsa cevap **Evet** olmalı; mağaza sayfasında "Reklam içerir" yazar, başka bir şey değişmez. Google'ın sayfası bu oturumda açılamadı, bu yüzden kesin cevap yazmıyorum. Emin olamazsan "Evet" güvenli olandır.

**App Store Connect'te bak:** yaş derecelendirmesindeki reklam sorusu ile gizlilik bölümündeki "Üçüncü taraf reklamı / geliştiricinin kendi reklamı" amaçları. Pankart için hiçbir veri toplanmaz, bu yüzden gizlilik cevapları değişmez; yaş sorusunu pankartları düşünerek cevapla.

Mağaza yazısındaki başlık bu yüzden "Reklam yok" değil, "Araya giren reklam yok". Gizlilik metni de aynısını söyler: reklam ağı ve araya giren reklam yok, şehirde kendi uygulamamızın durağan pankartları var.

## Uygulama erişimi
Bütün özellikler kısıtlamasız açık. Giriş gerekmez, birlikte sürmek için de misafir kimliği kendiliğinden açılır.

## Veri güvenliği
| Soru | Cevap |
|---|---|
| Kullanıcı verisi topluyor ya da paylaşıyor mu? | Evet, topluyor. Kimseyle paylaşmıyor |
| Aktarımda şifreli mi? | Evet, hepsi |
| Hesap açılabiliyor mu? | Evet, kullanıcı adı ve parola ile |
| Veriyi silme yolu var mı? | Evet. Adres: sunucunun adresi, sonuna `/delete`. Oyunda: Çevrimiçi > Hesap > Hesabı sil |
| Reklam, izleme, analiz için kullanılıyor mu? | Hayır, hiçbiri |

Toplanan türler. Hepsinde: **paylaşılmaz**, yalnız çevrimiçi sürenden ya da mağazadan bir şey alandan, yani **isteğe bağlı**.

| Tür | Ne | Amaç | Saklanır mı |
|---|---|---|---|
| Kişisel bilgiler > Ad | Oyuncunun kendi yazdığı sürücü adı. Gerçek ad sorulmaz | Uygulama işlevi, hesap yönetimi | Evet |
| Kişisel bilgiler > Kullanıcı kimlikleri | Sunucunun verdiği rastgele kimlik | Uygulama işlevi, hesap yönetimi | Evet |
| Finansal bilgiler > Satın alma geçmişi | Alınan paketin adı, günü, makbuzun özeti | Uygulama işlevi, sahteciliği önleme | Evet |
| Uygulama etkinliği > Diğer işlemler | Oyun kaydı, yarış süreleri, inilen basamak, ad şikâyetleri | Uygulama işlevi | Evet |
| Ses > Ses kayıtları | Arkadaş odasındaki konuşma | Uygulama işlevi | Hayır, geçici işlenir: canlı iletilir, kaydedilmez |

İşaretlenmeyecekler ve nedeni:
- **Kart ve ödeme bilgisi:** Google alır, oyuna hiç gelmez.
- **E-posta, telefon, adres, yaş, konum, kişiler:** hiç sorulmaz.
- **Fotoğraf ve video:** oyundaki telefon oyunun kendi görüntüsünü çeker, telefondan çıkmaz.
- **Mesajlar:** yazışma yok, yalnız "Güzel!" gibi hazır sözler var ve saklanmaz.
- **Cihaz kimliği, çökme kaydı, tanılama:** toplanmaz. Ağ adresi yalnız sunucunun belleğinde, bağlantı sürerken durur.

## Uzaktan güncelleme
Mağaza paketinde kapalıdır, yeni sürüm yalnız Google Play'den gelir. Deneme uygulamasındaki güncelleme (`GUNCELLE`) mağaza paketine konmaz: Google, kendi dışından kod indiren uygulamayı kaldırabilir, gizlilik metni de "tek başına oynarken telefondan bir şey çıkmaz" der.

## İçerik derecelendirmesi
Tür: **oyun**.

| Soru | Cevap |
|---|---|
| Şiddet | Hayır. Sürücü düşer ve kalkar, kan ve yaralanma yok, kimse kimseye vurmaz |
| Korku, cinsellik, çıplaklık, küfür | Hayır |
| Alkol, tütün, uyuşturucu | Hayır |
| Kumar ya da kumar benzeri oyun | Hayır |
| Oyuncular birbiriyle iletişim kurabiliyor mu? | **Evet.** Kodla girilen arkadaş odasında sesli konuşma. Herkese açık odada yalnız hazır sözler. Susturma, gizleme ve şikâyet var |
| Konumu başka kullanıcılarla paylaşıyor mu? | Hayır |
| Gerçek parayla dijital ürün satılıyor mu? | **Evet**, Coin ve 30 günlük oda geçişi (abonelik değil) |
| Satın alınanlarda şans var mı (sandık, çekiliş)? | Hayır. Ne alındığı önceden bellidir |

## Hedef kitle
**13-15, 16-17 ve 18 yaş üstünü** seç, daha küçüğünü seçme.
- Oyunda sesli konuşma, herkese açık odalar ve gerçek parayla satış var. 13 yaş altı seçilirse Google'ın aile kuralları da eklenir: ebeveyn onayı, ek inceleme.
- "Mağaza sayfası çocukların ilgisini çeker mi?" sorusuna **Hayır**.

## Kalanlar
Haber, devlet, finans, sağlık, COVID uygulaması mı: **hayır**. Kategori: **Oyun > Spor**.

Hassas izin: yalnız mikrofon. Nedeni sorulursa: *Voice chat between friends in a private room. The game asks first, the voice is sent live and never recorded.*
