import Foundation

/// Sayfadan gelen ileti: kopru.js bir dizi yazı yollar, ilki çağrının adıdır. Bilinmeyen ad ya da okunamayan sayı boşa düşer.
enum PageCall: Equatable {
    case painted, ready
    case playing(Bool)
    case buzz(Int), pattern([Int], strength: Int)
    case save(json: String, stamp: String)
    case copy(String), share(String)
    case fileOpen(Int, name: String, type: String), filePart(Int, String)
    case micAsk, micDenied, mic(Bool)
    case shopOpen([String]), shopBuy(String), shopDone(String)
    case log(String)

    init?(_ words: [String]) {
        switch (words.first, words.count) {
        case ("painted", 1): self = .painted
        case ("ready", 1): self = .ready
        case ("playing", 2): self = .playing(words[1] == "true")
        case ("buzz", 2): guard let ms = Int(words[1]) else { return nil }; self = .buzz(ms)
        case ("pattern", 3):
            let parts = words[1].split(separator: ",").map { Int($0) }
            guard let strength = Int(words[2]), !parts.contains(nil) else { return nil }
            self = .pattern(parts.compactMap { $0 }, strength: strength)
        case ("save", 3): self = .save(json: words[1], stamp: words[2])
        case ("copy", 2): self = .copy(words[1])
        case ("share", 2): self = .share(words[1])
        case ("fileOpen", 4): guard let id = Int(words[1]) else { return nil }; self = .fileOpen(id, name: words[2], type: words[3])
        case ("filePart", 3): guard let id = Int(words[1]) else { return nil }; self = .filePart(id, words[2])
        case ("micAsk", 1): self = .micAsk
        case ("micDenied", 1): self = .micDenied
        case ("mic", 2): self = .mic(words[1] == "true")
        case ("shopOpen", 2): self = .shopOpen(words[1].split(separator: ",").map(String.init))
        case ("shopBuy", 2): self = .shopBuy(words[1])
        case ("shopDone", 2): self = .shopDone(words[1])
        case ("log", 2): self = .log(words[1])
        default: return nil
        }
    }
}

/// Sayfanın yanıtını beklediği sorular (kopru.js `ask`): prompt olarak gelir, yanıtı da yazıdır.
enum PageQuestion: Equatable {
    case paste, link
    case fileShare(Int, parts: Int), fileKeep(Int, parts: Int)

    init?(_ name: String, _ value: String?) {
        let n = (value ?? "").split(separator: ",").compactMap { Int($0) }
        switch (name, n.count) {
        case ("paste", _): self = .paste
        case ("link", _): self = .link
        case ("fileShare", 2): self = .fileShare(n[0], parts: n[1])
        case ("fileKeep", 2): self = .fileKeep(n[0], parts: n[1])
        default: return nil
        }
    }
}
