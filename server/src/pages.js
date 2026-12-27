/** Tarayıcıda açılan küçük sayfalar. Site değildir: sunucunun çalıştığını gösterir, mağazaların istediği gizlilik ve hesap silme adreslerini verir. */
const CSS = `body{margin:0;background:#f4ecd8;color:#2a2620;font:17px/1.55 system-ui,sans-serif}main{max-width:40rem;margin:0 auto;padding:1.5rem 1rem 3rem}h1{display:inline-block;margin:0 0 1rem;padding:.55rem 1rem;background:#1747a6;color:#fff;font-size:1.3rem;line-height:1.25;border:2px solid #fff;outline:3px solid #1747a6;border-radius:4px}h2{margin:1.6rem 0 .3rem;font-size:1.05rem}p,ul{margin:.4rem 0}ul{padding-left:1.2rem}hr{margin:2.2rem 0;border:0;border-top:2px dashed #b9a67e}label{display:block;margin:.8rem 0;font-weight:600}input{display:block;box-sizing:border-box;width:100%;max-width:20rem;margin-top:.25rem;padding:.6rem;font:inherit;background:#fffdf6;border:2px solid #2a2620;border-radius:3px}.adres{display:inline-block;margin:.3rem 0 1rem;padding:.4rem .8rem;background:#fffdf6;border:2px solid #2a2620;border-radius:3px;font:700 1.15rem/1.4 ui-monospace,monospace;overflow-wrap:anywhere;user-select:all}.kod{display:inline-block;margin:.3rem 0 1rem;padding:.3rem .9rem;background:#fffdf6;border:2px solid #2a2620;border-radius:3px;font:700 2.6rem/1.2 ui-monospace,monospace}.ac{display:block;max-width:20rem;margin:1rem 0;padding:.9rem 1.1rem;font-size:1.15rem;font-weight:700;text-align:center;text-decoration:none;color:#2a2620;background:#f2b632;border:2px solid #2a2620;border-radius:4px}button{padding:.65rem 1.1rem;font:inherit;font-weight:700;color:#fff;background:#b8402a;border:0;border-radius:3px}a{color:#1747a6}`;
const page = (title, body, head = '', lang = 'en') => `<!DOCTYPE html><html lang="${lang}"><meta charset="utf-8">${head}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}</style><main>${body}</main></html>`;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** Oyunu açan bağlantı. Android'de intent'tir: oyun kuruluysa açılır, değilse tarayıcı back sayfasına döner. */
const opener = (path, android, back) => (android ? `intent://${path}#Intent;scheme=juniorfreeride;package=com.juniorfreeride.game;S.browser_fallback_url=${encodeURIComponent(back)};end` : 'juniorfreeride://' + path);
const PHONE = { android: a => /Android/i.test(a), any: a => /Android|iPhone|iPad/i.test(a) };

const HOME = {
  en: { up: 'The server is running.', nobody: 'Nobody is riding right now.', one: '1 rider is online.', many: n => `${n} riders are online.`, open: 'Open the game', missing: 'The game is not on this phone yet. Install it, then press the button again.', self: 'The game finds this server by itself: press Online on the title screen. If it asks for an address, type this one:', privacy: 'Privacy', erase: 'Delete account', used: n => `${n}% of today's free allowance is used. It starts again every day at midnight UTC.` },
  tr: { up: 'Sunucu çalışıyor.', nobody: 'Şu an süren yok.', one: 'Şu an 1 kişi sürüyor.', many: n => `Şu an ${n} kişi sürüyor.`, open: 'Oyunu aç', missing: 'Oyun bu telefonda yok. Kur, sonra düğmeye yeniden bas.', self: "Oyun bu sunucuyu kendisi bulur: başlık ekranında Çevrimiçi'ne bas. Adres sorarsa bunu yaz:", privacy: 'Gizlilik', erase: 'Hesabı sil', used: n => `Bugünün bedava hakkının yüzde ${n} kadarı kullanıldı. Her gece 03:00'te (Türkiye) baştan başlar.` },
};
/** Sunucunun ön kapısı. Düğme oyunu bu sunucunun adresiyle açar (src/net/invite.js, kodsuz davet). */
export function home({ riders, used }, { host, agent, tongue, missing }) {
  const lang = /^tr\b/i.test(tongue) ? 'tr' : 'en', L = HOME[lang], link = opener(`k/?s=${encodeURIComponent(host)}`, PHONE.android(agent), `https://${host}/?yok`);
  return page('Stepdown', `<h1>Stepdown</h1><p><b>${L.up}</b> ${!riders ? L.nobody : riders === 1 ? L.one : L.many(riders)}</p>${used === null || used === undefined ? '' : `<p>${L.used(used)}</p>`}${missing ? `<p><b>${L.missing}</b></p>` : ''}${PHONE.any(agent) && host ? `<a class="ac" href="${esc(link)}">${L.open}</a>` : ''}
${host ? `<p>${L.self}</p><p class="adres">${esc(host)}</p>` : ''}<p><a href="/privacy">${L.privacy}</a> · <a href="/delete">${L.erase}</a></p>`, '', lang);
}

/**
 * Davet sayfası. Betik yoktur. Android'de bağlantı intent'tir: oyun kuruluysa o odada açılır, değilse tarayıcı yok sorusuyla bu sayfaya döner. Kendiliğinden yalnız gerçek tarayıcıda denenir:
 * mesaj uygulamalarının kendi penceresi intent'i tanımaz, sayfanın yerine hata koyardı. Bağlantı sunucunun adresini de taşır.
 */
export function invite(code, host, agent, missing) {
  const android = PHONE.android(agent), phone = PHONE.any(agent), inside = /; wv\)|FBAN|FBAV|Instagram|Line\//i.test(agent), link = opener(`k/${code}?s=${encodeURIComponent(host)}`, android, `https://${host}/k/${code}?yok`);
  return page(`Room ${code}, Stepdown`, `<h1>Stepdown</h1><p><b>Ride with me. Room:</b> <span lang="tr"><b>/ Birlikte sürelim. Oda:</b></span></p><p class="kod">${code}</p>
${missing ? '<p><b>The game did not open.</b> If it is not on this phone yet, install it and open this link again. <span lang="tr"><b>Oyun açılmadı.</b> Bu telefonda yoksa kur, sonra bu bağlantıya yeniden bas.</span></p>' : ''}${phone ? `<a class="ac" href="${esc(link)}">Open the game <span lang="tr">/ Oyunu aç</span></a>` : '<p>Open this link on the phone that has the game. <span lang="tr">Bu bağlantıyı oyunun kurulu olduğu telefonda aç.</span></p>'}
<p>If it does not open: start the game, choose Online and type the room code. Server address: <b>${esc(host)}</b></p><p lang="tr">Açılmazsa: oyunu başlat, Çevrimiçi'ne gir, oda kodunu yaz. Sunucu adresi: <b>${esc(host)}</b></p>`,
  '<meta name="robots" content="noindex">' + (android && !inside && !missing ? `<meta http-equiv="refresh" content="0;url=${esc(link)}">` : ''));
}

/** copies: veritabanının yedekleri kaç gün durur. Kiralık sunucuda kur.sh, bulutta Cloudflare tutar. */
export const privacy = (mail, copies) => page('Privacy, Stepdown', `<h1>Privacy</h1>
<p><a href="#tr">Türkçe</a></p>
<p>You can play Stepdown without the internet and without an account. Then nothing leaves your phone. When you ride online or buy Coins, the server keeps only what this page says. No ad networks, no ad breaks, no tracking.</p>
<h2>What the server keeps</h2>
<ul><li>Your rider name.</li><li>If you set a password: a scrambled form of it and of your recovery code. Nobody can read them, we cannot either.</li><li>Your saved game (coins, bikes, records), so that you can continue on another phone.</li><li>Your best race times and how many steps you have ridden and your longest wheelie. They appear with your name on the leaderboards.</li><li>The day you last played online.</li><li>If you buy Coins: what you bought, the day, and a scrambled form of the receipt, so that your Coins come back on a new phone.</li><li>Reports: who reported which rider name and why.</li></ul>
<h2>What it does not keep</h2>
<ul><li>No e-mail address, phone number, real name, age or location. We never ask for them.</li><li>No ad networks, no ad breaks, no advertising ID, no tracking, no analytics. The city in the game shows a few still banners of our own app. They are only painted there: nobody can tap them, they open nothing and measure nothing. Nothing about you is sold or passed on to anyone.</li><li>Your network address (IP) is needed to keep the connection and to stop abuse. It stays in the server's memory while it is needed and is not written to any file.</li></ul>
<h2>Buying Coins</h2>
<p>You pay Google Play or the App Store, not us. We never see your card, your e-mail address or your real name. To check that a purchase is real, the server asks Google Play about its receipt, or checks the signature that Apple puts on it. When you delete your account, only the scrambled receipt, the name of the pack and the day stay, without you, so that the same receipt cannot be used again. If you buy a bigger friend room, the server also keeps the code of your open room for a short time, so that it stays yours when you come back.</p>
<h2>What other riders see</h2>
<p>Riders in your room see your name, your bike and clothes, where you ride in the game and the ready-made calls you send, such as "Nice!". There is no written chat. You can hide or report a rider from the rider list.</p>
<h2>Talking</h2>
<p>In a room that is entered with a code or an invitation, friends can talk to each other. The game asks you first, and the microphone button switches it off at any time. While you speak, your voice goes through the server live to the friends in that room, encrypted on the way. It is never recorded, stored or listened to. In rooms that are open to everybody there is no talking. You can mute every rider.</p>
<h2>What stays on your phone</h2>
<p>Your coins, bikes, records and settings. If Google backup is on, Android may put a copy into the backup of your own Google account. To delete it: Settings in the game, Delete my save, or uninstall the game.</p>
<h2>What the game may use</h2>
<p>Internet: for riding online and for checking a purchase. Before it connects, the game reads a small public file that says where the server is. GitHub keeps that file and sees your network address, like every web site you open. Microphone: only for talking with friends, and only after you allow it. Vibration: when you land or crash. The game does not ask for your location, contacts, camera or files.</p>
<h2>Children</h2>
<p>The game never asks for a real name or an age. Riders cannot write to each other. Strangers cannot talk to each other, voice works only in a room entered with a friend's code or invitation.</p>
<h2>The phone in the game</h2>
<p>Photos and videos you take with the phone in the game are pictures of the game. It never uses your real camera or microphone, and the voices of your friends are not in the video. They stay on your phone and never reach this server. They leave it only when you press Share, and then they go where you choose.</p>
<h2>How long</h2>
<p>A guest who has not come back for six months and an account that has not been used for two years are deleted. Safety copies of the database are kept for ${copies} days.</p>
<h2>Deleting everything</h2>
<p>In the game: Online, Account, Delete account (a guest: Delete my online data). Or on this server: <a href="/delete">delete account</a>. Your name, saved game, times, purchases and reports are erased at once, and from the safety copies within ${copies} days.</p>
${mail ? `<h2>Questions</h2><p><a href="mailto:${esc(mail)}">${esc(mail)}</a></p>` : ''}
<hr><div lang="tr" id="tr"><h1>Gizlilik</h1>
<p>Stepdown internetsiz ve hesapsız oynanabilir. O zaman telefonundan hiçbir şey çıkmaz. Çevrimiçi sürersen ya da Coin alırsan sunucuda yalnız bu sayfada yazanlar durur. Reklam ağı, araya giren reklam ve izleme yoktur.</p>
<h2>Sunucuda duranlar</h2>
<ul><li>Sürücü adın.</li><li>Parola koyduysan parolanın ve kurtarma kodunun karıştırılmış hâli. Onları kimse okuyamaz, biz de okuyamayız.</li><li>Oyun kaydın (para, bisikletler, dereceler): başka telefonda kaldığın yerden sürebilesin diye.</li><li>En iyi yarış sürelerin ve indiğin basamak sayısı. Listelerde adınla görünür.</li><li>Çevrimiçi en son oynadığın gün.</li><li>Coin alırsan: ne aldığın, günü ve makbuzun karıştırılmış hâli. Coin'lerin yeni telefonda geri gelsin diye.</li><li>Şikâyetler: kim, hangi adı, neden şikâyet etti.</li></ul>
<h2>Durmayanlar</h2>
<ul><li>E-posta, telefon, gerçek ad, yaş ve konum yok. Bunları hiç sormayız.</li><li>Reklam ağı, araya giren reklam, reklam kimliği, izleme ve ölçüm yok. Oyundaki şehirde kendi uygulamamızın birkaç durağan pankartı asılıdır. Yalnız resimdir: dokunulmaz, hiçbir şey açmaz, hiçbir şey ölçmez. Hiçbir bilgi satılmaz, kimseye verilmez.</li><li>Ağ adresin (IP) bağlantı ve kötüye kullanımı durdurmak için gerekir. Gerektiği sürece sunucunun belleğinde durur, hiçbir dosyaya yazılmaz.</li></ul>
<h2>Coin almak</h2>
<p>Parayı bize değil Google Play'e ya da App Store'a ödersin. Kartını, e-postanı ve gerçek adını hiç görmeyiz. Satın almanın gerçek olduğunu anlamak için sunucu makbuzu Google Play'e sorar ya da Apple'ın üstüne attığı imzaya bakar. Hesabını silince yalnız makbuzun karıştırılmış hâli, paketin adı ve günü sahipsiz kalır: aynı makbuz bir daha kullanılmasın diye. Daha büyük arkadaş odası alırsan sunucu açık odanın kodunu da kısa süre tutar: döndüğünde oda yine senin olsun diye.</p>
<h2>Öbür sürücüler ne görür</h2>
<p>Odandaki sürücüler adını, bisikletini ve giysini, oyunda nerede sürdüğünü ve yolladığın hazır sözleri ("Güzel!" gibi) görür. Yazışma yoktur. Bir sürücüyü listeden gizleyebilir ya da şikâyet edebilirsin.</p>
<h2>Telefonunda duranlar</h2>
<p>Coin'lerin, bisikletlerin, derecelerin ve ayarların. Google yedeklemesi açıksa Android bir kopyasını senin kendi Google hesabının yedeğine koyabilir. Silmek için: oyunda Ayarlar, Kaydı sil ya da oyunu kaldır.</p>
<h2>Oyunun kullandıkları</h2>
<p>İnternet: çevrimiçi sürmek ve satın almayı doğrulamak için. Bağlanmadan önce oyun, sunucunun yerini yazan küçük ve herkese açık bir dosyayı okur. O dosya GitHub'da durur; GitHub da açtığın her site gibi ağ adresini görür. Mikrofon: yalnız arkadaşlarla konuşmak için, yalnız izin verirsen. Titreşim: inişte ve düşüşte. Oyun konumunu, kişilerini, kameranı ve dosyalarını istemez.</p>
<h2>Çocuklar</h2>
<p>Oyun gerçek ad ve yaş sormaz. Sürücüler birbirine yazamaz. Yabancılar birbiriyle konuşamaz, ses yalnız arkadaşın koduyla ya da davetiyle girilen odadadır.</p>
<h2>Oyundaki telefon</h2>
<p>Oyundaki telefonla çektiğin fotoğraf ve videolar oyunun kendi görüntüsüdür. Gerçek kameranı ve mikrofonunu hiç kullanmaz, arkadaşlarının sesi videoya girmez. Çekimler telefonunda durur, bu sunucuya hiç gelmez. Yalnız sen Paylaş dersen, senin seçtiğin yere gider.</p>
<h2>Konuşma</h2>
<p>Kodla ya da davetle girilen odada arkadaşlar birbiriyle konuşabilir. Oyun önce sorar, mikrofon düğmesi istediğin an kapatır. Konuşurken sesin sunucudan geçip yalnız o odadaki arkadaşlarına canlı ulaşır, yolda şifrelidir. Hiçbir zaman kaydedilmez, saklanmaz, dinlenmez. Herkese açık odalarda konuşma yoktur. Her sürücünün sesini kısabilirsin.</p>
<h2>Ne kadar süre</h2>
<p>Altı ay uğramayan misafir ve iki yıl kullanılmayan hesap silinir. Veritabanının yedekleri ${copies} gün saklanır.</p>
<h2>Her şeyi silmek</h2>
<p>Oyunda: Çevrimiçi, Hesap, Hesabı sil. Ya da bu sunucuda: <a href="/delete">hesabı sil</a>. Adın, kaydın, sürelerin, satın almaların ve şikâyetlerin hemen, yedeklerden de ${copies} gün içinde silinir.</p>
${mail ? `<h2>Sorular</h2><p><a href="mailto:${esc(mail)}">${esc(mail)}</a></p>` : ''}</div>`);

const FORM = `<form method="post" action="/delete"><label>Rider name <span lang="tr">/ Sürücü adı</span><input name="name" maxlength="40" autocomplete="username" autocapitalize="off" required></label><label>Password <span lang="tr">/ Parola</span><input name="password" type="password" maxlength="200" autocomplete="current-password" required></label><button>Delete account <span lang="tr">/ Hesabı sil</span></button></form>`;
export const deletePage = () => page('Delete account, Stepdown', `<h1>Delete account</h1><p>Your name, saved game, best times, purchases and reports are erased at once. Coins you bought stay on this phone but cannot come back on a new one. A room pass ends. This cannot be undone.</p><p lang="tr">Adın, oyun kaydın, en iyi sürelerin, satın almaların ve şikâyetlerin hemen silinir. Aldığın Coin'ler bu telefonda kalır ama yeni telefona gelmez. Oda geçişin biter. Geri alınamaz.</p>${FORM}<p>A guest without a password is deleted in the game: Online, Account, Delete my online data. <span lang="tr">Parolasız misafir oyundan silinir: Çevrimiçi, Hesap, Çevrimiçi verilerimi sil.</span></p>`);
const WHY = { wrong: ['The name or the password is wrong.', 'Ad ya da parola yanlış.'], slow: ['Too many tries. Wait a few minutes.', 'Çok fazla deneme oldu. Birkaç dakika bekle.'], busy: ['The server is busy. Try again.', 'Sunucu meşgul. Yeniden dene.'] };
export function deleted(why) {
  if (!why) return page('Account deleted, Stepdown', '<h1>Account deleted</h1><p>Everything that belonged to it is erased.</p><p lang="tr">Hesap ve ona ait her şey silindi.</p>'); const [en, tr] = WHY[why] || WHY.wrong; return page('Delete account, Stepdown', `<h1>Delete account</h1><p><b>${en}</b></p><p lang="tr"><b>${tr}</b></p>${FORM}`);
}
