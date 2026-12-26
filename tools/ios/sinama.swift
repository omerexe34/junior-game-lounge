// GamePack ve PageCall'ın sınaması (tools/ios/denetle.mjs ve GitHub'daki Mac çalıştırır). Hata bulursa çıkış kodu 1.
import Foundation

var failed = 0
func check(_ ok: Bool, _ what: String) { if !ok { failed += 1; print("HATA", what) } }
func at(_ text: String) -> String? { URL(string: text).flatMap(GamePack.file) }

check(at("jf://localhost/") == "index.html", "kök sayfayı açar")
check(at("jf://localhost") == "index.html", "bölüsüz kök")
check(at("jf://localhost/veri/models-a.bin?x=1") == "veri/models-a.bin", "alt klasör, sorgu sayılmaz")
for bad in ["jf://localhost/../gizli", "jf://localhost/veri/%2e%2e/%2e%2e/gizli", "jf://localhost/.gizli", "jf://localhost//etc/passwd", "jf://baska/index.html", "https://localhost/index.html"] { check(at(bad) == nil || !at(bad)!.contains(".."), "dışarısı: " + bad) }
check(at("jf://baska/index.html") == nil && at("https://localhost/") == nil, "başka köken")
check(at("jf://localhost/.gizli") == nil && at("jf://localhost//etc/passwd") == nil, "gizli dosya, çift bölü")

let slices: [(String?, GamePack.Slice)] = [(nil, .all), ("bytes=0-9", .part(0..<10)), ("bytes=90-", .part(90..<100)), ("bytes=-5", .part(95..<100)), ("bytes=-500", .part(0..<100)), ("bytes=95-500", .part(95..<100)),
    ("bytes=100-", .outside), ("bytes=-0", .outside), ("bytes=-", .all), ("bytes=a-b", .all), ("bytes=0-1,5-6", .all), ("satir=0-9", .all), ("bytes=9-3", .part(9..<10))]
for (header, wanted) in slices { check(GamePack.slice(header, of: 100) == wanted, "parça: \(header ?? "yok")") }

let page = GamePack.headers(for: "index.html", size: 10, slice: .all), piece = GamePack.headers(for: "dunya-low.bin", size: 100, slice: .part(10..<20))
check(page["Content-Security-Policy"] == GamePack.policy && page["Content-Length"] == "10" && page["Content-Type"] == "text/html; charset=utf-8", "sayfanın başlıkları")
check(piece["Content-Range"] == "bytes 10-19/100" && piece["Content-Length"] == "10" && piece["Content-Security-Policy"] == nil, "parçanın başlıkları")

let calls: [([String], PageCall?)] = [(["painted"], .painted), (["playing", "true"], .playing(true)), (["buzz", "12"], .buzz(12)), (["buzz", "x"], nil), (["pattern", "14,45,22", "255"], .pattern([14, 45, 22], strength: 255)),
    (["pattern", "", "255"], .pattern([], strength: 255)), (["pattern", "1,b", "9"], nil), (["save", "{}", "5"], .save(json: "{}", stamp: "5")), (["save", "{}"], nil), (["fileOpen", "3", "a.mp4", "video/mp4"], .fileOpen(3, name: "a.mp4", type: "video/mp4")),
    (["filePart", "3", "QUJD"], .filePart(3, "QUJD")), (["mic", "false"], .mic(false)), (["shopBuy", "starter"], .shopBuy("starter")), (["shopOpen", "coins_40k,starter"], .shopOpen(["coins_40k", "starter"])), (["shopDone", "e.y.J"], .shopDone("e.y.J")), (["exit"], nil), ([], nil)]
for (words, wanted) in calls { check(PageCall(words) == wanted, "ileti: \(words)") }
check(PageQuestion("fileShare", "3,12") == .fileShare(3, parts: 12) && PageQuestion("fileKeep", "3") == nil && PageQuestion("paste", "") == .paste && PageQuestion("link", nil) == .link && PageQuestion("Adın ne?", nil) == nil, "sorular")

print(failed == 0 ? "\(slices.count + calls.count + 9) denetim, hepsi tamam" : "\(failed) hata")
if failed > 0 { exit(1) }
