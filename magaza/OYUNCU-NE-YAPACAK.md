# Google Play: senin yapacakların

Hepsi telefonun tarayıcısından yapılır. Adres: **play.google.com/console**. Düğmelerin adı biraz başka olabilir, yakın olanı seç. Takılırsan ekranın resmini bana at.

## Bir kez
1. **Para alacağın yer.** Play Console > Ayarlar > Ödeme profili. Adını, adresini, banka hesabını yaz. Bu olmadan Coin satılamaz.
2. **Bana izin ver.** Bu çalışma ortamının ağ ayarına iki adres ekle: `dl.google.com` ve `maven.google.com`. Satışlı paketi ancak o zaman yaparım. İmza anahtarının olduğu zip dosyasını da oturuma yükle.
3. **Sunucunun anahtarı.** Sunucu, ödenen paranın gerçek olduğunu Google'a bununla sorar.
   - **console.cloud.google.com** adresini aç, yeni proje yap, aramaya *Google Play Android Developer API* yaz, **Etkinleştir**'e bas.
   - *Hizmet hesapları*'nı aç, bir hesap oluştur. İçinde **Anahtarlar > Anahtar ekle > JSON**. Bir dosya iner.
   - O hesabın e-posta gibi görünen adresini kopyala. Play Console > **Kullanıcılar ve izinler** > davet et. Tek izin yeter: *finansal verileri görme*.
   - **dash.cloudflare.com** > Workers > **ride** > Ayarlar > **Değişkenler ve gizli bilgiler** > Ekle. Tür: *Gizli*. Ad: `PLAY_KEY`. Değer: inen dosyanın içindeki yazının tamamı.
   - Aynı yere bir tane daha: ad `MAIL`, değer oyuncuların sana yazacağı e-posta. Gizlilik sayfasında herkes görür.
   - **Dosyayı kimseye yollama, sohbete de yapıştırma.**

## Uygulamayı aç
4. **Uygulama oluştur.** Ad: `Stepdown`. Dil: İngilizce (en-US). Oyun, ücretsiz.
5. **Mağaza sayfası.** Yazılar `en-US.txt` ve `tr-TR.txt` dosyalarında, resimler aynı klasörde. Kopyala, yapıştır, yükle.
6. **Uygulama içeriği.** Soruların cevabı `FORMLAR.md` dosyasında, sırayla.
7. **Paket.** Test > **Kapalı test** > Yeni sürüm. Sana vereceğim `.aab` dosyasını yükle.
8. **Coin paketleri.** Para kazanma > Ürünler > **Tek seferlik ürünler**. Beş ürün var, `URUNLER.md` dosyasında. Paket yüklenmeden bu sayfa açılmayabilir.

## Dene
9. Ayarlar > **Lisans testi**: kendi Gmail adresini ekle. Artık Coin alınca para çekilmez. Oyunu kapalı test bağlantısından kur, en ucuz paketi al. Coin geldiyse bana söyle.

## 12 kişi, 14 gün
10. Hesabın **kişisel ve yeniyse** Google herkese açmadan önce bunu ister: **en az 12 kişi, 14 gün hiç ayrılmadan** kapalı testte kalmalı.
    - 15 arkadaşının Gmail adresini topla. Birkaçı ayrılırsa sayı düşmesin.
    - Kapalı test > **Test kullanıcıları**: adresleri ekle, çıkan bağlantıyı onlara yolla.
    - Herkes bağlantıyı açıp **Katıl**'a basmalı, oyunu kurmalı ve 14 gün silmemeli.
    - 14 gün dolunca ana sayfada **Üretim erişimi iste** çıkar. Soruları bana at, cevabı yazarım.

## Yayınla
11. Üretim > Yeni sürüm > aynı paket > **Yayınla**. Bu düğmeye yalnız sen basarsın. Google'ın incelemesi birkaç gün sürebilir.
