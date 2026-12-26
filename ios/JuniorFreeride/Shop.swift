import Foundation
import StoreKit

/// Coin satışı (StoreKit 2). Ürünler App Store Connect'te src/data/market.js'teki adlarla açılır, hepsi tüketilen türdendir. Fişi oyun ve sunucu denetler, malı oyun verir.
///
/// Bir alışveriş ancak oyun malı verip kaydettikten sonra kapanır (granted). O ana kadar uygulama kapansa, telefon bitse de Apple onu kapanmamış sayar ve sonraki açılışta yeniden verir.
/// Apple aynı alışverişin fişini her verişinde yeniden imzalar, yazısı değişir. Oyun işlediği fişi yazısından tanıdığı için ilk yazı kapanana kadar saklanır: mal iki kez verilmez.
@MainActor final class Shop {
    static let packs = ["coins_60k", "coins_150k", "coins_400k", "coins_1m"], starter = "starter"

    /// receipt boşsa oyuncu vazgeçti. key: alışverişin numarası, granted ile geri gelir.
    var onSold: (_ id: String, _ receipt: String, _ key: String) -> Void = { _, _, _ in }
    var onFailed: (_ id: String, _ why: String) -> Void = { _, _ in }
    var onPrices: (_ json: String) -> Void = { _ in }
    /// JSON: { ürün: ülkenin parasıyla fiyat }.
    private(set) var prices = "{}"

    private let file: URL
    private var products: [String: Product] = [:], open: [String: Transaction] = [:], receipts: [String: String] = [:]
    private var listener: Task<Void, Never>?, loading = false

    init(folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        file = folder.appendingPathComponent("fisler.json")
        if let data = try? Data(contentsOf: file), let read = try? JSONDecoder().decode([String: String].self, from: data) { receipts = read }
        // Uygulama açıkken dışarıda biten alışverişler: ebeveyn onayı, başka aygıt, bankanın geç yanıtı
        listener = Task { [weak self] in for await result in Transaction.updates { await self?.take(result) } }
        retry()
    }

    /// Fiyatlar okunamadıysa (internet yoktu) yeniden dener.
    func retry() { if products.isEmpty { Task { await load() } } }

    private func load() async {
        if loading { return }
        loading = true
        defer { loading = false }
        guard let found = try? await Product.products(for: Self.packs + [Self.starter]), !found.isEmpty else { return }
        for product in found { products[product.id] = product }
        if let data = try? JSONEncoder().encode(products.mapValues(\.displayPrice)), let json = String(data: data, encoding: .utf8) { prices = json; onPrices(json) }
    }

    /// Oyun açıldı: kapanmamış alışverişler yeniden verilir.
    func deliver() { Task { for await result in Transaction.unfinished { await take(result) } } }

    func buy(_ id: String) {
        Task {
            do {
                if products.isEmpty { await load() }
                guard AppStore.canMakePayments, let product = products[id] else { return onFailed(id, "store") }
                // Başlangıç paketi bir kez satılır. Daha önce alınmışsa (kayıt silinmiş, yeni telefon) para istenmez, eski fişle yeniden verilir.
                if id == Self.starter, let owned = await Transaction.latest(for: id), case .verified(let was) = owned, was.revocationDate == nil { return await take(owned) }
                switch try await product.purchase() {
                case .success(let result):
                    if case .unverified = result { return onFailed(id, "receipt") }
                    await take(result)
                case .userCancelled, .pending: onSold(id, "", "") // pending: ebeveyn onayı bekleniyor; onaylanınca listener getirir
                @unknown default: onSold(id, "", "")
                }
            } catch { onFailed(id, "store") }
        }
    }

    private func take(_ result: VerificationResult<Transaction>) async {
        guard case .verified(let deal) = result else { return } // imzası tutmayan alışverişe mal verilmez
        if deal.revocationDate != nil { return await deal.finish() } // parası geri verilmiş
        let key = String(deal.id)
        open[key] = deal
        if receipts[key] == nil { receipts[key] = result.jwsRepresentation; keep() }
        onSold(deal.productID, receipts[key] ?? "", key)
    }

    /// Oyun malı verdi ve kaydetti.
    func granted(_ key: String) {
        guard let deal = open.removeValue(forKey: key) else { return }
        Task {
            await deal.finish()
            receipts[key] = nil
            keep()
        }
    }

    private func keep() { try? JSONEncoder().encode(receipts).write(to: file, options: .atomic) }
}
