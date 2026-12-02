internal import AVFoundation
internal import os

/// What expo-video's "auto" audio mixing does for an unmuted player: playback category, so it plays
/// with the ringer switched to silent, and an active session, which pauses other apps' music.
let mediaLog = Logger(subsystem: Bundle.main.bundleIdentifier ?? "BChatMedia", category: "BChatMedia")

@MainActor
enum AudioSession {
  static func activateForPlayback() {
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.playback, mode: .moviePlayback)
      try session.setActive(true)
      mediaLog.info("audio session active (playback)")
    } catch {
      mediaLog.error("audio session activation failed: \(error.localizedDescription, privacy: .public)")
    }
  }

  /// Gives the audio back and tells the music app it can resume. Fails quietly if something is
  /// still playing, like the Expo module.
  static func release() {
    do {
      try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
      mediaLog.info("audio session released (notifyOthersOnDeactivation)")
    } catch {
      mediaLog.info("audio session release skipped: \(error.localizedDescription, privacy: .public)")
    }
  }
}
