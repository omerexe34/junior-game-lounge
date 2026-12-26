import Foundation

/// Uygulamanın içindeki oyun dosyaları: adresleri, türleri, parça istekleri ve sayfanın nereye bağlanabileceği.
/// Telefona dokunan bir şey yoktur; tests/ios-kabuk.test.mjs Linux'ta da çalıştırır.
enum GamePack {
    static let scheme = "jf"
    /// DEĞİŞTİRME: tarayıcı deposu (oyunun kaydı) bu adrese bağlıdır. Ad `localhost`: WebKit onu güvenli sayar, sıkıştırma ve ses işlevleri yalnız güvenli sayfada açılır.
    static let page = URL(string: "jf://localhost/")!

    /// Adresin klasördeki dosyası; adres bizim değilse ya da klasörün dışını gösteriyorsa nil.
    static func file(at url: URL) -> String? {
        guard url.scheme == scheme, url.host == page.host else { return nil }
        if url.path.isEmpty || url.path == "/" { return "index.html" }
        let parts = url.path.dropFirst().split(separator: "/", omittingEmptySubsequences: false)
        return parts.allSatisfy { !$0.isEmpty && !$0.hasPrefix(".") } ? parts.joined(separator: "/") : nil
    }

    /// Betik modülü yalnız kendi türüyle açılır; kalanlarda doğru tür tarayıcının tahmin yürütmesini önler.
    static func type(of file: String) -> String {
        switch file.split(separator: ".").last {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg": return "image/jpeg"
        case "webp": return "image/webp"
        case "woff2": return "font/woff2"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }

    /// Range başlığının istediği parça. Tek parça verilir; anlaşılmayan istek yok sayılır ve dosyanın tamamı gider (RFC 9110, 14.2).
    enum Slice: Equatable { case all, part(Range<Int>), outside }

    static func slice(_ header: String?, of size: Int) -> Slice {
        guard let header, header.hasPrefix("bytes=") else { return .all }
        let ends = header.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
        guard ends.count == 2, ends.allSatisfy({ $0.allSatisfy(\.isNumber) }) else { return .all }
        switch (Int(ends[0]), Int(ends[1])) {
        case (nil, let last?): return last > 0 && size > 0 ? .part(max(0, size - last)..<size) : .outside
        case (let first?, let last): return first < size ? .part(first..<max(first, min(size - 1, last ?? size)) + 1) : .outside
        case (nil, nil): return .all
        }
    }

    static func headers(for file: String, size: Int, slice: Slice, server: String) -> [String: String] {
        var fields = ["Content-Type": type(of: file), "Accept-Ranges": "bytes", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"]
        switch slice {
        case .all: fields["Content-Length"] = String(size)
        case .part(let part): fields["Content-Length"] = String(part.count); fields["Content-Range"] = "bytes \(part.lowerBound)-\(part.upperBound - 1)/\(size)"
        case .outside: fields["Content-Length"] = "0"; fields["Content-Range"] = "bytes */\(size)"
        }
        if file.hasSuffix(".html") { fields["Content-Security-Policy"] = policy(server: server) }
        return fields
    }

    /// Sayfa yalnız kendi dosyalarını okur; ağda bir tek oyun sunucusuna, o da ayarlanmışsa, şifreli bağlanır. server: "ad" ya da "ad:kapı", boşsa hiçbir yere.
    static func policy(server: String) -> String {
        let own = "'self' data: blob:", net = server.isEmpty ? own : "\(own) https://\(server) wss://\(server)"
        return "default-src \(own) 'unsafe-inline' 'wasm-unsafe-eval'; connect-src \(net); object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'"
    }
}
