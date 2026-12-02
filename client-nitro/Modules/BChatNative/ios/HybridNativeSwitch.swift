internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class HybridNativeSwitch: HybridNativeSwitchSpec {
  typealias AllowedChildrenType = Never

  let view = UISwitch()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  override init() throws {
    try super.init()
    view.addAction(UIAction { [weak self] _ in self?.didToggle() }, for: .valueChanged)
  }

  private func didToggle() {
    let newValue = view.isOn
    // Controlled like React Native: snap back to the prop until the owner re-renders with the new value.
    view.setOn(value, animated: true)
    guard let onValueChange else { return }
    do {
      try onValueChange.callSync(newValue)
    } catch {
      UIErrorHandler.report(error)
    }
  }

  var value = false {
    didSet {
      if view.isOn != value { view.setOn(value, animated: true) }
    }
  }

  var enabled = true {
    didSet { view.isEnabled = enabled }
  }

  var onTrackColor: Double? {
    didSet { view.onTintColor = Self.color(onTrackColor) }
  }

  /// UISwitch's tintColor, which React Native's trackColor.false sets. iOS 26 and later draw the off
  /// track in the system color regardless, as the Expo build does.
  var offTrackColor: Double? {
    didSet { view.tintColor = Self.color(offTrackColor) }
  }

  var thumbColor: Double? {
    didSet { view.thumbTintColor = Self.color(thumbColor) }
  }

  var onValueChange: (any Callback<(Bool), Void>)?

  func setFrame(frame: Frame) throws {
    view.bounds.size = CGSize(width: frame.width, height: frame.height)
    view.center = CGPoint(x: frame.x + frame.width / 2, y: frame.y + frame.height / 2)
  }

  private static func color(_ value: Double?) -> UIColor? {
    return value.flatMap { UInt32(exactly: $0) }.map { UIColor(rgba: $0) }
  }
}
