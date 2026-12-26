package com.juniorfreeride.game;

import java.io.IOException;
import java.nio.charset.Charset;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Oyunun bir sürümünün dosya listesi: uzaktan gelen (imzalı) ya da paketin kendisininki (assets/guncelle.txt, imzasız). Yazan: tools/guncelle/liste.mjs.
 * Her dosya parçalardan oluşur, parçanın adı içeriğinin SHA-256 özetidir: telefon yalnız elinde olmayanı indirir.
 * Android'den bağımsızdır: düz JVM'de sınanır (tests/guncelle.test.mjs).
 */
final class UpdateList {
    static final String HEAD = "stepdown-guncelleme 1", SIGNED = "imza ";
    /** Bozuk ya da kötü niyetli bir liste telefonu doldurmasın. */
    static final int MAX_LIST = 1 << 20, MAX_PIECES = 4000;
    static final long MAX_PIECE = 64L << 20, MAX_ALL = 256L << 20;
    static final Charset UTF8 = Charset.forName("UTF-8");

    static final class Piece {
        final String hash;
        /** Açılmış boyu, ağdan inen boyu. */
        final long size, load;
        final boolean gzip;
        /** Dosyanın içindeki yeri. */
        final long at;
        final String file;
        Piece(String file, long at, String hash, long size, long load, boolean gzip) {
            this.file = file; this.at = at; this.hash = hash; this.size = size; this.load = load; this.gzip = gzip;
        }
    }

    final Map<String, List<Piece>> files = new LinkedHashMap<>();
    /** Özet -> parça (içeriği aynı olanlardan ilki). */
    final Map<String, Piece> pieces = new LinkedHashMap<>();
    String channel = "", version = "", address = "", key = "";
    /** Yapım numarası: 1970'ten beri geçen dakika. Yeni olanı bu söyler. */
    long build;
    /** Bu içeriğin istediği en az kabuk (UpdateStore.SHELL). */
    int shell;

    /** İmzayı denetler, sonra okur. İmza tutmazsa hiçbir satıra bakılmaz. */
    static UpdateList signed(byte[] body, String key) throws IOException {
        int end = 0;
        while (end < body.length && end < 400 && body[end] != '\n') end++;
        String first = new String(body, 0, end, UTF8);
        if (end >= body.length || !first.startsWith(SIGNED)) throw new IOException("liste imzasız");
        try {
            Signature check = Signature.getInstance("SHA256withECDSA");
            check.initVerify(KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(base64(key))));
            check.update(body, end + 1, body.length - end - 1);
            if (!check.verify(base64(first.substring(SIGNED.length())))) throw new IOException("imza tutmuyor");
        } catch (GeneralSecurityException e) { throw new IOException("imza okunamadı"); }
        return parse(new String(body, end + 1, body.length - end - 1, UTF8));
    }

    static UpdateList parse(String text) throws IOException {
        String[] lines = text.split("\n");
        if (!HEAD.equals(lines[0])) throw new IOException("liste biçimi yabancı");
        UpdateList out = new UpdateList();
        String file = null;
        long at = 0, all = 0;
        try {
            for (int i = 1; i < lines.length; i++) {
                String[] w = lines[i].split(" ");
                switch (w[0]) {
                    case "kanal": out.channel = w[1]; break;
                    case "surum": out.version = w[1]; break;
                    case "insa": out.build = Long.parseLong(w[1]); break;
                    case "kabuk": out.shell = Integer.parseInt(w[1]); break;
                    case "adres": out.address = w[1]; break;
                    case "anahtar": out.key = w[1]; break;
                    case "dosya":
                        file = w[1];
                        at = 0;
                        if (!safe(file) || out.files.put(file, new ArrayList<Piece>()) != null) throw new IOException("dosya adı olmaz: " + file);
                        break;
                    case "parca":
                        Piece p = new Piece(file, at, w[1], Long.parseLong(w[2]), Long.parseLong(w[3]), "z".equals(w[4]));
                        if (file == null || !w[1].matches("[0-9a-f]{64}") || p.size < 0 || p.load < 0 || p.size > MAX_PIECE || p.load > MAX_PIECE || !p.gzip && p.load != p.size) throw new IOException("parça satırı bozuk");
                        at += p.size;
                        all += p.size;
                        out.files.get(file).add(p);
                        if (!out.pieces.containsKey(p.hash)) out.pieces.put(p.hash, p);
                        else if (out.pieces.get(p.hash).size != p.size) throw new IOException("aynı özet, başka boy");
                        break;
                    default: // yeni araçların ekleyeceği satır eski kabuğu durdurmaz
                }
            }
        } catch (RuntimeException e) { throw new IOException("liste bozuk"); }
        if (out.build <= 0 || !out.files.containsKey("index.html") || out.pieces.size() > MAX_PIECES || all > MAX_ALL) throw new IOException("liste eksik ya da çok büyük");
        return out;
    }

    /** Yalnız düz adlar: klasörden dışarı çıkan ya da gizli dosya olmaz. */
    static boolean safe(String name) { return name.length() < 200 && name.matches("[A-Za-z0-9_-][A-Za-z0-9_.-]*(/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*"); }

    /** Dosya dosya aynı içerik mi? Yalnız numarası büyüyen yayın indirilmez. */
    boolean same(UpdateList other) {
        if (!files.keySet().equals(other.files.keySet())) return false;
        for (String name : files.keySet()) {
            StringBuilder a = new StringBuilder(), b = new StringBuilder();
            for (Piece p : files.get(name)) a.append(p.hash);
            for (Piece p : other.files.get(name)) b.append(p.hash);
            if (!a.toString().equals(b.toString())) return false;
        }
        return true;
    }

    List<Piece> of(String file) {
        List<Piece> list = files.get(file);
        return list == null ? Collections.<Piece>emptyList() : list;
    }

    static MessageDigest sha() {
        try { return MessageDigest.getInstance("SHA-256"); }
        catch (GeneralSecurityException e) { throw new IllegalStateException(e); } // her Android'de vardır
    }

    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(Character.forDigit(x >> 4 & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }

    /** java.util.Base64 Android 8'de geldi, android.util.Base64 JVM'de yok. */
    static byte[] base64(String s) throws IOException {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        int n = s.length(), bits = 0, have = 0, k = 0;
        while (n > 0 && s.charAt(n - 1) == '=') n--;
        byte[] out = new byte[n * 3 / 4];
        for (int i = 0; i < n; i++) {
            int v = abc.indexOf(s.charAt(i));
            if (v < 0) throw new IOException("base64 değil");
            bits = bits << 6 | v;
            have += 6;
            if (have >= 8) { have -= 8; out[k++] = (byte) (bits >> have); }
        }
        return out;
    }
}
