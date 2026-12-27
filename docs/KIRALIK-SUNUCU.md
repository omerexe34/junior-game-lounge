# Kiralık sunucu: senin yapacakların

300 kişinin aynı şehirde sürmesi için ayda ücretli küçük bir bilgisayar kiralanır. Oyunun yeni sürümü gerekmez: adres değişince bütün telefonlar yeni sunucuyu kendileri bulur. Hesaplar ve kayıtlar taşınır.

## 1. Ne kiralayacaksın
Bir **VPS** (bazı firmalar "VDS" ya da "bulut sunucu" der). Sipariş ekranında şunlara bak:

| | |
|---|---|
| İşletim sistemi | **Ubuntu 24.04** |
| İşlemci | **2 çekirdek** |
| Bellek | **4 GB** (2 GB da yeter) |
| Disk | 20 GB ya da çoğu |
| Aylık trafik | **5 TB ya da çoğu**, "sınırsız" da olur |
| Yer | oyuncuların çoğuna yakın: İstanbul ya da Almanya |

Hazır panel (cPanel, Plesk), yedek paketi, "yönetilen sunucu" **alma**, gerekmez. En ucuz planların çoğu bu ölçüdedir.

İstersen bir de **alan adı** al (oyun.ornek.com gibi, yılda bir ücret). Zorunlu değil, ama iyi olur: ileride sunucuyu değiştirirsen adres aynı kalır.

## 2. Kurmak
1. Claude'a "sunucuyu kiraladım" de. Sana tek satırlık bir komut verir.
2. Firmanın sitesinde sunucunun sayfasını aç, **Konsol** (Console, VNC) düğmesine bas. Kullanıcı adı `root`, parola firmanın verdiği.
3. Satırı yapıştır, Enter'a bas, beş dakika bekle.
4. Sonunda **SUNUCU HAZIR** yazar. Yazmazsa nedenini Türkçe söyler. Aynı satırı yeniden yapıştırmak zarar vermez.

## 3. Claude'a vereceğin üç şey
1. **IP adresi.** Firmanın sayfasında yazar, dört sayıdır.
2. **Alan adın**, aldıysan.
3. **Kurulumun son satırları.** Ekranın fotoğrafı da olur.

**Parolayı hiç kimseye yazma.** Claude'a da, sohbete de, dosyaya da. Claude onu istemez, gerekmez. Yanlışlıkla yazdıysan firmanın sayfasından hemen değiştir.

## 4. Sonrası
- **Hesapların taşınması:** Claude sana ikinci bir satır verir, onu da aynı konsola yapıştırırsın. Yedeğin parolasını sorar, parolayı oraya sen yazarsın (yazarken görünmez). Bitince "taşıdım" de.
- Claude yeni adresi oyunun okuduğu dosyaya koyar. Oyunu açan herkes yeni sunucuya gider.
- Sunucu kapanır ya da takılırsa kendiliğinden açılır. Her gece yedek alır, on dört gün saklar. Güvenlik güncellemelerini kendisi kurar.
- Nasıl gittiğini görmek: konsola `junior` yaz.
- Kaç kişilik olduğunu değiştirmek: `junior sehir 200`.
- Ücretini ödemeyi unutursan firma sunucuyu siler. Otomatik ödeme aç, ayda bir yedek iste: "Claude, yedek alalım".
