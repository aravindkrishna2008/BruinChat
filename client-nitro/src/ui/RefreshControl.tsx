import type { ColorValue } from 'nitro-ui-renderer'

export interface RefreshControlProps {
  refreshing: boolean
  onRefresh?: () => void
  tintColor?: ColorValue
  progressViewOffset?: number
  title?: string
  colors?: string[]
}

/**
 * React Native's RefreshControl. Pass it as FlatList's `refreshControl`; FlatList reads its props
 * and drives the native List pull-to-refresh, so it renders nothing itself.
 */
export function RefreshControl(_props: RefreshControlProps) {
  return null
}
