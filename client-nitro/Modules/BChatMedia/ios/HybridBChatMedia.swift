internal import AVFoundation
internal import NitroModules
internal import NitroUIRenderer

final class HybridBChatMedia: HybridBChatMediaSpec {
  func releaseAudio() throws -> any Promise<Void> {
    return .async {
      await MainActor.run { AudioSession.release() }
    }
  }

  func getVideoDuration(uri: String) throws -> any Promise<Double> {
    return .async {
      let url = uri.hasPrefix("/") ? URL(fileURLWithPath: uri) : (URL(string: uri) ?? URL(fileURLWithPath: uri))
      let duration = try await AVURLAsset(url: url).load(.duration)
      let ms = CMTimeGetSeconds(duration) * 1000
      guard ms.isFinite, ms > 0 else { throw RuntimeError("Unknown video duration: \(uri)") }
      return ms
    }
  }
}

extension HybridBChatMedia {
  func constrainPanToSwipeDown(view: any HybridViewSpec, ratio: Double) throws {
    MainActor.assumeIsolated { SwipeDownConstraint.install(on: view, ratio: ratio) }
  }
}
