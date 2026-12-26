package com.juniorfreeride.game;

/**
 * Mağazanın satışı. Uygulayan sınıf (PlayShop) yalnız mağaza paketindedir (build.gradle -Pmagaza): Google'ın kitaplığını ister. Deneme uygulamasında yoktur, oyun satışın açılmadığını söyler.
 * Hiçbir çağrı beklemez: sonuç gelince Host.onShopNews seslenir, sayfa durumu read() ile alır (src/core/native.js createShop).
 */
interface Shop {
    interface Host { void onShopNews(); }

    /** Fiyatları ve daha bitirilmemiş satın almaları mağazaya sorar. ids: ürünler, virgülle ayrılmış. */
    void open(String ids);

    /**
     * Durum, JSON: { prices: { ürün: "₺29,99" }, owned: [{ id, token, paid, done }], ended: { id, how, token } }.
     * owned: ödenmiş (paid) ya da ödemesi beklenen, daha tüketilmemiş satın almalar; done: mağazaya "verildi" denmiş. ended: biten satın alma penceresi, bir kez okunur;
     * how: 'ok' | 'wait' ödeme sonra yapılacak | 'cancel' oyuncu vazgeçti | 'owned' önceki alım daha bitmemiş | 'fail'.
     */
    String read();

    /** Mağazanın ödeme penceresini açar. who: oyuncunun sunucudaki kimliği ya da boş (Google sahteciliği ayıklamak için ister). */
    void buy(String id, String who);

    /** Karşılığı verildi. keep false: tüketilir, yeniden alınabilir; true: hesapta kalır, ikinci kez satılmaz. Üç gün içinde söylenmezse Google parayı geri verir. */
    void done(String token, boolean keep);

    void close();
}
