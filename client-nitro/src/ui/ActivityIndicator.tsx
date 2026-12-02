import { ActivityIndicatorHost } from 'app-bchatnative'
import { convertStyle, type AnyStyle, type StyleProp, type ViewStyle } from './styles'
import type { IgnoredViewProps } from './View'

export interface ActivityIndicatorProps extends IgnoredViewProps {
  animating?: boolean
  color?: string
  /** `small`, `large`, or a number (iOS sizes numbers as `small` below 36 points, like React Native). */
  size?: 'small' | 'large' | number
  hidesWhenStopped?: boolean
  style?: StyleProp<ViewStyle>
}

/** React Native's ActivityIndicator: a UIActivityIndicatorView (20pt small, 36pt large boxes). */
export function ActivityIndicator(props: ActivityIndicatorProps) {
  const { animating = true, color, size = 'small', hidesWhenStopped = true, style } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const kind = typeof size === 'number' ? (size >= 36 ? 'large' : 'small') : size
  const box = typeof size === 'number' ? size : kind === 'large' ? 36 : 20
  return (
    <ActivityIndicatorHost
      layout={{ width: box, height: box, alignItems: 'center', justifyContent: 'center', ...converted.layout }}
      style={converted.shared}
      animating={animating}
      hidesWhenStopped={hidesWhenStopped}
      color={color ?? '#999999'}
      size={kind}
    />
  )
}
