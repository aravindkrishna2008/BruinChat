internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class HybridNativeActivityIndicator: HybridNativeActivityIndicatorSpec {
  typealias AllowedChildrenType = Never

  let view = UIActivityIndicatorView(style: .medium)
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  override init() throws {
    try super.init()
    view.hidesWhenStopped = true
    view.startAnimating()
  }

  var animating = true {
    didSet {
      if animating { view.startAnimating() } else { view.stopAnimating() }
    }
  }

  var hidesWhenStopped = true {
    didSet { view.hidesWhenStopped = hidesWhenStopped }
  }

  var color: Double? {
    didSet { view.color = color.flatMap { UInt32(exactly: $0) }.map { UIColor(rgba: $0) } }
  }

  var size = "small" {
    didSet { view.style = size == "large" ? .large : .medium }
  }
}
