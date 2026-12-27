package com.juniorfreeride.game;

import android.annotation.TargetApi;
import android.content.ClipData;
import android.content.ContentProvider;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Oyunun içindeki telefonla çekilenler. Sayfa dosyayı parça parça verir; dosya uygulamanın önbelleğinde birleşir, sonra ya Android'in paylaşma ekranına ya da galeriye gider.
 * İkisi de oyuncu düğmeye basınca olur ve izin istemez: paylaşılan uygulama yalnız o dosyayı okur, galeriye yazmak Android 10'dan beri serbesttir (öncesinde dosyanın yerini oyuncu telefonun kendi ekranında seçer).
 * Yarım ya da açılmayan dosya dışarı çıkmaz: yazılırken adı ".part" ile biter, film galeriye konmadan önce telefonun kendi okuyucusuyla açılır, konduktan sonra boyu ölçülür.
 * Aynı zamanda paylaşılan dosyayı okutan sağlayıcıdır.
 */
public final class Shots extends ContentProvider {
    private static final String FOLDER = "paylas", ALBUM = "Stepdown";
    private static final long MAX_AGE_MS = 24L * 60 * 60 * 1000;
    private static final String HALF = ".part";

    /** Yazılmakta olan dosya. Köprü yöntemleri tek iş parçacığında çağrılır. */
    static final class Writer {
        private final Context context;
        private File file;
        private String type = "";
        private FileOutputStream out;
        private int id;

        Writer(Context context) { this.context = context.getApplicationContext(); }

        /** Yeni dosyanın numarası; açılamazsa 0. Bir günü geçmiş eskiler burada silinir (paylaşılan uygulama okumayı çoktan bitirmiştir). */
        int open(String name, String mime) {
            close();
            File folder = new File(context.getCacheDir(), FOLDER);
            File[] old = folder.listFiles();
            if (old != null) for (File f : old) if (f.getName().endsWith(HALF) || System.currentTimeMillis() - f.lastModified() > MAX_AGE_MS) f.delete();
            type = mime.startsWith("video/webm") ? "video/webm" : mime.startsWith("video/") ? "video/mp4" : "image/jpeg";
            file = new File(folder, name.replaceAll("[^A-Za-z0-9._-]", ""));
            if (!folder.isDirectory() && !folder.mkdirs()) return 0;
            try { out = new FileOutputStream(half()); return ++id; }
            catch (IOException e) { return 0; }
        }

        boolean part(int which, String base64) {
            if (which != id || out == null) return false;
            try { out.write(Base64.decode(base64, Base64.DEFAULT)); return true; }
            catch (IOException | IllegalArgumentException e) { drop(); return false; } // yer kalmadı
        }

        /** Telefonda kalan yer (bayt). Dosya galeriye kopyalanırken iki katı gerekir. */
        double room() { return context.getCacheDir().getUsableSpace(); }

        private File half() { return new File(file.getPath() + HALF); }

        /** Yazılan dosya diske iner ve asıl adını alır. */
        private boolean finish(int which) {
            if (which != id || out == null) return false;
            try { out.getFD().sync(); }
            catch (IOException e) { drop(); return false; }
            return close() && (!file.exists() || file.delete()) && half().renameTo(file);
        }

        private void drop() {
            close();
            half().delete();
        }

        /** Dosya bitti: paylaşma ekranının isteği; olmadıysa null. */
        Intent share(int which) {
            if (!finish(which)) return null;
            Uri uri = new Uri.Builder().scheme(ContentResolver.SCHEME_CONTENT).authority(authority(context)).appendPath(file.getName()).build();
            Intent send = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(file.getName(), uri)); // okuma hakkı seçicinin önizlemesine de geçer
            return Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }

        static boolean gallery() { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q; }

        /** Filmin süresi (ms), eni, boyu; telefon açamıyorsa null. */
        private long[] film() {
            MediaMetadataRetriever r = new MediaMetadataRetriever();
            try {
                r.setDataSource(file.getPath());
                long[] v = { number(r, MediaMetadataRetriever.METADATA_KEY_DURATION), number(r, MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH), number(r, MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT) };
                return v[0] > 0 && v[1] > 0 && v[2] > 0 ? v : null;
            } catch (RuntimeException e) { return null; }
            finally { try { r.release(); } catch (IOException | RuntimeException e) { /* okuyucu zaten kapandı */ } }
        }

        private static long number(MediaMetadataRetriever r, int key) {
            String s = r.extractMetadata(key);
            return s == null ? 0 : Long.parseLong(s);
        }

        /** Dosyayı galeride "Stepdown" albümüne koyar. at: çekildiği an (ms). */
        @TargetApi(Build.VERSION_CODES.Q)
        boolean keep(int which, long at) {
            if (!finish(which)) return false;
            boolean video = type.startsWith("video/");
            long[] film = video ? film() : null;
            if (video && film == null) { file.delete(); return false; }
            ContentResolver to = context.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, file.getName());
            v.put(MediaStore.MediaColumns.MIME_TYPE, type);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + ALBUM);
            v.put(MediaStore.MediaColumns.DATE_TAKEN, at);
            if (film != null) {
                v.put(MediaStore.MediaColumns.DURATION, film[0]);
                v.put(MediaStore.MediaColumns.WIDTH, film[1]);
                v.put(MediaStore.MediaColumns.HEIGHT, film[2]);
            }
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = null;
            try {
                uri = to.insert(video ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                if (uri == null) return false;
                copy(to, uri);
                v.clear();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0); // galeri dosyayı bundan sonra görür, boyunu ve süresini bir de kendisi okur
                if (to.update(uri, v, null, null) < 1) throw new IOException();
                file.delete();
                return true;
            } catch (IOException | RuntimeException e) { // yer yok ya da depo bağlı değil: yarım kayıt galeride kalmaz
                if (uri != null) try { to.delete(uri, null, null); } catch (RuntimeException x) { /* sistem bekleyen kaydı bir haftada kendisi siler */ }
                return false;
            }
        }

        /** Dosyayı verilen yere yazar; diske inmeden ve boyu tutmadan bitti saymaz. */
        private void copy(ContentResolver to, Uri uri) throws IOException {
            try (InputStream in = new FileInputStream(file); ParcelFileDescriptor p = to.openFileDescriptor(uri, "w")) {
                if (p == null) throw new IOException();
                try (FileOutputStream o = new FileOutputStream(p.getFileDescriptor())) {
                    byte[] block = new byte[1 << 18];
                    for (int n; (n = in.read(block)) > 0; ) o.write(block, 0, n);
                    try { o.getFD().sync(); } catch (IOException e) { if (p.getStatSize() != file.length()) throw e; } // bulut klasörü diske indirmeyi bilmez
                    long size = p.getStatSize();
                    if (size >= 0 && size != file.length()) throw new IOException();
                }
            }
        }

        // --- Android 9 ve öncesi: dosyanın yerini oyuncu seçer ---

        /** Telefonun "nereye kaydedilsin" ekranının isteği; olmadıysa null. */
        Intent ask(int which) {
            if (!finish(which)) return null;
            if (type.startsWith("video/") && film() == null) { file.delete(); return null; }
            return new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, file.getName());
        }

        /** Seçilen yere yazar. Uzun sürer: ana iş parçacığında çağrılmaz. */
        boolean put(Uri uri) {
            ContentResolver to = context.getContentResolver();
            try { copy(to, uri); file.delete(); return true; }
            catch (IOException | RuntimeException e) {
                try { DocumentsContract.deleteDocument(to, uri); } catch (FileNotFoundException | RuntimeException x) { /* zaten yok */ }
                return false;
            }
        }

        private boolean close() {
            if (out == null) return true;
            try { out.close(); return true; }
            catch (IOException e) { return false; }
            finally { out = null; }
        }
    }

    private static String authority(Context context) { return context.getPackageName() + ".cekimler"; }

    private File fileOf(Uri uri) throws FileNotFoundException {
        String name = uri.getLastPathSegment();
        Context context = getContext();
        if (context == null || name == null || !name.matches("[A-Za-z0-9_-]+\\.[a-z0-9]+")) throw new FileNotFoundException();
        File f = new File(new File(context.getCacheDir(), FOLDER), name);
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(fileOf(uri), ParcelFileDescriptor.MODE_READ_ONLY); }

    @Override public String getType(Uri uri) {
        String name = String.valueOf(uri.getLastPathSegment());
        return name.endsWith(".mp4") ? "video/mp4" : name.endsWith(".webm") ? "video/webm" : "image/jpeg";
    }

    /** Paylaşılan uygulama dosyanın adını ve boyunu sorar. */
    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        String[] columns = projection == null ? new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE } : projection;
        MatrixCursor c = new MatrixCursor(columns, 1);
        try {
            File f = fileOf(uri);
            Object[] row = new Object[columns.length];
            for (int i = 0; i < row.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(columns[i]) ? f.getName() : OpenableColumns.SIZE.equals(columns[i]) ? (Object) f.length() : null;
            c.addRow(row);
        } catch (FileNotFoundException e) { /* boş yanıt: dosya artık yok */ }
        return c;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { return null; }

    @Override public int delete(Uri uri, String selection, String[] args) { return 0; }

    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { return 0; }
}
