import { LEVEL as L } from './town-plan.js';
const Q = Math.PI / 4;
/**
 * Transferler. at: kalkış dudağı [x, z], yaw uçuş yönü, y kalkış kotu, to: iniş kutusu {x, z, w, d, y: yaklaşık kot}.
 * early: sahanlıktan kırılan kalkışlarda, sahanlığa inen basamaklardan bu kadar metre erken uçan da sayılır (kolay düzey).
 * kicker {h, d}: dudaktaki ahşap rampa. wedge {z, h, len}: iniş kaması (üst dudağı z'de; inilen kot damsa dama oturur). v: gereken en düşük hız. lane: ev yerleşiminin boş bıraktığı koridor uçuşunkinden başkaysa.
 * Her satır tests/town.test.mjs içinde v .. 1.35v aralığında gerçek çarpışmayla denenir.
 */
export const TRANSFERS = [
  { id: 'garaj', name: 'Garaj Önü', desc: 'Isınma turu: sekiden kamaya. Annen pencereden bakıyor.', dif: 1, at: [34, -90], y: 49.725, v: 5, wedge: { z: -88, h: 0.95, len: 5 }, to: { x: 34, z: -84, w: 5, d: 9 } },
  { id: 'muezzin', name: 'Müezzinin Avlusu', desc: 'İmam evinin damından avludaki kamaya, sessizce.', dif: 2, at: [35, -60], y: L[6] + 3, v: 6.5, wedge: { z: -57.8, h: 2.2, len: 6.6 }, to: { x: 35, z: -53, w: 5, d: 9 } },
  { id: 'imam', name: 'İmam Yokuşu', desc: 'Sahanlıktan kır, imam evinin damına kon. Ezana kadar inmiş ol.', dif: 3, at: [28.3, -69.2], yaw: Q, y: L[7] - 18 * 0.1625, v: 7.2, hop: true, early: 2, to: { x: 34.6, z: -64.4, w: 8, d: 8 } },
  { id: 'hasan', name: "Kör Hasan'ın Damı", desc: 'Üst mahalleden sokağın üstünden dama. Hasan amca görmez, ama duyar.', dif: 3, at: [-108, -84], y: L[7], v: 7.5, kicker: { h: 0.5, d: 2.2 }, wedge: { z: -79.9, h: 0.62, len: 3.4 }, to: { x: -108, z: -76.4, w: 7, d: 8.6 } },
  { id: 'damdan', name: 'Damdan Dama', desc: 'Kör Hasan bitti, bacanağın damı başladı. Arada bir sokak var.', dif: 3, at: [-108, -71.6], y: L[6] + 6, v: 7.6, kicker: { h: 0.35, d: 2 }, wedge: { z: -66.35, h: 1.25, len: 5.5 }, to: { x: -108, z: -62.6, w: 7, d: 7.6 } },
  { id: 'bacanak', name: 'Bacanağın Bahçesi', desc: 'Damdan bahçedeki kamaya. Domates fidelerine dikkat.', dif: 2, at: [-108, -57.6], y: L[6] + 3, v: 6.5, wedge: { z: -55.2, h: 2.15, len: 6.4 }, to: { x: -108, z: -50.4, w: 5, d: 10 } },
  { id: 'degirmen', name: 'Değirmen Uçuşu', desc: 'Servis yolunun üstünden geç, karşı merdivene in. Yolda minibüs varsa daha güzel.', dif: 4, at: [-24, -84], y: L[7], v: 9.4, kicker: { h: 0.62, d: 2.6 }, to: { x: -24, z: -71, w: 5, d: 11 } },
  { id: 'ikiz', name: 'İkiz Merdiven', desc: 'Batıdaki merdivenin sahanlığından doğudaki merdivene transfer. Kasabanın klasiği.', dif: 4, at: [23.7, -38.9], yaw: 0.6, y: L[6] - 9 * 0.1625, v: 6.8, early: 2, to: { x: 27, z: -34.8, w: 5.4, d: 7.8 }, lane: { at: [23.7, -38.4], yaw: Q, to: { x: 28, z: -34.4 } } },
  { id: 'dolmus', name: 'Dolmuş Üstü', desc: 'Dolmuş yokuşta, sen havada. Şoför korna çalar, sen selam verirsin. Hızlı bisiklet ister.', dif: 4, at: [-44, -44], y: L[6], v: 9.2, kicker: { h: 0.62, d: 2.6 }, to: { x: -44, z: -31, w: 5, d: 11 } },
  { id: 'dirsek', name: 'Dirsek Transferi', desc: 'Merdiven sola döner, sen dümdüz gidersin.', dif: 3, at: [-98, -28.4], y: L[5] + 26 * 0.1625, v: 7, wedge: { z: -25.8, h: 3.15, len: 8.1, w: 6.4 }, to: { x: -98, z: -20.6, w: 6, d: 10.6 } },
  { id: 'yolustu', name: 'Yol Üstü', desc: 'Asfaltın üstünden Çınaraltı\'na. Hız az gelirse yola inersin, sorun değil.', dif: 4, at: [50, -8], y: L[5], v: 9.4, kicker: { h: 0.62, d: 2.6 }, to: { x: 50, z: 5, w: 5, d: 11 } },
  { id: 'begonvil', name: 'Begonvilli Duvar', desc: 'Altı buçuk metrelik istinat duvarından aşağı. Begonvile bakma, kamaya bak.', dif: 4, at: [26, 0], y: L[5], v: 7.6, wedge: { z: 3.5, h: 4.95, len: 11.5 }, to: { x: 26, z: 9.6, w: 5, d: 12.4 } },
  { id: 'nalbant', name: 'Nalbantın Damı', desc: 'Damdan merdivene, çaprazlama. Nal gibi oturacaksın basamağa.', dif: 4, at: [-89.4, 4.4], yaw: 0.6, y: L[4] + 6, v: 6.8, to: { x: -85.6, z: 9.4, w: 5, d: 7.6 }, lane: { at: [-89.4, 4.4], yaw: Q, to: { x: -84, z: 9 } } },
  { id: 'cayci', name: 'Çaycının Damı', desc: 'Çay ocağının damından meydana. İnerken bardaklara dikkat.', dif: 5, at: [-27, 8.3], y: L[4] + 6, v: 8, wedge: { z: 12, h: 3.8, len: 8.6 }, to: { x: -27, z: 17, w: 5, d: 11 } },
  { id: 'kahveci', name: 'Kahveci Transferi', desc: 'Yolun üstünden kahvenin merdivenine. İhtiyarlar bahse girer.', dif: 4, at: [76, 30], y: L[4], v: 9, kicker: { h: 0.62, d: 2.6 }, to: { x: 76, z: 43, w: 5, d: 11.4 } },
  { id: 'terzi', name: 'Terzinin Damı', desc: 'Ölçüyü al, biçtiğin yere kon.', dif: 2, at: [-62, 30], y: L[4], v: 7.2, kicker: { h: 0.5, d: 2.2 }, wedge: { z: 33.6, h: 0.62, len: 3.4 }, to: { x: -62, z: 37.4, w: 7, d: 8.4 } },
  { id: 'kalayci', name: 'Kalaycı İnişi', desc: 'Terzinin damından sokaktaki uzun kamaya.', dif: 4, at: [-62, 42.5], y: L[3] + 6, v: 7.6, wedge: { z: 46.2, h: 4.2, len: 9.2 }, to: { x: -62, z: 51.2, w: 5, d: 11 } },
  { id: 'cifte', name: 'Çifte Merdiven', desc: 'Balkondan, orta sahanlığı aşıp anıt merdivenin karnına.', dif: 3, at: [16, 72], y: L[3], v: 9, to: { x: 16, z: 83, w: 9, d: 13 } },
  { id: 'saman', name: 'Saman Pazarı', desc: 'Eskiden saman balyaları vardı. Artık merdiven var.', dif: 4, at: [-22, 64], y: L[3], v: 9.4, kicker: { h: 0.62, d: 2.6 }, to: { x: -22, z: 77, w: 5, d: 11 } },
  { id: 'saatli', name: 'Saatli Meydan Uçuşu', desc: 'Saat tam sen havadayken vurursa bir yıl şans getirir.', dif: 5, at: [42, 72], y: L[3], v: 9, wedge: { z: 77, h: 4.2, len: 9.4 }, to: { x: 42, z: 82, w: 5, d: 12 } },
  { id: 'firin', name: 'Fırın Transferi', desc: 'Sıcak ekmek kokusunun içinden fırının damına.', dif: 2, at: [44, 100], y: L[2], v: 7.4, kicker: { h: 0.5, d: 2.2 }, wedge: { z: 103.9, h: 0.62, len: 3.4 }, to: { x: 44, z: 107.8, w: 8, d: 9 } },
  { id: 'simitci', name: 'Simitçi İnişi', desc: 'Fırının damından Çarşı\'ya. Simitçi tablasını çeksin.', dif: 4, at: [44, 112.4], y: L[1] + 6, v: 7.8, wedge: { z: 116.2, h: 4.2, len: 9.4 }, to: { x: 44, z: 121, w: 5, d: 11.6 } },
  { id: 'liman', name: 'Büyük Liman', desc: 'Büyük merdivenin ilk sahanlığını aş, ikinci kola in.', dif: 3, at: [12, 140], y: L[1], v: 8.4, kicker: { h: 0.45, d: 2 }, to: { x: 12, z: 151, w: 5, d: 13 } },
  { id: 'balikhane', name: 'Balıkhane Damı', desc: 'Mezat saatinde damdan geçen bisiklet, bereket sayılır.', dif: 2, at: [-62, 140], y: L[1], v: 7.2, kicker: { h: 0.5, d: 2.2 }, wedge: { z: 143.9, h: 0.62, len: 3.4 }, to: { x: -62, z: 147.6, w: 7, d: 8.6 } },
  { id: 'mezat', name: 'Mezat Atlayışı', desc: 'Balıkhaneden büfenin çatısına.', dif: 3, at: [-62, 152.2], y: L[0] + 6, v: 7.4, kicker: { h: 0.2, d: 1.6 }, wedge: { z: 156.25, h: 1.25, len: 5.5 }, to: { x: -62, z: 160, w: 6.2, d: 7.6 } },
  { id: 'bufe', name: 'Büfe Çatısı', desc: 'Büfeden mendireğe. Tostlar senden.', dif: 1, at: [-62, 165.8], y: L[0] + 3, v: 5.8, wedge: { z: 167.6, h: 2.2, len: 6.6 }, to: { x: -62, z: 172.6, w: 5, d: 10 } },
  { id: 'iskele', name: 'İskele Boşluğu', desc: 'İskele bitti, duba başladı. Arası deniz.', dif: 2, at: [9.2, 183], y: 2.6, v: 6.6, kicker: { h: 0.4, d: 1.8 }, to: { x: 9, z: 191, w: 4, d: 9 } },
  { id: 'mavna', name: 'Kaptan Rıza\'nın Mavnası', desc: 'Rıhtımdan mavnanın güvertesine. Kaptan çayını döktürme.', dif: 3, at: [46, 176], y: L[0], v: 7.4, kicker: { h: 0.7, d: 2.4 }, to: { x: 46, z: 184.6, w: 5.4, d: 9 } },
];

/**
 * "Tepeden Limana" yarışının sonu: rıhtımın kenarında, iki babanın arasında ahşap rampa. Bitiş takı dudağındadır, sürücü denize uçar (game/finale.js).
 * x, z: dudağın ortası, uçuş yönü güney; w, d, h: rampanın eni, boyu, yüksekliği. İskele 5 m doğuda, en yakın tekne 11 m batıda: uçuşun önü açıktır.
 * run: Orta Hat'tan ayrılan yol [x, z]: liman merdiveninin batı yarısından inilir ki yumuşak bir yayla rampaya dönülsün. shore: denizden çıkanın konacağı yer [x, z, yön].
 */
export const FINALE = { x: 0, z: 176, y: L[0], yaw: 0, w: 3.6, d: 3.4, h: 0.9, run: [[5, 138.5], [4.6, 145], [4, 151.4], [3.4, 158.3], [0, 170.5], [0, 175.7]], shore: [-7, 172, -2 * Q] };

/** Elle yerleştirilen yapılar: transfer damları ve hikâyesi olan binalar. role adları town.js'te kullanılır. */
export const SPECIAL = [
  { id: 'garaj', x: 25, z: -103.2, w: 9, d: 8, floors: 2, roof: 'gable', y: 49.725, wall: 'plaster', color: '#fbf7ee', shop: { sign: 'GARAJ 48', awning: false, color: '#2d6ea6' }, plain: ['back'], balcony: false },
  { id: 'hasan1', x: -108, z: -76, w: 8, d: 8.8, floors: 2, roof: 'flat', flat: true, k: 6 },
  { id: 'hasan2', x: -108, z: -62, w: 8, d: 8.8, floors: 1, roof: 'flat', flat: true, k: 6 },
  { id: 'imamEvi', x: 35, z: -64.6, w: 8.4, d: 9.2, floors: 1, roof: 'flat', flat: true, k: 6 },
  { id: 'nalbantEvi', x: -93.6, z: 4.8, w: 8.4, d: 9, floors: 2, roof: 'flat', flat: true, k: 4 },
  { id: 'cayEvi', x: -27, z: 4.3, w: 8.4, d: 8, floors: 2, roof: 'flat', flat: true, k: 4, shop: { sign: 'ÇINARALTI ÇAY OCAĞI', awning: false } },
  { id: 'terziEvi', x: -62, z: 37.8, w: 8.4, d: 9.4, floors: 2, roof: 'flat', flat: true, k: 3, shop: { sign: 'TERZİ NURİ', awning: false } },
  { id: 'firin', x: 44, z: 107.9, w: 9, d: 9, floors: 2, roof: 'flat', flat: true, k: 1, shop: { sign: 'TARİHİ ÇARŞI FIRINI', awning: false, color: '#8f4038' } },
  { id: 'dukkan', x: -10, z: 114, w: 12, d: 9, floors: 2, roof: 'gable', k: 1, wall: 'plaster', color: '#fbf7ee', shop: { sign: 'USTA BİSİKLET', sub: 'satış · tamir · ekipman', awning: '#ffc629', color: '#1747a6', signColor: '#1747a6' }, balcony: false },
  { id: 'balikhane', x: -62, z: 147.8, w: 8.4, d: 8.8, floors: 2, roof: 'flat', flat: true, k: 0, shop: { sign: 'BALIKHANE', awning: false, color: '#1773b8' } },
  { id: 'bufe', x: -62, z: 161, w: 6.6, d: 9.6, floors: 1, roof: 'flat', flat: true, k: 0, plain: ['back'], shop: { sign: 'MENDİREK BÜFE', awning: false, color: '#c8502b' } },
];

/** Teslimat kapıları: [ad, x, z]. Ev ve bahçe yerleşimi bunların önünü boş bırakır. */
export const DELIVERIES = [
  ['Usta Bisiklet', -5, 121], ['Fırın', 38, 121], ['Çay Ocağı', -20, 12], ['İmam Evi', 28.5, -56], ['Kör Hasan', -101, -54], ['Saatli Meydan', 27, 93], ['Mendirek Feneri', -62, 191], ['Yel Merdiveni', 66, -56],
];
