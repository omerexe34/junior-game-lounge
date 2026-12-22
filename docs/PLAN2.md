# 2. sürüm: kasmasın, kolay oynansın, modeller gerçekçi dursun, Android'e hazır olsun

Oyuncunun sözü: "Bak oyun iyi ama kasma oynama kolaylıgı iyi değil + bisikletler modeller iyi değil gerçekçi downhill freeride enduro hardtail bisikletler yap modeller kaliteli dursun herşey çok iyi olsun + android için hazır hale getir".
Oyuncu büyük olasılıkla Android telefonda, yatay, iki başparmakla oynuyor. Her karar önce ona göre verilir. Mimari: `docs/MIMARI.md`.

## Hedefler
- **Akıcılık:** orta telefonda (Adreno 610-619, Mali-G57 MC2; 1600x720 ekran) sabit 60, zayıf telefonda (Mali-G52, PowerVR GE8320) sabit 30. Ani takılma yok: oyun içinde gölgelendirici derlenmez, büyük tampon yüklenmez, çöp üretilmez.
- **Kolaylık:** ilk kez oynayan biri 30 saniyede keyif almalı; düz gitmek, dönmek ve zıplamak yetmeli. Ustalık isteyen `normal` / `pro` yardım düzeyini seçer.
- **Görünüm:** bisikletler gerçek DH/FR/enduro/hardtail oranlarında ve ayrıntısında; sürücü gerçek insan oranlarında.
- **Android:** çevrimdışı, tam ekran yatay, geri tuşu, duraklatma, simge, imzalı APK.

## Kare bütçesi (yeni)
| kademe | çizim | üçgen | gölge |
|---|---|---|---|
| low | ≤ 80 | ≤ 140 bin | dünya gölgesi tek doku okuması, sürücü altında gölge |
| mid | ≤ 120 | ≤ 260 bin | aynısı + sürücü/bisiklet için küçük gölge haritası |
| high | ≤ 420 | ≤ 1 milyon | iki kademeli gölge haritası (bugünkü) |

Ölçü: `node tools/play.mjs tools/perf.mjs --size 844x390 --touch --q mid`. Başlangıç değeri (mid): çizim 195/118, üçgen 518/372 bin, yazılım GPU 575/458 ms, JS oyun p99 1.5 ms, JS çizim ort 1.9 ms, çöp 130 KB/kare. Yazılım GPU süresi yalnız kıyas içindir.

## Dosya sahipliği
Başkasının dosyasını düzeltme: raporunda yaz. `src/main.js` ana geliştiricinindir; bağlantı noktaları hazırdır:
- `core/quality.js`: `pickQuality(ayar)`, `createPacer({quality,resize})` → `begin(t)` (çizilecekse süre, atlanacaksa 0), `end()`, `fps`, `dpr`, `reset()`.
- `game/assist.js`: `createAssist({player,ground,world,missions,store,bus})` → `filter(input,dt)`, `update(dt)`, `recover(input,settled)` (kazadan kalk), `hint`.
- `game/guide.js`: `createGuide({scene,player,ground,world,missions,store,bus,quality})` → `update(dt, marker)`, `clear()`: hedefe giden yolu yerde gösterir.
- `core/native.js`: Android köprüsü (`buzz(ms)`, `exit()`, `present`); `ui.native` üstünden arayüze verilir.
- `game/avatar.js`: bisiklet + sürücü modeli ve kaza bebeği.
- `actions.tryBike(id)` / `actions.endTry()` / `actions.trial` ({id,left}): dükkândaki bisikleti bedava deneme. `hud.trial`, `hud.hint` arayüze gelir.

## Ayarlar (`store.data.settings`)
`assist: 'kolay'|'normal'|'pro'` · `controls: 'basit'|'klasik'` (basit: kendiliğinden pedal) · `steerBy: 'cubuk'|'tus'` · `hand: 'sag'|'sol'` · `padScale 0.75..1.5` · `padAlpha 0.25..1` · `buzz` · `fps: 'auto'|'30'|'60'|'max'` · `quality: 'auto'|'low'|'mid'|'high'` · `autoLevel`, `autoKey` (ölçülen kademe). Değişince `setting {key,value}` olayı yayılır.

## Dokunmatik girdi (`input.touch` → `input.state`)
Var olanlar: `steer pitch pedal brake jump press manual trick`. Yeni: `auto` (kendiliğinden pedal açık), `trick: 'oto'` (tek "Hareket" düğmesi: `assist` uçuş süresine sığan bir hareket seçer ve gerçek kimliğe çevirir). `input.state` aynı alanları taşır.
