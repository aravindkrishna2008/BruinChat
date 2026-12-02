import { useCallback, useImperativeHandle, useRef, type ReactElement, type ReactNode, type Ref } from 'react'
import { ScrollView as NScrollView, ScrollViewContent, type ContentInsetAdjustmentBehavior } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { convertStyle, type AnyStyle, type StyleProp, type ViewStyle } from './styles'
import { useOnLayout, type IgnoredViewProps, type LayoutChangeEvent } from './View'
import { scrollMetrics, scrollTo, useScrollBehavior, type NativeScrollEvent, type NativeSyntheticEvent } from './scroll'

/** What a React Native `ref` on a ScrollView exposes. */
export interface ScrollViewHandle {
  readonly native: NativeView | null
  scrollTo(options?: { x?: number; y?: number; animated?: boolean }): void
  scrollToEnd(options?: { animated?: boolean }): void
  flashScrollIndicators(): void
}

export interface ScrollViewProps extends IgnoredViewProps {
  style?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
  children?: ReactNode
  horizontal?: boolean
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
  contentInsetAdjustmentBehavior?: ContentInsetAdjustmentBehavior
  /** Accepted for parity. UIKit already delivers taps to children while the keyboard is up. */
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled' | boolean
  keyboardDismissMode?: 'none' | 'on-drag' | 'interactive'
  scrollEnabled?: boolean
  bounces?: boolean
  alwaysBounceVertical?: boolean
  pagingEnabled?: boolean
  scrollEventThrottle?: number
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  onContentSizeChange?: (width: number, height: number) => void
  onLayout?: (event: LayoutChangeEvent) => void
  /** Not supported on ScrollView in NitroUI 0.2.1; use FlatList for pull-to-refresh. */
  refreshControl?: ReactElement
  ref?: Ref<ScrollViewHandle>
}

/**
 * React Native's ScrollView on NitroUI. Sizes like RN (flexGrow 1, flexShrink 1) instead of
 * NitroUI's flex: 1, and `horizontal` lays the content out in a row.
 */
export type ScrollView = ScrollViewHandle

export function ScrollView(props: ScrollViewProps) {
  const {
    style, contentContainerStyle, children, horizontal = false, showsVerticalScrollIndicator, showsHorizontalScrollIndicator,
    contentInsetAdjustmentBehavior, keyboardDismissMode, scrollEnabled, bounces, pagingEnabled, scrollEventThrottle, onScroll,
    onContentSizeChange, onLayout, ref,
  } = props
  const outer = convertStyle(style as StyleProp<AnyStyle>)
  const content = convertStyle(contentContainerStyle as StyleProp<AnyStyle>)
  const nativeRef = useRef<NativeView | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useOnLayout(onLayout, getNative as never)
  useScrollBehavior(getNative, { contentInsetAdjustmentBehavior, scrollEnabled, bounces, pagingEnabled, keyboardDismissMode, scrollEventThrottle, onScroll, onContentSizeChange })

  useImperativeHandle(ref, () => ({
    get native() { return nativeRef.current },
    scrollTo(options) {
      const metrics = scrollMetrics(nativeRef.current)
      scrollTo(nativeRef.current, options?.x ?? metrics?.x ?? 0, options?.y ?? metrics?.y ?? 0, options?.animated ?? true)
    },
    scrollToEnd(options) {
      const metrics = scrollMetrics(nativeRef.current)
      if (!metrics) return
      const x = horizontal ? metrics.contentWidth : metrics.x
      const y = horizontal ? metrics.y : metrics.contentHeight
      scrollTo(nativeRef.current, x, y, options?.animated ?? true)
    },
    flashScrollIndicators() {},
  }), [horizontal])

  return (
    <NScrollView
      // React 19 passes `ref` as a prop; NitroUI's ScrollView spreads it onto the host view.
      {...{ ref: nativeRef } as object}
      layout={{
        flex: undefined,
        flexGrow: 1,
        flexShrink: 1,
        ...outer.layout,
        flexDirection: horizontal ? 'row' : 'column',
        overflow: 'scroll',
      }}
      style={outer.shared}
      showsVerticalScrollIndicator={showsVerticalScrollIndicator}
      showsHorizontalScrollIndicator={showsHorizontalScrollIndicator}
      contentInsetAdjustmentBehavior={contentInsetAdjustmentBehavior ?? 'never'}
    >
      <ScrollViewContent
        layout={{ flexDirection: horizontal ? 'row' : 'column', flexShrink: 0, ...content.layout }}
        style={content.shared}
      >
        {children}
      </ScrollViewContent>
    </NScrollView>
  )
}
