// Apple çatılarının kabukta kullanılan yüzü, elle yazılmış imzalar: Mac olmayan yerde ios/ altındaki Swift'in türlerini denetlemek için (tools/ios/denetle.mjs). Uygulamaya girmez, hiçbir şey yapmaz.
// Burada olmayan ya da başka türlü kullanılan her işlev denetimde hata verir. İmzalar Apple'ın belgelerinden yazıldı; son söz Xcode'undur.
import Foundation

func none<T>() -> T { fatalError() }

// MARK: Foundation'ın Linux'ta olmayanları
final class DispatchQueue: Sendable {
    enum QoS { case userInitiated }
    static let main = DispatchQueue(label: "")
    static func global(qos: QoS) -> DispatchQueue { none() }
    init(label: String) {}
    func sync(execute work: () -> Void) {}
    func async(execute work: @escaping @Sendable @convention(block) () -> Void) {}
}
final class OperationQueue { static var main: OperationQueue { none() } }
extension NotificationCenter { @discardableResult func addObserver(forName: Notification.Name?, object: Any?, queue: OperationQueue?, using: @escaping @Sendable (Notification) -> Void) -> any NSObjectProtocol { none() } }
struct URLRequest { var url: URL?; init(url: URL) {}; func value(forHTTPHeaderField: String) -> String? { nil } }
class URLResponse {}
class HTTPURLResponse: URLResponse { init?(url: URL, statusCode: Int, httpVersion: String?, headerFields: [String: String]?) {} }
struct Logger { init(subsystem: String, category: String) {}; func error(_ message: LogText) {} }
struct LogText: ExpressibleByStringInterpolation {
    enum Privacy { case `public` }
    struct StringInterpolation: StringInterpolationProtocol { init(literalCapacity: Int, interpolationCount: Int) {}; mutating func appendLiteral(_ s: String) {}; mutating func appendInterpolation(_ s: String, privacy: Privacy) {} }
    init(stringLiteral: String) {}
    init(stringInterpolation: StringInterpolation) {}
}

// MARK: UIKit
@MainActor class UIResponder: NSObject { static let keyboardDidHideNotification = Notification.Name("k"); @discardableResult func becomeFirstResponder() -> Bool { false } }
@MainActor protocol UIApplicationDelegate: AnyObject {
    init()
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration
}
extension UIApplicationDelegate { static func main() {} }
@MainActor class UIApplication: UIResponder {
    static let shared = UIApplication(), openSettingsURLString = ""
    var isIdleTimerDisabled = false
    func open(_ url: URL, options: [String: Any] = [:], completionHandler: ((Bool) -> Void)? = nil) {}
}
@MainActor class UIScene: UIResponder { class ConnectionOptions { var urlContexts: Set<UIOpenURLContext> { [] } } }
@MainActor class UIWindowScene: UIScene {}
@MainActor class UISceneSession: NSObject { struct Role {}; var role: Role { none() } }
@MainActor class UISceneConfiguration: NSObject { init(name: String?, sessionRole: UISceneSession.Role) {}; var delegateClass: AnyClass? }
@MainActor class UIOpenURLContext: NSObject { var url: URL { none() } }
@MainActor protocol UIWindowSceneDelegate: AnyObject {
    var window: UIWindow? { get set }
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions)
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>)
    func sceneDidBecomeActive(_ scene: UIScene)
    func sceneWillResignActive(_ scene: UIScene)
}
@MainActor class UIView: UIResponder {
    struct AutoresizingMask: OptionSet, Sendable { let rawValue: UInt; static let flexibleWidth = Self(rawValue: 2), flexibleHeight = Self(rawValue: 16) }
    enum ContentMode { case center }
    init(frame: CGRect = .zero) {}
    required init?(coder: NSCoder) {}
    var frame = CGRect.zero, bounds = CGRect.zero, backgroundColor: UIColor?, isOpaque = true, autoresizingMask: AutoresizingMask = [], contentMode = ContentMode.center, tintColor: UIColor! = nil, translatesAutoresizingMaskIntoConstraints = true
    var safeAreaInsets: UIEdgeInsets { none() }
    var layer: CALayer { none() }
    var safeAreaLayoutGuide: UILayoutGuide { none() }
    var widthAnchor: NSLayoutDimension { none() }
    var heightAnchor: NSLayoutDimension { none() }
    var centerXAnchor: NSLayoutAnchor { none() }
    var centerYAnchor: NSLayoutAnchor { none() }
    func addSubview(_ view: UIView) {}
    func removeFromSuperview() {}
}
class CALayer { var cornerRadius: CGFloat = 0 }
@MainActor class UILayoutGuide { var widthAnchor: NSLayoutDimension { none() } }
@MainActor class NSLayoutConstraint { static func activate(_ list: [NSLayoutConstraint]) {} }
@MainActor class NSLayoutAnchor { func constraint(equalTo: NSLayoutAnchor) -> NSLayoutConstraint { none() } }
@MainActor class NSLayoutDimension: NSLayoutAnchor {
    func constraint(equalToConstant: CGFloat) -> NSLayoutConstraint { none() }
    func constraint(lessThanOrEqualToConstant: CGFloat) -> NSLayoutConstraint { none() }
    func constraint(greaterThanOrEqualToConstant: CGFloat) -> NSLayoutConstraint { none() }
    func constraint(lessThanOrEqualTo: NSLayoutDimension, constant: CGFloat) -> NSLayoutConstraint { none() }
}
struct UIEdgeInsets { var top: CGFloat, left: CGFloat, bottom: CGFloat, right: CGFloat }
class UIColor: NSObject { init?(named: String) {}; init(red: CGFloat, green: CGFloat, blue: CGFloat, alpha: CGFloat) {} }
class UIImage: NSObject { init?(named: String) {} }
class UIFont: NSObject { struct Weight: Sendable { static let bold = Weight(), medium = Weight() }; class func systemFont(ofSize: CGFloat, weight: Weight) -> UIFont { none() } }
@MainActor class UIImageView: UIView { init(image: UIImage?) { super.init(frame: .zero) }; required init?(coder: NSCoder) { nil } }
enum NSTextAlignment { case center }
@MainActor class UILabel: UIView { var text: String?, font: UIFont!, textColor: UIColor!, numberOfLines = 1, textAlignment = NSTextAlignment.center }
@MainActor class UIAction: NSObject { init(title: String, handler: @escaping (UIAction) -> Void) {} }
@MainActor class UIButton: UIView { enum ButtonType { case system }; init(type: ButtonType, primaryAction: UIAction?) { super.init(frame: .zero) }; required init?(coder: NSCoder) { nil }; var titleLabel: UILabel? { nil } }
@MainActor class UIStackView: UIView {
    enum Axis { case vertical }
    enum Alignment { case center }
    init(arrangedSubviews: [UIView]) { super.init(frame: .zero) }
    required init?(coder: NSCoder) { nil }
    var axis = Axis.vertical, alignment = Alignment.center, spacing: CGFloat = 0
}
@MainActor class UIWindow: UIView { init(windowScene: UIWindowScene) { super.init(frame: .zero) }; required init?(coder: NSCoder) { nil }; var rootViewController: UIViewController?; func makeKeyAndVisible() {} }
struct UIInterfaceOrientationMask: OptionSet, Sendable { let rawValue: UInt; static let landscape = Self(rawValue: 24) }
struct UIRectEdge: OptionSet, Sendable { let rawValue: UInt; static let all = Self(rawValue: 15) }
struct UIPopoverArrowDirection: OptionSet, Sendable { let rawValue: UInt }
@MainActor class UIViewController: UIResponder {
    var view: UIView! = nil
    func viewDidLoad() {}
    func viewSafeAreaInsetsDidChange() {}
    func setNeedsUpdateOfScreenEdgesDeferringSystemGestures() {}
    func setNeedsUpdateOfHomeIndicatorAutoHidden() {}
    var prefersStatusBarHidden: Bool { false }
    var supportedInterfaceOrientations: UIInterfaceOrientationMask { [] }
    var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [] }
    var prefersHomeIndicatorAutoHidden: Bool { false }
    var presentedViewController: UIViewController? { nil }
    var popoverPresentationController: UIPopoverPresentationController? { nil }
    func present(_ screen: UIViewController, animated: Bool, completion: (() -> Void)? = nil) {}
}
@MainActor class UIPopoverPresentationController { var sourceView: UIView?, sourceRect = CGRect.zero, permittedArrowDirections: UIPopoverArrowDirection = [] }
@MainActor class UIActivityViewController: UIViewController { init(activityItems: [Any], applicationActivities: [UIView]?) {} }
class UIPasteboard { class var general: UIPasteboard { none() }; var string: String? }
@MainActor class UIScrollView: UIView { enum ContentInsetAdjustmentBehavior { case never }; var isScrollEnabled = true, bounces = true, contentInsetAdjustmentBehavior = ContentInsetAdjustmentBehavior.never, contentOffset = CGPoint.zero }

// MARK: WebKit
@MainActor class WKWebViewConfiguration: NSObject {
    var mediaTypesRequiringUserActionForPlayback: WKAudiovisualMediaTypes = [], allowsInlineMediaPlayback = false, allowsAirPlayForMediaPlayback = true, userContentController = WKUserContentController()
    func setURLSchemeHandler(_ handler: (any WKURLSchemeHandler)?, forURLScheme: String) {}
}
struct WKAudiovisualMediaTypes: OptionSet, Sendable { let rawValue: UInt }
@MainActor class WKUserContentController: NSObject { func add(_ handler: any WKScriptMessageHandler, name: String) {}; func removeAllUserScripts() {}; func addUserScript(_ script: WKUserScript) {} }
@MainActor class WKUserScript: NSObject { enum InjectionTime { case atDocumentStart }; init(source: String, injectionTime: InjectionTime, forMainFrameOnly: Bool) {} }
@MainActor protocol WKScriptMessageHandler: NSObjectProtocol { func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) }
@MainActor class WKScriptMessage: NSObject { var body: Any { none() }; var frameInfo: WKFrameInfo { none() } }
@MainActor class WKFrameInfo: NSObject { var isMainFrame: Bool { true } }
@MainActor class WKSecurityOrigin: NSObject { var `protocol`: String { "" } }
@MainActor class WKNavigation: NSObject {}
@MainActor class WKWindowFeatures: NSObject {}
@MainActor class WKNavigationAction: NSObject { enum Kind { case linkActivated, other }; var request: URLRequest { none() }; var targetFrame: WKFrameInfo? { nil }; var navigationType: Kind { none() } }
enum WKNavigationActionPolicy { case cancel, allow }
enum WKPermissionDecision { case prompt, grant, deny }
enum WKMediaCaptureType { case camera, microphone, cameraAndMicrophone }
@MainActor protocol WKURLSchemeTask: NSObjectProtocol { var request: URLRequest { get }; func didReceive(_ response: URLResponse); func didReceive(_ data: Data); func didFinish(); func didFailWithError(_ error: any Error) }
@MainActor protocol WKURLSchemeHandler: NSObjectProtocol { func webView(_ webView: WKWebView, start task: any WKURLSchemeTask); func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) }
@MainActor protocol WKNavigationDelegate: NSObjectProtocol {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void)
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!)
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error)
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView)
}
@MainActor protocol WKUIDelegate: NSObjectProtocol {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView?
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (String?) -> Void)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void)
}
@MainActor class WKWebView: UIView {
    init(frame: CGRect, configuration: WKWebViewConfiguration) { super.init(frame: frame) }
    required init?(coder: NSCoder) { nil }
    var configuration: WKWebViewConfiguration { none() }
    var scrollView: UIScrollView { none() }
    var allowsLinkPreview = true, allowsBackForwardNavigationGestures = false, isInspectable = false
    weak var navigationDelegate: (any WKNavigationDelegate)?, uiDelegate: (any WKUIDelegate)?
    @discardableResult func load(_ request: URLRequest) -> WKNavigation? { nil }
    func evaluateJavaScript(_ script: String, completionHandler: (@MainActor (Any?, (any Error)?) -> Void)? = nil) {}
}

// MARK: AVFoundation
let AVAudioSessionInterruptionTypeKey = ""
class AVAudioSession: NSObject {
    enum InterruptionType: UInt { case began = 1, ended = 0 }
    struct Category { static let ambient = Category() }
    static let interruptionNotification = Notification.Name("a"), silenceSecondaryAudioHintNotification = Notification.Name("b")
    class func sharedInstance() -> AVAudioSession { none() }
    func setCategory(_ category: Category) throws {}
    func setAllowHapticsAndSystemSoundsDuringRecording(_ on: Bool) throws {}
    func setActive(_ on: Bool) throws {}
    var secondaryAudioShouldBeSilencedHint: Bool { false }
}
class AVCaptureDevice { enum AuthorizationStatus { case notDetermined, restricted, denied, authorized }; struct MediaType { static let audio = MediaType() }; class func authorizationStatus(for: MediaType) -> AuthorizationStatus { none() } }

// MARK: CoreHaptics
let CHHapticTimeImmediate: TimeInterval = 0
protocol CHHapticDeviceCapability { var supportsHaptics: Bool { get } }
protocol CHHapticPatternPlayer { func start(atTime: TimeInterval) throws; func stop(atTime: TimeInterval) throws }
class CHHapticEngine {
    class func capabilitiesForHardware() -> any CHHapticDeviceCapability { none() }
    init() throws {}
    var playsHapticsOnly = false, resetHandler: () -> Void = {}
    func start() throws {}
    func stop(completionHandler: ((any Error)?) -> Void = { _ in }) {}
    func makePlayer(with: CHHapticPattern) throws -> any CHHapticPatternPlayer { none() }
}
class CHHapticPattern { init(events: [CHHapticEvent], parameters: [CHHapticDynamicParameter]) throws {} }
class CHHapticDynamicParameter {}
class CHHapticEventParameter { struct ID { static let hapticIntensity = ID(), hapticSharpness = ID() }; init(parameterID: ID, value: Float) {} }
class CHHapticEvent { struct EventType { static let hapticTransient = EventType(), hapticContinuous = EventType() }; init(eventType: EventType, parameters: [CHHapticEventParameter], relativeTime: TimeInterval) {}; init(eventType: EventType, parameters: [CHHapticEventParameter], relativeTime: TimeInterval, duration: TimeInterval) {} }

// MARK: Photos
enum PHAuthorizationStatus { case notDetermined, restricted, denied, authorized, limited }
enum PHAccessLevel { case addOnly, readWrite }
class PHPhotoLibrary { class func shared() -> PHPhotoLibrary { none() }; class func requestAuthorization(for: PHAccessLevel) async -> PHAuthorizationStatus { none() }; func performChanges(_ block: @escaping @Sendable () -> Void) async throws {} }
class PHAssetResourceCreationOptions { var shouldMoveFile = false }
enum PHAssetResourceType { case photo, video }
class PHAssetCreationRequest { class func forAsset() -> PHAssetCreationRequest { none() }; func addResource(with: PHAssetResourceType, fileURL: URL, options: PHAssetResourceCreationOptions?) {} }

// MARK: StoreKit 2
struct Product: Sendable {
    enum PurchaseResult: Sendable { case success(VerificationResult<Transaction>), userCancelled, pending }
    struct PurchaseOption: Hashable, Sendable {}
    let id: String, displayPrice: String
    static func products<S: Collection>(for ids: S) async throws -> [Product] where S.Element == String { none() }
    @MainActor func purchase(options: Set<PurchaseOption> = []) async throws -> PurchaseResult { none() }
}
enum VerificationResult<T: Sendable>: Sendable { case unverified(T, any Error), verified(T) }
extension VerificationResult where T == Transaction { var jwsRepresentation: String { "" } }
struct Transaction: Sendable {
    struct Transactions: AsyncSequence, Sendable { typealias Element = VerificationResult<Transaction>; struct AsyncIterator: AsyncIteratorProtocol { mutating func next() async -> Element? { nil } }; func makeAsyncIterator() -> AsyncIterator { AsyncIterator() } }
    static var updates: Transactions { Transactions() }
    static var unfinished: Transactions { Transactions() }
    static func latest(for id: String) async -> VerificationResult<Transaction>? { nil }
    let id: UInt64, productID: String, revocationDate: Date?
    func finish() async {}
}
enum AppStore { static var canMakePayments: Bool { true } }
