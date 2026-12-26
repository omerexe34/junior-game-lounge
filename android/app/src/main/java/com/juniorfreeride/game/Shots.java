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
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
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
 * İkisi de oyuncu düğmeye basınca olur ve izin istemez: paylaşılan uygulama yalnız o dosyayı okur, galeriye yazmak Android 10'dan beri serbesttir (öncesinde paylaşma ekranı açılır).
 * Aynı zamanda paylaşılan dosyayı okutan sağlayıcıdır.
 */
public final class Shots extends ContentProvider {
    private static final String FOLDER = "paylas", ALBUM = "Stepdown Freeride";
    private static final long MAX_AGE_MS = 24L * 60 * 60 * 1000;

    /** Yazılmakta olan dosya. Köprü yöntemleri tek iş parçacığında çağrılır. */
    static final class Writer {
        private final Context context;
        private File file;
        private String type = "";
        private OutputStream out;
        private int id;

        Writer(Context context) { this.context = context.getApplicationContext(); }

        /** Yeni dosyanın numarası; açılamazsa 0. Bir günü geçmiş eskiler burada silinir (paylaşılan uygulama okumayı çoktan bitirmiştir). */
        int open(String name, String mime) {
            close();
            File folder = new File(context.getCacheDir(), FOLDER);
            File[] old = folder.listFiles();
            if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > MAX_AGE_MS) f.delete();
            type = mime.startsWith("video/webm") ? "video/webm" : mime.startsWith("video/") ? "video/mp4" : "image/jpeg";
            file = new File(folder, name.replaceAll("[^A-Za-z0-9._-]", ""));
            if (!folder.isDirectory() && !folder.mkdirs()) return 0;
            try { out = new FileOutputStream(file); return ++id; }
            catch (IOException e) { return 0; }
        }

        boolean part(int which, String base64) {
            if (which != id || out == null) return false;
            try { out.write(Base64.decode(base64, Base64.DEFAULT)); return true; }
            catch (IOException | IllegalArgumentException e) { close(); file.delete(); return false; } // yer kalmadı
        }

        /** Dosya bitti: paylaşma ekranının isteği; olmadıysa null. */
        Intent share(int which) {
            if (which != id || out == null || !close()) return null;
            Uri uri = new Uri.Builder().scheme(ContentResolver.SCHEME_CONTENT).authority(authority(context)).appendPath(file.getName()).build();
            Intent send = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(file.getName(), uri)); // okuma hakkı seçicinin önizlemesine de geçer
            return Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }

        static boolean gallery() { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q; }

        /** Dosyayı galeride "Stepdown Freeride" albümüne koyar. */
        @TargetApi(Build.VERSION_CODES.Q)
        boolean keep(int which) {
            if (which != id || out == null || !close()) return false;
            boolean video = type.startsWith("video/");
            ContentResolver to = context.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, file.getName());
            v.put(MediaStore.MediaColumns.MIME_TYPE, type);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + ALBUM);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = null;
            try {
                uri = to.insert(video ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                if (uri == null) return false;
                try (InputStream in = new FileInputStream(file); OutputStream o = to.openOutputStream(uri)) {
                    if (o == null) throw new IOException();
                    byte[] block = new byte[65536];
                    for (int n; (n = in.read(block)) > 0; ) o.write(block, 0, n);
                }
                v.clear();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                to.update(uri, v, null, null);
                file.delete();
                return true;
            } catch (IOException | RuntimeException e) { // yer yok ya da depo bağlı değil: yarım kayıt galeride kalmaz
                if (uri != null) to.delete(uri, null, null);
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
