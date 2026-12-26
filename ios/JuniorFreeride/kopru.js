/**
 * Köprünün sayfadaki yarısı: window.JFNative (sözleşme: src/core/native.js). Kabuk bunu sayfanın kendi betiklerinden önce, sonuna o anki durumu koyup çalıştırır (GameWeb.swift arm).
 *
 * WKWebView'de sayfa kabuğu çağırıp yanıtını bekleyemez. Oyunun hemen istediği her şey (kayıt yedeği, sürüm, paylar) bu yüzden önceden verilir, değişince kabuk set ile yeniler;
 * kalan çağrılar tek yönlü iletidir (send). Sorulmadan bilinemeyenlerde yanıt bekleten tek yol olan prompt kullanılır (ask): kabuk onu soru kutusu açmadan yanıtlar.
 * exit, fps ve updateWebView bilerek yoktur: iOS'ta uygulama kendini kapatmaz, WebKit karesini 60'ta kendisi tutar, sistemle güncellenir.
 */
window.JFNative = (function (S) {
  var send = function () { webkit.messageHandlers.jf.postMessage(Array.prototype.map.call(arguments, String)); };
  var ask = function (name, value) { return prompt(name, value || '') || ''; };

  /** Açılış resmi, sayfanın kendi açılış ekranı boyanınca kalkar. */
  var painted = function () { requestAnimationFrame(document.getElementById('loading') ? function () { send('painted'); } : painted); };
  painted();
  addEventListener('error', function (e) { send('log', e.message + ' (' + e.filename + ':' + e.lineno + ')'); });
  addEventListener('unhandledrejection', function (e) { send('log', 'söz: ' + (e.reason && e.reason.message || e.reason)); });

  // Ses. 'ambient': sessiz düğmesine uyar, başka uygulamanın müziğini kesmez. Bu türde WebKit mikrofonu hiç açmaz: mikrofon istenirken 'play-and-record' olur, bırakılınca geri döner.
  var media = navigator.mediaDevices, real = media && media.getUserMedia && media.getUserMedia.bind(media), micOn = false;
  var sound = function (type) { try { navigator.audioSession.type = type; } catch (e) { /* iOS 16.4 öncesi: WebKit zaten böyle seçer */ } };
  sound('ambient');
  if (real) media.getUserMedia = function (want) {
    var tapped = navigator.userActivation && navigator.userActivation.isActive;
    sound('play-and-record'); send('micAsk');
    return real(want).then(function (stream) {
      setTimeout(function () { if (!micOn) sound('ambient'); }, 1000); // yalnız izin sorulduysa oyun mic(true) demez
      return stream;
    }, function (e) {
      if (!micOn) sound('ambient');
      if (tapped && e.name === 'NotAllowedError') send('micDenied');
      throw e;
    });
  };

  var file = 0, parts = 0, waiting = {}; // waiting: satın almanın bekleyen sözü, ürün adıyla
  return {
    /* Yalnız kabuk çağırır. set: durumun değişen alanları. sold: buy'ın sonucu; receipt boşsa oyuncu vazgeçti, failed: olmadı. */
    set: function (news) { for (var k in news) S[k] = news[k]; },
    sold: function (id, receipt, key, failed) {
      var w = waiting[id]; delete waiting[id]; if (!w) return false;
      if (failed) w[1](new Error(failed)); else w[0](receipt ? { receipt: receipt, key: key } : {});
      return true;
    },

    version: function () { return S.version; }, insets: function () { return S.insets; }, otherMusic: function () { return S.music; },
    load: function () { return S.json; }, saved: function () { return S.stamp; },
    save: function (json, stamp) { S.json = json; S.stamp = stamp; send('save', json, stamp); },
    ready: function () { send('ready'); }, playing: function (on) { send('playing', on); },
    buzz: function (ms) { send('buzz', ms); }, pattern: function (list, strength) { send('pattern', list, strength); },
    copy: function (text) { send('copy', text); return true; }, paste: function () { return ask('paste'); },
    share: function (text) { if (!text || text.length > 2000) return false; send('share', text); return true; },
    link: function () { return ask('link'); },
    mic: function (on) { micOn = on; if (!on) sound('ambient'); send('mic', on); },
    reach: function () { /* ağın sınırı sayfanın kuralıdır (GamePack.swift policy) */ },

    // Çekilen dosya: parçalar yollanır, sonunda kaç parça olduğu söylenir; eksik gelen ya da yazılamayan dosya paylaşılmaz
    fileOpen: function (name, type) { parts = 0; send('fileOpen', ++file, name, type); return file; },
    filePart: function (id, base64) { if (id !== file) return false; parts++; send('filePart', id, base64); return true; },
    fileShare: function (id) { return ask('fileShare', id + ',' + parts) === 'true'; },
    canKeep: function () { return true; }, fileKeep: function (id) { return ask('fileKeep', id + ',' + parts) === 'true'; },

    // Mağaza (Shop.swift). prices: JSON { ürün: 'ülkenin parasıyla yazı' }. buy: söz { receipt, key }; vazgeçince {}. granted(key): oyun malı verdi ve kaydetti, alışveriş kapanabilir.
    // Kapanmamış alışverişi kabuk her açılışta JFHost.bought(ürün, fiş, key) ile yeniden verir; fiş hep aynı yazıdır.
    prices: function () { return S.prices; },
    buy: function (id) {
      if (waiting[id]) return Promise.reject(new Error('busy'));
      return new Promise(function (yes, no) { waiting[id] = [yes, no]; send('buy', id); });
    },
    granted: function (key) { send('granted', key); },
  };
})
