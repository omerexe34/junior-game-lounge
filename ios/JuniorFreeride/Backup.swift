import Foundation

/// Kaydın kabuktaki kopyası (gerekçesi: src/core/native.js). WebKit sayfanın deposunu silse de uygulamanın kendi klasöründe durur; iCloud ya da bilgisayar yedeğiyle yeni telefona da geçer.
@MainActor final class Backup {
    private struct Copy: Codable { var json = "", stamp = "0" }

    private let file: URL
    private let disk = DispatchQueue(label: "kayit")
    private var copy = Copy()

    var json: String { copy.json }
    var stamp: String { copy.stamp }

    init(folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        file = folder.appendingPathComponent("kayit.json")
        if let data = try? Data(contentsOf: file), let read = try? JSONDecoder().decode(Copy.self, from: data) { copy = read }
    }

    /// Oyun diski beklemez. Dosya bütün olarak yer değiştirir: yarıda kalan yazma eskisini bozmaz.
    func save(_ json: String, _ stamp: String) {
        guard !json.isEmpty else { return }
        copy = Copy(json: json, stamp: stamp)
        let copy = copy, file = file
        disk.async { try? JSONEncoder().encode(copy).write(to: file, options: .atomic) }
    }

    /// Bekleyen yazma bitene kadar durur.
    func flush() { disk.sync {} }
}
