import Foundation
import Photos

/// Oyundaki telefonla ve kask kamerasıyla çekilenler. Sayfa dosyayı parça parça verir; dosya geçici klasörde birleşir, sonra ya paylaşma sayfasına ya da Fotoğraflar'a gider. İkisi de oyuncu düğmeye basınca olur.
@MainActor final class Shots {
    private let folder: URL
    private var file: URL?, out: FileHandle?, id = 0, parts = 0

    /// Önceki açılıştan kalanlar silinir: paylaşılan uygulama okumayı çoktan bitirmiştir.
    init(folder: URL = FileManager.default.temporaryDirectory.appendingPathComponent("paylas")) {
        self.folder = folder
        try? FileManager.default.removeItem(at: folder)
    }

    func open(_ id: Int, _ name: String, _ type: String) {
        self.id = id
        parts = 0
        let safe = name.filter { $0.isASCII && ($0.isLetter || $0.isNumber || "._-".contains($0)) }, at = folder.appendingPathComponent(safe.isEmpty ? "stepdown" : safe)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        file = FileManager.default.createFile(atPath: at.path, contents: nil) ? at : nil
        out = file.flatMap { try? FileHandle(forWritingTo: $0) }
    }

    /// Yazılamayan parça sayılmaz (yer kalmadı): dosya eksik kalır ve paylaşılmaz.
    func add(_ id: Int, _ base64: String) {
        guard id == self.id, let out, let data = Data(base64Encoded: base64), (try? out.write(contentsOf: data)) != nil else { return }
        parts += 1
    }

    /// Dosya bitti. Bütün parçaları geldiyse yeri, yoksa nil.
    func close(_ id: Int, _ parts: Int) -> URL? {
        guard id == self.id, let out else { return nil }
        self.out = nil
        guard (try? out.close()) != nil, parts == self.parts, parts > 0 else { return nil }
        return file
    }

    /// Dosyayı Fotoğraflar'a koyar. Yalnız ekleme izni istenir: oyun oyuncunun öteki fotoğraflarını göremez.
    static func keep(_ file: URL) async -> Bool {
        guard await PHPhotoLibrary.requestAuthorization(for: .addOnly) == .authorized else { return false }
        let video = ["mp4", "mov"].contains(file.pathExtension)
        do {
            try await PHPhotoLibrary.shared().performChanges {
                let move = PHAssetResourceCreationOptions()
                move.shouldMoveFile = true
                PHAssetCreationRequest.forAsset().addResource(with: video ? .video : .photo, fileURL: file, options: move)
            }
            return true
        } catch { return false }
    }
}
