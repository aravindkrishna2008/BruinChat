import { useKeyboardInset, useSafeAreaInsets } from 'nitro-ui-renderer'
import { View, type ViewProps } from './View'
import { flattenStyle, type StyleProp, type ViewStyle } from './styles'

export interface KeyboardAvoidingViewProps extends ViewProps {
  behavior?: 'height' | 'position' | 'padding'
  keyboardVerticalOffset?: number
  enabled?: boolean
  contentContainerStyle?: StyleProp<ViewStyle>
}

/**
 * React Native's KeyboardAvoidingView. NitroUI reports the keyboard overlap above the bottom safe
 * area; adding the bottom inset back gives the overlap with the screen edge that RN uses.
 */
export function KeyboardAvoidingView(props: KeyboardAvoidingViewProps) {
  const { behavior, keyboardVerticalOffset = 0, enabled = true, style, ...rest } = props
  const keyboard = useKeyboardInset()
  const insets = useSafeAreaInsets()
  const overlap = enabled && behavior && keyboard > 0 ? Math.max(0, keyboard + insets.bottom - keyboardVerticalOffset) : 0
  if (overlap === 0) return <View {...rest} style={style} />
  const flat = flattenStyle(style as StyleProp<ViewStyle>)
  if (behavior === 'padding') {
    const own = flat.paddingBottom ?? flat.paddingVertical ?? flat.padding ?? 0
    return <View {...rest} style={[flat, { paddingBottom: (typeof own === 'number' ? own : 0) + overlap }]} />
  }
  if (behavior === 'position') {
    return <View {...rest} style={[flat, { transform: [{ translateY: -overlap }] }]} />
  }
  // height: shrink by the overlap, as RN does with the frame height.
  return <View {...rest} style={[flat, { marginBottom: overlap }]} />
}
