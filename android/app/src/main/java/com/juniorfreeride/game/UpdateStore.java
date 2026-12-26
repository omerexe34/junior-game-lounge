package com.juniorfreeride.game;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * İnen sürümlerin deposu ve hangisinin açılacağına karar veren kurallar. Android'den bağımsızdır (tests/guncelle.test.mjs).
 *
 * Klasör: durum.txt (aşağıdaki State) · liste-NUMARA.txt (imzalı liste) · parca/ÖZET (açılmış, denetlenmiş içerik) · yarim/ÖZET (inmekte olan).
 * Sürüm kopyalanmaz: liste parçaların nereden okunacağını söyler, pakette de bulunan parça paketten okunur. Bu yüzden bir sürüme geçmek tek küçük dosyanın
 * (durum.txt) yerine konmasıdır; ya bütünüyle olur ya hiç olmaz.
 */
final class UpdateStore {
    /** Kabuğun yaptıklarının numarası. İçeriğin onsuz çalışamayacağı yeni bir köprü işi eklenince bir artar; içerik istediğini src/core/guncelle.js içinde söyler. */
    static final int SHELL = 1;
    /** Puan: "oyun açıldı" demeden biten her açılış 2 (çökme), oyuncunun hemen kapattığı 1. Bu kadar olunca sürüm bozuk sayılır: iki çökme. */
    static final int LIMIT = 4;

    /** Uygulama paketinin içindeki oyun. */
    interface Pack { InputStream open(String name) throws IOException; }

    /** Açılan oyun: sayfa kapanana kadar hep aynı sürümden okur. list null ise paketin kendi oyunu. */
    final class Source {
        final UpdateList list;
        Source(UpdateList list) { this.list = list; }

        InputStream open(String name) throws IOException {
            List<UpdateList.Piece> parts = list.of(name);
            if (parts.isEmpty()) throw new FileNotFoundException(name);
            return new Joined(parts);
        }
    }

    private static final class State {
        long active, good, pending, checked;
        int points;
        /** Son güncelleme bozuk çıktı, eskisine dönüldü. */
        boolean fell;
        final Set<Long> bad = new TreeSet<>();
    }

    private final File dir;
    private final Pack pack;
    final UpdateList own;
    private State state;
    private Source shown;
    /** İmzası bu açılışta denetlenmiş listeler. */
    private final Map<Long, UpdateList> read = new HashMap<>();

    UpdateStore(File dir, Pack pack, UpdateList own) {
        this.dir = dir;
        this.pack = pack;
        this.own = own;
        state = readState();
    }

    // --- Açılış ---

    /** Oyun açılırken: hangi sürüm? Hazır bekleyen varsa ona burada geçilir. null: paketin kendi oyunu. */
    synchronized Source choose() {
        State s = state;
        if (s.pending != 0) {
            if (load(s.pending) != null) { s.active = s.pending; s.points = 0; s.fell = false; }
            s.pending = 0;
        }
        UpdateList list = load(s.active);
        if (list != null && s.active != s.good) {
            if (s.points >= LIMIT) { reject(s); list = load(s.active); }
            else s.points += 2;
        }
        if (list == null && s.active != 0) {
            s.active = s.active == s.good ? 0 : s.good;
            s.points = 0;
            list = load(s.active);
            if (list == null) s.active = 0;
        }
        if (load(s.good) == null) s.good = 0;
        boolean kept = write(s);
        // Sayaç yazılamıyorsa (depo dolu) denenmemiş sürüm açılmaz: bozuksa sonsuza dek bozuk açılırdı
        if (!kept && list != null && s.active != s.good) list = load(s.good);
        shown = list == null ? null : new Source(list);
        return shown;
    }

    private static void reject(State s) {
        s.bad.add(s.active);
        s.active = s.good;
        s.points = 0;
        s.fell = true;
    }

    /** Açılan sürüm denenmekte mi? */
    synchronized boolean onTrial() { return shown != null && state.active != state.good; }

    /** Oyun açıldı ve bir süre çöküşsüz sürdü: artık dönülecek sürüm budur. */
    synchronized void proven() {
        if (!onTrial()) return;
        state.good = state.active;
        state.points = 0;
        state.fell = false;
        write(state);
    }

    /** Oyun süresi içinde açılmadı: hemen bozuk say. Dönen: eski sürüme geçilmeli mi. */
    synchronized boolean failed() {
        if (!onTrial()) return false;
        reject(state);
        write(state);
        return true;
    }

    /** Bu açılış sürümün suçu değildi (oyuncu hemen çıktı: 1; Android arkada kapattı: 2). */
    synchronized void forgive(int points) {
        if (!onTrial()) return;
        state.points = Math.max(0, state.points - points);
        write(state);
    }

    // --- İndirme ---

    /** Kurulmaya hazır bekleyen sürüm ya da null. */
    synchronized UpdateList waiting() { return state.pending == 0 ? null : load(state.pending); }

    synchronized boolean isBad(long build) { return state.bad.contains(build); }

    synchronized boolean fell() { return state.fell; }

    synchronized UpdateList current() { return shown == null ? own : shown.list; }

    /** Elde olan en yeni numara: bundan eskisi ve kendisi alınmaz. */
    synchronized long newest() { return Math.max(own.build, Math.max(state.active, state.pending)); }

    synchronized long checked() { return state.checked; }

    synchronized void checked(long now) { state.checked = now; write(state); }

    boolean has(UpdateList.Piece p) {
        UpdateList.Piece in = own.pieces.get(p.hash);
        return in != null && in.size == p.size || file(p.hash).length() == p.size && file(p.hash).isFile();
    }

    File file(String hash) { return new File(new File(dir, "parca"), hash); }

    File half(String hash) { return new File(new File(dir, "yarim"), hash); }

    boolean makeRoom() { return (new File(dir, "parca").isDirectory() || new File(dir, "parca").mkdirs()) && (new File(dir, "yarim").isDirectory() || new File(dir, "yarim").mkdirs()); }

    long free() { return dir.getUsableSpace(); }

    /** Bütün parçaları duran, imzası denetlenmiş liste: bir sonraki açılışta geçilir. */
    synchronized void keep(byte[] body, UpdateList list) throws IOException {
        for (UpdateList.Piece p : list.pieces.values()) if (!has(p)) throw new IOException("parça eksik: " + p.hash);
        put(new File(dir, "liste-" + list.build + ".txt"), body);
        long was = state.pending;
        state.pending = list.build;
        if (!write(state)) { state.pending = was; throw new IOException("durum yazılamadı"); }
    }

    /** Kullanılmayan sürümleri siler. next: inmekte olan (yarım parçaları kalsın). */
    synchronized void clean(UpdateList next) {
        Set<String> lists = new HashSet<>(), pieces = new HashSet<>(), halves = new HashSet<>();
        for (long n : new long[] { state.active, state.good, state.pending }) {
            UpdateList list = load(n);
            if (list != null) { lists.add("liste-" + n + ".txt"); pieces.addAll(list.pieces.keySet()); }
        }
        if (shown != null) { lists.add("liste-" + shown.list.build + ".txt"); pieces.addAll(shown.list.pieces.keySet()); }
        if (next != null) { pieces.addAll(next.pieces.keySet()); halves.addAll(next.pieces.keySet()); }
        lists.add("durum.txt");
        sweep(dir, lists);
        sweep(new File(dir, "parca"), pieces);
        sweep(new File(dir, "yarim"), halves);
    }

    private static void sweep(File dir, Set<String> keep) {
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) if (f.isFile() && !keep.contains(f.getName())) f.delete();
    }

    // --- Dosyalar ---

    /** Diskteki sürüm, açılabilir durumdaysa: imzası tutar, paketten yeni, kanalı aynı, kabuk yeter, bozuk çıkmamış, bütün parçaları yerinde. */
    private UpdateList load(long build) {
        if (build <= own.build || state.bad.contains(build)) return null;
        try {
            UpdateList list = read.get(build);
            if (list == null) read.put(build, list = UpdateList.signed(bytes(new File(dir, "liste-" + build + ".txt")), own.key));
            if (list.build != build || !list.channel.equals(own.channel) || list.shell > SHELL) return null;
            for (UpdateList.Piece p : list.pieces.values()) if (!has(p)) return null;
            return list;
        } catch (IOException e) { return null; }
    }

    static byte[] bytes(File f) throws IOException {
        if (f.length() > UpdateList.MAX_LIST) throw new IOException("çok büyük");
        try (InputStream in = new FileInputStream(f)) { return bytes(in); }
    }

    static byte[] bytes(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0;) {
            out.write(b, 0, n);
            if (out.size() > UpdateList.MAX_LIST) throw new IOException("çok büyük");
        }
        return out.toByteArray();
    }

    /** Dosya ya eski hâlinde kalır ya yenisi olur; yarım yazılmış dosya hiç görünmez. */
    private static void put(File to, byte[] body) throws IOException {
        File half = new File(to.getPath() + ".yeni");
        try {
            try (FileOutputStream out = new FileOutputStream(half)) { out.write(body); out.getFD().sync(); }
            if (!half.renameTo(to)) throw new IOException("yerine konamadı");
        } finally { half.delete(); }
    }

    private State readState() {
        State s = new State();
        try {
            Map<String, String> m = new HashMap<>();
            for (String line : new String(bytes(new File(dir, "durum.txt")), UpdateList.UTF8).split("\n")) {
                int i = line.indexOf(' ');
                if (i > 0) m.put(line.substring(0, i), line.substring(i + 1));
            }
            s.active = Long.parseLong(m.get("etkin"));
            s.good = Long.parseLong(m.get("iyi"));
            s.pending = Long.parseLong(m.get("bekleyen"));
            s.checked = Long.parseLong(m.get("bakildi"));
            s.points = Integer.parseInt(m.get("puan"));
            s.fell = "1".equals(m.get("dondu"));
            for (String n : m.get("bozuk").split(",")) if (!n.isEmpty()) s.bad.add(Long.parseLong(n));
            return s;
        } catch (IOException e) { return new State(); } // ilk açılış
        catch (RuntimeException e) { return new State(); } // bozulmuş: paketin oyunuyla baştan
    }

    private boolean write(State s) {
        StringBuilder bad = new StringBuilder();
        for (long n : s.bad) if (n > own.build) bad.append(bad.length() > 0 ? "," : "").append(n); // paketten eskisi zaten açılmaz
        String text = "etkin " + s.active + "\niyi " + s.good + "\nbekleyen " + s.pending + "\nbakildi " + s.checked + "\npuan " + s.points + "\ndondu " + (s.fell ? 1 : 0) + "\nbozuk " + bad + "\n";
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return false;
            put(new File(dir, "durum.txt"), text.getBytes(UpdateList.UTF8));
            return true;
        } catch (IOException e) { return false; }
    }

    /** Dosyanın parçaları uç uca. available() kalan boyun tamamıdır: WebView yanıtın boyunu ondan okur. */
    private final class Joined extends InputStream {
        private final List<UpdateList.Piece> parts;
        private int next;
        private long left, all;
        private InputStream in;

        Joined(List<UpdateList.Piece> parts) throws IOException {
            this.parts = parts;
            for (UpdateList.Piece p : parts) all += p.size;
            step(); // ilk parça açılamıyorsa yanıt baştan 404 olsun
        }

        private boolean step() throws IOException {
            while (left == 0) {
                close();
                if (next == parts.size()) return false;
                UpdateList.Piece p = parts.get(next++);
                left = p.size;
                File f = file(p.hash);
                if (f.length() == p.size && f.isFile()) { in = new FileInputStream(f); continue; }
                UpdateList.Piece o = own.pieces.get(p.hash);
                if (o == null) throw new FileNotFoundException(p.hash);
                in = pack.open(o.file);
                for (long skip = o.at; skip > 0;) {
                    long n = in.skip(skip);
                    if (n <= 0) { if (in.read() < 0) throw new IOException("paket kısa: " + o.file); n = 1; }
                    skip -= n;
                }
            }
            return true;
        }

        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (!step()) return -1;
            int n = in.read(b, off, (int) Math.min(len, left));
            if (n < 0) throw new IOException("parça kısa");
            left -= n;
            all -= n;
            return n;
        }

        @Override public int read() throws IOException {
            byte[] b = new byte[1];
            return read(b, 0, 1) < 0 ? -1 : b[0] & 255;
        }

        @Override public int available() { return (int) Math.min(all, Integer.MAX_VALUE); }

        @Override public void close() throws IOException { if (in != null) { in.close(); in = null; } }
    }
}
