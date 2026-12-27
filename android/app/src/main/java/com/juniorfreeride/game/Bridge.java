package com.juniorfreeride.game;

import android.annotation.TargetApi;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Sayfanın gördüğü window.JFNative. Karşı tarafı ve sözleşmesi: src/core/native.js.
 * Yöntemler WebView'in kendi iş parçacığında çalışır: arayüze dokunan her şey Host üstünden ana iş parçacığına geçer.
 */
final class Bridge {
    /** Kaydın yedeği ve kabuğun aklında tuttukları. Dosya adı res/xml içindeki yedekleme kurallarında da geçer. */
    private static final String PREFS = "kayit", JSON = "json", STAMP = "an", FPS = "kareHizi";
    private static final int MAX_BUZZ_MS = 400, MAX_PARTS = 40, MAX_HOSTS = 4, MAX_TEXT = 2000;

    interface Host {
        void onGameReady();
        void onPlaying(boolean playing);
        void onFps(String mode);
        void onExit();
        void onUpdateWebView();
        void onShare(Intent chooser);
        void onKeep(Intent picker);
        String insets();
        boolean otherMusic();
        String takeLink();
        void onShare(String text);
        void onMic(boolean on);
        String onUpdate(String what);
        /** Mağazanın satışı; deneme uygulamasında null. */
        Shop shop();
    }

    private final Host host;
    private final SharedPreferences prefs;
    private final Vibrator vibrator;
    private final ClipboardManager clipboard;
    private final String version;
    private final Shots.Writer shots;
    private final Aac aac = new Aac();
    /** Birlikte sürüşün o an kullandığı kökenler ("https://sunucu" biçiminde). Başlangıçta boştur: oyun internetsiz açılır. */
    private volatile Set<String> reachable = Collections.emptySet();
    /** Sayfa her çağrının dönmesini bekler; titreşim servisine giden yol bu yüzden ayrı iş parçacığında yürür, kare gecikmez. */
    private final ExecutorService buzzer = Executors.newSingleThreadExecutor();

    Bridge(Context context, Host host) {
        this.host = host;
        prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        vibrator = v != null && v.hasVibrator() ? v : null;
        version = versionName(context);
        shots = new Shots.Writer(context);
        clipboard = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE); // eski Android'de yalnız ana iş parçacığında kurulabilir
    }

    private static String versionName(Context context) {
        try { return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName; }
        catch (PackageManager.NameNotFoundException e) { return ""; }
    }

    @JavascriptInterface public void buzz(int ms) {
        if (vibrator == null || ms <= 0) return;
        final int length = Math.min(ms, MAX_BUZZ_MS);
        buzzer.execute(new Runnable() {
            @Override public void run() { vibrate(length); }
        });
    }

    /** Titreşim deseni: "titre,dur,titre,..." (ms). Boş yazı süren deseni keser. amplitude 1..255, şiddeti ayarlanabilen motorda. */
    @JavascriptInterface public void pattern(final String parts, final int amplitude) {
        if (vibrator == null) return;
        buzzer.execute(new Runnable() {
            @Override public void run() { if (parts.isEmpty()) vibrator.cancel(); else play(parts.split(","), amplitude); }
        });
    }

    @SuppressWarnings("deprecation")
    private void play(String[] parts, int amplitude) {
        int n = Math.min(parts.length, MAX_PARTS);
        long[] times = new long[n + 1]; // ilk süre beklemedir
        int[] power = new int[n + 1];
        try { for (int i = 0; i < n; i++) times[i + 1] = Math.max(1, Math.min(Integer.parseInt(parts[i]), MAX_BUZZ_MS)); } // hepsi sıfır olan deseni Android reddeder
        catch (NumberFormatException e) { return; }
        for (int i = 1; i <= n; i += 2) power[i] = Math.max(1, Math.min(amplitude, 255));
        if (Build.VERSION.SDK_INT < 26) { vibrator.vibrate(times, -1); return; }
        send(vibrator.hasAmplitudeControl() ? VibrationEffect.createWaveform(times, power, -1) : VibrationEffect.createWaveform(times, -1));
    }

    /** Kısa vuruşlar, destekleyen telefonda üreticinin ayarladığı net "tık" ile çalınır. */
    @SuppressWarnings("deprecation")
    private void vibrate(int ms) {
        if (Build.VERSION.SDK_INT < 26) { vibrator.vibrate(ms); return; }
        VibrationEffect effect = Build.VERSION.SDK_INT >= 29 && ms <= 30
            ? VibrationEffect.createPredefined(ms <= 12 ? VibrationEffect.EFFECT_TICK : VibrationEffect.EFFECT_CLICK)
            : VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE);
        send(effect);
    }

    @TargetApi(26)
    @SuppressWarnings("deprecation")
    private void send(VibrationEffect effect) {
        if (Build.VERSION.SDK_INT >= 33) vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA));
        else vibrator.vibrate(effect, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build());
    }

    void close() { buzzer.shutdown(); }

    @JavascriptInterface public void exit() { host.onExit(); }

    @JavascriptInterface public String version() { return version; }

    /** Çentik ve sistem çubuklarının payı, CSS pikseli: "üst,sağ,alt,sol". */
    @JavascriptInterface public String insets() { return host.insets(); }

    @JavascriptInterface public void ready() { host.onGameReady(); }

    @JavascriptInterface public void playing(boolean playing) { host.onPlaying(playing); }

    @JavascriptInterface public void fps(String mode) {
        prefs.edit().putString(FPS, mode).apply();
        host.onFps(mode);
    }

    /** Son seçilen kare hızı: ekran doğru yenileme hızıyla açılır, oyun ölçümünü ona göre yapar. */
    String lastFps() { return prefs.getString(FPS, "auto"); }

    @JavascriptInterface public boolean otherMusic() { return host.otherMusic(); }

    @JavascriptInterface public void updateWebView() { host.onUpdateWebView(); }

    /** Uzaktan güncelleme (Updates): "" yalnız durumu sorar, "bak" yayına baktırır, "kur" hazır sürümle yeniden açar. Dönen: {durum, surum, boy}; güncelleme kapalıysa boş. */
    @JavascriptInterface public String update(String what) { return host.onUpdate(what); }

    // --- Birlikte sürüş (src/net) ---

    /** Oyunun ulaşacağı kökenler, boşlukla ayrılmış: herkese açık adres dosyasının sunucusu ve kullanılan sunucu. Yalnız https; gerisi 404 alır (GameWeb.serve). */
    @JavascriptInterface public void reach(String origins) {
        Set<String> next = new HashSet<>();
        for (String text : origins.split(" ")) {
            String origin = originOf(Uri.parse(text));
            if (origin != null && next.size() < MAX_HOSTS) next.add(origin);
        }
        reachable = next;
    }

    boolean reaches(Uri url) { return reachable.contains(originOf(url)); }

    private static String originOf(Uri url) {
        if (!"https".equals(url.getScheme()) || url.getHost() == null) return null;
        return url.getHost() + ":" + (url.getPort() < 0 ? 443 : url.getPort());
    }

    /** Telefonun paylaş sayfası (oda daveti). */
    @JavascriptInterface public boolean share(String text) {
        if (text == null || text.isEmpty() || text.length() > MAX_TEXT) return false;
        host.onShare(text);
        return true;
    }

    /** Sayfa mikrofonu açtı ya da bıraktı (GameSound.mic). */
    @JavascriptInterface public void mic(boolean on) { host.onMic(on); }

    /** Uygulamayı açan davet bağlantısı, bir kez verilir; yoksa boş. Oyun sürerken gelen JFHost.link ile gider. */
    @JavascriptInterface public String link() { return host.takeLink(); }

    // --- Kayıt taşıma: kod panodan gider gelir. Sayfanın kendi pano izni WebView sürümüne göre değişir, bu değişmez. ---

    @JavascriptInterface public boolean copy(String text) {
        try { clipboard.setPrimaryClip(ClipData.newPlainText("Stepdown", text)); return true; }
        catch (RuntimeException e) { return false; } // pano kapalı
    }

    /** Panodaki yazı, yoksa boş. Yalnız oyuncu "Yapıştır"a basınca okunur. */
    @JavascriptInterface public String paste() {
        try {
            ClipData clip = clipboard.getPrimaryClip();
            CharSequence text = clip == null || clip.getItemCount() == 0 ? null : clip.getItemAt(0).getText();
            return text == null ? "" : text.toString();
        } catch (RuntimeException e) { return ""; }
    }

    // --- Oyundaki telefonla çekilenler (Shots.java): aç, parça parça yaz, sonra paylaş ya da galeriye koy. ---

    @JavascriptInterface public int fileOpen(String name, String type) { return shots.open(name, type); }

    @JavascriptInterface public boolean filePart(int id, String base64) { return shots.part(id, base64); }

    /** Telefonda kalan yer (bayt). */
    @JavascriptInterface public double fileRoom() { return shots.room(); }

    @JavascriptInterface public boolean fileShare(int id) {
        Intent chooser = shots.share(id);
        if (chooser != null) host.onShare(chooser);
        return chooser != null;
    }

    /** Android 10'dan eskide galeriye yazmak izin ister; izin istenmez, sayfa fileKeepAs'ı kullanır. */
    @JavascriptInterface public boolean canKeep() { return Shots.Writer.gallery(); }

    @JavascriptInterface public boolean fileKeep(int id) { return Shots.Writer.gallery() && shots.keep(id, System.currentTimeMillis()); }

    /** fileKeep gibi; çekildiği an (ms) galeride de görünür. */
    @JavascriptInterface public boolean fileKeepAt(int id, double at) { return Shots.Writer.gallery() && shots.keep(id, (long) at); }

    /** Android 9 ve öncesi: telefonun "nereye kaydedilsin" ekranı açılır. Açıldıysa true; sonucu JFHost.kept söyler. */
    @JavascriptInterface public boolean fileKeepAs(int id) {
        Intent picker = shots.ask(id);
        if (picker != null) host.onKeep(picker);
        return picker != null;
    }

    boolean put(Uri uri) { return shots.put(uri); }

    // --- Filmin sesi (Aac.java): galeriler ve mesaj uygulamaları AAC ister. ---

    @JavascriptInterface public int aacOpen(int rate, int channels, int bits) { return aac.open(rate, channels, bits); }

    @JavascriptInterface public String aacPart(int id, String pcm) { return aac.part(id, pcm); }

    @JavascriptInterface public String aacEnd(int id) { return aac.end(id); }

    // --- Coin satışı (Shop.java; oyun tarafı src/core/native.js createShop). Satış yalnız mağaza paketinde vardır. ---

    @JavascriptInterface public boolean shop() { return host.shop() != null; }

    @JavascriptInterface public void shopOpen(String ids) { Shop shop = host.shop(); if (shop != null) shop.open(ids); }

    @JavascriptInterface public String shopRead() { Shop shop = host.shop(); return shop == null ? "{}" : shop.read(); }

    @JavascriptInterface public void shopBuy(String id, String who) { Shop shop = host.shop(); if (shop != null) shop.buy(id, who); }

    /** Karşılığı verildi ve kaydedildi. Önce kaydın yedeği diske iner, sonra mağazaya söylenir: söyledikten sonra satın alma bir daha gelmez. */
    @JavascriptInterface public void shopDone(String token, boolean keep) {
        Shop shop = host.shop();
        if (shop != null && prefs.edit().commit()) shop.done(token, keep);
    }

    // --- Kayıt yedeği. Damga (an) hangi kopyanın daha yeni olduğunu söyler; sayı olarak değil metin olarak taşınır. ---

    @JavascriptInterface public void save(String json, String stamp) {
        if (json == null || json.isEmpty()) return;
        prefs.edit().putString(JSON, json).putString(STAMP, stamp).apply(); // oyun diski beklemez; sistem uygulama durmadan önce yazmayı bitirir
    }

    @JavascriptInterface public String load() { return prefs.getString(JSON, ""); }

    @JavascriptInterface public String saved() { return prefs.getString(STAMP, "0"); }
}
