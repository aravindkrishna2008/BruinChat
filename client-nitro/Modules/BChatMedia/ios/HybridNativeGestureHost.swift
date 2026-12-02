internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class GestureHostView: UIView {
  var passesTouchesThrough = false

  // React Native's box-none: only the children take touches, including children laid out past
  // this view's bounds (a translated pager row), which UIKit's hitTest would skip.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    guard passesTouchesThrough else { return super.hitTest(point, with: event) }
    guard isUserInteractionEnabled, !isHidden, alpha > 0.01 else { return nil }
    if clipsToBounds && !self.point(inside: point, with: event) { return nil }
    for subview in subviews.reversed() {
      if let hit = subview.hitTest(subview.convert(point, from: self), with: event) { return hit }
    }
    return nil
  }
}

/// Recognizers NitroUI 0.2.1 lacks, on a plain container: a pinch with its focal point, and a
/// touch that reports where the finger is from touch down (a long press with no delay or slop).
final class HybridNativeGestureHost: HybridNativeGestureHostSpec {
  typealias AllowedChildrenType = any NitroUIRenderer.View

  let view = GestureHostView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private lazy var pinch: UIPinchGestureRecognizer = {
    let recognizer = UIPinchGestureRecognizer(target: self, action: #selector(handlePinch(_:)))
    recognizer.delegate = simultaneous
    return recognizer
  }()
  private lazy var touch: UILongPressGestureRecognizer = {
    let recognizer = UILongPressGestureRecognizer(target: self, action: #selector(handleTouch(_:)))
    recognizer.minimumPressDuration = 0
    recognizer.allowableMovement = .greatestFiniteMagnitude
    recognizer.cancelsTouchesInView = false
    recognizer.delegate = blocksOuterPans
    return recognizer
  }()
  private let simultaneous = SimultaneousWithPans()
  private let blocksOuterPans = BlocksOuterPans()

  var passesTouchesThrough = false {
    didSet { view.passesTouchesThrough = passesTouchesThrough }
  }

  var onPinch: (any Callback<(Double, Double, Double, Double), Void>)?
  var onTouch: (any Callback<(Double, Double, Double), Void>)?

  var pinchEnabled = false {
    didSet { toggle(pinch, pinchEnabled) }
  }

  var touchEnabled = false {
    didSet { toggle(touch, touchEnabled) }
  }

  private func toggle(_ recognizer: UIGestureRecognizer, _ enabled: Bool) {
    if enabled, recognizer.view == nil {
      view.addGestureRecognizer(recognizer)
    } else if !enabled, recognizer.view != nil {
      view.removeGestureRecognizer(recognizer)
    }
  }

  @objc private func handlePinch(_ recognizer: UIPinchGestureRecognizer) {
    let focal = recognizer.location(in: view)
    try? onPinch?.callSync((Double(recognizer.state.rawValue), Double(recognizer.scale), Double(focal.x), Double(focal.y)))
  }

  @objc private func handleTouch(_ recognizer: UILongPressGestureRecognizer) {
    let point = recognizer.location(in: view)
    try? onTouch?.callSync((Double(recognizer.state.rawValue), Double(point.x), Double(point.y)))
  }
}

/// gesture-handler's blocksExternalGesture for the touch: a pan on a view around this one waits
/// for the touch to fail, which it never does once a finger is down on it, so a drag that starts
/// here (however fast) never pages or closes what contains it.
final class BlocksOuterPans: NSObject, UIGestureRecognizerDelegate {
  func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
    guard other is UIPanGestureRecognizer, let view = recognizer.view, let outer = other.view else { return false }
    return outer !== view && view.isDescendant(of: outer)
  }
}

/// Two fingers move a photo while they zoom it, as react-native-gesture-handler's Simultaneous.
final class SimultaneousWithPans: NSObject, UIGestureRecognizerDelegate {
  func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
    return other is UIPanGestureRecognizer
  }
}
