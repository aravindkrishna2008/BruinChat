import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/BChatMedia'

/** Video services for the chat's media viewer. */
@iOS({ language: 'swift', implementation: { className: 'HybridBChatMedia' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridBChatMedia' } })
export declare class BChatMedia extends HybridObject {
  public constructor()
  /**
   * Deactivates the app's audio session and tells other apps they can resume, so music a video
   * paused starts again. Resolves either way; it fails quietly while something is still playing.
   */
  releaseAudio(): Promise<void>
  /** A video's length in milliseconds, read from its metadata without playing it. */
  getVideoDuration(uri: string): Promise<number>
  /**
   * Lets the pan recognizers attached to `view` begin only for a downward drag (more than `ratio`
   * times as far down as sideways) while every scroll view inside `view` is scrolled to its top,
   * and makes those scroll views wait for the pans to fail first. Call it after both have mounted.
   */
  constrainPanToSwipeDown(view: View, ratio: number): void
}
