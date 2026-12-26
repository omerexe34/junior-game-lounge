import Foundation

/// Sayfadan gelen ileti: kopru.js bir dizi yazı yollar, ilki çağrının adıdır. Bilinmeyen ad ya da okunamayan sayı boşa düşer.
enum PageCall: Equatable {
    case painted, ready
    case playing(Bool)
    case buzz(Int), pattern([Int], strength: Int)
    case save(json: String, stamp: String)
    case copy(String), share(String)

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
        default: return nil
        }
    }
}
