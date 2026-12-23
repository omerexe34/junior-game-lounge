# Junior Freeride

Açık dünya freeride bisiklet oyunu: Ege kasabasında merdiven in, damdan dama transfer at, dağda downhill sür, para kazanıp bisikletini ve donanımını topla.

- **Tarayıcıda:** `index.html` dosyasını aç. Tek dosya, kurulum yok, internet istemez.
- **Android telefonda:** uygulama olarak kurulur (Android 7 ve üstü). Nasıl kurulacağı ve APK'nın nasıl üretildiği: [docs/ANDROID.md](docs/ANDROID.md).

Tarayıcıdaki kaydını uygulamaya taşımak için oyunda **Ayarlar > Kayıt > Kopyala**, öbür yanda **Yapıştır**.

## Tuşlar

| | Klavye | Telefon |
|---|---|---|
| Pedal / fren | W / S | Bisiklet kendi gider / Fren |
| Yön | A, D | Soldaki çubuk |
| Zıpla | Boşluk (basılı tut, bırak) | Zıpla (basılı tut, bırak) |
| Takla / spin (havada) | S, W / A, D | Soldaki çubuk |
| Havada hareket | J, K, L, U, I, O, P, N | Hareket (basılı tut ya da bir yana kaydır) |
| İn / bin | F | Tabela düğmesi > Bisikletten in |
| Etkileşim | E | Çıkan sarı düğme |
| Hızlı git, servis | M (haritadan) | Tabela düğmesi |
| İşaret koy / dön | T / G | Tabela düğmesi |
| Son sağlam yer | R | Tabela düğmesi |
| Harita / mola | M / Esc | Küçük haritaya dokun / Mola düğmesi |

Zorlanırsan Ayarlar > Sürüş > **Kolay** (telefonda böyle başlar): denge, iniş ve hareketleri bisiklet toparlar. Tuşların ve dokunmatik düzenin tamamı oyunda: Mola > Kontroller.

Yolunu kaybetme: hedef seçince sarı oklar seni oraya götürür. Dükkânda beğendiğin bisikleti almadan önce **Dene** ile üç dakika bedava sürebilirsin.

Oyunda zaman akar; hava kararınca bisikletin farı kendiliğinden yanar. Saati Ayarlar'daki **Günün saati** ile değiştirebilirsin.

## Geliştirme

```
npm install
npm test
node tools/build.mjs      # src/ -> index.html
```

Mimari: [docs/MIMARI.md](docs/MIMARI.md) · Modeller: [docs/MODELLER.md](docs/MODELLER.md) · Android: [docs/ANDROID.md](docs/ANDROID.md)
