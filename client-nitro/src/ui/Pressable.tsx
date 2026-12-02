import { useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { AnimationCurve, GestureRecognizerState, LongPressGestureRecognizer, TapGestureRecognizer } from 'nitro-ui-renderer'
import { View, type GestureRecognizer, type ViewHandle, type ViewProps } from './View'
import { flattenStyle, type StyleProp, type ViewStyle } from './styles'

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

/** How long a tap shows its pressed state, since NitroUI reports taps on release. */
const TAP_FEEDBACK_MS = 120

/**
 * Tap and long-press recognizers wired to the latest handlers. `onPressedChange` reports the
 * pressed state: for a tap it flashes on release; for a long press it lasts while held.
 * UIKit lets only one of the recognizers on a view win, so a long press suppresses the tap.
 */
export function usePressRecognizers(
  handlers: Handlers,
  delayLongPress: number | undefined,
  onPressedChange: (pressed: boolean) => void,
): GestureRecognizer[] {
  const latest = useRef({ handlers, onPressedChange })
  latest.current = { handlers, onPressedChange }
  return useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = () => {
      const { handlers: h, onPressedChange: report } = latest.current
      if (h.disabled) return
      h.onPressIn?.()
      report(true)
      h.onPress?.()
      setTimeout(() => {
        latest.current.onPressedChange(false)
        latest.current.handlers.onPressOut?.()
      }, TAP_FEEDBACK_MS)
    }
    const long = new LongPressGestureRecognizer()
    long.minimumPressDuration = (delayLongPress ?? 500) / 1000
    long.onLongPress = (recognizer) => {
      const { handlers: h, onPressedChange: report } = latest.current
      if (h.disabled) return
      if (recognizer.state === GestureRecognizerState.Began) {
        h.onPressIn?.()
        report(true)
        if (h.onLongPress) h.onLongPress()
        else h.onPress?.()
      } else if (recognizer.state >= GestureRecognizerState.Ended) {
        report(false)
        h.onPressOut?.()
      }
    }
    return [tap, long]
  }, [delayLongPress])
}

/** React Native's Pressable: style and children may be functions of `{ pressed }`. */
export function Pressable(props: PressableProps) {
  const { style, children, onPress, onLongPress, onPressIn, onPressOut, disabled, delayLongPress, ...rest } = props
  const [pressed, setPressed] = useState(false)
  const recognizers = usePressRecognizers({ onPress, onLongPress, onPressIn, onPressOut, disabled }, delayLongPress, setPressed)
  const state = { pressed }
  return (
    <View {...rest} style={typeof style === 'function' ? style(state) : style} gestureRecognizers={recognizers}>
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
  const recognizers = usePressRecognizers({ onPress, onLongPress, onPressIn, onPressOut, disabled }, delayLongPress, (pressed) => {
    const view = handle.current?.native
    if (!view) return
    const target = pressed ? activeOpacity : restOpacity
    view.animate(pressed ? 0.05 : 0.15, AnimationCurve.EaseInOut, () => { view.opacity = target }).startAnimation()
  })
  return (
    <View
      {...rest}
      ref={(value) => {
        handle.current = value
        if (typeof ref === 'function') ref(value)
        else if (ref) (ref as { current: ViewHandle | null }).current = value
      }}
      gestureRecognizers={recognizers}
    />
  )
}
