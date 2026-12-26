/**
 * Köprünün sayfadaki yarısı: window.JFNative (sözleşme: src/core/native.js). Kabuk bunu sayfanın kendi betiklerinden önce, başına o anki durumu koyup çalıştırır (GameWeb.swift arm).
 *
 * WKWebView'de sayfa kabuğu çağırıp yanıtını bekleyemez. Oyunun hemen istediği her şey (kayıt yedeği, sürüm, paylar) bu yüzden önceden verilir, değişince kabuk set ile yeniler;
 * kalan çağrılar tek yönlü iletidir. Yalnız pano sorulmadan bilinemez: yanıtını bekleten tek yol olan prompt'u kabuk soru kutusu açmadan yanıtlar.
 * exit, fps ve updateWebView bilerek yoktur: iOS'ta uygulama kendini kapatmaz, WebKit karesini 60'ta kendisi tutar, sistemle güncellenir.
 */
window.JFNative = (function (S) {
  var send = function () { webkit.messageHandlers.jf.postMessage(Array.prototype.map.call(arguments, String)); };
  /** Açılış resmi, sayfanın kendi açılış ekranı boyanınca kalkar. */
  var painted = function () { requestAnimationFrame(document.getElementById('loading') ? function () { send('painted'); } : painted); };
  painted();
  try { navigator.audioSession.type = 'ambient'; } catch (e) { /* iOS 16.4 öncesi: WebKit zaten böyle açar */ }
  return {
    /** Yalnız kabuk çağırır: durumun değişen alanları. */
    set: function (news) { for (var k in news) S[k] = news[k]; },
    version: function () { return S.version; }, insets: function () { return S.insets; }, otherMusic: function () { return S.music; },
    device: function () { return JSON.stringify(S.device); }, power: function () { return S.power; }, revived: function () { return S.revived; },
    load: function () { return S.json; }, saved: function () { return S.stamp; },
    save: function (json, stamp) { S.json = json; S.stamp = stamp; send('save', json, stamp); },
    ready: function () { S.revived = false; send('ready'); }, playing: function (on) { send('playing', on); },
    buzz: function (ms) { send('buzz', ms); }, pattern: function (parts, strength) { send('pattern', parts, strength); },
    copy: function (text) { send('copy', text); return true; }, paste: function () { return prompt('paste') || ''; },
    share: function (text) { send('share', text); },
  };
})
