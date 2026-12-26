package com.juniorfreeride.game;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.security.MessageDigest;

/**
 * Düz JVM'de bir telefon: kabuğun güncelleme sınıflarını (UpdateList, UpdateStore, UpdateFetcher) olduğu gibi çalıştırır; tests/guncelle.test.mjs satır satır komut verir.
 *   baslat DEPO PAKET   uygulama açıldı: paketteki www/ ve guncelle.txt ile yeni bir süreç gibi     sec   sayfa açılıyor: hangi sürüm
 *   bak [kotali] [dur=N]   yayına bak, indir (dur: N bayttan sonra sürüş başladı)     acildi / olmadi / bagisla N
 *   oku AD   açık sayfanın dosyası: boy, özet     dok KLASÖR   açık sürümün bütün dosyaları
 */
public final class Telefon {
    private static UpdateStore store;
    private static UpdateStore.Source page;

    public static void main(String[] args) throws Exception {
        PrintStream out = new PrintStream(System.out, true, "UTF-8");
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        for (String line; (line = in.readLine()) != null;) {
            String said;
            try { said = run(line.split(" ")); } catch (Exception e) { said = "HATA " + e; }
            out.println(said.replace('\n', ' '));
        }
    }

    private static String run(final String[] w) throws Exception {
        switch (w[0]) {
            case "baslat": {
                final File pack = new File(w[2]);
                UpdateList own = UpdateList.parse(new String(UpdateStore.bytes(new File(pack, "guncelle.txt")), UpdateList.UTF8));
                store = new UpdateStore(new File(w[1]), new UpdateStore.Pack() {
                    @Override public InputStream open(String name) throws IOException { return new FileInputStream(new File(pack, "www/" + name)); }
                }, own);
                return "tamam";
            }
            case "sec": page = store.choose(); return "surum " + (page == null ? "paket" : page.list.version) + (store.onTrial() ? " denemede" : "") + (store.fell() ? " dondu" : "");
            case "acildi": store.proven(); return "tamam";
            case "olmadi": return "" + store.failed();
            case "bagisla": store.forgive(Integer.parseInt(w[1])); return "tamam";
            case "temizle": store.clean(null); return "tamam";
            case "bak": {
                boolean paid = false;
                long stop = Long.MAX_VALUE;
                for (String o : w) { if (o.equals("kotali")) paid = true; if (o.startsWith("dur=")) stop = Long.parseLong(o.substring(4)); }
                final boolean metered = paid;
                final long limit = stop;
                UpdateFetcher.Result r = new UpdateFetcher(store, new UpdateFetcher.Watch() {
                    @Override public boolean go() { return size(store.half("x").getParentFile()) < limit; }
                    @Override public boolean metered() { return metered; }
                    @Override public void loading(UpdateList list, long left) { }
                }).check();
                return r.state + " " + r.version + " " + r.bytes;
            }
            case "oku": try (InputStream in = open(w[1])) {
                MessageDigest sha = UpdateList.sha();
                int all = in.available();
                long n = 0;
                byte[] b = new byte[7001];
                for (int k; (k = in.read(b)) > 0; n += k) sha.update(b, 0, k);
                return all + " " + n + " " + UpdateList.hex(sha.digest());
            }
            case "dok": for (String name : page.list.files.keySet()) {
                File to = new File(w[1], name);
                to.getParentFile().mkdirs();
                try (InputStream in = open(name); FileOutputStream f = new FileOutputStream(to)) { byte[] b = new byte[65536]; for (int k; (k = in.read(b)) > 0;) f.write(b, 0, k); }
            } return "tamam";
            default: return "ne?";
        }
    }

    private static InputStream open(String name) throws IOException { return page.open(name); }

    private static long size(File dir) {
        long n = 0;
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) n += f.length();
        return n;
    }
}
