import WebKit

/// Sayfanın istediği her dosya buradan geçer: `jf://localhost/...` adresleri uygulamanın içindeki `www` klasöründen okunur. Ağa hiç çıkmaz, bizde olmayan her adres 404 alır.
@MainActor final class GameFiles: NSObject, WKURLSchemeHandler {
    private static let chunk = 1 << 20
    private let folder: URL, server: String
    /// Süren istekler. WebKit vazgeçtiği isteğin nesnesine bir daha dokunan uygulamayı düşürür: okunan parça ancak isteği hâlâ buradaysa verilir.
    private var open: Set<ObjectIdentifier> = []

    init(folder: URL, server: String) {
        self.folder = folder
        self.server = server
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        guard let name = GamePack.file(at: url), let file = try? FileHandle(forReadingFrom: folder.appendingPathComponent(name)), let size = try? file.seekToEnd() else {
            return answer(task, url, 404, ["Content-Type": "text/plain", "Content-Length": "0"])
        }
        let slice = GamePack.slice(task.request.value(forHTTPHeaderField: "Range"), of: Int(size)), fields = GamePack.headers(for: name, size: Int(size), slice: slice, server: server)
        switch slice {
        case .all: send(task, file, 0..<Int(size)) { self.head(task, url, 200, fields) }
        case .part(let part): send(task, file, part) { self.head(task, url, 206, fields) }
        case .outside: answer(task, url, 416, fields)
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) { open.remove(ObjectIdentifier(task)) }

    private func head(_ task: any WKURLSchemeTask, _ url: URL, _ status: Int, _ fields: [String: String]) {
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: fields)!)
    }

    private func answer(_ task: any WKURLSchemeTask, _ url: URL, _ status: Int, _ fields: [String: String]) {
        head(task, url, status, fields)
        task.didFinish()
    }

    /// Dosyayı parça parça okuyup verir: 8 MB'lık hazır dünya tek seferde belleğe alınmaz, sayfa da ilk parçasını beklemeden açmaya başlar.
    private func send(_ task: any WKURLSchemeTask, _ file: FileHandle, _ rest: Range<Int>, before: () -> Void) {
        open.insert(ObjectIdentifier(task))
        before()
        read(task, file, rest)
    }

    private func read(_ task: any WKURLSchemeTask, _ file: FileHandle, _ rest: Range<Int>) {
        if rest.isEmpty { open.remove(ObjectIdentifier(task)); return task.didFinish() }
        DispatchQueue.global(qos: .userInitiated).async {
            let data = try? { try file.seek(toOffset: UInt64(rest.lowerBound)); return try file.read(upToCount: min(rest.count, Self.chunk)) }()
            DispatchQueue.main.async {
                guard self.open.contains(ObjectIdentifier(task)) else { return }
                guard let data, !data.isEmpty else { self.open.remove(ObjectIdentifier(task)); return task.didFailWithError(URLError(.cannotLoadFromNetwork)) }
                task.didReceive(data)
                self.read(task, file, rest.dropFirst(data.count))
            }
        }
    }
}
