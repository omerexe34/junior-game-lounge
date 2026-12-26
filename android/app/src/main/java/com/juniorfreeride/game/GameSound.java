package com.juniorfreeride.game;

import android.app.Activity;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/** Ses odağı: müzik dinleyenin müziği kesilmez, telefon çalınca oyun susar, sonra geri açılır. */
final class GameSound implements AudioManager.OnAudioFocusChangeListener {
    interface Listener {
        /** on: oyunun sesi açık mı? interrupted: ses sürüşün ortasında elimizden alındı (telefon çaldı), oyun molaya da geçmeli. */
        void onSound(boolean on, boolean interrupted);
    }

    /** Oyunun kendi sesi arkaya geçince bu kadar sürede susar; daha erken bakılırsa başkasının müziği sanılır. */
    private static final long FADE_MS = 1500;

    private final AudioManager audio;
    private final Listener listener;
    private boolean focused, silenced;
    private long stoppedAt = -FADE_MS;
    private volatile boolean otherMusic;
    private AudioFocusRequest request;

    GameSound(Activity activity, Listener listener) {
        this.listener = listener;
        audio = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
        activity.setVolumeControlStream(AudioManager.STREAM_MUSIC); // ses tuşları her zaman oyunun sesini ayarlar
    }

    /** Uygulama öne geldi. Oyunun kendi sesi bu anda kapalıdır, duyulan müzik başkasınındır. */
    void start() {
        if (SystemClock.elapsedRealtime() - stoppedAt >= FADE_MS) otherMusic = audio.isMusicActive();
        boolean call = !focused && !otherMusic && !ask(); // telefon görüşmesi sürüyor
        silenced = call;
        tell(); // sayfa bu arada yeniden açılmış olabilir: durum her öne gelişte yeniden bildirilir
    }

    /** Oyuncu sürüşe döndü: ses bu arada susturulduysa geri aç. Görüşme hâlâ sürüyorsa oyun sessiz oynanır. */
    void wake() {
        if (!silenced) return;
        focused = false; // kısa kesintide odak hâlâ bizim sayılır; yeniden istenince sistem görüşme sürüyorsa vermez
        start();
    }

    /** Ses şu an açık mı, sayfaya söyler. Sayfa hazır olmadan söylenen boşa gider: başlık ekranı gelince bir daha çağrılır. */
    void tell() { listener.onSound(!silenced, false); }

    /** Uygulama arkaya geçti; sayfa kendi sesini gizlenince durdurur. */
    @SuppressWarnings("deprecation")
    void stop() {
        // Verilmemiş istek de sırada bekliyor olabilir (görüşme bitince verilir): arkada kalan oyun odağı almasın
        if (Build.VERSION.SDK_INT < 26) audio.abandonAudioFocus(this);
        else if (request != null) audio.abandonAudioFocusRequest(request);
        focused = false;
        stoppedAt = SystemClock.elapsedRealtime();
    }

    /**
     * Arkadaşlarla konuşma başladı ya da bitti. WebView mikrofonu açınca telefonu görüşme kipine alır: oyunun sesi incelir, Bluetooth kulaklık telsiz sesine düşer, ses tuşları görüşmeyi ayarlar.
     * Kip oyunun kipine geri çekilir; yankıyı WebView'in kendi süzgeci keser. WebView kipi mikrofon açıldıktan biraz sonra değiştirebildiği için iki kez bakılır.
     */
    void mic(boolean on) {
        main.removeCallbacks(normal);
        if (!on) return;
        normal.run();
        main.postDelayed(normal, 700);
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable normal = new Runnable() {
        @Override public void run() {
            try {
                if (Build.VERSION.SDK_INT >= 31) audio.clearCommunicationDevice();
                if (audio.getMode() == AudioManager.MODE_IN_COMMUNICATION) audio.setMode(AudioManager.MODE_NORMAL);
            } catch (RuntimeException e) { /* bazı telefonlar kipi değiştirtmez: konuşma yine çalışır */ }
        }
    };

    /** Başka bir uygulama müzik çalıyor mu? Sayfanın iş parçacığından okunur. */
    boolean otherMusic() { return otherMusic; }

    @SuppressWarnings("deprecation")
    private boolean ask() {
        int answer;
        if (Build.VERSION.SDK_INT >= 26) {
            if (request == null) {
                request = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setOnAudioFocusChangeListener(this)
                    .setAcceptsDelayedFocusGain(true) // görüşme sürerken istenirse, bitince GAIN gelir
                    .build();
            }
            answer = audio.requestAudioFocus(request);
        } else {
            answer = audio.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
        focused = answer == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        return focused;
    }

    @Override public void onAudioFocusChange(int change) {
        if (change == AudioManager.AUDIOFOCUS_GAIN) { focused = true; interrupt(false); }
        else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) interrupt(true); // bitince GAIN gelir
        else if (change == AudioManager.AUDIOFOCUS_LOSS) { focused = false; interrupt(true); } // oyuncu sürüşe dönünce wake()
    }

    private void interrupt(boolean on) {
        if (on == silenced) return;
        silenced = on;
        listener.onSound(!on, on);
    }
}
