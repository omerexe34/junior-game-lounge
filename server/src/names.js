import { refuse } from './refusal.js';

/**
 * Oyuncu adı: 3-16 harf ya da rakam, her alfabeden. Oyunda serbest yazılan tek şey budur; çocuklar da oynuyor.
 * Süzgeç bir duvar değil bir elektir: açıkça kötü olanı geri çevirir, kalanı şikâyetle düzelir (accounts.js report).
 * Çin, Japon ve Kore yazısında tek işaret bir hecedir, iki harf sayılır: iki işaretlik adlar geçer, en uzunu levhaya sığar.
 */
export const NAME_MIN = 3, NAME_MAX = 16;
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u, size = name => [...name].reduce((n, c) => n + (WIDE.test(c) ? 2 : 1), 0);

// Birbirine benzeyen harfler tek harfe iner: Kiril ve Yunan harfleri, noktasız ı, çizgili harfler
const ALIKE = { ı: 'i', ł: 'l', đ: 'd', ð: 'd', ø: 'o', ħ: 'h', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th', ə: 'e', ƒ: 'f', а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h', α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', μ: 'm', ν: 'v', ο: 'o', ρ: 'p', σ: 'o', ς: 's', τ: 't', υ: 'u', χ: 'x', ω: 'w' };
const LEET = { 0: 'o', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g' };
const fold = s => s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^a-z0-9]/g, c => ALIKE[c] ?? c);
/** İki ad aynı mı diye bakılan hâli. Büyük küçük harf, aksan, O ile 0, l ile 1 fark etmez: kimse başkasının adına benzeyen bir ad alamaz. */
export const nameKey = name => (/[a-z\u0370-\u052f]/i.test(name) ? fold(name) : name.normalize('NFKC').toLowerCase()).replace(/0/g, 'o').replace(/[1l]/g, 'i');

/* Kötü sözler, fold'dan geçmiş hâlleriyle karşılaştırılır. ANY: adın neresinde olursa olsun; WHOLE: yalnız adın tamamıysa ("Hancock", "Montenegro", "Cumhur" gibi sıradan adlar takılmasın). */
const ANY = `
  fuck shit bitch sexy dickhead bigdick bigcock cunts nigger nigga faggot retard whore slut penis vagina pussy dildo porn rapist pedofil pedophil paedo hitler asshole cocksuck blowjob handjob masturb jerkoff cumshot twat bastard motherf killyour tranny wetback boobs siegheil holocaust gestapo rapeme suckmy
  orospu orosbu siktir siktim sikecem sikerim sikeyim sikis sikik amcik aminakoy aminako aminas yarrak yarrag gavat kahpe pezevenk ibne gotver gotune gotunu dalyarak kaltak fahise serefsiz yavsak kancik surtuk gerizekali
  arschloch fotze hurensohn wichser schlampe missgeburt ficken ficker scheiss scheisse schwuchtel kanake nutte
  putain salope connard connasse encule batard niqueta bougnoul couille branleur salaud
  putamadre hijodeputa hijaputa mierda cabron gilipolla pendejo maricon chinga culero follar
  caralho foder fodase buceta viadinho cuzao arrombado piroca punheta xoxota boquete
  cazzo stronzo stronza puttana vaffancul minchia coglion frocio porcodio diocane zoccola mignotta ricchion
  kanker klootzak tyfus flikker neuken godverdom
  kurwa kurwy chuj jebac jebany pierdol skurwysyn dziwka
  blyat bliat blyad pidor pidar pizda pizdec mudak gandon zalupa shluha shlyuha nahuy naxuy nahui хуй хуе хуё пизд ебать ебан ебал ебут бляд блят мудак пидор пидар гандон шлюх залуп дроч
  sharmut sharmout kosomak kosomk kossom شرموط قحبة منيوك كسم
  kontol memek ngentot bangsat jancok pukimak madarchod maderchod behenchod bhenchod bhosdi bhosadi chutiya chutiye gaand
  まんこ ちんこ ちんぽ セックス 傻逼 操你 草你 婊子 鸡巴 他妈 씨발 시발 병신 개새 보지 자지 창녀
  μαλακ πουταν γαμω γαμησ poutana fitta kurva picsa futut`;
const WHOLE = `
  fuk fck cunt nazi nazis neonazi kkk kys kike gook coon spic chink dyke negro tits cock dick sex xxx anal anus arse ass cum hoe milf wank rape pedo heil meth cocaine heroin weed
  amk aq sik sikko got pic pust dol amq arsch fick hure muschi schwanz spast pute pede merde merda chier fdp negre ntm puta putas puto cono marica verga polla pollas zorra joder panocha
  porra foda viado vadia vsf troia culo figa fica kut hoer lul homo tering huj cipa suka xuy yob сука хер жопа كس زب نيك خول zebi kahba anjing perek pepek dcm vcl kuk muie fasz geci malaka 死ね シネ`;
/** Sunucudan geliyormuş gibi duran adlar. */
const OURS = 'admin administrator moderator mod official support staff system server juniorfreeride juniorgame developer gamemaster root null undefined deleted';

const words = s => s.trim().split(/\s+/).map(fold), some = (list, letter) => words(list).map(w => [...w].map(c => letter(c) + '+').join('')).join('|');
// Uzun sözde l ile i birdir ("nlgger"); kısasında değil, yoksa "Anali" gibi adlar takılır
const LONG = new RegExp(some(ANY, c => (c === 'i' || c === 'l' ? '[il]' : c)), 'u'), SHORT = new RegExp(`^(?:${some(WHOLE, c => c)})$`, 'u'), RESERVED = new Set(words(OURS).map(nameKey)), BOSS = /admin(?!ton)|moderator|juniorfreeride/; // "Admln", "TheAdmin": kendini görevli gibi gösteren, çocuklardan parola isteyebilir
/** Harf yerine rakam ve uzatılan harf işe yaramaz: "sh1t", "fuuuck", "f7u8c9k". Kısa sözde sondaki rakam sayıdır, harf değil: "Ana1" bir addır. */
export function rude(name) {
  const f = fold(name), plain = f.replace(/\d/g, ''), read = (s, one) => s.replace(/\d/g, d => (d === '1' ? one : LEET[d] ?? d)), base = f.replace(/\d+$/, '');
  return /1488/.test(f) || [plain, read(f, 'i'), read(base, 'i')].some(t => RESERVED.has(nameKey(t)) || BOSS.test(nameKey(t))) || [plain, read(f, 'i')].some(t => LONG.test(t)) || [plain, read(base, 'i'), read(base, 'l')].some(t => SHORT.test(t));
}

const LETTERS = /^[\p{L}\p{M}0-9]+$/u, HIDDEN = /[\u115f\u1160\u17b4\u17b5\u02b0-\u02ff]/u, ODD_LATIN = /(?![A-Za-z\u00c0-\u024f\u1e00-\u1eff])\p{Script=Latin}/u;
const MIXED = [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u];
/** Yazılan ad -> { name, key }; uymuyorsa nedeniyle geri çevirir. */
export function readName(raw) {
  if (typeof raw !== 'string' || raw.length > 200) refuse('name_chars'); const name = raw.normalize('NFKC').trim(), n = size(name);
  if (n < NAME_MIN) refuse('name_short'); if (n > NAME_MAX) refuse('name_long'); const alphabets = MIXED.filter(r => r.test(name)).length;
  // Benzer harfli iki alfabe bir adda buluşmaz; üst üste binen imler yalnız onlarsız yazılamayan dillerde olur
  if (!LETTERS.test(name) || HIDDEN.test(name) || ODD_LATIN.test(name) || alphabets > 1 || /^\p{M}|\p{M}{3}/u.test(name) || alphabets && /\p{M}/u.test(name)) refuse('name_chars');
  if (rude(name)) refuse('name_rude'); return { name, key: nameKey(name) };
}
/** Ad seçmemiş oyuncunun adı. */
export const plainName = random => 'Rider' + (10000 + Math.floor(random() * 90000));
