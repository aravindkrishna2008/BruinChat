import { bchatMedia, bchatNative } from './native'
import type { ViewHandle } from './View'

export type PanDirection = 'left' | 'right' | 'horizontal' | 'vertical'

/**
 * Lets the pan recognizers already attached to `view` begin only for drags along `direction`
 * whose main-axis movement exceeds `ratio` times the cross-axis movement, like a PanResponder's
 * onMoveShouldSetPanResponderCapture. Other drags fail the pan, so an enclosing List or ScrollView
 * keeps scrolling. Call it after the view has mounted with its `gestureRecognizers`.
 */
export function constrainPanGestures(view: ViewHandle | null, direction: PanDirection, ratio = 1): void {
  const native = view?.native
  if (native) bchatNative().constrainPanGestures(native, direction, ratio)
}

/**
 * Lets the pan recognizers attached to `view` begin only for a downward drag (more than `ratio`
 * times as far down as sideways) while the scroll views inside are at their top, which then wait
 * for the pan to decline, like a PanResponder that captures "swipe down to close".
 */
export function constrainPanToSwipeDown(view: ViewHandle | null, ratio = 1): void {
  const native = view?.native
  if (native) bchatMedia().constrainPanToSwipeDown(native, ratio)
}
