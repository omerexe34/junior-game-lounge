import UIKit
import WebKit

@MainActor protocol GameWebHost: AnyObject {
    func state() -> [String: Any]
    func call(_ call: PageCall)
    func answer(_ question: PageQuestion) async -> String
    func pageOpened()
    func pageDied()
    func pageFailed()
}

/// Oyun sayfasını uygulamanın içinden açan WKWebView (Android'deki karşılığı GameWeb.java).
/// Yanıt bekleyen üç işlevin Objective-C adı açıkça yazılıdır: Apple bu işlevlerin Swift biçimini sürümden sürüme değiştiriyor, uymayan işlev ise hiç çağrılmaz ve kimse haber vermez.
final class GameWeb: WKWebView, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    weak var host: (any GameWebHost)?
    private let bridge: String

    init() {
        let bundle = Bundle.main, setup = WKWebViewConfiguration()
        bridge = bundle.url(forResource: "kopru", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
        setup.setURLSchemeHandler(GameFiles(folder: bundle.bundleURL.appendingPathComponent("www")), forURLScheme: GamePack.scheme)
        setup.mediaTypesRequiringUserActionForPlayback = []
        setup.allowsInlineMediaPlayback = true // çekilen video kendi çerçevesinde oynar, telefonun oynatıcısı açılmaz
        setup.allowsAirPlayForMediaPlayback = false
        super.init(frame: .zero, configuration: setup)
        setup.userContentController.add(Ear(self), name: "jf")

        isOpaque = false // sayfa boyanana kadar beyaz parlamasın
        backgroundColor = UIColor(named: "Emaye")
        scrollView.backgroundColor = backgroundColor
        // Oyunda sayfa davranışı istenmez: kaydırma, esneme, bağlantı önizleme, kenardan sayfa değiştirme
        scrollView.isScrollEnabled = false
        scrollView.bounces = false
        scrollView.contentInsetAdjustmentBehavior = .never
        allowsLinkPreview = false
        allowsBackForwardNavigationGestures = false
        #if DEBUG
        if #available(iOS 16.4, *) { isInspectable = true } // Mac'te Safari > Geliştir
        #endif
        navigationDelegate = self
        uiDelegate = self
        // Klavye sayfayı yukarı iter; kapanınca yerine döndür
        NotificationCenter.default.addObserver(forName: UIResponder.keyboardDidHideNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.scrollView.contentOffset = .zero }
        }
    }

    required init?(coder: NSCoder) { fatalError("ekran koddan kurulur") }

    func open() {
        load(URLRequest(url: GamePack.page))
        becomeFirstResponder() // klavye ve oyun kolu
    }

    // MARK: Sayfaya seslenmek

    /// Sayfadaki window.JFHost içinde bir işlev çağırır; sayfa daha açılmadıysa hiçbir şey olmaz.
    func tell(_ call: String) { evaluateJavaScript("window.JFHost&&JFHost.\(call);") }

    /// Köprünün sayfadaki durumunu yeniler.
    func set(_ news: [String: Any]) { evaluateJavaScript("window.JFNative&&JFNative.set(\(Self.json(news)));") }

    /// Alışveriş tamam: onu bekleyen düğmeye, bekleyen yoksa (önceki açılıştan kaldı, ebeveyn onayladı) oyunun kendisine verilir. receipt boşsa oyuncu vazgeçti.
    func sold(_ id: String, _ receipt: String, _ key: String) {
        let words = Self.json([id, receipt, key]), late = receipt.isEmpty ? "" : "||(window.JFHost&&JFHost.bought&&JFHost.bought(...a))"
        evaluateJavaScript("(a=>{window.JFNative&&(JFNative.sold(...a)\(late))})(\(words));")
    }

    func failed(_ id: String, _ why: String) { evaluateJavaScript("(a=>{window.JFNative&&JFNative.sold(...a)})(\(Self.json([id, "", "", why])));") }

    private static func json(_ value: Any) -> String {
        (try? JSONSerialization.data(withJSONObject: value)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    }

    /// Köprünün sayfadaki yarısı, sayfanın kendi betiklerinden önce çalışmak üzere kurulur. Oyun kendini yenileyebildiğinden (dil değişince) her açılıştan hemen önce, o anki durumla.
    private func arm() {
        let scripts = configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(source: "\(bridge)(\(Self.json(host?.state() ?? [:])));", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    // MARK: Sayfadan gelenler

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let words = message.body as? [String], let call = PageCall(words) else { return }
        host?.call(call)
    }

    /// Köprünün yanıt bekleyen soruları. Sayfa yanıtı alana kadar durur; başka prompt boş döner.
    @objc(webView:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:)
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (String?) -> Void) {
        guard frame.isMainFrame, let host, let question = PageQuestion(prompt, defaultText) else { return completionHandler(nil) }
        Task { completionHandler(await host.answer(question)) }
    }

    /// Yalnız mikrofon ve yalnız oyunun kendi sayfası; kamera hiçbir zaman. iOS'un kendi izin sorusu bundan ayrıdır ve bir kez sorulur.
    @objc(webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
        decisionHandler(type == .microphone && origin.protocol == GamePack.scheme && frame.isMainFrame ? .grant : .deny)
    }

    // MARK: Gezinme

    /// Oyundan dışarı açılan bağlantı (gizlilik sayfası) tarayıcıya gider, oyunun yerine geçmez.
    @objc(webView:decidePolicyForNavigationAction:decisionHandler:)
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == GamePack.scheme {
            if action.targetFrame?.isMainFrame == true { arm() }
            return decisionHandler(.allow)
        }
        if action.navigationType == .linkActivated { openOutside(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { openOutside(url) } // yeni sekme isteyen bağlantı
        return nil
    }

    private func openOutside(_ url: URL) { if url.scheme == "https" { UIApplication.shared.open(url) } }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { host?.pageOpened() }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        if (error as NSError).code != NSURLErrorCancelled { host?.pageFailed() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { host?.pageDied() }
}

/// WebKit ileti alanı bırakmaz: ekran kendini tutan bir halkaya girmesin diye arada durur.
private final class Ear: NSObject, WKScriptMessageHandler {
    private weak var web: GameWeb?
    init(_ web: GameWeb) { self.web = web }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { web?.userContentController(controller, didReceive: message) }
}
