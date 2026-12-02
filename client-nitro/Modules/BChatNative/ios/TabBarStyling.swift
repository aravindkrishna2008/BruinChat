internal import CoreText
internal import NitroUIRenderer
internal import UIKit

/// nitro-ui-navigation's UITabBarController exposes no styling, so screenOptions such as
/// tabBarActiveTintColor go through UITabBar's appearance proxy and onto tab bars already on screen.
@MainActor
enum TabBarStyling {
  static func apply(_ options: NativeTabBarAppearance) {
    let appearance = UITabBarAppearance()
    appearance.configureWithDefaultBackground()
    if let background = color(options.backgroundColor) {
      appearance.configureWithOpaqueBackground()
      appearance.backgroundColor = background
    }
    if let border = color(options.borderColor) {
      appearance.shadowColor = border
    }
    let labelFont = font(options.labelFont, size: options.labelFontSize ?? 10)
    let badgeFont = font(options.badgeFont, size: 13)
    for item in [appearance.stackedLayoutAppearance, appearance.inlineLayoutAppearance, appearance.compactInlineLayoutAppearance] {
      style(item.normal, tint: color(options.inactiveTintColor), font: labelFont, badgeColor: color(options.badgeColor), badgeFont: badgeFont)
      style(item.selected, tint: color(options.activeTintColor), font: labelFont, badgeColor: color(options.badgeColor), badgeFont: badgeFont)
    }

    let proxy = UITabBar.appearance()
    configure(proxy, appearance: appearance, options: options)
    for scene in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) {
      for window in scene.windows {
        tabBars(in: window.rootViewController).forEach { configure($0, appearance: appearance, options: options) }
      }
    }
  }

  private static func configure(_ tabBar: UITabBar, appearance: UITabBarAppearance, options: NativeTabBarAppearance) {
    tabBar.standardAppearance = appearance
    tabBar.scrollEdgeAppearance = appearance
    tabBar.tintColor = color(options.activeTintColor)
    tabBar.unselectedItemTintColor = color(options.inactiveTintColor)
  }

  private static func style(_ state: UITabBarItemStateAppearance, tint: UIColor?, font: UIFont?, badgeColor: UIColor?, badgeFont: UIFont?) {
    var title: [NSAttributedString.Key: Any] = [:]
    if let tint {
      state.iconColor = tint
      title[.foregroundColor] = tint
    }
    if let font { title[.font] = font }
    state.titleTextAttributes = title
    if let badgeColor { state.badgeBackgroundColor = badgeColor }
    if let badgeFont { state.badgeTextAttributes = [.font: badgeFont, .foregroundColor: UIColor.white] }
  }

  private static func tabBars(in controller: UIViewController?) -> [UITabBar] {
    guard let controller else { return [] }
    var found: [UITabBar] = []
    if let tabs = controller as? UITabBarController { found.append(tabs.tabBar) }
    for child in controller.children { found += tabBars(in: child) }
    found += tabBars(in: controller.presentedViewController)
    return found
  }

  private static func color(_ value: Double?) -> UIColor? {
    return value.flatMap { UInt32(exactly: $0) }.map { UIColor(rgba: $0) }
  }

  /// Reads a bundled font from the asset catalog, as the renderer does for Text. Debug builds that
  /// load fonts from the dev server have no catalog entry and keep the system font.
  private static func font(_ name: String?, size: Double) -> UIFont? {
    guard let name, let asset = NSDataAsset(name: name),
          let descriptor = CTFontManagerCreateFontDescriptorFromData(asset.data as CFData) else { return nil }
    return CTFontCreateWithFontDescriptor(descriptor, CGFloat(size), nil) as UIFont
  }
}
