import BChatGoogleSignIn
import NitroUIRuntime
import UIKit

final class SceneDelegate: NitroUISceneDelegate {
  @objc func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      _ = GoogleSignInURLHandler.handle(context.url)
    }
  }
}
