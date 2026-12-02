internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// Partial blur via a paused property animator, the technique expo-blur uses for `intensity`.
final class BlurEffectView: UIVisualEffectView {
  var blurStyle: UIBlurEffect.Style = .regular { didSet { applyBlur() } }
  var intensity: CGFloat = 0.5 { didSet { applyBlur() } }
  private var animator: UIViewPropertyAnimator?

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil { applyBlur() }
  }

  func applyBlur() {
    animator?.stopAnimation(true)
    effect = nil
    let style = blurStyle
    let next = UIViewPropertyAnimator(duration: 1, curve: .linear) { [weak self] in
      self?.effect = UIBlurEffect(style: style)
    }
    next.pausesOnCompletion = true
    next.fractionComplete = min(max(intensity, 0), 1)
    animator = next
  }

  deinit {
    animator?.stopAnimation(true)
  }
}

final class HybridNativeBlurView: HybridNativeBlurViewSpec {
  typealias AllowedChildrenType = any View

  let view = BlurEffectView(effect: nil)
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  var intensity: Double = 50 {
    didSet { view.intensity = CGFloat(intensity / 100) }
  }

  var tint = "default" {
    didSet {
      let styles: [String: UIBlurEffect.Style] = [
        "light": .light, "dark": .dark, "extraLight": .extraLight, "regular": .regular, "prominent": .prominent,
        "systemUltraThinMaterial": .systemUltraThinMaterial, "systemThinMaterial": .systemThinMaterial,
        "systemMaterial": .systemMaterial, "systemThickMaterial": .systemThickMaterial,
        "systemChromeMaterial": .systemChromeMaterial,
        "systemUltraThinMaterialLight": .systemUltraThinMaterialLight, "systemThinMaterialLight": .systemThinMaterialLight,
        "systemMaterialLight": .systemMaterialLight, "systemThickMaterialLight": .systemThickMaterialLight,
        "systemChromeMaterialLight": .systemChromeMaterialLight,
        "systemUltraThinMaterialDark": .systemUltraThinMaterialDark, "systemThinMaterialDark": .systemThinMaterialDark,
        "systemMaterialDark": .systemMaterialDark, "systemThickMaterialDark": .systemThickMaterialDark,
        "systemChromeMaterialDark": .systemChromeMaterialDark,
      ]
      view.blurStyle = styles[tint] ?? .regular
    }
  }

  // UIKit requires subviews of a visual effect view to go into its contentView.
  func appendChild(child: any HybridViewSpec) throws {
    view.contentView.addSubview(child.view)
    child.parentReference = self
  }

  func insertBefore(child: any HybridViewSpec, beforeChild: any HybridViewSpec) throws {
    if child === beforeChild {
      return
    }
    view.contentView.insertSubview(child.view, belowSubview: beforeChild.view)
    child.parentReference = self
  }

  func removeChild(child: any HybridViewSpec) throws {
    child.view.removeFromSuperview()
    child.parentReference = nil
  }
}
