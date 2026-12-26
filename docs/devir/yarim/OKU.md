**En yenisi `dallar.bundle`dır** (bütün yarım dallar, ikili dosyalarıyla; liste `DALLAR.txt`): `git fetch docs/devir/yarim/dallar.bundle 'refs/yedek/*:refs/heads/yap/*'`. Aşağıdakiler daha eski yedeklerdir.

# Yarım işler (26 Aralık, 03:35 UTC)

Oturumun kullanım sınırı dolunca ekiplerin elinde kalan, ana dala henüz alınmamış işler. Her alanın yaması kendi tabanına uygulanır:
`git checkout -b yap/<alan> <taban> && git apply --3way docs/devir/yarim/<alan>.patch`, sonra ana dal birleştirilir. İş bitince o alanın dosyaları buradan silinir. `<alan>.md` ekibin kendi notudur.

| Alan | Taban | Ne |
|---|---|---|
| ev | 536f2c3 | evlerin uzak düzeyi, ufuk, teras evleri |
| merdiven | db6597f | kaldırım ve taş döşeme, zemin dokusu |
| resim | 05e2db1 | duvar resimlerinin yeri |
| catal | d1b1e2b | yeni çatal gövdelerinin oyuna bağlanması |
| fren | 349d06a | fren hortumunun eğrisi |
| kask-b | c5bcdd7 | Rox Openframe düzeltmeleri |
| kask-c | 0976610 | Smythe Vanguard ve Chime Local kalıpları |
| online | ef50a1f | sunucuya bağlanan oyun yanı |
| ios | ef50a1f | iPhone kabuğu |
## Ekiplerin son yedeği
`ekipler.tar.xz`: 26 Aralık'ta ana dala henüz alınmamış bütün ekip işlerinin metin farkları (`yedek/<alan>.patch`, hangi commit'ten çıktığı `yedek/LISTE.txt`, ekibin notu `yedek/<alan>.md`). Uygulamak: `git checkout -b yap/<alan> <taban> && git apply --3way <alan>.patch`. Pişmiş ikili dosyalar içinde yoktur, kaynaklarından yeniden pişer. Ana dala alınan alanın yaması geçersizdir.
