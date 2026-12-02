import type { ReactNode } from 'react'
import { BlurHost } from 'app-bchatnative'
import { convertStyle, type AnyStyle, type StyleProp, type ViewStyle } from './styles'
import type { IgnoredViewProps } from './View'

export type BlurTint = 'light' | 'dark' | 'default' | 'extraLight' | 'regular' | 'prominent'
  | 'systemUltraThinMaterial' | 'systemThinMaterial' | 'systemMaterial' | 'systemThickMaterial' | 'systemChromeMaterial'

export interface BlurViewProps extends IgnoredViewProps {
  /** 0 to 100, as in expo-blur. */
  intensity?: number
  tint?: BlurTint
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}

/** expo-blur's BlurView: a UIVisualEffectView whose blur strength follows `intensity`. */
export function BlurView(props: BlurViewProps) {
  const { intensity = 50, tint = 'default', style, children } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  return (
    <BlurHost layout={converted.layout} style={converted.shared} intensity={intensity} tint={tint}>
      {children}
    </BlurHost>
  )
}
