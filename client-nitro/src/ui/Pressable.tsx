import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { AnimationCurve, GestureRecognizerState, LongPressGestureRecognizer, TapGestureRecognizer } from 'nitro-ui-renderer'
import { View, type GestureRecognizer, type ViewHandle, type ViewProps } from './View'
import { flattenStyle, type StyleProp, type ViewStyle } from './styles'
import { bchatNative } from './native'
import type { AccessibilityProps } from './accessibility'

export interface PressableStateCallbackType { pressed: boolean }

export interface PressableProps extends Omit<ViewProps, 'style' | 'children' | 'gestureRecognizers'> {
  onPress?: () => void
  onLongPress?: () => void
  onPressIn?: () => void
  onPressOut?: () => void
  disabled?: boolean | null
  delayLongPress?: number
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>)
  children?: ReactNode | ((state: PressableStateCallbackType) => ReactNode)
  ref?: Ref<ViewHandle>
}

type Handlers = Pick<PressableProps, 'onPress' | 'onLongPress' | 'onPressIn' | 'onPressOut' | 'disabled'>

/** React Native Pressability's minimum time a press stays visibly pressed. */
const MIN_PRESS_MS = 130

/**
 * Press handling shared by Pressable and TouchableOpacity. The pressed state starts on touch-down
 * (a native observer that never blocks the tap) and ends on release, after at least MIN_PRESS_MS,
 * or when a scroll takes the touch. onPress fires on a tap, onLongPress after `delayLongPress`.
 * UIKit lets only one of the recognizers on a view win, so a long press suppresses the tap.
 * Returns the recognizers and a ref callback for the pressable's View.
 */
export function usePressRecognizers(
  handlers: Handlers,
  delayLongPress: number | undefined,
  onPressedChange: (pressed: boolean) => void,
): { recognizers: GestureRecognizer[]; viewRef: (handle: ViewHandle | null) => void } {
  const latest = useRef({ handlers, onPressedChange })
  latest.current = { handlers, onPressedChange }
  const [native, setNative] = useState<ViewHandle['native']>(null)

  const press = useMemo(() => {
    let active = false
    let since = 0
    let release: ReturnType<typeof setTimeout> | undefined
    const pressIn = () => {
      const { handlers: h, onPressedChange: report } = latest.current
      if (release !== undefined) {
        clearTimeout(release)
        release = undefined
      }
      if (active || h.disabled) return
      active = true
      since = Date.now()
      h.onPressIn?.()
      report(true)
    }
    const pressOut = () => {
      if (!active || release !== undefined) return
      release = setTimeout(() => {
        release = undefined
        active = false
        latest.current.onPressedChange(false)
        latest.current.handlers.onPressOut?.()
      }, Math.max(0, MIN_PRESS_MS - (Date.now() - since)))
    }
    return { pressIn, pressOut }
  }, [])

  useLayoutEffect(() => {
    if (!native) return
    const id = bchatNative().observePressState(native, (pressed) => (pressed ? press.pressIn() : press.pressOut()))
    return () => bchatNative().unobservePressState(id)
  }, [native, press])

  const recognizers = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = () => {
      const h = latest.current.handlers
      if (h.disabled) return
      // A tap the touch observer missed (for example, while a scroll was decelerating) still shows feedback.
      press.pressIn()
      h.onPress?.()
      press.pressOut()
    }
    const long = new LongPressGestureRecognizer()
    long.minimumPressDuration = (delayLongPress ?? 500) / 1000
    long.onLongPress = (recognizer) => {
      const h = latest.current.handlers
      if (h.disabled) return
      if (recognizer.state === GestureRecognizerState.Began) {
        press.pressIn()
        if (h.onLongPress) h.onLongPress()
        else h.onPress?.()
      } else if (recognizer.state >= GestureRecognizerState.Ended) {
        press.pressOut()
      }
    }
    return [tap, long]
  }, [delayLongPress, press])

  const viewRef = useCallback((handle: ViewHandle | null) => setNative(handle?.native ?? null), [])
  return { recognizers, viewRef }
}

/** A stable ref callback that feeds the press observer and forwards to the caller's latest ref. */
function useForwardedRef(ref: Ref<ViewHandle> | undefined, ...own: ((value: ViewHandle | null) => void)[]) {
  const latest = useRef({ ref, own })
  latest.current = { ref, own }
  return useCallback((value: ViewHandle | null) => {
    const { ref: target, own: callbacks } = latest.current
    for (const callback of callbacks) callback(value)
    if (typeof target === 'function') target(value)
    else if (target) (target as { current: ViewHandle | null }).current = value
  }, [])
}

/** Pressables are accessibility elements unless told otherwise, and report `disabled`, as in React Native. */
function pressableAccessibility(props: AccessibilityProps, disabled: boolean | null | undefined): AccessibilityProps {
  return {
    accessible: props.accessible !== false,
    accessibilityState: disabled != null ? { ...props.accessibilityState, disabled } : props.accessibilityState,
  }
}

/** React Native's Pressable: style and children may be functions of `{ pressed }`. */
export function Pressable(props: PressableProps) {
  const { style, children, onPress, onLongPress, onPressIn, onPressOut, disabled, delayLongPress, ref, ...rest } = props
  const [pressed, setPressed] = useState(false)
  const { recognizers, viewRef } = usePressRecognizers({ onPress, onLongPress, onPressIn, onPressOut, disabled }, delayLongPress, setPressed)
  const setRef = useForwardedRef(ref, viewRef)
  const state = { pressed }
  return (
    <View
      {...rest}
      {...pressableAccessibility(rest, disabled)}
      ref={setRef}
      style={typeof style === 'function' ? style(state) : style}
      gestureRecognizers={recognizers}
    >
      {typeof children === 'function' ? children(state) : children}
    </View>
  )
}

export interface TouchableOpacityProps extends Omit<ViewProps, 'gestureRecognizers'> {
  onPress?: () => void
  onLongPress?: () => void
  onPressIn?: () => void
  onPressOut?: () => void
  disabled?: boolean | null
  activeOpacity?: number
  delayLongPress?: number
}

/** React Native's TouchableOpacity: dims to `activeOpacity` while pressed, animating natively. */
export function TouchableOpacity(props: TouchableOpacityProps) {
  const { onPress, onLongPress, onPressIn, onPressOut, disabled, activeOpacity = 0.2, delayLongPress, ref, ...rest } = props
  const handle = useRef<ViewHandle | null>(null)
  const restOpacity = flattenStyle(rest.style).opacity ?? 1
  const { recognizers, viewRef } = usePressRecognizers({ onPress, onLongPress, onPressIn, onPressOut, disabled }, delayLongPress, (pressed) => {
    const view = handle.current?.native
    if (!view) return
    const target = pressed ? activeOpacity : restOpacity
    view.animate(pressed ? 0.05 : 0.15, AnimationCurve.EaseInOut, () => { view.opacity = target }).startAnimation()
  })
  const setRef = useForwardedRef(ref, viewRef, (value) => { handle.current = value })
  return <View {...rest} {...pressableAccessibility(rest, disabled)} ref={setRef} gestureRecognizers={recognizers} />
}
