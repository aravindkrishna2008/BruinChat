public import Foundation
internal import GoogleSignIn
internal import NitroModules
internal import UIKit

final class HybridGoogleSignIn: HybridGoogleSignInSpec {
  private var inProgress = false

  func signIn(clientId: String, serverClientId: String, hostedDomain: String) throws -> any Promise<GoogleSignInResult> {
    let promise: any Promise<GoogleSignInResult> = .pending()
    MainActor.assumeIsolated {
      // A second tap while the sheet is up counts as a cancel, like the RN library's IN_PROGRESS.
      if inProgress {
        promise.resolve(result: GoogleSignInResult(idToken: nil, cancelled: true))
        return
      }
      guard let presenter = Self.topViewController() else {
        promise.reject(error: RuntimeError("Google sign-in has no screen to present from."))
        return
      }
      GIDSignIn.sharedInstance.configuration = GIDConfiguration(
        clientID: clientId, serverClientID: serverClientId, hostedDomain: hostedDomain, openIDRealm: nil)
      inProgress = true
      GIDSignIn.sharedInstance.signIn(withPresenting: presenter) { [weak self] result, error in
        self?.inProgress = false
        if let error = error as NSError? {
          if error.domain == kGIDSignInErrorDomain && error.code == GIDSignInError.canceled.rawValue {
            promise.resolve(result: GoogleSignInResult(idToken: nil, cancelled: true))
          } else {
            promise.reject(error: RuntimeError(error.localizedDescription))
          }
          return
        }
        guard let idToken = result?.user.idToken?.tokenString else {
          promise.reject(error: RuntimeError("Google did not return an ID token. Check the web client ID."))
          return
        }
        promise.resolve(result: GoogleSignInResult(idToken: idToken, cancelled: false))
      }
    }
    return promise
  }

  func signOut() throws {
    MainActor.assumeIsolated { GIDSignIn.sharedInstance.signOut() }
  }

  @MainActor static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    var top = (scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? scenes.first?.windows.first)?.rootViewController
    while let presented = top?.presentedViewController, !presented.isBeingDismissed { top = presented }
    return top
  }
}

/// Lets the app delegate hand Google's sign-in redirect URL back to the SDK.
public enum GoogleSignInURLHandler {
  @MainActor public static func handle(_ url: URL) -> Bool {
    GIDSignIn.sharedInstance.handle(url)
  }
}
