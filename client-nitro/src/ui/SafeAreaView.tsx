import { useSafeAreaInsets as useNitroSafeAreaInsets, type EdgeInsets } from 'nitro-ui-renderer'
import { View, type ViewProps } from './View'
import { flattenStyle, type StyleProp, type ViewStyle } from './styles'

export type Edge = 'top' | 'right' | 'bottom' | 'left'

export interface SafeAreaViewProps extends ViewProps {
  edges?: readonly Edge[]
  mode?: 'padding' | 'margin'
}

/** react-native-safe-area-context's hook: the closest view controller's safe area insets. */
export function useSafeAreaInsets(): EdgeInsets {
  return useNitroSafeAreaInsets()
}

const allEdges: readonly Edge[] = ['top', 'right', 'bottom', 'left']
const sides = { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' } as const

/**
 * react-native-safe-area-context's SafeAreaView: adds the insets of the listed edges to the
 * style's own padding (or margin).
 */
export function SafeAreaView(props: SafeAreaViewProps) {
  const { edges = allEdges, mode = 'padding', style, ...rest } = props
  const insets = useSafeAreaInsets()
  const flat = flattenStyle(style as StyleProp<ViewStyle>)
  const extra: Record<string, number> = {}
  for (const edge of edges) {
    const side = sides[edge]
    const vertical = edge === 'top' || edge === 'bottom'
    const own = flat[`${mode}${side}`] ?? (vertical ? flat[`${mode}Vertical`] : flat[`${mode}Horizontal`]) ?? flat[mode] ?? 0
    extra[`${mode}${side}`] = (typeof own === 'number' ? own : 0) + insets[edge]
  }
  return <View {...rest} style={[flat, extra]} />
}
