internal import NitroModules
internal import NitroUIRenderer
internal import ObjectiveC
internal import UIKit

/// RN PanResponder-style activation for NitroUI pan recognizers, which have no delegate:
/// a pan only begins for drags in the allowed direction.
@MainActor
final class PanConstraint: NSObject, UIGestureRecognizerDelegate {
  private static var key: UInt8 = 0

  let direction: String
  let ratio: CGFloat

  init(direction: String, ratio: CGFloat) {
    self.direction = direction
    self.ratio = ratio
  }

  static func install(on spec: any HybridViewSpec, direction: String, ratio: Double) {
    guard let host = spec as? any NitroUIRenderer.View else { return }
    for case let pan as UIPanGestureRecognizer in host.view.gestureRecognizers ?? [] {
      let constraint = PanConstraint(direction: direction, ratio: CGFloat(max(ratio, 0)))
      // Delegates are weak; the recognizer keeps its constraint alive.
      objc_setAssociatedObject(pan, &key, constraint, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
      pan.delegate = constraint
    }
  }

  func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
    guard let pan = recognizer as? UIPanGestureRecognizer else { return true }
    var movement = pan.translation(in: pan.view)
    if movement == .zero { movement = pan.velocity(in: pan.view) }
    let across = abs(movement.x)
    let along = abs(movement.y)
    switch direction {
    case "right": return movement.x > 0 && across > along * ratio
    case "left": return movement.x < 0 && across > along * ratio
    case "horizontal": return across > along * ratio
    case "vertical": return along > across * ratio
    default: return true
    }
  }
}

@MainActor
enum ReduceMotionObservers {
  private static var listeners: [Int: any Callback<(Bool), Void>] = [:]
  private static var nextId = 1
  private static var token: NSObjectProtocol?

  static func add(_ listener: any Callback<(Bool), Void>) -> Int {
    let id = nextId
    nextId += 1
    listeners[id] = listener
    if token == nil {
      token = NotificationCenter.default.addObserver(
        forName: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil, queue: .main
      ) { _ in
        MainActor.assumeIsolated {
          let enabled = UIAccessibility.isReduceMotionEnabled
          for listener in listeners.values { listener.callAndForget(enabled) }
        }
      }
    }
    return id
  }

  static func remove(_ id: Int) {
    listeners.removeValue(forKey: id)
  }
}
