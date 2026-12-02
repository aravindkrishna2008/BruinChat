internal import NitroModules
internal import NitroUIRenderer
internal import ObjectiveC
internal import UIKit

/// A PanResponder capture rule for "swipe down to close": the pan takes a downward drag from the
/// top of the content, and the scroll views inside only get the touch once it has declined.
@MainActor
final class SwipeDownConstraint: NSObject, UIGestureRecognizerDelegate {
  private static var key: UInt8 = 0
  private let ratio: CGFloat
  private weak var host: UIView?

  init(host: UIView, ratio: CGFloat) {
    self.host = host
    self.ratio = ratio
  }

  static func install(on spec: any HybridViewSpec, ratio: Double) {
    guard let host = (spec as? any NitroUIRenderer.View)?.view else { return }
    let scrollViews = descendants(of: host).compactMap { $0 as? UIScrollView }
    for case let pan as UIPanGestureRecognizer in host.gestureRecognizers ?? [] {
      let constraint = SwipeDownConstraint(host: host, ratio: CGFloat(max(ratio, 0)))
      objc_setAssociatedObject(pan, &key, constraint, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
      pan.delegate = constraint
      for scrollView in scrollViews { scrollView.panGestureRecognizer.require(toFail: pan) }
    }
  }

  private static func descendants(of view: UIView) -> [UIView] {
    view.subviews.flatMap { [$0] + descendants(of: $0) }
  }

  func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
    guard let pan = recognizer as? UIPanGestureRecognizer, let host else { return false }
    var movement = pan.translation(in: host)
    if movement == .zero { movement = pan.velocity(in: host) }
    guard movement.y > 0, movement.y > abs(movement.x) * ratio else { return false }
    return Self.descendants(of: host).allSatisfy { view in
      guard let scrollView = view as? UIScrollView else { return true }
      return scrollView.contentOffset.y + scrollView.adjustedContentInset.top <= 0.5
    }
  }
}
