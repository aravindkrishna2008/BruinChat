internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// RN ScrollView/FlatList behaviors NitroUI 0.2.1 lacks: scroll events, scrollTo and scroll options.
@MainActor
enum ScrollBridge {
  private final class Observer {
    deinit {
      token.invalidate()
      sizeToken.invalidate()
    }
    let token: NSKeyValueObservation
    let sizeToken: NSKeyValueObservation
    init(token: NSKeyValueObservation, sizeToken: NSKeyValueObservation) {
      self.token = token
      self.sizeToken = sizeToken
    }
  }

  private static var observers: [Int: Observer] = [:]
  private static var nextId = 1

  static func scrollView(in spec: any HybridViewSpec) -> UIScrollView? {
    guard let host = spec as? any NitroUIRenderer.View else { return nil }
    let root: UIView = host.view
    var queue: [UIView] = [root]
    while queue.isEmpty == false {
      let view = queue.removeFirst()
      if let scroll = view as? UIScrollView, (scroll is UITextView) == false { return scroll }
      queue.append(contentsOf: view.subviews)
    }
    return nil
  }

  static func metrics(_ scroll: UIScrollView) -> NativeScrollMetrics {
    let inset = scroll.adjustedContentInset
    return NativeScrollMetrics(
      x: Double(scroll.contentOffset.x),
      y: Double(scroll.contentOffset.y),
      contentWidth: Double(scroll.contentSize.width),
      contentHeight: Double(scroll.contentSize.height),
      layoutWidth: Double(scroll.bounds.width),
      layoutHeight: Double(scroll.bounds.height),
      insetTop: Double(inset.top),
      insetBottom: Double(inset.bottom),
      insetLeft: Double(inset.left),
      insetRight: Double(inset.right),
      userScrolling: scroll.isTracking || scroll.isDragging || scroll.isDecelerating
    )
  }

  static func observe(_ spec: any HybridViewSpec, listener: any Callback<(NativeScrollMetrics), Void>) throws -> Int {
    guard let scroll = scrollView(in: spec) else { throw RuntimeError("The view has no UIScrollView.") }
    let emit: (UIScrollView) -> Void = { scroll in
      do {
        try listener.callSync(metrics(scroll))
      } catch {
        UIErrorHandler.report(error)
      }
    }
    let token = scroll.observe(\.contentOffset, options: [.new]) { scroll, _ in
      MainActor.assumeIsolated { emit(scroll) }
    }
    let sizeToken = scroll.observe(\.contentSize, options: [.new]) { scroll, _ in
      MainActor.assumeIsolated { emit(scroll) }
    }
    let id = nextId
    nextId += 1
    observers[id] = Observer(token: token, sizeToken: sizeToken)
    return id
  }

  static func unobserve(_ id: Int) {
    observers.removeValue(forKey: id)
  }

  static func setOptions(_ spec: any HybridViewSpec, scrollEnabled: Bool, bounces: Bool, pagingEnabled: Bool, keyboardDismissMode: String, contentInsetAdjustment: String, keyboardShouldPersistTaps: String) {
    guard let scroll = scrollView(in: spec) else { return }
    KeyboardTapHandler.install(on: scroll, mode: keyboardShouldPersistTaps)
    scroll.isScrollEnabled = scrollEnabled
    // React Native's scroll views deliver touches to controls immediately.
    scroll.delaysContentTouches = false
    scroll.bounces = bounces
    scroll.isPagingEnabled = pagingEnabled
    switch keyboardDismissMode {
    case "on-drag": scroll.keyboardDismissMode = .onDrag
    case "interactive": scroll.keyboardDismissMode = .interactive
    default: scroll.keyboardDismissMode = .none
    }
    switch contentInsetAdjustment {
    case "automatic": scroll.contentInsetAdjustmentBehavior = .automatic
    case "scrollableAxes": scroll.contentInsetAdjustmentBehavior = .scrollableAxes
    case "always": scroll.contentInsetAdjustmentBehavior = .always
    default: scroll.contentInsetAdjustmentBehavior = .never
    }
  }

  static func scrollTo(_ spec: any HybridViewSpec, x: Double, y: Double, animated: Bool) {
    guard let scroll = scrollView(in: spec) else { return }
    let inset = scroll.adjustedContentInset
    let maxX = max(-inset.left, scroll.contentSize.width + inset.right - scroll.bounds.width)
    let maxY = max(-inset.top, scroll.contentSize.height + inset.bottom - scroll.bounds.height)
    let target = CGPoint(x: min(max(CGFloat(x), -inset.left), maxX), y: min(max(CGFloat(y), -inset.top), maxY))
    scroll.setContentOffset(target, animated: animated)
  }

}
