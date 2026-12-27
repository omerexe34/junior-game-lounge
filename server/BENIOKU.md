# Birlikte sürmek: sunucu rehberi

Arkadaşlarınla aynı şehirde sürmek için bir sunucu gerekir. İki yolu var. **Birincisi bedava ve kurulu.** İkincisi, oyun çok büyürse.

## 1. Bedava sunucu (Cloudflare)

Bilgisayar, kart, komut gerekmez. Senin yapacağın yalnız üç şey, hepsi telefondan:

1. **Hesap aç.** [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up): e-posta ve parola yaz, gelen postadaki bağlantıya bas. Kart sorarsa boş geç, bedava plan yeter.
2. **Anahtar al.** [dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens): **Create Token**, sonra **Edit Cloudflare Workers** satırındaki **Use template**. "Account Resources" altında kendi hesabını, "Zone Resources" altında **All zones** seç. **Continue to summary**, **Create Token**. Çıkan uzun yazıyı kopyala. Bir kez gösterilir.
3. **Güvenli kutuya yapıştır.** Claude oturumu açınca `api.cloudflare.com` için bir kutu gösterir. Yalnız oraya yapıştır. Sohbete, dosyaya, başka bir yere yazma.

Gerisini Claude yapar: sunucuyu yükler, dener, adresini oyuna koyar. Anahtarı kaybedersen ya da biri görürse aynı sayfadan sil, yenisini al. Sunucu bu sırada çalışmayı sürdürür.

### Çalışıyor mu?
Sunucunun adresini telefonun tarayıcısında aç (adresi Claude'a sor, oyunda Çevrimiçi ekranında da yazar). **"Sunucu çalışıyor"** yazar, kaç kişinin sürdüğünü ve bugünün hakkının ne kadarının kullanıldığını söyler.

### Bedava olan ne kadar yeter?
| Birlikte | Günün hakkından gider |
|---|---|
| 2 arkadaş, 1 saat | yüzde 2 |
| 4 arkadaş, 3 saat | yüzde 10 |
| 8 arkadaş, 4 saat | yüzde 25 |
| 30 kişi, 4 saat (kodlu odalarda) | hepsi |
| açık şehirde 45 kişi, 4 saat | hepsi |

Bedava sunucuda açık şehir 64 kişiliktir. 300 kişilik şehir için kiralık sunucu gerekir.

Hak her gece **03:00**'te (Türkiye saati) baştan başlar.

### Günün hakkı biterse?
Oyun "Çevrimiçi bugünlük doldu" der ve ne zaman açılacağını yazar. Kimse oyundan atılmaz, herkes yalnız sürmeye devam eder. **Para istenmez, hiçbir hesap ve kayıt silinmez.** 03:00'te kendiliğinden açılır.

Kötü niyetli biri hakkı bitirmeye çalışırsa sunucu onu durdurur ve kalanı eski oyunculara ayırır. Yine de boş istek yağdırıp o gün kapıyı kapatabilir: içeridekiler sürer, yeni giren olmaz. Yapabileceği en kötü şey budur. Her gün olursa ikinci yola geçilir, herkesin hesabı taşınır.

### Claude'a söyleyebileceklerin
| Sen | Claude'un çalıştırdığı |
|---|---|
| "Sunucu ayakta mı?" | `node server/bulut/yolla.mjs --durum` |
| "Yeni sürümü yükle" | `node server/bulut/yolla.mjs` |
| "Yeni sürüm bozuk, geri al" | `node server/bulut/yolla.mjs --geri` |
| "Yedek al, bana gönder" | `node server/bulut/yolla.mjs --yedek` |
| "Yedeğe dön" | `node server/bulut/yolla.mjs --yukle dosya.db.gz.kilit` |
| "Satışı aç, Google anahtarım bu" | `node server/bulut/yolla.mjs --satis anahtar.json` (dosya depoya konmaz) |
| "Şikâyet edilen adlar kim?" | `node server/bulut/yolla.mjs --yonet sikayetler` |
| "Şu oyuncuyu üç gün uzaklaştır" | `node server/bulut/yolla.mjs --yonet yasakla AD 3` (geri almak: `affet AD`; kilitlenen adı da açar) |

Her yeni oturumda bir kez: `npm ci --prefix server/bulut`.

**Yedek** tek dosyadır: hesaplar, kayıtlar, dereceler. Parolasız açılmaz. Dosyayı telefonuna, parolayı başka bir yere kaydet. Ayda bir almak yeter. Dosyayı kimseyle paylaşma.

## 2. Kiralık sunucu (oyun büyürse)

300 kişinin tek şehirde sürmesi için ya da her gün 30 kişiden çok oynuyorsa. Aylık ücretlidir. Oyunun sahibi için kısa anlatım: `docs/KIRALIK-SUNUCU.md`.

1. **Kirala:** bir VDS ya da KVM VPS. Ubuntu 24.04, 2 çekirdek, 4 GB bellek, ayda 5 TB trafik, oyunculara yakın bir şehir. Panel (cPanel, Plesk) alma.
2. **Dosyayı koy:** Claude `node server/derle.mjs` ile `junior-kur.sh` dosyasını hazırlar ve herkese açık bir bağlantıya koyar (içinde parola ya da anahtar yoktur). Sunucunun konsoluna yazılacak satır: `curl -fsSLo junior-kur.sh BAĞLANTI && bash junior-kur.sh ADRES`.
3. **Tek komut:** `bash junior-kur.sh SUNUCUNUN_ADRESI`. Beş dakika sürer, sonunda adresi yazar. Bir adım olmazsa nedenini söyler. Aynı komutu yeniden çalıştırmak zarar vermez.
4. **Oyuncuları taşı:** bedava sunucudan yedek al, dosyayı kiralık sunucuya koy, `junior geri-yukle dosya.db.gz.kilit` yaz. Dosyanın yeri yerine `https://` bağlantısı da olur. Yedeğin parolasını sorar. Herkesin hesabı, kaydı ve derecesi yerindedir. Oyun giriş isterse eski ad ve parola geçer.
5. Yeni adres herkese açık adres dosyasına (`online.json`) yazılır: telefonlar kendileri bulur, yeni sürüm gerekmez. Önce hesaplar taşınır, sonra adres yazılır. Bedava sunucuya dönmek için `junior yedek` al, dosyayı `--yukle` ile geri koy.

| Komut | Ne yapar |
|---|---|
| `junior` | çalışıyor mu, kaç kişi oynuyor |
| `junior yedek` | şimdi yedek alır (her gece kendisi de alır, 14 gün saklar) |
| `junior geri-yukle DOSYA` | yedeğe döner |
| `junior guncelle DOSYA` | yeni sürümü kurar |
| `junior sehir SAYI` | açık şehir kaç kişilik (300) |
| `junior yardim` | hepsini yazar |
