package com.juniorfreeride.game;

import android.content.Context;
import android.net.ConnectivityManager;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;

/**
 * Uzaktan güncelleme: yalnız sayfanın dosyaları (www/) yenilenir, uygulamanın kendi kodu hiçbir zaman inmez. Kurallar UpdateStore'da, indirme UpdateFetcher'dadır; burası
 * onları telefona bağlar: ne zaman bakılır, açılış nasıl ölçülür, sayfaya ne söylenir. Yayın adresi pakette yoksa (assets/guncelle.txt) hepsi kapalıdır.
 * Anlatım: docs/GUNCELLEME.md. Yöntemler ana iş parçacığında çağrılır; state() dışında.
 */
final class Updates implements UpdateFetcher.Watch {
    private static final String TAG = "JuniorFreeride";
    /** Önde bu kadar süre açılamayan yeni sürüm bozuktur. Zayıf telefonda ilk açılış bir dakikayı bulabilir. */
    private static final long OPEN_WAIT_MS = 120_000;
    /** Açıldıktan sonra bu kadar çöküşsüz kalan sürüm sağlamdır. */
    private static final long PROOF_MS = 30_000;
    /** Bundan önce kapatan oyuncu beklememiştir: çökme değil, yarım sayılır. */
    private static final long HASTY_MS = 15_000;
    /** Açılış bitince biraz bekle: ilk ekranın kareleri düşmesin. */
    private static final long SETTLE_MS = 4000;
    /** İki bakış arası: uygulama yeni açıldıysa, açık duruyorsa, yarım kaldıysa. */
    private static final long GAP_START_MS = 10 * 60_000, GAP_MS = 4 * 3600_000L, GAP_HALF_MS = 20_000;

    interface Host {
        /** Durum değişti; sayfa yeniden sorar. */
        void onUpdateState();
        /** Hazır sürümle sayfayı şimdi yeniden aç. */
        void onUpdateRestart();
    }

    private static Updates only;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final UpdateStore store;
    private final ConnectivityManager network;
    private Host host;

    private boolean front, opened, playing, cold = true;
    /** Bu sayfa açılalı önde geçen süre. */
    private long shownMs, frontAt;
    private long triedAt;
    private volatile boolean riding, busy;
    private volatile String said = "", version = "";
    private volatile long bytes;

    /** Uygulama boyunca tektir: ekran yeniden kurulsa da süren indirme ve açılan sürüm aynı kalır. null: güncelleme kapalı. */
    static Updates of(Context context, Host host) {
        if (only == null) {
            final Context app = context.getApplicationContext();
            UpdateStore.Pack pack = new UpdateStore.Pack() {
                @Override public InputStream open(String name) throws IOException { return app.getAssets().open("www/" + name); }
            };
            try (InputStream in = app.getAssets().open("guncelle.txt")) {
                UpdateList own = UpdateList.parse(new String(UpdateStore.bytes(in), UpdateList.UTF8));
                if (own.address.startsWith("https://") && !own.key.isEmpty()) only = new Updates(app, new UpdateStore(new File(app.getNoBackupFilesDir(), "guncel"), pack, own));
            } catch (IOException e) { /* adressiz paket: güncelleme kapalı */ }
        }
        if (only != null) only.host = host;
        return only;
    }

    private Updates(Context context, UpdateStore store) {
        this.store = store;
        network = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
    }

    // --- Açılış ve denenme ---

    /** Sayfa açılmadan hemen önce. null: paketin kendi oyunu. */
    UpdateStore.Source choose() {
        opened = playing = riding = false;
        shownMs = 0;
        frontAt = SystemClock.elapsedRealtime();
        UpdateStore.Source source = store.choose();
        UpdateList ready = store.waiting();
        said = ready != null ? UpdateFetcher.READY : store.fell() ? "dondu" : "";
        version = ready != null ? ready.version : "";
        arm();
        return source;
    }

    /** Ekran kapandı. Yenisi önceden açılmış olabilir. */
    void leave(Host gone) { if (host == gone) host = null; }

    private final Runnable tooLate = new Runnable() {
        @Override public void run() {
            if (opened || !store.failed()) return;
            Log.w(TAG, "Güncelleme açılmadı, önceki sürüme dönülüyor");
            if (host != null) host.onUpdateRestart();
        }
    };

    private final Runnable proof = new Runnable() {
        @Override public void run() { store.proven(); }
    };

    private final Runnable look = new Runnable() {
        @Override public void run() { look(false); }
    };

    private void arm() {
        main.removeCallbacks(tooLate);
        if (front && !opened && store.onTrial()) main.postDelayed(tooLate, Math.max(1000, OPEN_WAIT_MS - shownMs));
    }

    /** Oyun ilk ekranını açtı. */
    void ready() {
        opened = true;
        main.removeCallbacks(tooLate);
        if (front && store.onTrial()) main.postDelayed(proof, PROOF_MS);
        soon(SETTLE_MS);
    }

    void resume() {
        front = true;
        frontAt = SystemClock.elapsedRealtime();
        arm();
        if (opened) { if (store.onTrial()) main.postDelayed(proof, PROOF_MS); soon(SETTLE_MS); }
    }

    void pause() {
        if (front) shownMs += SystemClock.elapsedRealtime() - frontAt;
        front = false;
        main.removeCallbacks(tooLate);
        main.removeCallbacks(proof);
    }

    /** Uygulama arkaya geçti ya da kapanıyor. Arkada sürüş yoktur: indirme sürebilir. */
    void stop() {
        if (opened) store.proven(); // açıldı ve kendiliğinden kapanmadı
        else if (shownMs < HASTY_MS) store.forgive(1);
        riding = false;
        if (opened) soon(0);
    }

    /** Çizim süreci öldü. background: sürümün suçu değil (bellek için arkada kapatıldı, WebView hiç kurulamadı). */
    void crashed(boolean background) {
        main.removeCallbacks(tooLate);
        main.removeCallbacks(proof);
        opened = false;
        if (background) store.forgive(2);
    }

    // --- Bakmak ve indirmek ---

    void playing(boolean now) {
        playing = now;
        riding = now;
        if (!now) soon(2000);
    }

    private void soon(long ms) {
        main.removeCallbacks(look);
        main.postDelayed(look, ms);
    }

    /** asked: oyuncu ayarlardan istedi, süre beklenmez. */
    private void look(boolean asked) {
        if (busy || playing || !opened) return;
        long now = SystemClock.elapsedRealtime(), wall = System.currentTimeMillis(), since = wall - store.checked();
        boolean half = said.equals(UpdateFetcher.STOPPED) || said.equals(UpdateFetcher.WAITS) && !metered();
        long gap = half ? 0 : cold ? GAP_START_MS : GAP_MS; // saat geri alındıysa since eksi çıkar: bak
        if (!asked && (since >= 0 && since < gap || triedAt != 0 && now - triedAt < GAP_HALF_MS)) return;
        cold = false;
        triedAt = now;
        busy = true;
        if (!said.equals(UpdateFetcher.READY)) tell("bakiyor", "", 0);
        new Thread("guncelleme") {
            @Override public void run() {
                Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
                UpdateFetcher.Result r = new UpdateFetcher(store, Updates.this).check();
                if (!r.state.equals(UpdateFetcher.FAILED) && !r.state.equals(UpdateFetcher.STOPPED)) store.checked(System.currentTimeMillis());
                if (r.state.equals(UpdateFetcher.CURRENT)) store.clean(null);
                busy = false;
                tell(r.state.equals(UpdateFetcher.CURRENT) && store.fell() ? "dondu" : r.state, r.version, r.bytes);
            }
        }.start();
    }

    @Override public boolean go() { return !riding; }

    @Override public boolean metered() { return network == null || network.isActiveNetworkMetered(); }

    @Override public void loading(UpdateList list, long left) { tell("iniyor", list.version, left); }

    // --- Sayfayla konuşma ---

    private void tell(String state, String version, long bytes) {
        this.version = version;
        this.bytes = bytes;
        said = state;
        main.post(new Runnable() {
            @Override public void run() { if (host != null) host.onUpdateState(); }
        });
    }

    /** Köprüden, sayfanın iş parçacığında. */
    String state() { return "{\"durum\":\"" + said + "\",\"surum\":\"" + version.replaceAll("[^\\w.-]", "") + "\",\"boy\":" + bytes + "}"; }

    void ask(final String what) {
        main.post(new Runnable() {
            @Override public void run() {
                if (what.equals("bak")) look(true);
                else if (what.equals("kur") && !playing && store.waiting() != null && host != null) host.onUpdateRestart();
            }
        });
    }
}
