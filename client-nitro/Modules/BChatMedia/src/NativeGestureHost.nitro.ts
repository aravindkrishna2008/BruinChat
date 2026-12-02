import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeGestureHost'

/**
 * A container with the recognizers NitroUI lacks. States are GestureRecognizerState values;
 * points are in this view's coordinates.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeGestureHost' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridNativeGestureHost' } })
export declare class NativeGestureHost extends View {
  public constructor()
  /** React Native's pointerEvents="box-none": touches go to the children, never to this view. */
  passesTouchesThrough: boolean
  /** A pinch that recognizes together with the pans attached to this view. */
  pinchEnabled: boolean
  /** `scale` is relative to where the pinch began. */
  onPinch?: (state: number, scale: number, focalX: number, focalY: number) => void
  /** A touch that begins on touch down and follows the finger until it lifts. */
  touchEnabled: boolean
  onTouch?: (state: number, x: number, y: number) => void
}
