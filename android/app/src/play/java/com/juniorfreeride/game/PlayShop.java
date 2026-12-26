package com.juniorfreeride.game;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.AcknowledgePurchaseResponseListener;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.BillingClient.ProductType;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.ConsumeResponseListener;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.ProductDetailsResponseListener;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesResponseListener;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryProductDetailsResult;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Google Play Billing (kitaplık 9.2.1). Yalnız mağaza paketinde derlenir; MainActivity adıyla arar.
 * Kitaplığın yanıtları kendi iş parçacıklarından gelebilir: hepsi ana iş parçacığına aktarılır, alanlara yalnız oradan dokunulur. Sayfa ise read() ile bir kopyayı okur.
 */
final class PlayShop implements Shop {
    private static final String TAG = "JuniorFreeride";

    private final Activity activity;
    private final Host host;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final BillingClient client;
    private final Map<String, String> prices = new LinkedHashMap<>();
    /** Bitirilmemiş satın almalar: makbuz → { id, token, paid, done }. */
    private final Map<String, JSONObject> owned = new LinkedHashMap<>();
    /** Bağlantı kurulunca yapılacaklar. */
    private final List<Task> waiting = new ArrayList<>();
    private List<String> ids = Collections.emptyList();
    /** Ödeme penceresi açık olan ürün; yoksa null. */
    private String buying;
    private boolean connecting, closed;

    /** Sayfanın okuduğu kopya; iki iş parçacığı da kilitle dokunur. */
    private final Object lock = new Object();
    private String listed = "\"prices\":{},\"owned\":[]", ended = "";

    private interface Task {
        void run();
        void fail(int code);
    }

    PlayShop(Activity activity, Host host) {
        this.activity = activity;
        this.host = host;
        client = BillingClient.newBuilder(activity)
            .setListener(new PurchasesUpdatedListener() {
                @Override public void onPurchasesUpdated(final BillingResult result, final List<Purchase> purchases) {
                    post(new Runnable() {
                        @Override public void run() { bought(result.getResponseCode(), purchases); }
                    });
                }
            })
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    private void post(final Runnable work) {
        main.post(new Runnable() {
            @Override public void run() { if (!closed) work.run(); }
        });
    }

    /** Bağlıysa hemen, değilse bağlanınca yapar. Kopan bağlantıyı kitaplık kendi yeniler; hiç kurulamamışsa her istek yeniden dener. */
    private void connected(Task task) {
        if (client.isReady()) { task.run(); return; }
        waiting.add(task);
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(final BillingResult result) {
                post(new Runnable() {
                    @Override public void run() { settled(result.getResponseCode()); }
                });
            }
            @Override public void onBillingServiceDisconnected() {
                post(new Runnable() {
                    @Override public void run() { if (connecting) settled(BillingResponseCode.SERVICE_DISCONNECTED); }
                });
            }
        });
    }

    private void settled(int code) {
        connecting = false;
        List<Task> now = new ArrayList<>(waiting);
        waiting.clear();
        for (Task task : now) if (code == BillingResponseCode.OK) task.run(); else task.fail(code);
    }

    // --- Fiyatlar ve bitmemiş satın almalar ---

    @Override public void open(final String list) {
        post(new Runnable() {
            @Override public void run() {
                List<String> next = new ArrayList<>();
                for (String id : list.split(",")) if (!id.isEmpty()) next.add(id);
                ids = next;
                connected(new Task() {
                    @Override public void run() { askPurchases(); askPrices(); }
                    @Override public void fail(int code) { Log.w(TAG, "mağazaya bağlanılamadı: " + code); }
                });
            }
        });
    }

    private void askPrices() {
        if (ids.isEmpty()) return;
        client.queryProductDetailsAsync(products(ids), new ProductDetailsResponseListener() {
            @Override public void onProductDetailsResponse(final BillingResult result, final QueryProductDetailsResult found) {
                post(new Runnable() {
                    @Override public void run() {
                        if (result.getResponseCode() != BillingResponseCode.OK) return; // eski fiyatlar kalır
                        for (ProductDetails p : found.getProductDetailsList()) {
                            ProductDetails.OneTimePurchaseOfferDetails offer = p.getOneTimePurchaseOfferDetails();
                            if (offer != null) prices.put(p.getProductId(), offer.getFormattedPrice());
                        }
                        tell();
                    }
                });
            }
        });
    }

    private static QueryProductDetailsParams products(List<String> ids) {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (String id : ids) list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(ProductType.INAPP).build());
        return QueryProductDetailsParams.newBuilder().setProductList(list).build();
    }

    private void askPurchases() {
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build(), new PurchasesResponseListener() {
            @Override public void onQueryPurchasesResponse(final BillingResult result, final List<Purchase> purchases) {
                post(new Runnable() {
                    @Override public void run() {
                        if (result.getResponseCode() != BillingResponseCode.OK) return;
                        owned.clear();
                        for (Purchase p : purchases) keep(p);
                        tell();
                    }
                });
            }
        });
    }

    private void keep(Purchase p) {
        if (p.getProductsList().isEmpty()) return;
        boolean paid = p.getPurchaseState() == Purchase.PurchaseState.PURCHASED;
        if (!paid && p.getPurchaseState() != Purchase.PurchaseState.PENDING) return;
        try { owned.put(p.getPurchaseToken(), new JSONObject().put("id", p.getProductsList().get(0).getProductId()).put("token", p.getPurchaseToken()).put("paid", paid).put("done", p.isAcknowledged())); }
        catch (JSONException e) { throw new IllegalStateException(e); } // yazı ve doğru/yanlış: olamaz
    }

    // --- Satın alma ---

    @Override public void buy(final String id, final String who) {
        post(new Runnable() {
            @Override public void run() {
                if (buying != null) { end(id, "fail", ""); return; }
                buying = id;
                connected(new Task() {
                    @Override public void run() { askAndLaunch(id, who); }
                    @Override public void fail(int code) { stop(code); }
                });
            }
        });
    }

    /** Ürün her seferinde yeniden sorulur: Google bekletilmiş ürün bilgisiyle açılan pencerenin düşebileceğini yazar. */
    private void askAndLaunch(final String id, final String who) {
        client.queryProductDetailsAsync(products(Collections.singletonList(id)), new ProductDetailsResponseListener() {
            @Override public void onProductDetailsResponse(final BillingResult result, final QueryProductDetailsResult found) {
                post(new Runnable() {
                    @Override public void run() {
                        if (result.getResponseCode() != BillingResponseCode.OK) stop(result.getResponseCode());
                        else if (found.getProductDetailsList().isEmpty()) stop(BillingResponseCode.ITEM_UNAVAILABLE); // Play Console'da yok ya da daha yayında değil
                        else launch(found.getProductDetailsList().get(0), who);
                    }
                });
            }
        });
    }

    private void launch(ProductDetails product, String who) {
        BillingFlowParams.ProductDetailsParams.Builder item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product);
        ProductDetails.OneTimePurchaseOfferDetails offer = product.getOneTimePurchaseOfferDetails();
        if (offer != null && offer.getOfferToken() != null && !offer.getOfferToken().isEmpty()) item.setOfferToken(offer.getOfferToken());
        BillingFlowParams.Builder flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(item.build()));
        if (who != null && !who.isEmpty() && who.length() <= 64) flow.setObfuscatedAccountId(who);
        int code = client.launchBillingFlow(activity, flow.build()).getResponseCode();
        if (code != BillingResponseCode.OK) stop(code); // OK: pencere açıldı, sonucu bought'a gelir
    }

    /** Pencere kapandı ya da bekleyen bir ödeme oyun açıkken tamamlandı. */
    private void bought(int code, List<Purchase> purchases) {
        if (code != BillingResponseCode.OK || purchases == null) { stop(code == BillingResponseCode.OK ? BillingResponseCode.ERROR : code); return; }
        String id = buying, token = "";
        boolean paid = false;
        for (Purchase p : purchases) {
            keep(p);
            if (id == null || p.getProductsList().isEmpty() || !id.equals(p.getProductsList().get(0).getProductId())) continue;
            token = p.getPurchaseToken();
            paid = p.getPurchaseState() == Purchase.PurchaseState.PURCHASED;
        }
        if (token.isEmpty()) { tell(); return; }
        buying = null;
        end(id, paid ? "ok" : "wait", token);
    }

    /** Satın alma olmadı. */
    private void stop(int code) {
        String id = buying;
        buying = null;
        if (id == null) return;
        if (code == BillingResponseCode.USER_CANCELED) { end(id, "cancel", ""); return; }
        Log.w(TAG, "satın alma: " + code);
        if (code == BillingResponseCode.ITEM_ALREADY_OWNED) askPurchases(); // yarım kalan alım gelsin, oyun karşılığını verip bitirir
        end(id, code == BillingResponseCode.ITEM_ALREADY_OWNED ? "owned" : "fail", "");
    }

    @Override public void done(final String token, final boolean keep) {
        post(new Runnable() {
            @Override public void run() {
                connected(new Task() {
                    @Override public void run() { finish(token, keep); }
                    @Override public void fail(int code) { /* satın alma mağazada durur: oyun yeniden açılınca bitirilir */ }
                });
            }
        });
    }

    private void finish(final String token, boolean keep) {
        if (keep) {
            client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(), new AcknowledgePurchaseResponseListener() {
                @Override public void onAcknowledgePurchaseResponse(final BillingResult result) { finished(result, token, true); }
            });
        } else {
            client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(), new ConsumeResponseListener() {
                @Override public void onConsumeResponse(BillingResult result, String same) { finished(result, token, false); }
            });
        }
    }

    private void finished(final BillingResult result, final String token, final boolean kept) {
        post(new Runnable() {
            @Override public void run() {
                if (result.getResponseCode() != BillingResponseCode.OK) { Log.w(TAG, "satın alma bitirilemedi: " + result.getResponseCode()); return; }
                JSONObject was = owned.get(token);
                if (!kept) owned.remove(token);
                else if (was != null) try { was.put("done", true); } catch (JSONException e) { /* olamaz */ }
                tell();
            }
        });
    }

    // --- Sayfaya ---

    private void end(String id, String how, String token) {
        try { synchronized (lock) { ended = new JSONObject().put("id", id).put("how", how).put("token", token).toString(); } }
        catch (JSONException e) { throw new IllegalStateException(e); }
        tell();
    }

    private void tell() {
        String now = "\"prices\":" + new JSONObject(prices) + ",\"owned\":" + new JSONArray(owned.values());
        synchronized (lock) { listed = now; }
        host.onShopNews();
    }

    @Override public String read() {
        synchronized (lock) {
            String all = "{" + listed + (ended.isEmpty() ? "" : ",\"ended\":" + ended) + "}";
            ended = "";
            return all;
        }
    }

    @Override public void close() {
        closed = true;
        client.endConnection();
    }
}
