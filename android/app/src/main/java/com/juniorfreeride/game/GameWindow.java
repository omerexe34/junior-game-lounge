package com.juniorfreeride.game;

import android.app.Activity;
import android.app.GameManager;
import android.app.GameState;
import android.content.Context;
import android.graphics.Insets;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;

import java.util.Collections;

/** Pencere: tam ekran, çentik payı, yenileme hızı, ekranın açık kalması, kenar hareketleri. */
final class GameWindow {
    /** Menüde bu kadar süre sürüşe dönülmezse ekran telefonun kendi kapanma süresine bırakılır: unutulan telefon pili bitirmesin. */
    private static final long AWAKE_IN_MENU_MS = 180_000;

    interface Listener {
        /** Kenar payları değişti. Sıra: üst, sağ, alt, sol (CSS pikseli). */
        void onInsets(String sides);
    }

    private final Activity activity;
    private final Window window;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable letSleep = new Runnable() {
        @Override public void run() { window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }
    };
    private View root;
    private boolean playing;
    /** Ekrandan istenen hız (Hz); 0: istenmedi. */
    private float rate;
    /** Sayfanın iş parçacığından da okunur. */
    private volatile String insets = "0,0,0,0";

    GameWindow(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        window = activity.getWindow();
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = window.getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(p);
        }
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false);
    }

    void attach(View view) {
        root = view;
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets in) { return take(in); }
        });
        root.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) { guardEdges(); }
        });
        hideBars();
    }

    void close() { main.removeCallbacksAndMessages(null); }

    String insets() { return insets; }

    /** Payları okuyup sayfaya bildirir ve tüketir: WebView'in kendi (sürüme göre değişen) pay hesabı işe karışmaz. */
    @SuppressWarnings("deprecation")
    private WindowInsets take(WindowInsets in) {
        int t, r, b, l;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            t = i.top; r = i.right; b = i.bottom; l = i.left;
        } else {
            t = in.getSystemWindowInsetTop(); r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom(); l = in.getSystemWindowInsetLeft();
            DisplayCutout c = Build.VERSION.SDK_INT >= 28 ? in.getDisplayCutout() : null;
            if (c != null) {
                t = Math.max(t, c.getSafeInsetTop()); r = Math.max(r, c.getSafeInsetRight());
                b = Math.max(b, c.getSafeInsetBottom()); l = Math.max(l, c.getSafeInsetLeft());
            }
        }
        String sides = css(t) + "," + css(r) + "," + css(b) + "," + css(l);
        if (!sides.equals(insets)) { insets = sides; listener.onInsets(sides); }
        return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
    }

    private float css(int px) { return Math.round(px * 10 / activity.getResources().getDisplayMetrics().density) / 10f; }

    /** Durum ve gezinme çubukları gizli; kenardan kaydırınca birkaç saniye görünüp kendiliğinden gider. */
    @SuppressWarnings("deprecation")
    void hideBars() {
        View decor = window.getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = window.getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    /** Dünya kuruluyor: ekran açık kalır, sistem (destekliyorsa) yükleme boyunca hız verir. */
    void loading() {
        awake(true);
        steady(false);
        tellSystem(true);
    }

    /** İlk ekran geldi. Pencere zemini artık hiç görünmez: her karede boşuna boyanmasın. Oyun kare hızını az sonra ölçüp seçer. */
    void ready() {
        window.setBackgroundDrawable(null);
        root.setBackground(null);
        steady(true);
        hintRate();
        tellSystem(false);
    }

    void playing(boolean on) {
        playing = on;
        awake(on);
        guardEdges();
        tellSystem(false);
    }

    /**
     * Destekleyen telefon uzun süre koruyabileceği hızda kalır: başta hızlı koşup ısınınca birden yavaşlamaz.
     * Ölçüden önce açılır ki oyun o hızı ölçsün; yüklerken kapalıdır.
     */
    private void steady(boolean on) {
        PowerManager power = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
        if (power != null && power.isSustainedPerformanceModeSupported()) window.setSustainedPerformanceMode(on);
    }

    private void awake(boolean on) {
        main.removeCallbacks(letSleep);
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else main.postDelayed(letSleep, AWAKE_IN_MENU_MS);
    }

    /** Sürerken kenara değen başparmak "geri" sayılmasın. Menülerde kenardan geri hareketi çalışır. */
    private void guardEdges() {
        if (Build.VERSION.SDK_INT < 29) return;
        root.setSystemGestureExclusionRects(playing
            ? Collections.singletonList(new Rect(0, 0, root.getWidth(), root.getHeight())) : Collections.<Rect>emptyList());
    }

    /**
     * Ekranın yenileme hızı. Oyun 60 (ya da 30) kareye göre çalışır; 90 Hz ekranda 60 kare eşit aralıklara bölünemez ve titrer,
     * bu yüzden 60 Hz istenir. 'max' seçilirse ekranın en yükseği. Sayfa açılmadan istenir: oyun ekranın hızını açılışta ölçer.
     * Uyarlanır ekran yalnız en yüksek hızını bildirebilir; Android 14'ten beri listede olmayan 60 da istenebilir, sistem uygun böleni seçer.
     */
    @SuppressWarnings("deprecation")
    void refreshRate(String mode) {
        Display display = activity.getWindowManager().getDefaultDisplay();
        boolean max = "max".equals(mode);
        Display.Mode now, best = null;
        try { now = display.getMode(); } catch (RuntimeException e) { return; } // ekran tam o anda değişiyor (katlanan telefon, dış ekran)
        for (Display.Mode m : display.getSupportedModes()) {
            float hz = m.getRefreshRate();
            if (m.getPhysicalWidth() != now.getPhysicalWidth() || m.getPhysicalHeight() != now.getPhysicalHeight() || hz < 58) continue;
            if (best == null || (max ? hz > best.getRefreshRate() : hz < best.getRefreshRate())) best = m;
        }
        if (best == null) return;
        boolean between = !max && best.getRefreshRate() > 66 && Build.VERSION.SDK_INT >= 34;
        int wanted = between ? 0 : best.getModeId();
        rate = between ? 60 : best.getRefreshRate();
        hintRate();
        WindowManager.LayoutParams p = window.getAttributes();
        if (wanted == p.preferredDisplayModeId && rate == p.preferredRefreshRate) return;
        p.preferredDisplayModeId = wanted;
        p.preferredRefreshRate = rate;
        window.setAttributes(p);
    }

    /** Android 15 ve sonrası: hız sayfanın kendisinden de istenir, parmak değince ekran hızlanıp yavaşlamaz. */
    private void hintRate() {
        View page = root instanceof ViewGroup ? ((ViewGroup) root).getChildAt(0) : null;
        if (Build.VERSION.SDK_INT >= 35 && rate > 0) Rate35.ask(window, page, rate);
    }

    private void tellSystem(boolean loading) {
        if (Build.VERSION.SDK_INT >= 33) Game33.tell(activity, loading, playing);
    }

    /** Ayrı sınıfta: eski Android bu işlevleri tanımaz, sınıf ancak çağrılınca yüklenir. */
    private static final class Rate35 {
        static void ask(Window window, View page, float hz) {
            window.setFrameRateBoostOnTouchEnabled(false);
            if (page != null) page.setRequestedFrameRate(hz);
        }
    }

    /** Ayrı sınıfta: eski Android bu türleri tanımaz, sınıf ancak çağrılınca yüklenir. */
    private static final class Game33 {
        static void tell(Context context, boolean loading, boolean playing) {
            GameManager games = context.getSystemService(GameManager.class);
            if (games != null) games.setGameState(new GameState(loading, playing ? GameState.MODE_GAMEPLAY_INTERRUPTIBLE : GameState.MODE_NONE));
        }
    }
}
