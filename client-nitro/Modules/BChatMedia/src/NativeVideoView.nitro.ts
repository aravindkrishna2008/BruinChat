import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeVideoView'

/** An AVPlayerLayer-backed video, without controls. Times are in milliseconds. */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeVideoView' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridNativeVideoView' } })
export declare class NativeVideoView extends View {
  public constructor()
  /** A remote or file:// URL. */
  source: string
  paused: boolean
  muted: boolean
  /** Starts over at the end. */
  loop: boolean
  /** `contain` or `cover`. */
  contentFit: string
  /** Seconds between onTimeUpdate calls; 0 stops them. */
  timeUpdateInterval: number

  readonly currentTime: number
  /** 0 until the video has loaded. */
  readonly duration: number
  /** Seeks exactly, like expo-video's currentTime setter. */
  seek(ms: number): void

  /** `loading`, `readyToPlay` or `error`, with the length once known. */
  onStatusChange?: (status: string, duration: number) => void
  onPlayingChange?: (playing: boolean) => void
  onTimeUpdate?: (position: number) => void
  /** The first frame is on screen. */
  onFirstFrame?: () => void
}
