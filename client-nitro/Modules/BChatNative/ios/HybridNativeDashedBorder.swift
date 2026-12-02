internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class DashedBorderView: UIView {
  private let shape = CAShapeLayer()
  var strokeColor: UIColor = .black { didSet { shape.strokeColor = strokeColor.cgColor } }
  var lineWidth: CGFloat = 1 { didSet { setNeedsLayout() } }
  var radius: CGFloat = 0 { didSet { setNeedsLayout() } }
  var dotted = false { didSet { setNeedsLayout() } }

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    backgroundColor = .clear
    shape.fillColor = nil
    shape.strokeColor = strokeColor.cgColor
    layer.addSublayer(shape)
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) is not supported")
  }

  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    shape.strokeColor = strokeColor.resolvedColor(with: traitCollection).cgColor
  }

  // RCTBorderDrawing: stroke a rect inset by half the line width with the outer radii, dashes of 3x the width.
  override func layoutSubviews() {
    super.layoutSubviews()
    shape.frame = bounds
    let rect = bounds.insetBy(dx: lineWidth / 2, dy: lineWidth / 2)
    guard lineWidth > 0, rect.width > 0, rect.height > 0 else {
      shape.path = nil
      return
    }
    let corner = min(radius, rect.width / 2, rect.height / 2)
    shape.path = CGPath(roundedRect: rect, cornerWidth: corner, cornerHeight: corner, transform: nil)
    shape.lineWidth = lineWidth
    let dash = NSNumber(value: Double((dotted ? 1 : 3) * lineWidth))
    shape.lineDashPattern = [dash, dash]
  }
}

final class HybridNativeDashedBorder: HybridNativeDashedBorderSpec {
  typealias AllowedChildrenType = Never

  let view = DashedBorderView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  var strokeColor: Double = 0x000000ff {
    didSet { view.strokeColor = UInt32(exactly: strokeColor).map { UIColor(rgba: $0) } ?? .black }
  }

  var lineWidth: Double = 1 {
    didSet { view.lineWidth = CGFloat(lineWidth) }
  }

  var radius: Double = 0 {
    didSet { view.radius = CGFloat(radius) }
  }

  var dotted = false {
    didSet { view.dotted = dotted }
  }
}
