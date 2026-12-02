import BChatGoogleSignIn
import NitroUIApp
import NitroUIDev
import NitroUIRuntime
import Push
import UIKit

@main
final class AppDelegate: NitroUIAppDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    nitroUIRegisterAppModules()
    registerDevLoader()
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  @objc func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    PushRegistration.didRegister(deviceToken: deviceToken)
  }

  @objc func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: any Error) {
    PushRegistration.didFailToRegister(error: error)
  }

  // Scene-based apps get URLs in SceneDelegate; this covers launches without a scene.
  @objc func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
    GoogleSignInURLHandler.handle(url)
  }
}
