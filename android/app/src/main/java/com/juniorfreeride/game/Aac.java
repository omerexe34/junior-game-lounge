package com.juniorfreeride.game;

import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;

/**
 * Filmin sesini AAC-LC yapar. Telefon galerilerinin çoğu mp4 içindeki Opus sesi açmaz, WebView'in kaydedicisi ise çoğu telefonda yalnız Opus yazar; AAC kodlayıcısı her Android'de vardır.
 * Sayfa sesi 16 bit PCM olarak parça parça verir (src/game/film-sade.js createAac), her çağrı o ana dek biten kareleri döndürür: [2 bayt boy, kare]..., base64. Tek iş parçacığından çağrılır.
 */
final class Aac {
    private static final String MIME = "audio/mp4a-latm";
    private static final long WAIT_US = 10000;
    /** Kodlayıcı bu kadar beklemede hiçbir şey almaz ve vermezse bozulmuş sayılır (10 sn). */
    private static final int PATIENCE = 1000;

    private MediaCodec codec;
    private int id, frameBytes, rate;
    private long samples;

    /** Yeni kodlayıcının numarası; kurulamazsa 0. */
    int open(int rate, int channels, int bits) {
        close();
        try {
            MediaFormat f = MediaFormat.createAudioFormat(MIME, rate, channels);
            f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            f.setInteger(MediaFormat.KEY_BIT_RATE, bits);
            f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 1 << 16);
            codec = MediaCodec.createEncoderByType(MIME);
            codec.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            codec.start();
        } catch (IOException | RuntimeException e) { close(); return 0; }
        this.rate = rate;
        frameBytes = channels * 2;
        samples = 0;
        return ++id;
    }

    /** Sesin sıradaki parçası; olmadıysa null. */
    String part(int which, String base64) {
        if (which != id || codec == null) return null;
        try { return run(Base64.decode(base64, Base64.DEFAULT), false); }
        catch (RuntimeException e) { close(); return null; }
    }

    /** Ses bitti: kalan kareler. Kodlayıcı bırakılır. */
    String end(int which) {
        if (which != id || codec == null) return null;
        try { return run(new byte[0], true); }
        catch (RuntimeException e) { return null; }
        finally { close(); }
    }

    private String run(byte[] pcm, boolean last) {
        ByteArrayOutputStream out = new ByteArrayOutputStream(pcm.length / 8 + 256);
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        int at = 0, idle = 0;
        boolean told = false, over = false;
        while (last ? !over : at < pcm.length) {
            boolean moved = false;
            if (at < pcm.length || last && !told) {
                int i = codec.dequeueInputBuffer(WAIT_US);
                if (i >= 0) {
                    ByteBuffer b = codec.getInputBuffer(i);
                    b.clear();
                    int n = Math.min(pcm.length - at, b.remaining() / frameBytes * frameBytes);
                    b.put(pcm, at, n);
                    told = last && at + n == pcm.length;
                    codec.queueInputBuffer(i, 0, n, samples * 1000000L / rate, told ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                    at += n;
                    samples += n / frameBytes;
                    moved = true;
                }
            }
            for (int o; (o = codec.dequeueOutputBuffer(info, told ? WAIT_US : 0)) != MediaCodec.INFO_TRY_AGAIN_LATER; ) {
                moved = true;
                if (o < 0) continue; // biçim bildirimi
                if (info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                    ByteBuffer b = codec.getOutputBuffer(o);
                    byte[] frame = new byte[info.size];
                    b.position(info.offset);
                    b.get(frame);
                    out.write(frame.length >> 8);
                    out.write(frame.length);
                    out.write(frame, 0, frame.length);
                }
                codec.releaseOutputBuffer(o, false);
                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) { over = true; break; }
            }
            if (moved) idle = 0;
            else if (++idle > PATIENCE) throw new IllegalStateException();
        }
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }

    void close() {
        if (codec == null) return;
        try { codec.release(); } catch (RuntimeException e) { /* bozulmuş kodlayıcı */ }
        codec = null;
    }
}
