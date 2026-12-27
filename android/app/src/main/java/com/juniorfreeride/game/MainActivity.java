package com.juniorfreeride.game;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.ViewGroup;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/**
 * Oyunun tek ekranı: tam ekran bir WebView. Oyunun kendisi assets/www/index.html içindedir; buradaki kod onu telefona bağlar
 * (yaşam döngüsü, geri tuşu, ses, titreşim, kayıt yedeği). Köprünün sözleşmesi: src/core/native.js.
 *
 * Bu paketteki kod bilerek Java 8 ve lambda'sızdır: Android Studio'suz, çevrimdışı derleme (tools/android/build-apk.mjs) de okuyabilsin.
 */
public final class MainActivity extends Activity implements GameWeb.Host, Bridge.Host, Updates.Host, Shop.Host {
    /** Sayfa bu sürede yanıt vermezse geri tuşu uygulamayı küçültür: takılan oyun kullanıcıyı içeride tutamaz. */
    private static final long BACK_WAIT_MS = 1500;
    /** Çizim süreci bu sürede bu kadar kez ölürse yeniden açmayı bırakıp ne olduğunu söyle. */
    private static final long CRASH_WINDOW_MS = 120_000;
    private static final int CRASH_LIMIT = 3;

    private final Handler main = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private GameWindow window;
    private GameSound sound;
    private Bridge bridge;
    /** Coin satışı; yalnız mağaza paketinde vardır. */
    private Shop shop;
    private GameWeb web;
    /** Uzaktan güncelleme; kapalıysa null. */
    private Updates updates;
    private boolean resumed, reopen;
    private int crashes;
    private long firstCrash;
    /** Oyunun daha okumadığı davet bağlantısı (juniorfreeride://k/KOD?s=SUNUCU). Köprü başka iş parçacığından alır. */
    private String link = "";

    private static final int MIC = 1, KEEP = 2;
    /** Android'in izin sorusunu bekleyen sayfa isteği. */
    private PermissionRequest micWanted;
    /** İzin sorusunun açıldığı an; sorulmadan gelen "hayır" (iki kez reddedilmiş izin) bundan anlaşılır. */
    private long micAskedAt;

    private boolean backPending;
    private final Runnable backTimeout = new Runnable() {
        @Override public void run() { answerBack(false); }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        window = new GameWindow(this, new GameWindow.Listener() {
            @Override public void onInsets(String sides) { js("insets(" + sides + ")"); }
        });
        sound = new GameSound(this, new GameSound.Listener() {
            @Override public void onSound(boolean on, boolean interrupted) {
                if (interrupted) js("pause()");
                js("sound(" + on + ")");
            }
        });
        shop = findShop();
        bridge = new Bridge(this, this);
        updates = Updates.of(this, this);
        root = new FrameLayout(this);
        root.setBackgroundColor(getResources().getColor(R.color.emaye, null));
        setContentView(root);
        window.attach(root);
        window.refreshRate(bridge.lastFps());
        if (Build.VERSION.SDK_INT >= 33) Back33.register(this);
        // Yeniden kurulan ekran ve son uygulamalar listesinden açılış eski daveti yeniden getirmesin
        if (state == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) keepLink(getIntent());
        openGame();
    }

    // --- Coin satışı ---

    /** Satış sınıfı pakette varsa kurar. Adıyla aranır: Google'ın kitaplığı olmadan derlenen deneme uygulamasında yoktur. */
    private Shop findShop() {
        try { return (Shop) Class.forName("com.juniorfreeride.game.PlayShop").getDeclaredConstructor(Activity.class, Shop.Host.class).newInstance(this, this); }
        catch (ReflectiveOperationException e) { return null; }
    }

    @Override public Shop shop() { return shop; }

    @Override public void onShopNews() { js("shop()"); }

    // --- Davet bağlantısı ---

    /** Oyun açıkken davete basıldı. */
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (keepLink(intent)) js("link()");
    }

    private boolean keepLink(Intent intent) {
        Uri url = intent == null ? null : intent.getData();
        if (url == null || !"juniorfreeride".equals(url.getScheme())) return false;
        synchronized (this) { link = url.toString(); }
        return true;
    }

    @Override public synchronized String takeLink() {
        String was = link;
        link = "";
        return was;
    }

    @Override public void onShare(final String text) {
        main.post(new Runnable() {
            @Override public void run() {
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                try { startActivity(Intent.createChooser(send, null)); }
                catch (ActivityNotFoundException e) { /* paylaşacak uygulama yok */ }
            }
        });
    }

    /** Sayfayı (yeniden) açar. WebView güncelleniyorsa ya da kapatılmışsa kurulamaz: o zaman ne yapılacağını söyler. */
    private void openGame() {
        reopen = false;
        root.removeAllViews();
        try {
            web = new GameWeb(this, bridge, this, updates == null ? null : updates.choose());
        } catch (RuntimeException e) {
            web = null;
            if (updates != null) updates.crashed(true);
            showNotice(R.string.no_webview_title, R.string.no_webview_text);
            return;
        }
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        window.loading();
        web.resumeTimers(); // hata ekranındayken arkaya gidip gelindiyse hepsi durmuş olabilir
        web.open();
    }

    private void showNotice(int title, int text) {
        window.ready();
        root.removeAllViews();
        root.addView(new Notice(this, title, text, new Runnable() {
            @Override public void run() { crashes = 0; openGame(); }
        }, new Runnable() {
            @Override public void run() { updateWebView(); }
        }));
    }

    /** Sayfadaki window.JFHost içinde bir işlev çağırır; sayfa daha açılmadıysa hiçbir şey olmaz. */
    private void js(String call) {
        if (web != null) web.evaluateJavascript("window.JFHost&&JFHost." + call + ";", null);
    }

    // --- Mikrofon (arkadaş odasında konuşma) ---

    @Override public void onMicWanted(PermissionRequest request) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); return; }
        boolean asked = micWanted != null;
        if (asked) micWanted.deny();
        micWanted = request;
        if (asked) return;
        micAskedAt = SystemClock.elapsedRealtime();
        requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MIC);
    }

    @Override public void onMicCancelled(PermissionRequest request) { if (request == micWanted) micWanted = null; }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != MIC || micWanted == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            // Yanıt onResume'dan önce gelir. Android arkadaki sayfaya mikrofonu açtırmaz: izin sayfa öne gelince verilir (onResume).
            if (resumed) grantMic();
            return;
        }
        PermissionRequest request = micWanted;
        micWanted = null;
        request.deny();
        // Soru hiç görünmeden "hayır" geldiyse izin yalnız telefonun ayarlarından açılır: oyuncu oraya götürülür
        if (results.length > 0 && SystemClock.elapsedRealtime() - micAskedAt < 400) {
            try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))); }
            catch (ActivityNotFoundException e) { /* ayar sayfası yok: oyun nedenini yazıyla söyler */ }
        }
    }

    /** Uygulama önde ve izin var: bekleyen isteği yanıtlar, bekleyen yoksa sayfaya haber verir (izin ayarlardan açılmış olabilir). */
    private void grantMic() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return;
        final PermissionRequest request = micWanted;
        micWanted = null;
        main.postDelayed(new Runnable() {
            @Override public void run() {
                if (web == null) return;
                if (request != null) request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                else js("micAllowed()");
            }
        }, 300); // sayfa önce görünür olsun
    }

    @Override public void onMic(final boolean on) {
        main.post(new Runnable() {
            @Override public void run() { sound.mic(on); }
        });
    }

    // --- Yaşam döngüsü ---

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (updates != null) updates.resume();
        if (reopen) openGame();
        if (web != null) { web.resumeTimers(); web.onResume(); }
        window.hideBars();
        sound.start();
        js("resume()"); // sayfa bitmemiş satın almaları da yeniden sorar
        grantMic();
    }

    @Override protected void onPause() {
        resumed = false;
        if (updates != null) updates.pause();
        js("pause()"); // oyun mola ekranını açar, kaydeder ve yedeği yollar; betik sırada olduğundan sayfa uyumadan önce çalışır
        sound.stop();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onStop() {
        // onPause'daki betik çoktan çalıştı. Zamanlayıcılar uygulamadaki bütün sayfalar için birden durur: "Çık"tan hemen sonra yeniden
        // açılan oyunun sayfası da durmasın diye kapanan ekran bunu yapmaz (sayfası onDestroy'da zaten yok edilir).
        if (web != null && !isFinishing()) web.pauseTimers();
        if (updates != null) updates.stop();
        super.onStop();
    }

    @Override protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        sound.stop();
        window.close();
        closeWeb();
        bridge.close();
        if (updates != null) updates.leave(this);
        if (shop != null) shop.close();
        super.onDestroy();
    }

    private void closeWeb() {
        micWanted = null;
        if (web == null) return;
        root.removeView(web);
        web.destroy();
        web = null;
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) window.hideBars();
        else if (resumed) js("pause()"); // bildirim perdesi ya da telefonun oyun paneli açıldı: dokunuşlar oyuna gelmiyor, bisiklet sahipsiz kalmasın
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        window.hideBars();
    }

    /** Sayfanın çizim süreci öldü (bellek yetmedi ya da çöktü). Uygulama kapanmaz: sayfa yeniden açılır, kayıt yedekten tamamlanır. */
    @Override public void onRendererGone(GameWeb dead) {
        if (dead != web) return;
        forgetBack();
        closeWeb();
        if (updates != null) updates.crashed(!resumed);
        if (!resumed) { reopen = true; return; } // arka planda belleği boşaltmak için kapatıldı, çökme sayılmaz: dönünce aç
        long now = SystemClock.elapsedRealtime();
        if (crashes == 0 || now - firstCrash > CRASH_WINDOW_MS) { crashes = 0; firstCrash = now; }
        if (++crashes >= CRASH_LIMIT) showNotice(R.string.crashed_title, R.string.crashed_text);
        else openGame();
    }

    // --- Geri tuşu ---

    /** Önce oyuna sorulur (açık ekranı kapatır ya da molaya alır). Oyun başlık ekranındaysa uygulama küçülür. */
    void goBack() {
        if (web == null) { moveTaskToBack(true); return; }
        if (backPending) return;
        backPending = true;
        main.postDelayed(backTimeout, BACK_WAIT_MS);
        web.evaluateJavascript("(function(){return !!(window.JFHost&&JFHost.back())})()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { answerBack("true".equals(handled)); }
        });
    }

    private void answerBack(boolean handled) {
        if (!backPending) return;
        forgetBack();
        if (!handled) moveTaskToBack(true);
    }

    private void forgetBack() {
        backPending = false;
        main.removeCallbacks(backTimeout);
    }

    /** Android 12 ve öncesi. Sonrasında geri hareketi Back33 üstünden gelir. */
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { goBack(); }

    /** Ayrı sınıfta: eski Android bu türleri tanımaz, sınıf ancak çağrılınca yüklenir. */
    private static final class Back33 {
        static void register(final MainActivity activity) {
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackInvokedCallback() {
                @Override public void onBackInvoked() { activity.goBack(); }
            });
        }
    }

    // --- Köprüden gelenler (WebView'in kendi iş parçacığında çağrılır, ana iş parçacığına aktarılır) ---

    @Override public void onGameReady() {
        main.post(new Runnable() {
            @Override public void run() { window.ready(); sound.tell(); if (updates != null) updates.ready(); }
        });
    }

    @Override public void onPlaying(final boolean playing) {
        main.post(new Runnable() {
            @Override public void run() {
                window.playing(playing);
                if (updates != null) updates.playing(playing);
                if (playing && resumed) sound.wake();
            }
        });
    }

    @Override public void onFps(final String mode) {
        main.post(new Runnable() {
            @Override public void run() { window.refreshRate(mode); }
        });
    }

    @Override public void onExit() {
        main.post(new Runnable() {
            @Override public void run() { finishAndRemoveTask(); }
        });
    }

    @Override public void onUpdateWebView() {
        main.post(new Runnable() {
            @Override public void run() { updateWebView(); }
        });
    }

    @Override public void onShare(final Intent chooser) {
        main.post(new Runnable() {
            @Override public void run() { if (!isFinishing()) startActivity(chooser); }
        });
    }

    /** Eski Android'de çekimin kaydedileceği yer sorulur. */
    @Override public void onKeep(final Intent picker) {
        main.post(new Runnable() {
            @Override public void run() {
                try { startActivityForResult(picker, KEEP); }
                catch (ActivityNotFoundException e) { js("kept(0)"); }
            }
        });
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != KEEP) return;
        final Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri == null) { js("kept(-1)"); return; } // vazgeçti
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean ok = bridge.put(uri);
                main.post(new Runnable() { @Override public void run() { js(ok ? "kept(1)" : "kept(0)"); } });
            }
        }, "kaydet").start();
    }

    // --- Uzaktan güncelleme (Updates) ---

    @Override public String onUpdate(String what) {
        if (updates == null) return "";
        if (!what.isEmpty()) updates.ask(what);
        return updates.state();
    }

    @Override public void onUpdateState() { js("update()"); }

    /** Hazır sürümle (ya da bozuk çıkandan öncekiyle) sayfayı yeniden açar. Ekran arkadaysa öne gelince. */
    @Override public void onUpdateRestart() {
        if (isFinishing() || isDestroyed()) return;
        forgetBack();
        closeWeb();
        crashes = 0;
        if (resumed) openGame(); else reopen = true;
    }

    @Override public String insets() { return window.insets(); }

    @Override public boolean otherMusic() { return sound.otherMusic(); }

    /** Oyunu çizen parçanın Play Store sayfası. Android 7-9'da bu parça çoğu telefonda Chrome'un kendisidir. */
    private void updateWebView() {
        String name = "com.google.android.webview";
        if (Build.VERSION.SDK_INT >= 26) {
            PackageInfo info = WebView.getCurrentWebViewPackage();
            if (info != null) name = info.packageName;
        } else {
            try { getPackageManager().getPackageInfo("com.android.chrome", 0); name = "com.android.chrome"; }
            catch (PackageManager.NameNotFoundException e) { /* Chrome yok: WebView'in kendisi */ }
        }
        for (String store : new String[] { "market://details?id=", "https://play.google.com/store/apps/details?id=" }) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(store + name))); return; }
            catch (ActivityNotFoundException e) { /* mağaza yoksa tarayıcıyı dene */ }
        }
    }
}
