package com.juniorfreeride.game;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.GZIPInputStream;

/** Yayın yerine bakar, eksik parçaları indirir, denetler, depoya koyar. Android'den bağımsızdır (tests/guncelle.test.mjs). Kod (dex, so) hiçbir zaman inmez: yalnız sayfanın dosyaları. */
final class UpdateFetcher {
    /** Kotalı hatta (mobil veri) bundan büyüğü inmez, kotasız ağ beklenir. */
    static final long METERED_LIMIT = 5L << 20;
    /** İndirdikten sonra telefonda kalması gereken boş yer. */
    private static final long SPARE = 32L << 20;
    private static final int WAIT_MS = 15000;

    /** Sayfanın gördüğü durumlar (src/core/guncelle.js). */
    static final String CURRENT = "guncel", READY = "hazir", WAITS = "bekliyor", SHELL = "kabuk", FAILED = "hata", FULL = "yer", STOPPED = "dur";

    interface Watch {
        /** Sürüş başladı, uygulama kapandı: false dönerse indirme kaldığı yerde bırakılır. */
        boolean go();
        boolean metered();
        void loading(UpdateList list, long left);
    }

    static final class Result {
        final String state, version;
        final long bytes;
        Result(String state, String version, long bytes) { this.state = state; this.version = version; this.bytes = bytes; }
    }

    private static final class Stopped extends IOException { }

    private final UpdateStore store;
    private final Watch watch;

    UpdateFetcher(UpdateStore store, Watch watch) { this.store = store; this.watch = watch; }

    Result check() {
        UpdateList list = null;
        long left = 0;
        try {
            UpdateList own = store.own;
            byte[] body;
            HttpURLConnection c = connect(own.address + own.channel + "/surum.txt", 0);
            boolean done = false;
            try {
                if (c.getResponseCode() != 200) throw new IOException("liste yok: " + c.getResponseCode());
                try (InputStream in = c.getInputStream()) { body = UpdateStore.bytes(in); }
                done = true;
            } finally { if (!done) c.disconnect(); } // biten yanıtın bağlantısı sonraki parçaya kalır
            list = UpdateList.signed(body, own.key);
            if (!list.channel.equals(own.channel)) throw new IOException("başka kanalın listesi");
            UpdateList ready = store.waiting();
            if (list.build <= store.newest() || store.isBad(list.build) || list.same(store.current())) return ready == null ? new Result(CURRENT, "", 0) : new Result(READY, ready.version, 0);
            if (list.shell > UpdateStore.SHELL) return new Result(SHELL, list.version, 0);

            List<UpdateList.Piece> need = new ArrayList<>();
            long room = 0;
            for (UpdateList.Piece p : list.pieces.values()) if (!store.has(p)) {
                need.add(p);
                left += Math.max(0, p.load - store.half(p.hash).length());
                room += p.size + p.load;
            }
            if (left > METERED_LIMIT && watch.metered()) return new Result(WAITS, list.version, left);
            store.clean(list);
            if (store.free() < room + SPARE) return new Result(FULL, list.version, room);
            if (!store.makeRoom()) return new Result(FULL, list.version, room);
            for (UpdateList.Piece p : need) {
                watch.loading(list, left);
                long had = store.half(p.hash).length();
                if (!fetch(p) && !fetch(p)) throw new IOException("parça bozuk: " + p.hash); // yarım kalmış dosya bozuksa bir kez baştan
                left -= Math.max(0, p.load - had);
            }
            store.keep(body, list);
            return new Result(READY, list.version, 0);
        } catch (Stopped e) { return new Result(STOPPED, list == null ? "" : list.version, left); }
        catch (IOException e) {
            boolean full = store.free() < SPARE / 4;
            if (full) store.clean(null); // yarım dosyalar dolu telefonda yer tutmasın
            return new Result(full ? FULL : FAILED, list == null ? "" : list.version, left);
        }
        catch (RuntimeException e) { return new Result(FAILED, "", 0); }
    }

    /** Parçayı indirir (yarımsa kalanını), açar, özetini denetler. false: içerik tutmadı, yarım dosya silindi. */
    private boolean fetch(UpdateList.Piece p) throws IOException {
        File half = store.half(p.hash);
        if (half.length() > p.load) half.delete();
        if (half.length() < p.load || p.load == 0) load(p, half);
        File out = new File(half.getPath() + ".acik");
        try {
            MessageDigest sha = UpdateList.sha();
            long n = 0;
            try (InputStream raw = new FileInputStream(half); InputStream in = p.gzip ? new GZIPInputStream(raw, 32768) : raw; FileOutputStream to = new FileOutputStream(out)) {
                byte[] b = new byte[32768];
                for (int k; (k = in.read(b)) >= 0;) {
                    n += k;
                    if (n > p.size) break; // söylenenden çok açılan sıkıştırma: telefonu doldurmasın
                    sha.update(b, 0, k);
                    to.write(b, 0, k);
                }
                to.getFD().sync();
            } catch (java.util.zip.ZipException e) { n = -1; } catch (java.io.EOFException e) { n = -1; }
            if (n != p.size || !UpdateList.hex(sha.digest()).equals(p.hash)) { half.delete(); return false; }
            if (!out.renameTo(store.file(p.hash))) throw new IOException("yerine konamadı");
            half.delete();
            return true;
        } finally { out.delete(); }
    }

    private void load(UpdateList.Piece p, File half) throws IOException {
        long from = half.length();
        boolean done = false;
        HttpURLConnection c = connect(store.own.address + "p/" + p.hash + (p.gzip ? ".z" : ".b"), from);
        try {
            int code = c.getResponseCode();
            if (code == 416) { half.delete(); throw new IOException("kaldığı yer tutmuyor"); }
            boolean on = code == 206 && ("" + c.getHeaderField("Content-Range")).startsWith("bytes " + from + "-");
            if (code != 200 && !on) throw new IOException("parça yok: " + code);
            long n = on ? from : 0; // kaldığı yerden vermeyen sunucu: baştan
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(half, on)) {
                byte[] b = new byte[32768];
                for (int k; (k = in.read(b)) > 0;) {
                    if (n + k > p.load) throw new IOException("parça söylenenden uzun");
                    out.write(b, 0, k);
                    n += k;
                    if (!watch.go()) throw new Stopped();
                }
            }
            if (n < p.load) throw new IOException("bağlantı koptu");
            done = true;
        } finally { if (!done) c.disconnect(); }
    }

    /** Yalnız https; yönlendirme de https'te kalmalıdır. */
    private HttpURLConnection connect(String address, long from) throws IOException {
        if (!watch.go()) throw new Stopped();
        URL url = new URL(address);
        for (int hop = 0; hop < 4; hop++) {
            if (!"https".equalsIgnoreCase(url.getProtocol())) throw new IOException("yalnız https");
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(WAIT_MS);
            c.setReadTimeout(WAIT_MS);
            c.setRequestProperty("Accept-Encoding", "identity"); // boylar ve kaldığı yer tutsun, yolda yeniden sıkışmasın
            c.setRequestProperty("User-Agent", "Stepdown"); // telefonun modelini söyleyen varsayılan ad gitmesin
            if (from > 0) c.setRequestProperty("Range", "bytes=" + from + "-"); else c.setRequestProperty("Cache-Control", "no-cache");
            int code = c.getResponseCode();
            if (code != 301 && code != 302 && code != 303 && code != 307 && code != 308) return c;
            String to = c.getHeaderField("Location");
            c.disconnect();
            if (to == null) throw new IOException("yönlendirme boş");
            url = new URL(url, to);
        }
        throw new IOException("çok yönlendirme");
    }
}
