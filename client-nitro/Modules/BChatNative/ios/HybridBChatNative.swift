internal import AVFoundation
internal import Foundation
internal import NitroModules
internal import NitroUIRenderer
internal import Photos
internal import UIKit

final class HybridBChatNative: HybridBChatNativeSpec {
  // Pickers are retained here until they resolve, because UIKit holds delegates weakly.
  private var activePicker: MediaPicker?

  var appVersion: String {
    return Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
  }

  var buildNumber: String {
    return Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
  }

  var launchArguments: [String] {
    return ProcessInfo.processInfo.arguments
  }

  var screenScale: Double {
    return MainActor.assumeIsolated { Double(UIScreen.main.scale) }
  }

  var switchSize: [Double] {
    return MainActor.assumeIsolated {
      let size = UISwitch().intrinsicContentSize
      return [Double(size.width), Double(size.height)]
    }
  }

  var windowSize: [Double] {
    return MainActor.assumeIsolated {
      let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      let window = scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? scenes.first?.windows.first
      let size = window?.bounds.size ?? UIScreen.main.bounds.size
      return [Double(size.width), Double(size.height)]
    }
  }

  var screenSize: [Double] {
    return MainActor.assumeIsolated {
      let size = UIScreen.main.bounds.size
      return [Double(size.width), Double(size.height)]
    }
  }

  // MARK: Modal

  func presentModal(controller: any HybridViewControllerSpec, transparent: Bool, animationType: String) throws -> any Promise<Void> {
    let promise: any Promise<Void> = .pending()
    MainActor.assumeIsolated {
      let presented = controller.viewController
      guard presented.presentingViewController == nil else {
        promise.resolve()
        return
      }
      guard let presenter = TopViewController.find() else {
        promise.reject(error: RuntimeError("No view controller to present from"))
        return
      }
      presented.modalPresentationStyle = transparent ? .overFullScreen : .fullScreen
      presented.modalTransitionStyle = animationType == "fade" ? .crossDissolve : .coverVertical
      presenter.present(presented, animated: animationType != "none") {
        promise.resolve()
      }
    }
    return promise
  }

  func dismissModal(controller: any HybridViewControllerSpec, animated: Bool) throws -> any Promise<Void> {
    let promise: any Promise<Void> = .pending()
    MainActor.assumeIsolated {
      let presented = controller.viewController
      guard let presenting = presented.presentingViewController else {
        promise.resolve()
        return
      }
      // presented.dismiss would only remove what sits over this modal and leave
      // the modal up, so dismiss from its presenter. An alert shown over it in
      // the same tick it closes (React commits the close later) is put back
      // straight away instead of being lost with it, as React Native keeps it.
      let alert = presented.presentedViewController as? UIAlertController
      presenting.dismiss(animated: animated && alert == nil) {
        if let alert, alert.presentingViewController == nil, let top = TopViewController.find() {
          top.present(alert, animated: false)
        }
        promise.resolve()
      }
    }
    return promise
  }

  // MARK: Scrolling

  func observeScroll(view: any HybridViewSpec, listener: any Callback<(NativeScrollMetrics), Void>) throws -> Double {
    return try MainActor.assumeIsolated { Double(try ScrollBridge.observe(view, listener: listener)) }
  }

  func unobserveScroll(id: Double) throws {
    MainActor.assumeIsolated { ScrollBridge.unobserve(Int(id)) }
  }

  func getScrollMetrics(view: any HybridViewSpec) throws -> NativeScrollMetrics {
    return try MainActor.assumeIsolated {
      guard let scroll = ScrollBridge.scrollView(in: view) else { throw RuntimeError("The view has no UIScrollView.") }
      return ScrollBridge.metrics(scroll)
    }
  }

  func setScrollOptions(view: any HybridViewSpec, scrollEnabled: Bool, bounces: Bool, pagingEnabled: Bool, keyboardDismissMode: String, contentInsetAdjustment: String, keyboardShouldPersistTaps: String) throws {
    MainActor.assumeIsolated {
      ScrollBridge.setOptions(view, scrollEnabled: scrollEnabled, bounces: bounces, pagingEnabled: pagingEnabled, keyboardDismissMode: keyboardDismissMode, contentInsetAdjustment: contentInsetAdjustment, keyboardShouldPersistTaps: keyboardShouldPersistTaps)
    }
  }

  func scrollTo(view: any HybridViewSpec, x: Double, y: Double, animated: Bool) throws {
    MainActor.assumeIsolated { ScrollBridge.scrollTo(view, x: x, y: y, animated: animated) }
  }

  // MARK: Gestures and accessibility

  func constrainPanGestures(view: any HybridViewSpec, direction: String, ratio: Double) throws {
    MainActor.assumeIsolated { PanConstraint.install(on: view, direction: direction, ratio: ratio) }
  }

  func observePressState(view: any HybridViewSpec, listener: any Callback<(Bool), Void>) throws -> Double {
    return MainActor.assumeIsolated { Double(PressStateObservers.observe(view, listener: listener)) }
  }

  func unobservePressState(id: Double) throws {
    MainActor.assumeIsolated { PressStateObservers.unobserve(Int(id)) }
  }

  func setAccessibility(view: any HybridViewSpec, accessibility: NativeAccessibility, onAction: any Callback<(String), Void>) throws {
    MainActor.assumeIsolated { Accessibility.apply(to: view, accessibility, onAction: onAction) }
  }

  var reduceMotionEnabled: Bool {
    return MainActor.assumeIsolated { UIAccessibility.isReduceMotionEnabled }
  }

  func observeReduceMotion(listener: any Callback<(Bool), Void>) throws -> Double {
    return MainActor.assumeIsolated { Double(ReduceMotionObservers.add(listener)) }
  }

  func unobserveReduceMotion(id: Double) throws {
    MainActor.assumeIsolated { ReduceMotionObservers.remove(Int(id)) }
  }

  // MARK: Dialogs

  func alert(title: String, message: String?, buttons: [NativeAlertButton]) throws -> any Promise<Double> {
    return present(title: title, message: message, buttons: buttons, style: .alert)
  }

  func actionSheet(title: String?, message: String?, options: [NativeAlertButton]) throws -> any Promise<Double> {
    return present(title: title, message: message, buttons: options, style: .actionSheet)
  }

  private func present(title: String?, message: String?, buttons: [NativeAlertButton], style: UIAlertController.Style) -> any Promise<Double> {
    let promise: any Promise<Double> = .pending()
    MainActor.assumeIsolated {
      guard let presenter = TopViewController.find() else {
        promise.reject(error: RuntimeError("No view controller to present from"))
        return
      }
      let controller = UIAlertController(title: title, message: message, preferredStyle: style)
      var settled = false
      for (index, button) in buttons.enumerated() {
        let actionStyle: UIAlertAction.Style
        switch button.style {
        case "cancel": actionStyle = .cancel
        case "destructive": actionStyle = .destructive
        default: actionStyle = .default
        }
        controller.addAction(UIAlertAction(title: button.text, style: actionStyle) { _ in
          guard settled == false else { return }
          settled = true
          promise.resolve(result: Double(index))
        })
      }
      // iPad presents action sheets as popovers, which need an anchor; iPhone shows them from the bottom.
      if style == .actionSheet, UIDevice.current.userInterfaceIdiom == .pad, let popover = controller.popoverPresentationController {
        popover.sourceView = presenter.view
        popover.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.maxY, width: 0, height: 0)
        popover.permittedArrowDirections = []
      }
      presenter.present(controller, animated: true)
    }
    return promise
  }

  // MARK: Status bar

  func setStatusBarStyle(style: String, animated: Bool) throws {
    MainActor.assumeIsolated {
      StatusBarAppearance.setStyle(style, animated: animated)
    }
  }

  func setStatusBarHidden(hidden: Bool) throws {
    MainActor.assumeIsolated {
      StatusBarAppearance.setHidden(hidden)
    }
  }

  func setTabBarAppearance(appearance: NativeTabBarAppearance) throws {
    MainActor.assumeIsolated {
      TabBarStyling.apply(appearance)
    }
  }

  // MARK: Keychain

  func secureGetItem(key: String) throws -> String? {
    return try Keychain.get(key: key)
  }

  func secureSetItem(key: String, value: String, accessible: Double) throws {
    try Keychain.set(key: key, value: value, accessible: Int(accessible))
  }

  func secureDeleteItem(key: String) throws {
    try Keychain.delete(key: key)
  }

  // MARK: Permissions

  func requestMediaLibraryPermission() throws -> any Promise<NativePermissionResponse> {
    let promise: any Promise<NativePermissionResponse> = .pending()
    PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
      DispatchQueue.main.async {
        promise.resolve(result: Self.photoPermission(status))
      }
    }
    return promise
  }

  func getMediaLibraryPermission() throws -> NativePermissionResponse {
    return Self.photoPermission(PHPhotoLibrary.authorizationStatus(for: .readWrite))
  }

  func requestCameraPermission() throws -> any Promise<NativePermissionResponse> {
    let promise: any Promise<NativePermissionResponse> = .pending()
    AVCaptureDevice.requestAccess(for: .video) { _ in
      DispatchQueue.main.async {
        promise.resolve(result: Self.cameraPermission(AVCaptureDevice.authorizationStatus(for: .video)))
      }
    }
    return promise
  }

  func getCameraPermission() throws -> NativePermissionResponse {
    return Self.cameraPermission(AVCaptureDevice.authorizationStatus(for: .video))
  }

  private static func photoPermission(_ status: PHAuthorizationStatus) -> NativePermissionResponse {
    switch status {
    case .authorized:
      return NativePermissionResponse(status: "granted", granted: true, canAskAgain: true, accessPrivileges: "all")
    case .limited:
      return NativePermissionResponse(status: "granted", granted: true, canAskAgain: true, accessPrivileges: "limited")
    case .notDetermined:
      return NativePermissionResponse(status: "undetermined", granted: false, canAskAgain: true, accessPrivileges: "none")
    default:
      return NativePermissionResponse(status: "denied", granted: false, canAskAgain: false, accessPrivileges: "none")
    }
  }

  private static func cameraPermission(_ status: AVAuthorizationStatus) -> NativePermissionResponse {
    switch status {
    case .authorized:
      return NativePermissionResponse(status: "granted", granted: true, canAskAgain: true, accessPrivileges: nil)
    case .notDetermined:
      return NativePermissionResponse(status: "undetermined", granted: false, canAskAgain: true, accessPrivileges: nil)
    default:
      return NativePermissionResponse(status: "denied", granted: false, canAskAgain: false, accessPrivileges: nil)
    }
  }

  // MARK: Image picker

  func launchImageLibrary(options: NativePickerOptions) throws -> any Promise<NativePickerResult> {
    return launchPicker(options: options, camera: false)
  }

  func launchCamera(options: NativePickerOptions) throws -> any Promise<NativePickerResult> {
    return launchPicker(options: options, camera: true)
  }

  private func launchPicker(options: NativePickerOptions, camera: Bool) -> any Promise<NativePickerResult> {
    let promise: any Promise<NativePickerResult> = .pending()
    MainActor.assumeIsolated {
      guard let presenter = TopViewController.find() else {
        promise.reject(error: RuntimeError("No view controller to present from"))
        return
      }
      let picker = MediaPicker(options: options) { [weak self] result in
        self?.activePicker = nil
        switch result {
        case .success(let value): promise.resolve(result: value)
        case .failure(let error): promise.reject(error: error)
        }
      }
      activePicker = picker
      do {
        if camera {
          try picker.presentCamera(from: presenter)
        } else {
          picker.presentLibrary(from: presenter)
        }
      } catch {
        activePicker = nil
        promise.reject(error: error)
      }
    }
    return promise
  }

  // MARK: Files

  func getFileInfo(uri: String) throws -> NativeFileInfo {
    let url = FileURLs.url(from: uri)
    var isDirectory: ObjCBool = false
    guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory) else {
      return NativeFileInfo(exists: false, isDirectory: false, size: 0, modificationTime: 0, uri: uri)
    }
    let attributes = try FileManager.default.attributesOfItem(atPath: url.path)
    let size = (attributes[.size] as? NSNumber)?.doubleValue ?? 0
    let modified = (attributes[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
    return NativeFileInfo(exists: true, isDirectory: isDirectory.boolValue, size: size, modificationTime: modified, uri: url.absoluteString)
  }

  // MARK: Video thumbnails

  func getVideoThumbnail(uri: String, timeMs: Double, quality: Double) throws -> any Promise<NativeThumbnail> {
    return .async {
      let url = FileURLs.url(from: uri)
      let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
      generator.appliesPreferredTrackTransform = true
      generator.requestedTimeToleranceBefore = .zero
      generator.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 10)
      let time = CMTime(value: CMTimeValue(max(0, timeMs)), timescale: 1000)
      let (cgImage, _) = try await generator.image(at: time)
      let image = UIImage(cgImage: cgImage)
      guard let data = image.jpegData(compressionQuality: CGFloat(min(max(quality, 0), 1))) else {
        throw RuntimeError("Could not encode the video thumbnail.")
      }
      let destination = try FileURLs.cacheFile(directory: "VideoThumbnails", extension: "jpg")
      try data.write(to: destination)
      return NativeThumbnail(uri: destination.absoluteString, width: Double(cgImage.width), height: Double(cgImage.height))
    }
  }
}

enum FileURLs {
  static func url(from uri: String) -> URL {
    if uri.hasPrefix("/") {
      return URL(fileURLWithPath: uri)
    }
    return URL(string: uri) ?? URL(fileURLWithPath: uri)
  }

  static func cacheFile(directory: String, extension ext: String) throws -> URL {
    let caches = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    let folder = caches.appendingPathComponent(directory, isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder.appendingPathComponent("\(UUID().uuidString).\(ext)")
  }
}

enum TopViewController {
  @MainActor
  static func find() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let window = scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? scenes.first?.windows.first
    var top = window?.rootViewController
    while let presented = top?.presentedViewController, presented.isBeingDismissed == false {
      top = presented
    }
    return top
  }
}
