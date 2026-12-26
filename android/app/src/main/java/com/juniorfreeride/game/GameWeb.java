package com.juniorfreeride.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Oyun sayfasını uygulamanın içinden, https kökenli bir adresle açan WebView. Ağa yalnız birlikte sürüşün sunucusu için çıkar (Bridge.reach). */
@SuppressLint("ViewConstructor")
final class GameWeb extends WebView {
    /**
     * Google'ın uygulama içi sayfalar için ayırdığı ad; gerçek bir siteye gitmez.
     * DEĞİŞTİRME: tarayıcı deposu (oyunun kaydı) bu adrese bağlıdır.
     */
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String TAG = "JuniorFreeride";

    /**
     * Sayfanın kuralı. WebSocket shouldInterceptRequest'ten geçmez, onu bu sınırlar: yalnız şifreli bağlantı. Resim, betik ve yazı tipi hiçbir zaman dışarıdan gelmez.
     * tools/android/webview.mjs de bunu okur.
     */
    private static final String POLICY = "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob: https: wss:; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";

    interface Host {
        /** Sayfanın çizim süreci öldü; bu WebView artık kullanılamaz. */
        void onRendererGone(GameWeb dead);
        /** Sayfa mikrofon istiyor; istek yalnız oyunun kendi sayfasından ve yalnız ses içindir. */
        void onMicWanted(PermissionRequest request);
        /** Sayfa beklemekten vazgeçti. */
        void onMicCancelled(PermissionRequest request);
    }

    private final Activity activity;
    private final Bridge bridge;
    private final Host host;
    /** Açık sayfanın sürümü: inmiş güncelleme, null ise paketin kendi oyunu (Updates). Sayfa kapanana kadar değişmez. */
    private final UpdateStore.Source update;

    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    GameWeb(Activity activity, Bridge bridge, Host host, UpdateStore.Source update) {
        super(activity);
        this.activity = activity;
        this.bridge = bridge;
        this.host = host;
        this.update = update;
        setBackgroundColor(activity.getResources().getColor(R.color.emaye, null)); // sayfa boyanana kadar beyaz parlamasın

        WebSettings s = getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100); // telefonun yazı boyutu göstergeleri taşırmasın
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);

        // Oyunda sayfa davranışı istenmez: kaydırma çubuğu, sekme, uzun basınca metin seçme (kayıt kodunun yazıldığı kutu dışında)
        setVerticalScrollBarEnabled(false);
        setHorizontalScrollBarEnabled(false);
        setOverScrollMode(OVER_SCROLL_NEVER);
        setHapticFeedbackEnabled(false);
        setOnLongClickListener(new OnLongClickListener() {
            @Override public boolean onLongClick(View v) {
                HitTestResult hit = getHitTestResult();
                return hit == null || hit.getType() != HitTestResult.EDIT_TEXT_TYPE;
            }
        });
        setFocusableInTouchMode(true);
        if (Build.VERSION.SDK_INT >= 26) {
            setDefaultFocusHighlightEnabled(false);
            setImportantForAutofill(IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }

        boolean debug = (activity.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        setWebContentsDebuggingEnabled(debug); // bilgisayarda chrome://inspect
        setWebViewClient(new Client());
        setWebChromeClient(new Chrome(debug, host));
        addJavascriptInterface(bridge, "JFNative");
    }

    void open() { loadUrl(ORIGIN); }

    private static boolean isOurs(Uri url) { return url.toString().startsWith(ORIGIN); }

    /** Sayfanın istediği her şey buradan geçer. null dönmek WebView'i ağa gönderir: yalnız oyunun söylediği sunucuya; kalan her adres 404 alır. */
    private WebResourceResponse serve(Uri url) {
        String scheme = url.getScheme();
        if ("data".equals(scheme) || "blob".equals(scheme)) return null; // sayfanın kendi içindedir, WebView açar
        if (isOurs(url)) {
            String path = "/".equals(url.getPath()) ? "/index.html" : url.getPath();
            try {
                return answer(200, "OK", mime(path), update != null ? update.open(path.substring(1)) : activity.getAssets().open("www" + path, AssetManager.ACCESS_STREAMING));
            } catch (IOException e) { /* aşağıda 404 */ }
        }
        if (bridge.reaches(url)) return null; // sertifikası geçersizse WebView yanıtı vermez (onReceivedSslError varsayılanı iptaldir)
        return answer(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
    }

    private static WebResourceResponse answer(int code, String reason, String mime, InputStream body) {
        String encoding = mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("xml") ? "utf-8" : null;
        Map<String, String> head = new HashMap<>();
        head.put("Cache-Control", "no-cache");
        if (mime.equals("text/html")) head.put("Content-Security-Policy", POLICY);
        return new WebResourceResponse(mime, encoding, code, reason, head, body);
    }

    /** Betik modülü yalnız kendi türüyle açılır; kalanlarda doğru tür tarayıcının tahmin yürütmesini önler. */
    private static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) { return serve(request.getUrl()); }

        /** Oyundan dışarı açılan bağlantı (ör. gizlilik sayfası) tarayıcıya gider, oyunun yerine geçmez. */
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (isOurs(url)) return false;
            if (request.hasGesture() && ("https".equals(url.getScheme()) || "http".equals(url.getScheme()))) {
                try { activity.startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)); }
                catch (ActivityNotFoundException e) { /* tarayıcı yok */ }
            }
            return true;
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w(TAG, "Çizim süreci kapandı" + (Build.VERSION.SDK_INT >= 26 && detail.didCrash() ? " (çöktü)" : " (bellek)"));
            host.onRendererGone(GameWeb.this);
            return true; // false dönmek uygulamayı da kapatırdı
        }
    }

    /** Konsol: yayımlanan sürümde yalnız hatalar Android günlüğüne düşer. Sayfanın izin istekleri: yalnız mikrofon, yalnız bizim köken; kamera, konum ve gerisi geri çevrilir. */
    private static final class Chrome extends WebChromeClient {
        private final boolean debug;
        private final Host host;

        Chrome(boolean debug, Host host) { this.debug = debug; this.host = host; }

        @Override public void onPermissionRequest(PermissionRequest request) {
            String[] wants = request.getResources();
            boolean mic = wants.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(wants[0]);
            if (mic && ORIGIN.equals(request.getOrigin().toString().replaceAll("/*$", "/"))) host.onMicWanted(request);
            else request.deny();
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) { host.onMicCancelled(request); }

        @Override public boolean onConsoleMessage(ConsoleMessage m) {
            if (debug || m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.i(TAG, m.message() + " (" + m.lineNumber() + ")");
            return true;
        }
    }
}
