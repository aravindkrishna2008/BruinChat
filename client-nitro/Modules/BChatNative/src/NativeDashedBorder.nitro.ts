import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeDashedBorder'

/**
 * A dashed or dotted rounded-rect stroke drawn along the view's edges, as React Native draws
 * `borderStyle: 'dashed' | 'dotted'`: dashes and gaps of 3x (dotted 1x) the line width.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeDashedBorder' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridNativeDashedBorder' } })
export declare class NativeDashedBorder extends View {
  public constructor()
  /** A processColor value. */
  strokeColor: number
  lineWidth: number
  radius: number
  dotted: boolean
}
