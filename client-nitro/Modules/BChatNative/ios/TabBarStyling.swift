internal import CoreText
internal import ObjectiveC
internal import NitroUIRenderer
internal import UIKit

/// nitro-ui-navigation's UITabBarController exposes no styling, so screenOptions such as
/// tabBarActiveTintColor go through UITabBar's appearance proxy and onto tab bars already on screen.
///
/// iOS 26+ draws the floating Liquid Glass tab bar with system colors for unselected items, ignoring
/// UITabBarAppearance's normal iconColor and title color and unselectedItemTintColor. Unselected
/// icons are therefore pre-tinted images, and a background color gives the bar a solid, full-width
/// background (like the JS tab bar of @react-navigation/bottom-tabs) instead of the glass capsule.
/// Unselected titles keep the system label color; no public API changes it.
@MainActor
enum TabBarStyling {
  private static var current: NativeTabBarAppearance?
  private static var appearance: UITabBarAppearance?
  private static var itemObservations: [ObjectIdentifier: NSKeyValueObservation] = [:]
  private static var tintedWith: [ObjectIdentifier: UIColor?] = [:]

  static func apply(_ options: NativeTabBarAppearance) {
    current = options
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

    Self.appearance = appearance

    let proxy = UITabBar.appearance()
    proxy.standardAppearance = appearance
    proxy.scrollEdgeAppearance = appearance
    proxy.tintColor = color(options.activeTintColor)
    proxy.unselectedItemTintColor = color(options.inactiveTintColor)
    applyToVisibleTabBars()
    // A tab bar created in the same commit joins the window on the next pass.
    DispatchQueue.main.async { MainActor.assumeIsolated { applyToVisibleTabBars() } }
  }

  private static func applyToVisibleTabBars() {
    for scene in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) {
      for window in scene.windows {
        tabBars(in: window.rootViewController).forEach(configure)
      }
    }
  }

  private static func configure(_ tabBar: UITabBar) {
    guard let options = current, let appearance else { return }
    tabBar.standardAppearance = appearance
    tabBar.scrollEdgeAppearance = appearance
    tabBar.tintColor = color(options.activeTintColor)
    tabBar.unselectedItemTintColor = color(options.inactiveTintColor)
    let background = color(options.backgroundColor)
    tabBar.backgroundColor = background
    tabBar.isTranslucent = background == nil
    tintItems(of: tabBar)
    observe(tabBar)
  }

  /// Tabs are added later (the admin tab) and nitro-ui-navigation replaces icons, so the bar restyles
  /// its items whenever it lays out (BChatTabBar) and whenever an item's image changes.
  private static func observe(_ tabBar: UITabBar) {
    if type(of: tabBar) == UITabBar.self { object_setClass(tabBar, BChatTabBar.self) }
    for item in tabBar.items ?? [] where itemObservations[ObjectIdentifier(item)] == nil {
      itemObservations[ObjectIdentifier(item)] = item.observe(\.image, options: [.new]) { [weak tabBar] _, _ in
        MainActor.assumeIsolated { if let tabBar { tintItems(of: tabBar) } }
      }
    }
  }

  fileprivate static func layoutDidChange(_ tabBar: UITabBar) {
    guard current != nil else { return }
    tintItems(of: tabBar)
    observe(tabBar)
  }

  private static func tintItems(of tabBar: UITabBar) {
    let inactive = color(current?.inactiveTintColor)
    for item in tabBar.items ?? [] {
      let id = ObjectIdentifier(item)
      let tinted = item.image?.renderingMode == .alwaysOriginal
      if tinted ? tintedWith[id] == inactive : inactive == nil { continue }
      // selectedImage keeps the template icon, which tintColor colors when the tab is selected.
      guard let source = tinted ? item.selectedImage : item.image else { continue }
      let template = source.withRenderingMode(.alwaysTemplate)
      tintedWith[id] = inactive
      item.selectedImage = template
      item.image = inactive.map { template.withTintColor($0, renderingMode: .alwaysOriginal) } ?? template
    }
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

/// UITabBar with a layout hook. Adds no stored properties, so an existing bar can switch to it.
final class BChatTabBar: UITabBar {
  override func layoutSubviews() {
    super.layoutSubviews()
    TabBarStyling.layoutDidChange(self)
  }
}
