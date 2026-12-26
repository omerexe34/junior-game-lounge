import Foundation
import StoreKit

/// Coin satışı (StoreKit 2). Oyunla sözleşmesi Android'dekinin aynısıdır (Shop.java, src/core/native.js createShop): kabuk satar ve taşır, Coin'i oyun verir (src/game/till.js).
/// Ürünler App Store Connect'te src/data/market.js'teki adlarla açılır, hepsi tüketilen (consumable) türdendir.
///
/// Bir alışveriş ancak oyun Coin'i verip kaydettikten sonra kapanır (done). O ana kadar uygulama kapansa, telefon bitse de Apple onu kapanmamış sayar ve sonraki açılışta yeniden verir.
/// Makbuz Apple'ın imzaladığı yazıdır (JWS). Apple aynı alışverişi her sorulduğunda yeniden imzalar, yazısı değişir; oyun ve sunucu bu yüzden alışverişi içindeki numaradan (transactionId) tanır. İlk yazı yine de saklanır (alışveriş başına 6 KB): kabuk done(token) gelince alışverişi yazısından bulur.
@MainActor final class Shop {
    /// Hesap başına bir kez satılan başlangıç paketi.
    private static let once = "starter"

    /// Durum değişti; sözleşmesi Shop.java read().
    var onNews: (_ state: [String: Any]) -> Void = { _ in }

    private let file: URL
    private var products: [String: Product] = [:]
    /// Apple'ın alışveriş numarasıyla: kapanmamış alışverişler ve bütün makbuzlar.
    private var deals: [String: Transaction] = [:], receipts: [String: String] = [:]
    private var listener: Task<Void, Never>?

    init(folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        file = folder.appendingPathComponent("makbuzlar.json")
        if let data = try? Data(contentsOf: file), let read = try? JSONDecoder().decode([String: String].self, from: data) { receipts = read }
        // Pencerenin dışında biten alışverişler: ebeveyn onayı, bankanın geç yanıtı, başka aygıt
        listener = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self else { return }
                if await self.take(result) != nil { self.onNews(self.state()) }
            }
        }
    }

    /// ended: biten satın alma penceresi. how: 'ok' | 'wait' ödeme sonra | 'cancel' oyuncu vazgeçti | 'fail'.
    func state(ended: [String: String]? = nil) -> [String: Any] {
        let owned = deals.map { key, deal -> [String: Any] in ["id": deal.productID, "token": receipts[key] ?? "", "paid": true, "done": false] }
        var state: [String: Any] = ["prices": products.mapValues(\.displayPrice), "owned": owned]
        if let ended { state["ended"] = ended }
        return state
    }

    /// Fiyatları ve kapanmamış alışverişleri Apple'a sorar. Oyun açılışta ve her öne gelişte ister.
    func open(_ ids: [String]) {
        Task {
            await load(ids)
            for await result in Transaction.unfinished { _ = await take(result) }
            onNews(state())
        }
    }

    private func load(_ ids: [String]) async {
        for product in (try? await Product.products(for: ids)) ?? [] { products[product.id] = product } // internet yoksa eldeki kalır
    }

    func buy(_ id: String) {
        Task {
            let (how, token) = await sell(id)
            onNews(state(ended: ["id": id, "how": how, "token": token]))
        }
    }

    private func sell(_ id: String) async -> (how: String, token: String) {
        if products[id] == nil { await load([id]) }
        guard AppStore.canMakePayments, let product = products[id] else { return ("fail", "") }
        // Daha önce alınmış başlangıç paketi (kayıt silinmiş, telefon değişmiş) yeniden satılmaz: para istemeden eski makbuzuyla verilir. Apple bunu iOS 18'den beri hatırlar (Info.plist SKIncludeConsumableInAppPurchaseHistory).
        if id == Self.once, let old = await Transaction.latest(for: id), let token = await take(old) { return ("ok", token) }
        do {
            switch try await product.purchase() {
            case .success(let result): return await take(result).map { ("ok", $0) } ?? ("fail", "")
            case .pending: return ("wait", "") // ebeveyn onayı bekleniyor; gelince listener duyar
            case .userCancelled: return ("cancel", "")
            @unknown default: return ("cancel", "")
            }
        } catch { return ("fail", "") }
    }

    /// Kapanmamış alışverişler listesine alır; dönen: makbuzu. Apple'ın imzası tutmayana ya da parası geri verilmişe nil.
    private func take(_ result: VerificationResult<Transaction>) async -> String? {
        guard case .verified(let deal) = result else { return nil }
        if deal.revocationDate != nil { await deal.finish(); return nil }
        let key = String(deal.id), token = receipts[key] ?? result.jwsRepresentation
        deals[key] = deal
        if receipts[key] == nil {
            receipts[key] = token
            try? JSONEncoder().encode(receipts).write(to: file, options: .atomic)
        }
        return token
    }

    /// Oyun Coin'i verdi ve kaydetti: alışveriş kapanır, aynı paket yeniden alınabilir.
    func done(_ token: String) {
        guard let key = receipts.first(where: { $0.value == token })?.key, let deal = deals.removeValue(forKey: key) else { return }
        Task { await deal.finish() }
    }
}
