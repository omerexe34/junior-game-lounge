import UIKit

/// Uygulamanın girişi. Oyunun tek ekranı GameScreen'dir; buradaki kod sistemin olaylarını ona iletir.
@main final class App: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = Scene.self
        return configuration
    }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let screen = GameScreen()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        keepLink(options.urlContexts)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = screen
        window.makeKeyAndVisible()
        self.window = window
    }

    /// Oyun açıkken davete basıldı.
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { keepLink(contexts) }

    private func keepLink(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts where context.url.scheme == "juniorfreeride" { screen.invited(context.url.absoluteString) }
    }

    func sceneDidBecomeActive(_ scene: UIScene) { screen.resume() }

    /// Bildirim perdesi, denetim merkezi, gelen arama ve başka uygulamaya geçiş: hepsinde dokunuşlar oyuna gelmez olur.
    func sceneWillResignActive(_ scene: UIScene) { screen.pause() }
}
