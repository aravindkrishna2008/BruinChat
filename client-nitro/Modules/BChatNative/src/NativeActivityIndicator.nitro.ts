import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeActivityIndicator'

/** UIActivityIndicatorView. */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeActivityIndicator' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridNativeActivityIndicator' } })
export declare class NativeActivityIndicator extends View {
  public constructor()
  animating: boolean
  hidesWhenStopped: boolean
  /** 0xRRGGBBAA, or undefined for the system color. */
  color: number | undefined
  /** `small` or `large`. */
  size: string
}
