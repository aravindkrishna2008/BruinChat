internal import NitroModules
internal import NitroUIRenderer
internal import UIKit
internal import UIKit.UIGestureRecognizerSubclass

/// Reports touch-down and touch-up on a pressable view, like React Native's onPressIn/onPressOut,
/// without taking part in recognition: it never recognizes, never blocks the view's own tap and
/// long-press recognizers, and is reset (pressed out) when a scroll view or an ancestor takes the touch.
@MainActor
final class PressStateRecognizer: UIGestureRecognizer, UIGestureRecognizerDelegate {
  private let listener: any Callback<(Bool), Void>
  private var pressed = false

  init(listener: any Callback<(Bool), Void>) {
    self.listener = listener
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  private func setPressed(_ value: Bool) {
    guard pressed != value else { return }
    pressed = value
    listener.callAndForget(value)
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    guard pressed == false, let touch = touches.first, let view,
          hasPressableBetween(touch.view, and: view) == false,
          KeyboardTapHandler.capturesTouch(on: touch.view) == false else {
      if pressed == false { state = .failed }
      return
    }
    setPressed(true)
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    // Once every press recognizer on the view has given up (the finger moved too far), press out.
    let presses = (view?.gestureRecognizers ?? []).filter { $0 !== self && ($0 is UITapGestureRecognizer || $0 is UILongPressGestureRecognizer) }
    if presses.isEmpty == false, presses.allSatisfy({ $0.state == .failed || $0.state == .cancelled }) {
      state = .failed
    }
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    state = .failed
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    state = .failed
  }

  override func reset() {
    super.reset()
    setPressed(false)
  }

  override func canPrevent(_ preventedGestureRecognizer: UIGestureRecognizer) -> Bool {
    return false
  }

  override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool {
    // The view's own tap or long press winning is the press itself, not a reason to press out.
    return preventingGestureRecognizer.view !== view
  }

  /// Only alongside the view's own recognizers, so a scroll view's pan still resets this one.
  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
    return other.view === view
  }

  /// RN gives the touch to the innermost pressable only.
  private func hasPressableBetween(_ touched: UIView?, and root: UIView) -> Bool {
    var current = touched
    while let candidate = current, candidate !== root {
      if candidate.gestureRecognizers?.contains(where: { $0 is PressStateRecognizer }) == true { return true }
      current = candidate.superview
    }
    return false
  }
}

@MainActor
enum PressStateObservers {
  private static var recognizers: [Int: PressStateRecognizer] = [:]
  private static var nextId = 1

  static func observe(_ spec: any HybridViewSpec, listener: any Callback<(Bool), Void>) -> Int {
    let id = nextId
    nextId += 1
    guard let host = spec as? any NitroUIRenderer.View else { return id }
    let recognizer = PressStateRecognizer(listener: listener)
    host.view.addGestureRecognizer(recognizer)
    recognizers[id] = recognizer
    return id
  }

  static func unobserve(_ id: Int) {
    guard let recognizer = recognizers.removeValue(forKey: id) else { return }
    recognizer.view?.removeGestureRecognizer(recognizer)
  }
}
