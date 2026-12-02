internal import AVFoundation
internal import os
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

final class PlayerLayerView: UIView {
  override class var layerClass: AnyClass { AVPlayerLayer.self }
  var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
  var onWindowChange: ((Bool) -> Void)?

  override func didMoveToWindow() {
    super.didMoveToWindow()
    onWindowChange?(window != nil)
  }
}

/// expo-video's VideoView and player in one view: AVPlayer on an AVPlayerLayer, no controls.
/// Leaving the window (unmounting, or the modal closing) stops it and lets the item go.
final class HybridNativeVideoView: HybridNativeVideoViewSpec {
  typealias AllowedChildrenType = Never

  let view = PlayerLayerView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  private let player = AVPlayer()
  private var observations: [NSKeyValueObservation] = []
  private var itemObservations: [NSKeyValueObservation] = []
  private var timeObserver: Any?
  private var endObserver: NSObjectProtocol?
  private var wasInWindow = false
  private var firstFrameSent = false
  private var lastPlaying = false

  var onStatusChange: (any Callback<(String, Double), Void>)?
  var onPlayingChange: (any Callback<(Bool), Void>)?
  var onTimeUpdate: (any Callback<(Double), Void>)?
  var onFirstFrame: (any Callback<(), Void>)?

  override init() throws {
    try super.init()
    view.backgroundColor = .clear
    view.clipsToBounds = true
    player.automaticallyWaitsToMinimizeStalling = false
    player.preventsDisplaySleepDuringVideoPlayback = true
    view.playerLayer.player = player
    view.playerLayer.videoGravity = .resizeAspect
    observations.append(player.observe(\.timeControlStatus, options: [.new]) { [weak self] player, _ in
      DispatchQueue.main.async { self?.playingChanged(player.timeControlStatus != .paused) }
    })
    observations.append(view.playerLayer.observe(\.isReadyForDisplay, options: [.new]) { [weak self] layer, _ in
      guard layer.isReadyForDisplay else { return }
      DispatchQueue.main.async { self?.sendFirstFrame() }
    })
    view.onWindowChange = { [weak self] inWindow in self?.windowChanged(inWindow) }
  }

  deinit {
    teardown()
  }

  var source = "" {
    didSet {
      guard source != oldValue else { return }
      load()
    }
  }

  var paused = true {
    didSet { applyPaused() }
  }

  var muted = false {
    didSet { player.isMuted = muted }
  }

  var loop = false

  var contentFit = "contain" {
    didSet { view.playerLayer.videoGravity = contentFit == "cover" ? .resizeAspectFill : .resizeAspect }
  }

  var timeUpdateInterval: Double = 0 {
    didSet { installTimeObserver() }
  }

  var currentTime: Double {
    let seconds = CMTimeGetSeconds(player.currentTime())
    return seconds.isFinite ? seconds * 1000 : 0
  }

  var duration: Double {
    guard let item = player.currentItem, item.status == .readyToPlay else { return 0 }
    let seconds = CMTimeGetSeconds(item.duration)
    return seconds.isFinite ? seconds * 1000 : 0
  }

  func seek(ms: Double) throws {
    let time = CMTime(seconds: max(0, ms) / 1000, preferredTimescale: 600)
    player.seek(to: time, toleranceBefore: .zero, toleranceAfter: .zero)
  }

  private func load() {
    itemObservations.removeAll()
    if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
    endObserver = nil
    firstFrameSent = false
    guard !source.isEmpty, let url = source.hasPrefix("/") ? URL(fileURLWithPath: source) : URL(string: source) else {
      player.replaceCurrentItem(with: nil)
      return
    }
    let item = AVPlayerItem(url: url)
    itemObservations.append(item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
      DispatchQueue.main.async { self?.statusChanged(item) }
    })
    endObserver = NotificationCenter.default.addObserver(
      forName: AVPlayerItem.didPlayToEndTimeNotification, object: item, queue: .main
    ) { [weak self] _ in
      guard let self, self.loop else { return }
      self.player.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero)
      if !self.paused { self.player.play() }
    }
    player.replaceCurrentItem(with: item)
    applyPaused()
  }

  private func statusChanged(_ item: AVPlayerItem) {
    guard item === player.currentItem else { return }
    switch item.status {
    case .readyToPlay:
      onStatusChange?.callAndForget(("readyToPlay", duration))
    case .failed:
      mediaLog.error("video failed: \(item.error?.localizedDescription ?? "unknown", privacy: .public)")
      onStatusChange?.callAndForget(("error", 0))
    default:
      onStatusChange?.callAndForget(("loading", 0))
    }
  }

  private func applyPaused() {
    guard player.currentItem != nil, wasInWindow || view.window != nil else {
      player.pause()
      return
    }
    if paused {
      player.pause()
    } else {
      if !muted { MainActor.assumeIsolated { AudioSession.activateForPlayback() } }
      player.play()
    }
  }

  private func playingChanged(_ playing: Bool) {
    guard playing != lastPlaying else { return }
    lastPlaying = playing
    onPlayingChange?.callAndForget(playing)
  }

  private func sendFirstFrame() {
    guard !firstFrameSent, view.playerLayer.isReadyForDisplay else { return }
    firstFrameSent = true
    onFirstFrame?.callAndForget(())
  }

  private func installTimeObserver() {
    if let timeObserver { player.removeTimeObserver(timeObserver) }
    timeObserver = nil
    guard timeUpdateInterval > 0 else { return }
    let interval = CMTime(seconds: timeUpdateInterval, preferredTimescale: 600)
    timeObserver = player.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
      let seconds = CMTimeGetSeconds(time)
      guard let self, seconds.isFinite else { return }
      self.onTimeUpdate?.callAndForget(seconds * 1000)
    }
  }

  private func windowChanged(_ inWindow: Bool) {
    if inWindow {
      wasInWindow = true
      applyPaused()
    } else if wasInWindow {
      // Unmounted or its modal closed: stop, as releasing an expo-video player does.
      player.pause()
      player.replaceCurrentItem(with: nil)
      lastPlaying = false
    }
  }

  private func teardown() {
    observations.removeAll()
    itemObservations.removeAll()
    if let timeObserver { player.removeTimeObserver(timeObserver) }
    if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
    player.pause()
    player.replaceCurrentItem(with: nil)
  }
}
