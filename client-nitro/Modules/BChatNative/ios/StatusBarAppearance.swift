internal import ObjectiveC
internal import UIKit

/// expo-status-bar replacement. NitroUI's view controllers don't expose a status bar style, so the
/// getters of the UIKit containers and the base view controller return an app-wide override.
@MainActor
enum StatusBarAppearance {
  private static var style: UIStatusBarStyle?
  private static var hidden = false
  private static var installed = false

  static func setStyle(_ name: String, animated: Bool) {
    install()
    switch name {
    case "light": style = .lightContent
    case "dark": style = .darkContent
    case "inverted":
      let dark = TopViewController.find()?.traitCollection.userInterfaceStyle == .dark
      style = dark ? .darkContent : .lightContent
    default: style = .default
    }
    refresh(animated: animated)
  }

  static func setHidden(_ value: Bool) {
    install()
    hidden = value
    refresh(animated: true)
  }

  private static func refresh(animated: Bool) {
    let update = {
      for scene in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) {
        for window in scene.windows {
          var controller = window.rootViewController
          while let current = controller {
            current.setNeedsStatusBarAppearanceUpdate()
            controller = current.presentedViewController
          }
        }
      }
    }
    if animated {
      UIView.animate(withDuration: 0.25, animations: update)
    } else {
      update()
    }
  }

  private static func install() {
    guard installed == false else { return }
    installed = true
    for type in [UIViewController.self, UINavigationController.self, UITabBarController.self] {
      overrideStyle(of: type)
      overrideHidden(of: type)
    }
  }

  private static func overrideStyle(of type: AnyClass) {
    let selector = #selector(getter: UIViewController.preferredStatusBarStyle)
    guard let method = class_getInstanceMethod(type, selector) else { return }
    typealias Getter = @convention(c) (AnyObject, Selector) -> Int
    let original = unsafeBitCast(method_getImplementation(method), to: Getter.self)
    let replacement: @convention(block) (AnyObject) -> Int = { object in
      if let style = MainActor.assumeIsolated({ StatusBarAppearance.style }) { return style.rawValue }
      return original(object, selector)
    }
    class_replaceMethod(type, selector, imp_implementationWithBlock(replacement), method_getTypeEncoding(method))
  }

  private static func overrideHidden(of type: AnyClass) {
    let selector = #selector(getter: UIViewController.prefersStatusBarHidden)
    guard let method = class_getInstanceMethod(type, selector) else { return }
    typealias Getter = @convention(c) (AnyObject, Selector) -> Bool
    let original = unsafeBitCast(method_getImplementation(method), to: Getter.self)
    let replacement: @convention(block) (AnyObject) -> Bool = { object in
      if MainActor.assumeIsolated({ StatusBarAppearance.hidden }) { return true }
      return original(object, selector)
    }
    class_replaceMethod(type, selector, imp_implementationWithBlock(replacement), method_getTypeEncoding(method))
  }
}
