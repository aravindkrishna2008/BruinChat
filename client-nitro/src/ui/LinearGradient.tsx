import type { ReactNode, Ref } from 'react'
import { View, type ViewHandle } from './View'
import type { StyleProp, ViewStyle } from './styles'
import type { IgnoredViewProps, LayoutChangeEvent } from './View'

type GradientPoint = { x: number; y: number } | readonly [number, number]

export interface LinearGradientProps extends IgnoredViewProps {
  colors: readonly string[]
  locations?: readonly number[] | null
  start?: GradientPoint | null
  end?: GradientPoint | null
  style?: StyleProp<ViewStyle>
  children?: ReactNode
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
  onLayout?: (event: LayoutChangeEvent) => void
  ref?: Ref<ViewHandle>
}

function point(value: GradientPoint | null | undefined) {
  if (!value) return undefined
  return Array.isArray(value) ? { x: value[0], y: value[1] } : (value as { x: number; y: number })
}

/** expo-linear-gradient's LinearGradient, drawn as a native gradient background. */
export function LinearGradient(props: LinearGradientProps) {
  const { colors, locations, start, end, ...rest } = props
  // NitroUI requires two colors; expo-linear-gradient paints a single color solid.
  const stops = colors.length === 1 ? [colors[0]!, colors[0]!] : [...colors]
  return (
    <View
      {...rest}
      gradient={stops.length >= 2 ? {
        type: 'linear-gradient',
        colors: stops,
        locations: locations ? [...locations] : undefined,
        start: point(start),
        end: point(end),
      } : undefined}
    />
  )
}
