internal import ObjectiveC
internal import UIKit

/// The software keyboard's frame, tracked from launch-time notifications, and the focused text input.
@MainActor
enum KeyboardState {
  private static var frame: CGRect = .zero
  private static var tokens: [NSObjectProtocol] = []

  static func start() {
    guard tokens.isEmpty else { return }
    let center = NotificationCenter.default
    tokens.append(center.addObserver(forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main) { note in
      let end = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue ?? .zero
      MainActor.assumeIsolated { frame = end }
    })
    tokens.append(center.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { _ in
      MainActor.assumeIsolated { frame = .zero }
    })
  }

  /// React Native's ScrollView._keyboardIsDismissible: a text input is focused and a docked keyboard is on screen.
  static var isDismissible: Bool {
    let screen = UIScreen.main.bounds
    guard frame.height > 0, frame.minY < screen.maxY else { return false }
    return focusedInput() != nil
  }

  static func focusedInput() -> UIView? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    var queue: [UIView] = scenes.flatMap(\.windows)
    while queue.isEmpty == false {
      let view = queue.removeFirst()
      if view.isFirstResponder, isTextInput(view) { return view }
      queue.append(contentsOf: view.subviews)
    }
    return nil
  }

  static func isTextInput(_ view: UIView) -> Bool {
    return view is UITextField || view is UITextView
  }

  /// Whether `view` is a text input or sits inside one, as a touch on a field's internal subviews does.
  static func isInsideTextInput(_ view: UIView?, stoppingAt root: UIView) -> Bool {
    var current = view
    while let candidate = current, candidate !== root {
      if isTextInput(candidate) { return true }
      current = candidate.superview
    }
    return false
  }
}

/// React Native's keyboardShouldPersistTaps on a UIScrollView. With `never` (RN's default), a tap
/// while the keyboard is up only dismisses it: descendants' tap and long-press recognizers wait for
/// this one and fail when it recognizes. With `handled`, a tap that no descendant handles dismisses it.
/// Taps on text inputs and drags never dismiss.
@MainActor
final class KeyboardTapHandler: NSObject, UIGestureRecognizerDelegate {
  private static var key: UInt8 = 0

  private let recognizer = UITapGestureRecognizer()
  private weak var scrollView: UIScrollView?
  private(set) var mode = "never"
  private var capturing = false

  static func install(on scroll: UIScrollView, mode: String) {
    KeyboardState.start()
    let existing = objc_getAssociatedObject(scroll, &key) as? KeyboardTapHandler
    if mode == "always" {
      existing?.detach()
      return
    }
    let handler = existing ?? KeyboardTapHandler(scroll: scroll)
    handler.mode = mode == "handled" ? "handled" : "never"
  }

  /// Whether a `never` scroll view around the touched view would take this touch to dismiss the keyboard.
  static func capturesTouch(on view: UIView?) -> Bool {
    guard let view else { return false }
    var current: UIView? = view.superview
    while let candidate = current {
      if let scroll = candidate as? UIScrollView,
         let handler = objc_getAssociatedObject(scroll, &key) as? KeyboardTapHandler,
         handler.mode == "never",
         KeyboardState.isInsideTextInput(view, stoppingAt: scroll) == false,
         KeyboardState.isDismissible {
        return true
      }
      current = candidate.superview
    }
    return false
  }

  private init(scroll: UIScrollView) {
    scrollView = scroll
    super.init()
    recognizer.addTarget(self, action: #selector(tapped))
    recognizer.cancelsTouchesInView = false
    recognizer.delaysTouchesEnded = false
    recognizer.delegate = self
    scroll.addGestureRecognizer(recognizer)
    objc_setAssociatedObject(scroll, &Self.key, self, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
  }

  private func detach() {
    guard let scroll = scrollView else { return }
    scroll.removeGestureRecognizer(recognizer)
    objc_setAssociatedObject(scroll, &Self.key, nil, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
  }

  @objc private func tapped() {
    capturing = false
    KeyboardState.focusedInput()?.resignFirstResponder()
  }

  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
    capturing = false
    guard let scroll = scrollView, KeyboardState.isDismissible,
          KeyboardState.isInsideTextInput(touch.view, stoppingAt: scroll) == false else { return false }
    if mode == "handled" {
      return Self.hasHandler(from: touch.view, to: scroll) == false
    }
    capturing = true
    return true
  }

  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
    return true
  }

  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
    guard capturing, let scroll = scrollView, let view = other.view, view !== scroll else { return false }
    guard other is UITapGestureRecognizer || other is UILongPressGestureRecognizer else { return false }
    return view.isDescendant(of: scroll)
  }

  /// A responder between the touched view and the scroll view: a press recognizer or a control.
  private static func hasHandler(from view: UIView?, to root: UIView) -> Bool {
    var current = view
    while let candidate = current, candidate !== root {
      if candidate is UIControl { return true }
      for recognizer in candidate.gestureRecognizers ?? [] where recognizer.isEnabled {
        if recognizer is UITapGestureRecognizer || recognizer is UILongPressGestureRecognizer { return true }
      }
      current = candidate.superview
    }
    return false
  }
}
