import {
  createElement, isValidElement, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState,
  type ComponentType, type ReactElement, type ReactNode, type Ref,
} from 'react'
import { createListDataSource, List, View as NView, type ListItem, type ListRenderers, type ViewRef } from 'nitro-ui-renderer'
import type { NativeScrollMetrics } from 'app-bchatnative'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { convertStyle, flattenStyle, type AnyStyle, type StyleProp, type ViewStyle } from './styles'
import { useOnLayout, View, type IgnoredViewProps, type LayoutChangeEvent } from './View'
import { scrollMetrics, scrollTo, useScrollBehavior, type NativeScrollEvent, type NativeSyntheticEvent } from './scroll'
import type { RefreshControlProps } from './RefreshControl'
import { takeLayoutAnimation } from './LayoutAnimation'

export interface ListRenderItemInfo<T> {
  item: T
  index: number
  separators: { highlight(): void; unhighlight(): void; updateProps(select: string, props: object): void }
}
export type ListRenderItem<T> = (info: ListRenderItemInfo<T>) => ReactElement | null

type ListComponent = ComponentType<object> | ReactElement | null | undefined

export interface FlatListHandle {
  readonly native: NativeView | null
  scrollToOffset(params: { offset: number; animated?: boolean }): void
  scrollToIndex(params: { index: number; animated?: boolean; viewPosition?: number; viewOffset?: number }): void
  scrollToItem(params: { item: unknown; animated?: boolean; viewPosition?: number }): void
  scrollToEnd(params?: { animated?: boolean }): void
  flashScrollIndicators(): void
}

export interface FlatListProps<T> extends IgnoredViewProps {
  data: readonly T[] | null | undefined
  renderItem: ListRenderItem<T> | null | undefined
  keyExtractor?: (item: T, index: number) => string
  extraData?: unknown
  horizontal?: boolean | null
  inverted?: boolean | null
  style?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
  ListHeaderComponent?: ListComponent
  ListFooterComponent?: ListComponent
  ListEmptyComponent?: ListComponent
  ItemSeparatorComponent?: ComponentType<object> | null
  refreshControl?: ReactElement<RefreshControlProps> | null
  refreshing?: boolean | null
  onRefresh?: (() => void) | null
  onEndReached?: ((info: { distanceFromEnd: number }) => void) | null
  onEndReachedThreshold?: number | null
  /** Called when scrollToIndex gets an index outside the data, as averageItemLength is not known. */
  onScrollToIndexFailed?: (info: { index: number; highestMeasuredFrameIndex: number; averageItemLength: number }) => void
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  scrollEventThrottle?: number
  onContentSizeChange?: (width: number, height: number) => void
  onLayout?: (event: LayoutChangeEvent) => void
  getItemLayout?: (data: ArrayLike<T> | null | undefined, index: number) => { length: number; offset: number; index: number }
  showsVerticalScrollIndicator?: boolean
  showsHorizontalScrollIndicator?: boolean
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled' | boolean
  keyboardDismissMode?: 'none' | 'on-drag' | 'interactive'
  scrollEnabled?: boolean
  bounces?: boolean
  pagingEnabled?: boolean
  /** NitroUI extension: the initial size of an unmeasured row, in points. */
  estimatedItemSize?: number
  initialNumToRender?: number
  maxToRenderPerBatch?: number
  windowSize?: number
  removeClippedSubviews?: boolean
  persistentScrollbar?: boolean
  overScrollMode?: string
  ref?: Ref<FlatListHandle>
}

type Rows<T> = {
  header: null
  item: { item: T; index: number }
  footer: null
  empty: null
}

/**
 * UIKit's flow layout does not record a self-sized row whose measured size equals the current
 * estimate, so that row later takes the running-average estimate and leaves gaps. Half a point can
 * never equal a pixel-aligned height on 2x or 3x screens.
 */
const DEFAULT_ESTIMATED_ITEM_SIZE = 44.5

const noSeparators = { highlight() {}, unhighlight() {}, updateProps() {} }

function renderComponent(component: ListComponent): ReactNode {
  if (!component) return null
  if (isValidElement(component)) return component
  return createElement(component as ComponentType<object>)
}

function defaultKey(item: unknown, index: number): string {
  if (item && typeof item === 'object') {
    const record = item as { key?: unknown; id?: unknown }
    if (typeof record.key === 'string') return record.key
    if (typeof record.id === 'string' || typeof record.id === 'number') return String(record.id)
  }
  return String(index)
}

function contentPaddingOf(style: AnyStyle) {
  const pick = (side: 'Top' | 'Right' | 'Bottom' | 'Left') => {
    const axis = side === 'Top' || side === 'Bottom' ? style.paddingVertical : style.paddingHorizontal
    const value = style[`padding${side}`] ?? axis ?? style.padding
    return typeof value === 'number' ? value : 0
  }
  return { top: pick('Top'), right: pick('Right'), bottom: pick('Bottom'), left: pick('Left') }
}

/** Rows flip back upright inside an inverted list. */
const upright = { transform: [{ scaleY: -1 }] } as const
const uprightHorizontal = { transform: [{ scaleX: -1 }] } as const

/**
 * React Native's FlatList on NitroUI's recycling List. `inverted` flips the list and each row
 * (as React Native does), and onScroll, onEndReached and the scroll methods read the native
 * UICollectionView. contentContainerStyle contributes its padding only.
 */
export type FlatList<_ItemT = unknown> = FlatListHandle

export function FlatList<T>(props: FlatListProps<T>) {
  const {
    data, renderItem, keyExtractor, extraData, horizontal, inverted, style, contentContainerStyle, ListHeaderComponent,
    ListFooterComponent, ListEmptyComponent, ItemSeparatorComponent, refreshControl, refreshing, onRefresh, onEndReached,
    onEndReachedThreshold, onScroll, scrollEventThrottle, onContentSizeChange, onLayout, getItemLayout,
    showsVerticalScrollIndicator, showsHorizontalScrollIndicator, keyboardDismissMode, keyboardShouldPersistTaps, scrollEnabled, bounces,
    pagingEnabled, estimatedItemSize, onScrollToIndexFailed, ref,
  } = props
  const [source] = useState(() => createListDataSource<Rows<T>>({
    isContentEqualByType: {
      header: () => true,
      footer: () => true,
      empty: () => true,
      item: (a, b) => a.data.item === b.data.item && a.data.index === b.data.index,
    },
  }))
  const wrapperRef = useRef<ViewRef | null>(null)
  const getNative = useCallback(() => wrapperRef.current as unknown as NativeView | null, [])
  const [anchor, setAnchor] = useState<{ key: string; alignment: number } | undefined>(undefined)
  const anchored = useRef(false)
  anchored.current = anchor !== undefined
  /** A held anchor re-pins the list on every layout, so it must be removed before an offset scroll. */
  const scrollFree = (x: number, y: number, animated: boolean) => {
    if (!anchored.current) {
      scrollTo(getNative(), x, y, animated)
      return
    }
    anchored.current = false
    setAnchor(undefined)
    requestAnimationFrame(() => scrollTo(getNative(), x, y, animated))
  }
  const keys = useRef<string[]>([])

  const hasHeader = ListHeaderComponent != null
  const hasFooter = ListFooterComponent != null
  const isEmpty = !data || data.length === 0
  const hasEmpty = isEmpty && ListEmptyComponent != null

  useLayoutEffect(() => {
    const items: ListItem<Rows<T>>[] = []
    const seen = new Set<string>()
    const itemKeys: string[] = []
    if (hasHeader) items.push({ type: 'header', key: 'header', data: null })
    data?.forEach((item, index) => {
      let key = keyExtractor ? keyExtractor(item, index) : defaultKey(item, index)
      // React Native only warns on duplicate keys; NitroUI throws, so disambiguate.
      if (seen.has(key)) key = `${key}#${index}`
      seen.add(key)
      itemKeys.push(key)
      items.push({ type: 'item', key, data: { item, index } })
    })
    keys.current = itemKeys
    if (hasEmpty) items.push({ type: 'empty', key: 'empty', data: null })
    if (hasFooter) items.push({ type: 'footer', key: 'footer', data: null })
    source.replaceData(items, takeLayoutAnimation() !== null)
  }, [data, keyExtractor, hasHeader, hasFooter, hasEmpty, source])

  const flip = inverted ? (horizontal ? uprightHorizontal : upright) : undefined
  const wrap = (node: ReactNode) => (flip ? <View style={flip}>{node}</View> : <>{node}</>)

  const renderers = useMemo<ListRenderers<Rows<T>>>(() => ({
    header: () => wrap(renderComponent(ListHeaderComponent)),
    footer: () => wrap(renderComponent(ListFooterComponent)),
    empty: () => wrap(renderComponent(ListEmptyComponent)),
    item: ({ item: row }) => {
      const element = renderItem?.({ item: row.data.item, index: row.data.index, separators: noSeparators }) ?? null
      const separator = ItemSeparatorComponent && row.data.index < (data?.length ?? 0) - 1 ? createElement(ItemSeparatorComponent) : null
      return wrap(<>{element}{separator}</>)
    },
  }), [renderItem, extraData, ListHeaderComponent, ListFooterComponent, ListEmptyComponent, ItemSeparatorComponent, flip, data?.length])

  // onEndReached fires once per data length while the trailing edge is within the threshold, and
  // re-arms when the user scrolls back out. Estimated row sizes make content length unstable.
  const endState = useRef({ firedForCount: -1 })
  const itemCount = data?.length ?? 0
  const onMetrics = useCallback((metrics: NativeScrollMetrics) => {
    if (!onEndReached) return
    const length = horizontal ? metrics.contentWidth : metrics.contentHeight
    const visible = horizontal ? metrics.layoutWidth : metrics.layoutHeight
    const offset = horizontal ? metrics.x : metrics.y
    if (length <= 0 || visible <= 0) return
    const distanceFromEnd = length - visible - offset
    const threshold = (onEndReachedThreshold ?? 0.5) * visible
    if (distanceFromEnd > threshold) {
      endState.current.firedForCount = -1
      return
    }
    if (endState.current.firedForCount === itemCount) return
    endState.current.firedForCount = itemCount
    onEndReached({ distanceFromEnd })
  }, [onEndReached, onEndReachedThreshold, horizontal, itemCount])

  useScrollBehavior(getNative, {
    scrollEnabled, bounces, pagingEnabled, keyboardDismissMode, keyboardShouldPersistTaps, scrollEventThrottle, onScroll,
    onContentSizeChange, onMetrics: onEndReached ? onMetrics : undefined,
  })
  useOnLayout(onLayout, () => wrapperRef.current)

  const indexOffset = (index: number, viewPosition: number, viewOffset: number): number | undefined => {
    const metrics = scrollMetrics(getNative())
    if (!metrics) return undefined
    const visible = horizontal ? metrics.layoutWidth : metrics.layoutHeight
    if (getItemLayout) {
      const frame = getItemLayout(data, index)
      return frame.offset - viewPosition * (visible - frame.length) - viewOffset
    }
    return undefined
  }

  useImperativeHandle(ref, () => ({
    get native() { return getNative() },
    scrollToOffset({ offset, animated = true }) {
      scrollFree(horizontal ? offset : 0, horizontal ? 0 : offset, animated)
    },
    scrollToIndex({ index, animated = true, viewPosition = 0, viewOffset = 0 }) {
      const offset = indexOffset(index, viewPosition, viewOffset)
      if (offset !== undefined) {
        scrollFree(horizontal ? offset : 0, horizontal ? 0 : offset, animated)
        return
      }
      const key = keys.current[index]
      if (key === undefined) {
        onScrollToIndexFailed?.({ index, highestMeasuredFrameIndex: keys.current.length - 1, averageItemLength: estimatedItemSize ?? DEFAULT_ESTIMATED_ITEM_SIZE })
        return
      }
      // Without getItemLayout, let the native list align the row (it holds until the user drags).
      const alignment = inverted ? 1 - viewPosition : viewPosition
      setAnchor(undefined)
      requestAnimationFrame(() => setAnchor({ key, alignment }))
    },
    scrollToItem({ item, animated = true, viewPosition = 0 }) {
      const index = data?.indexOf(item as T) ?? -1
      if (index >= 0) this.scrollToIndex({ index, animated, viewPosition })
    },
    scrollToEnd({ animated = true } = {}) {
      const metrics = scrollMetrics(getNative())
      if (!metrics) return
      scrollFree(horizontal ? metrics.contentWidth : 0, horizontal ? 0 : metrics.contentHeight, animated)
    },
    flashScrollIndicators() {},
  }), [data, horizontal, inverted, getItemLayout, onScrollToIndexFailed, estimatedItemSize])

  const outer = convertStyle(style as StyleProp<AnyStyle>)
  const padding = contentPaddingOf(flattenStyle(contentContainerStyle as StyleProp<AnyStyle>))
  const refresh = refreshControl?.props ?? (onRefresh ? { refreshing: refreshing ?? false, onRefresh } : undefined)
  const listTransform = inverted ? (horizontal ? { scaleX: -1 } : { scaleY: -1 }) : undefined

  return (
    <NView
      ref={wrapperRef}
      layout={{ flexGrow: 1, flexShrink: 1, ...outer.layout, overflow: 'hidden' }}
      style={outer.style}
    >
      <List
        dataSource={source}
        renderers={renderers}
        horizontal={horizontal ?? false}
        estimatedItemSize={estimatedItemSize ?? DEFAULT_ESTIMATED_ITEM_SIZE}
        anchorItem={anchor ? { type: 'item', key: anchor.key, alignment: anchor.alignment } : undefined}
        contentPadding={inverted ? flipPadding(padding, horizontal ?? false) : padding}
        refreshControl={refresh && refresh.onRefresh ? {
          refreshing: refresh.refreshing,
          onRefresh: refresh.onRefresh,
          tintColor: refresh.tintColor,
          progressViewOffset: refresh.progressViewOffset,
        } : undefined}
        showsVerticalScrollIndicator={showsVerticalScrollIndicator}
        showsHorizontalScrollIndicator={showsHorizontalScrollIndicator}
        layout={{ flex: 1 }}
        style={listTransform}
      />
    </NView>
  )
}

function flipPadding(padding: { top: number; right: number; bottom: number; left: number }, horizontal: boolean) {
  return horizontal
    ? { ...padding, left: padding.right, right: padding.left }
    : { ...padding, top: padding.bottom, bottom: padding.top }
}
