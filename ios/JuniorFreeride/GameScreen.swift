import AVFoundation
import UIKit
import os

/// Oyunun tek ekranı: tam ekran bir WKWebView. Oyunun kendisi www/ klasöründedir; buradaki kod onu telefona bağlar (yaşam döngüsü, ses, titreşim, kayıt yedeği).
/// Köprünün sözleşmesi: src/core/native.js, sayfadaki yarısı kopru.js. Android'deki karşılığı MainActivity.java.
final class GameScreen: UIViewController {
    /// Sayfanın süreci bu sürede bu kadar kez ölürse yeniden açmayı bırakıp ne olduğunu söyle.
    private static let crashWindow: TimeInterval = 120, crashLimit = 3
    /// Menüde bu kadar süre sürüşe dönülmezse ekran telefonun kendi kapanma süresine bırakılır: unutulan telefon pili bitirmesin.
    private static let awakeInMenu: TimeInterval = 180

    private let web = GameWeb(), backup = Backup(), buzzer = Buzzer(), shots = Shots(), shop = Shop(), sound = GameSound(), logger = Logger(subsystem: "com.juniorfreeride.game", category: "sayfa")
    private var cover: UIView?, notice: Notice?
    private var active = false, playing = false, reopen = false
    private var crashes = 0, firstCrash = Date.distantPast
    private var sleep: Timer?
    /// Oyunun daha okumadığı davet bağlantısı (juniorfreeride://k/KOD?s=SUNUCU).
    private var link = ""
    /// Mikrofon istenirken izin zaten reddedilmiş miydi? Öyleyse iOS soru sormaz, izin yalnız ayarlardan açılır.
    private var micRefused = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Emaye")
        web.frame = view.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(web)
        web.host = self
        sound.onSound = { [weak self] on, interrupted in
            guard let self else { return }
            if interrupted { self.web.tell("pause()") }
            self.tellSound(on)
        }
        shop.onSold = { [weak self] id, receipt, key in self?.web.sold(id, receipt, key) }
        shop.onFailed = { [weak self] id, why in self?.web.failed(id, why) }
        shop.onPrices = { [weak self] prices in self?.web.set(["prices": prices]) }
        openGame()
    }

    /// Sayfayı (yeniden) açar. Açılana kadar üstünde açılış ekranının aynısı durur: beyaz ya da siyah parlama olmaz.
    private func openGame() {
        reopen = false
        notice?.removeFromSuperview()
        notice = nil
        if cover == nil {
            let image = UIImageView(image: UIImage(named: "Splash"))
            image.contentMode = .center
            image.backgroundColor = UIColor(named: "Emaye")
            image.frame = view.bounds
            image.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.addSubview(image)
            cover = image
        }
        awake(true)
        web.open()
    }

    private func uncover() {
        cover?.removeFromSuperview()
        cover = nil
    }

    private func showNotice() {
        uncover()
        let notice = Notice { [weak self] in
            self?.crashes = 0
            self?.openGame()
        }
        notice.frame = view.bounds
        notice.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(notice)
        self.notice = notice
    }

    // MARK: Yaşam döngüsü (App.swift çağırır)

    func resume() {
        active = true
        if reopen { openGame() }
        buzzer.start()
        sound.start()
        web.tell("resume()")
        if AVCaptureDevice.authorizationStatus(for: .audio) == .authorized { web.tell("micAllowed()") } // izin ayarlardan yeni açılmış olabilir
        shop.retry()
    }

    /// Oyun mola ekranını açar, kaydeder ve yedeği yollar. iOS uygulamayı uyutmadan önce buna yetecek birkaç saniye verir.
    func pause() {
        active = false
        web.tell("pause()")
        buzzer.stop()
    }

    func invited(_ url: String) {
        link = url
        web.tell("link()")
    }

    private func tellSound(_ on: Bool) {
        web.set(["music": sound.otherMusic])
        web.tell("sound(\(on))")
    }

    // MARK: Pencere

    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    /// Sürerken kenara değen başparmak uygulamadan çıkarmasın: ilk kaydırma çizgiyi gösterir, ikincisi çıkar. Çizgi gizlenirse iOS bu ertelemeyi yapmaz, o yüzden yalnız menüde gizlenir.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { playing ? .all : [] }
    override var prefersHomeIndicatorAutoHidden: Bool { !playing }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        web.set(["insets": insets])
        web.tell("insets(\(insets))")
    }

    /// Çentik payları, CSS pikseli: "üst,sağ,alt,sol". Sayfa ekran genişliğinde açıldığından iOS noktası ile aynıdır.
    private var insets: String {
        let i = view.safeAreaInsets
        return [i.top, i.right, i.bottom, i.left].map { String(format: "%.1f", locale: Locale(identifier: "en_US_POSIX"), Double($0)) }.joined(separator: ",")
    }

    private func awake(_ on: Bool) {
        sleep?.invalidate()
        if on { UIApplication.shared.isIdleTimerDisabled = true; return }
        sleep = Timer.scheduledTimer(withTimeInterval: Self.awakeInMenu, repeats: false) { _ in
            MainActor.assumeIsolated { UIApplication.shared.isIdleTimerDisabled = false }
        }
    }

    // MARK: Paylaşma

    @discardableResult private func present(_ item: Any) -> Bool {
        guard presentedViewController == nil else { return false }
        let sheet = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        if let pop = sheet.popoverPresentationController { // iPad: sayfanın ortasında, oksuz
            pop.sourceView = view
            pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        present(sheet, animated: true)
        return true
    }
}

// MARK: - Sayfadan gelenler

extension GameScreen: GameWebHost {
    /// Sayfa açılırken bildiği her şey (kopru.js S).
    func state() -> [String: Any] {
        ["version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "", "insets": insets, "music": sound.otherMusic,
         "json": backup.json, "stamp": backup.stamp, "prices": shop.prices]
    }

    func call(_ call: PageCall) {
        switch call {
        case .painted: uncover()
        case .ready:
            tellSound(!sound.silenced)
            shop.deliver()
        case .playing(let on):
            playing = on
            awake(on)
            setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
            setNeedsUpdateOfHomeIndicatorAutoHidden()
            if on && active { sound.wake() }
        case .buzz(let ms): buzzer.play([ms], strength: 255)
        case .pattern(let parts, let strength): buzzer.play(parts, strength: strength)
        case .save(let json, let stamp): backup.save(json, stamp)
        case .copy(let text): UIPasteboard.general.string = text
        case .share(let text): present(text)
        case .fileOpen(let id, let name, let type): shots.open(id, name, type)
        case .filePart(let id, let base64): shots.add(id, base64)
        case .micAsk: micRefused = AVCaptureDevice.authorizationStatus(for: .audio) == .denied
        case .micDenied:
            if micRefused, let settings = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(settings) }
        case .mic(let on): sound.mic(on)
        case .buy(let id): shop.buy(id)
        case .granted(let key): shop.granted(key)
        case .log(let text): logger.error("\(text, privacy: .public)")
        }
    }

    func answer(_ question: PageQuestion) async -> String {
        switch question {
        case .paste: return UIPasteboard.general.string ?? ""
        case .link: defer { link = "" }; return link
        case .fileShare(let id, let parts):
            guard let file = shots.close(id, parts) else { return "false" }
            return String(present(file))
        case .fileKeep(let id, let parts):
            guard let file = shots.close(id, parts) else { return "false" }
            return String(await Shots.keep(file))
        }
    }

    func pageOpened() {
        web.set(["insets": insets, "music": sound.otherMusic]) // sayfa yüklenirken değişmiş olabilir
    }

    /// Sayfanın süreci öldü (bellek yetmedi ya da çöktü). Uygulama kapanmaz: sayfa yeniden açılır, kayıt yedekten tamamlanır.
    func pageDied() {
        guard active else { reopen = true; return } // arka planda belleği boşaltmak için kapatıldı, çökme sayılmaz: dönünce aç
        if Date().timeIntervalSince(firstCrash) > Self.crashWindow { crashes = 0; firstCrash = Date() }
        crashes += 1
        if crashes >= Self.crashLimit { showNotice() } else { openGame() }
    }

    func pageFailed() { showNotice() }
}
