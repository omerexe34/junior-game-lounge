/**
 * Seni çeken arkadaşın sözleri (docs/devir/gorev-seslendirme.md). Oyun bu dosyayı okumaz: tools/seslendir.mjs okur, sesleri assets/anlatici/<dil>.ses paketine koyar.
 * Sözler çeviri değildir: her dilde o an ne denirse odur, bu yüzden t() yolundan geçmez. Yazılı cümle, spiker ağzı, sövgü, aşağılama yok; çocuklar oynuyor.
 * Adlar okunduğu gibi yazılır (Scalara: Skalara). Köşeli ayraç söyleyiş yönergesidir. Bir durumun kaç sözü varsa o kadar varyantı olur; ne zaman söyleneceği audio/dost.js'tedir.
 * Bir sözü değiştirince yalnız o yeniden seslendirilir, sırası değişen yeniden yapılmaz.
 */
export const SESLER = {
  tr: { id: '0yPH5QBdN7W2kpLjfaL4', code: 'tr' }, // oyuncu seçti
  en: { id: '3jR9BuQAOPMWUjWpi0ll', code: 'en' }, // aynı huyda: genç, rahat, reklam değil
  soluk: { id: 'qUGjOGoUuQBTUqwY8n0e', code: '' }, // sürücünün kendi sesi; arkadaşınkiyle karışmasın diye başkası
};

export const SOZLER = {
  acilis: { tr: ['[excited] Ya burası Skalara, her yer merdiven! Kamera bende, sal kendini.'], en: ["[excited] So this is Scalara, it's all stairs! I got the camera, just ride."] },
  basla: { tr: ['Hadi, kayıttayım.', '[excited] Çekiyorum ha, göster kendini!'], en: ["Okay, I'm rolling.", "[excited] Camera's on, show me something!"] },

  pedal: { tr: ['Bas pedala, hadi hadi!'], en: ['Go on, pedal, pedal!'] },
  steer: { tr: ['Yat biraz, kendi döner.'], en: ["Just lean, it'll turn."] },
  hop: { tr: ['[shouting] Zıpla, şimdi!'], en: ['[shouting] Jump, now!'] },
  trick: { tr: ["[excited] Havadayken bi' şey yap!"], en: ['[excited] Do something up there!'] },
  teker: { tr: ['Ön tekeri kaldır, bırakma!'], en: ['Pull the front wheel up, hold it!'] },
  oldu: { tr: ['Heh, oldu işte.'], en: ['There you go.'] },

  buyuk: { tr: ['[shouting] Yok artık ya!', '[laughs] Nasıl indin öyle?', '[shouting] Uçtun be, uçtun!', '[excited] O neydi öyle, o neydi!', '[out of breath] Kalbim durdu valla.'], en: ['[shouting] No way! No way!', "[laughs] How'd you land that?", '[shouting] Dude, you flew!', '[excited] What was that? What was that!', '[out of breath] My heart just stopped.'] },
  temiz: { tr: ['Yağ gibi indi.', 'Of, çok temiz.', '[whispers] Bak, ses bile çıkmadı.'], en: ['Oh, that was smooth.', 'Mmm, butter.', "[whispers] Didn't even make a sound."] },
  zor: { tr: ['[laughs] Zor kurtardın ha!', 'Ucuz atlattın, ucuz.', '[excited] Hoop, toparladı!'], en: ['[laughs] Barely saved it!', 'That was close. Way too close.', '[excited] Whoa whoa, saved it!'] },
  transfer: { tr: ['[shouting] Karşıya geçti ya!', '[excited] Oldu, oldu, geçtin!', '[laughs] Oradan oraya mı atladın?'], en: ['[shouting] Made the gap!', "[excited] Yes, yes, you're across!", '[laughs] You jumped that? For real?'] },
  iki: { tr: ['İki etti, devam!', "[excited] Bi' daha, bi' daha!"], en: ["That's two, keep going!", '[excited] Again, again!'] },
  uc: { tr: ['[shouting] Üç oldu, üç!'], en: ["[shouting] That's three!"] },
  seri: { tr: ['[laughs] Hâlâ gidiyo ya!', '[shouting] Bitmiyo, bitmiyo!'], en: ['[laughs] Still going!', "[shouting] It doesn't stop!"] },
  serirekor: { tr: ['[shouting] Böylesini hiç çekmedim!'], en: ['[shouting] Never filmed one like that!'] },
  hareket: { tr: ['[laughs] Havada neler yaptı ya!', '[excited] Bunu herkese atıyorum!', '[shouting] Ne yaptın sen öyle!'], en: ['[laughs] What were you doing up there?', "[excited] Everybody's getting this clip!", '[shouting] What did you just do!'] },
  hizli: { tr: ['[shouting] Çok hızlısın, çok!', '[out of breath] Yetişemiyom sana!'], en: ['[shouting] Too fast! Way too fast!', "[out of breath] I can't keep up!"] },
  basamak: { tr: ['[laughs] Kaç basamaktı o öyle?', '[out of breath] Ben yürüyerek inemem onu.', 'Dişlerin yerinde mi?'], en: ['[laughs] How many steps was that?', "[out of breath] I can't even walk down that.", 'Still got your teeth?'] },
  tekteker: { tr: ['[excited] Tek teker, bak bak!', '[whispers] İndirme, indirme.', '[excited] Gidiyo, gidiyo!'], en: ['[excited] One wheel, look at that!', "[whispers] Don't drop it, don't drop it.", '[excited] Keep it up, keep it up!'] },

  dusme: { tr: ['[laughs] İyi misin?', "Bi' şey yok, kalk kalk.", '[laughs] Onu da çektim valla.', 'Kaskın sağlammış.', '[laughs] Yeri buldun.', "Olur öyle, bi' daha."], en: ['[laughs] You good?', "You're fine, get up.", '[laughs] Got that on film, too.', 'Good helmet, huh?', '[laughs] Found the ground!', 'Happens. Go again.'] },
  suya: { tr: ['[laughs] Suya gitti ya!', '[laughs] Havlu getireyim mi?'], en: ['[laughs] Straight in the water!', '[laughs] Want a towel?'] },
  denize: { tr: ['[shouting] Denize atladı, denize!'], en: ['[shouting] Into the sea! Into the sea!'] },

  say3: { tr: ['Üç!'], en: ['Three!'] },
  say2: { tr: ['İki!'], en: ['Two!'] },
  say1: { tr: ['Bir!'], en: ['One!'] },
  git: { tr: ['[shouting] Bas bas bas!'], en: ['[shouting] Go, go, go!'] },
  sonkapi: { tr: ['[shouting] Son kapı, bas!', '[excited] Az kaldı, az!'], en: ['[shouting] Last gate, go!', '[excited] Almost there!'] },
  rakip: { tr: ['[excited] Biri düştü, kaç!'], en: ['[excited] Somebody fell, go now!'] },
  altin: { tr: ['[shouting] Altın! Altını aldın!'], en: ['[shouting] Gold! You got gold!'] },
  gumus: { tr: ['Gümüş, hiç fena değil ha.'], en: ['Silver, not bad at all.'] },
  bronz: { tr: ["Bronz tamam, bi' daha mı?"], en: ['Bronze. Wanna go again?'] },
  rekor: { tr: ['[shouting] Rekor kırdın ya, rekor!', '[excited] En iyi süren bu!'], en: ["[shouting] New record! That's a record!", "[excited] That's your best one yet!"] },
  kilpayi: { tr: ['[sighs] Kıl payı ya, kıl payı.', '[sighs] Of, azıcık kaldı.'], en: ['[sighs] Ah, so close!', '[sighs] Just a hair, man.'] },
  olmadi: { tr: ["Boş ver, bi' daha.", 'Olsun, ısındın işte.'], en: ['Forget it, go again.', "It's fine, that was a warm-up."] },

  dag: { tr: ['Dağa çıktık, oh, hava mis.'], en: ['Up on the mountain. Smell that air.'] },
  ocak: { tr: ['[excited] Buranın rampaları çok fena.'], en: ['[excited] The ramps here are nuts.'] },
  liman: { tr: ['[laughs] Limana indik bile.'], en: ["[laughs] We're at the harbour already."] },
  arkadas: { tr: ['[excited] Bak, biri geldi!'], en: ["[excited] Hey, somebody's here!"] },
  yagmur: { tr: ['Yağmur başladı, taşlar kayar ha.', '[laughs] Islandık iyi mi!'], en: ["It's raining, the stones get slippery.", "[laughs] Great, now we're soaked."] },
  gece: { tr: ["Gece bi' başka ya burası."], en: ['This place is different at night.'] },
  cark: { tr: ['[excited] Kaptı çarkı!'], en: ['[excited] Got the cog!'] },
  bekliyor: { tr: ['[whispers] Kayıt hâlâ açık ha.', '[laughs] Pil bitiyo, hadi.'], en: ['[whispers] Still recording, you know.', "[laughs] Battery's dying, come on."] },
};

/**
 * Daha kaydedilmemiş sözler: oyun bunları bilmez. Kayıt hakkı olunca SOZLER'e taşınır (var olan durumda dizinin sonuna), yeni durum audio/dost.js RULES'a da yazılır, sonra tools/seslendir.mjs koşulur.
 * Tek sözü olan ve sık yaşanan anlar önce gelir: altın, üçlü, rakibin düşmesi, zincir rekoru aynı sözü beş dakikada bir duyurur.
 */
export const EKSIK = {
  altin: { tr: ['[laughs] Altın bu, altın!', "[excited] Bak bak, birinci sınıf iniş!"], en: ["[laughs] That's gold, man!", '[excited] Look at that, gold!'] },
  gumus: { tr: ["Gümüş. Altın az ötede."], en: ["Silver. Gold's right there."] },
  bronz: { tr: ['[laughs] Bronz da bronzdur.'], en: ['[laughs] Hey, bronze counts.'] },
  uc: { tr: ['[laughs] Üçüncü merdiven bu ya!'], en: ['[laughs] Third stair in a row!'] },
  serirekor: { tr: ['[excited] En uzunu bu, en uzunu!'], en: ['[excited] Longest one yet!'] },
  rakip: { tr: ['[laughs] Öndeki yuvarlandı!'], en: ['[laughs] That guy went down!'] },
  oldu: { tr: ['Hah, böyle.', 'Kaptın işi.'], en: ['Yeah, like that.', 'You got it.'] },
  tekrekor: { tr: ['[shouting] Bu kadar uzun gitmedin hiç!'], en: ['[shouting] Your longest one ever!'] }, // tek teker rekoru
  birinci: { tr: ['[shouting] Herkesi geçtin!', '[excited] İlk sen indin!'], en: ['[shouting] You beat them all!', '[excited] First one down!'] }, // yarışta sıra
  sonuncu: { tr: ['[laughs] Hepsi bekliyo seni.'], en: ["[laughs] They're all waiting for you."] },
  yolculuk: { tr: ["[excited] Oo, hoş geldin!"], en: ['[excited] Hey, welcome back!'] }, // birkaç gün sonra dönen oyuncu
  macka: { tr: ['[excited] İşte Maçka, üçlü burada!'], en: ['[excited] This is Machka, the triple is here!'] },
  yenibisiklet: { tr: ['[excited] Yeni bisiklet mi o?'], en: ['[excited] Is that a new bike?'] },
};

/** Sürücünün sözsüz sesleri, bütün diller için ortak. Acı ve çığlık yok. */
export const SOLUK = {
  zorla: ['[grunts] Hıh!', '[strained] Hngh!', '[exhales sharply] Hff!'], // sert pedal
  inis: ['[exhales] Hah.', '[exhales] Huuh.', '[exhales] Hıh.'], // ağır iniş
  sevinc: ['[shouting] Vuhuu!', '[excited] Yuhuu!'], // büyük uçuş
  of: ['Uff!', '[excited] Voov!', 'Oy!'], // düşüş
  gul: ['[laughs] Hahah!'], // kurtarınca
  ic: ['[sighs] Ooof.'], // kıl payı
};
