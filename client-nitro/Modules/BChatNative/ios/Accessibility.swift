internal import NitroModules
internal import NitroUIRenderer
internal import ObjectiveC
internal import UIKit

/// React Native's accessibility props on NitroUI views, which have none.
///
/// Views get a runtime subclass (as KVO does) so that, like RCTViewComponentView, an accessibility
/// element without an explicit label reads its descendants' labels, and the standard actions
/// (activate, increment, decrement, escape, magicTap) reach onAccessibilityAction.
@MainActor
enum Accessibility {
  private static var stateKey: UInt8 = 0
  private static var subclasses: [ObjectIdentifier: AnyClass] = [:]

  final class State {
    var actions: Set<String> = []
    var onAction: (any Callback<(String), Void>)?

    func perform(_ name: String) -> Bool {
      guard actions.contains(name), let onAction else { return false }
      onAction.callAndForget(name)
      return true
    }
  }

  static func apply(to spec: any HybridViewSpec, _ options: NativeAccessibility, onAction: (any Callback<(String), Void>)?) {
    guard let host = spec as? any NitroUIRenderer.View else { return }
    let view = target(of: host.view)
    install(on: view)
    let config = state(of: view) ?? State()
    objc_setAssociatedObject(view, &stateKey, config, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
    config.onAction = onAction
    config.actions = Set(options.actions.filter { standardActions.contains($0) })

    if let accessible = options.accessible { view.isAccessibilityElement = accessible }
    view.accessibilityLabel = options.label
    view.accessibilityHint = options.hint
    view.accessibilityValue = options.value
    view.accessibilityTraits = options.traits.reduce(defaultTraits(of: view)) { $0.union(trait($1)) }
    view.accessibilityElementsHidden = options.elementsHidden
    view.accessibilityViewIsModal = options.viewIsModal
    let custom = zip(options.actions, options.actionLabels).filter { !standardActions.contains($0.0) }
    view.accessibilityCustomActions = custom.isEmpty ? nil : custom.map { name, label in
      UIAccessibilityCustomAction(name: label.isEmpty ? name : label) { [weak config] _ in
        guard let onAction = config?.onAction else { return false }
        onAction.callAndForget(name)
        return true
      }
    }
  }

  private static let standardActions: Set<String> = ["activate", "increment", "decrement", "escape", "magicTap"]

  /// A TextInput host wraps its UITextField or UITextView; the field is what VoiceOver focuses.
  private static func target(of view: UIView) -> UIView {
    if view is UITextField || view is UITextView { return view }
    return view.subviews.first { $0 is UITextField || $0 is UITextView } ?? view
  }

  private static func defaultTraits(of view: UIView) -> UIAccessibilityTraits {
    switch view {
    case is UILabel: return .staticText
    case is UITextField, is UITextView: return view.accessibilityTraits
    default: return []
    }
  }

  private static func trait(_ name: String) -> UIAccessibilityTraits {
    switch name {
    case "button": return .button
    case "link": return .link
    case "header": return .header
    case "image": return .image
    case "staticText": return .staticText
    case "selected": return .selected
    case "notEnabled": return .notEnabled
    case "adjustable": return .adjustable
    case "searchField": return .searchField
    case "summaryElement": return .summaryElement
    case "keyboardKey": return .keyboardKey
    case "tabBar": return .tabBar
    case "playsSound": return .playsSound
    case "startsMediaSession": return .startsMediaSession
    case "updatesFrequently": return .updatesFrequently
    case "allowsDirectInteraction": return .allowsDirectInteraction
    case "causesPageTurn": return .causesPageTurn
    // UIKit's private switch trait, which React Native also uses for role "switch".
    case "switch": return UIAccessibilityTraits(rawValue: 0x20000000000000)
    default: return []
    }
  }

  fileprivate static func state(of view: AnyObject) -> State? {
    return objc_getAssociatedObject(view, &stateKey) as? State
  }

  /// React Native's RCTRecursiveAccessibilityLabel. Images only count when they are accessibility
  /// elements: React Native images have no label of their own, but UIKit names SF Symbols.
  fileprivate static func recursiveLabel(_ view: UIView) -> String? {
    var parts: [String] = []
    for subview in view.subviews where !subview.isHidden {
      if subview is UIImageView && !subview.isAccessibilityElement { continue }
      if let label = subview.accessibilityLabel ?? recursiveLabel(subview), !label.isEmpty { parts.append(label) }
    }
    return parts.isEmpty ? nil : parts.joined(separator: ", ")
  }

  private static func install(on view: UIView) {
    let base: AnyClass = object_getClass(view)!
    if NSStringFromClass(base).hasPrefix("BChatAccessible_") { return }
    if let existing = subclasses[ObjectIdentifier(base)] {
      object_setClass(view, existing)
      return
    }
    guard let subclass = objc_allocateClassPair(base, "BChatAccessible_\(NSStringFromClass(base))", 0) else { return }
    addLabelGetter(to: subclass, base: base)
    addAction(#selector(NSObject.accessibilityActivate), name: "activate", to: subclass, base: base)
    addAction(#selector(NSObject.accessibilityPerformEscape), name: "escape", to: subclass, base: base)
    addAction(#selector(NSObject.accessibilityPerformMagicTap), name: "magicTap", to: subclass, base: base)
    addVoidAction(#selector(NSObject.accessibilityIncrement), name: "increment", to: subclass, base: base)
    addVoidAction(#selector(NSObject.accessibilityDecrement), name: "decrement", to: subclass, base: base)
    objc_registerClassPair(subclass)
    subclasses[ObjectIdentifier(base)] = subclass
    object_setClass(view, subclass)
  }

  private static func addLabelGetter(to subclass: AnyClass, base: AnyClass) {
    let selector = NSSelectorFromString("accessibilityLabel")
    guard let method = class_getInstanceMethod(base, selector) else { return }
    typealias Getter = @convention(c) (AnyObject, Selector) -> NSString?
    let original = unsafeBitCast(class_getMethodImplementation(base, selector), to: Getter.self)
    let block: @convention(block) (UIView) -> NSString? = { view in
      if let label = original(view, selector) { return label }
      guard view.isAccessibilityElement else { return nil }
      return MainActor.assumeIsolated { recursiveLabel(view) }.map { $0 as NSString }
    }
    class_addMethod(subclass, selector, imp_implementationWithBlock(block), method_getTypeEncoding(method))
  }

  private static func addAction(_ selector: Selector, name: String, to subclass: AnyClass, base: AnyClass) {
    guard let method = class_getInstanceMethod(base, selector) else { return }
    typealias Action = @convention(c) (AnyObject, Selector) -> Bool
    let original = unsafeBitCast(class_getMethodImplementation(base, selector), to: Action.self)
    let block: @convention(block) (UIView) -> Bool = { view in
      if MainActor.assumeIsolated({ state(of: view)?.perform(name) }) == true { return true }
      return original(view, selector)
    }
    class_addMethod(subclass, selector, imp_implementationWithBlock(block), method_getTypeEncoding(method))
  }

  private static func addVoidAction(_ selector: Selector, name: String, to subclass: AnyClass, base: AnyClass) {
    guard let method = class_getInstanceMethod(base, selector) else { return }
    typealias Action = @convention(c) (AnyObject, Selector) -> Void
    let original = unsafeBitCast(class_getMethodImplementation(base, selector), to: Action.self)
    let block: @convention(block) (UIView) -> Void = { view in
      if MainActor.assumeIsolated({ state(of: view)?.perform(name) }) == true { return }
      original(view, selector)
    }
    class_addMethod(subclass, selector, imp_implementationWithBlock(block), method_getTypeEncoding(method))
  }
}
