import { SwitchHost } from 'app-bchatnative'
import { convertStyle, type AnyStyle, type StyleProp, type ViewStyle } from './styles'
import { bchatNative } from './native'
import type { IgnoredViewProps } from './View'

export interface SwitchProps extends IgnoredViewProps {
  value?: boolean
  onValueChange?: (value: boolean) => void
  disabled?: boolean
  trackColor?: { false?: string | null; true?: string | null }
  thumbColor?: string
  ios_backgroundColor?: string
  style?: StyleProp<ViewStyle>
}

let switchSize: readonly number[] | undefined

/** React Native's Switch: a controlled UISwitch at its intrinsic size. */
export function Switch(props: SwitchProps) {
  const { value = false, onValueChange, disabled = false, trackColor, thumbColor, ios_backgroundColor, style } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  switchSize ??= bchatNative().switchSize
  const [width, height] = switchSize
  return (
    <SwitchHost
      layout={{ width, height, ...converted.layout }}
      style={converted.shared}
      value={value}
      enabled={!disabled}
      onTrackColor={trackColor?.true ?? undefined}
      offTrackColor={trackColor?.false ?? ios_backgroundColor}
      thumbColor={thumbColor}
      onValueChange={onValueChange}
    />
  )
}
