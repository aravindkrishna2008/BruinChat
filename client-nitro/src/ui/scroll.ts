import { useEffect, useLayoutEffect, useRef } from 'react'
import type { NativeScrollMetrics } from 'app-bchatnative'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { bchatNative } from './native'

export interface NativeScrollPoint { x: number; y: number }
export interface NativeScrollSize { width: number; height: number }
export interface NativeScrollRectangle { top: number; left: number; bottom: number; right: number }

/** React Native's scroll event payload. */
export interface NativeScrollEvent {
  contentOffset: NativeScrollPoint
  contentSize: NativeScrollSize
  layoutMeasurement: NativeScrollSize
  contentInset: NativeScrollRectangle
  zoomScale: number
}

export interface NativeSyntheticEvent<T> {
  nativeEvent: T
}

export function toScrollEvent(metrics: NativeScrollMetrics): NativeSyntheticEvent<NativeScrollEvent> {
  return {
    nativeEvent: {
      contentOffset: { x: metrics.x, y: metrics.y },
      contentSize: { width: metrics.contentWidth, height: metrics.contentHeight },
      layoutMeasurement: { width: metrics.layoutWidth, height: metrics.layoutHeight },
      contentInset: { top: metrics.insetTop, left: metrics.insetLeft, bottom: metrics.insetBottom, right: metrics.insetRight },
      zoomScale: 1,
    },
  }
}

export interface ScrollBehaviorOptions {
  scrollEnabled?: boolean
  bounces?: boolean
  pagingEnabled?: boolean
  keyboardDismissMode?: 'none' | 'on-drag' | 'interactive'
  /** React Native's default is `never`: a tap while the keyboard is up only dismisses it. */
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled' | boolean
  /** React Native's iOS default is `never`. */
  contentInsetAdjustmentBehavior?: 'automatic' | 'scrollableAxes' | 'never' | 'always'
  scrollEventThrottle?: number
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  onContentSizeChange?: (width: number, height: number) => void
  /** Internal: every metrics update, unthrottled. */
  onMetrics?: (metrics: NativeScrollMetrics) => void
}

/**
 * Applies RN scroll props NitroUI lacks to the UIScrollView inside `getNative()` (the view itself
 * or its first scrolling descendant, which covers List): options, onScroll and onContentSizeChange.
 */
export function useScrollBehavior(getNative: () => NativeView | null, options: ScrollBehaviorOptions) {
  const { scrollEnabled = true, bounces = true, pagingEnabled = false, keyboardDismissMode = 'none', contentInsetAdjustmentBehavior = 'never' } = options
  const persistTaps = persistTapsMode(options.keyboardShouldPersistTaps)
  const latest = useRef(options)
  latest.current = options

  useLayoutEffect(() => {
    const view = getNative()
    if (!view) return
    const apply = () => {
      const current = getNative()
      if (current) bchatNative().setScrollOptions(current, scrollEnabled, bounces, pagingEnabled, keyboardDismissMode, contentInsetAdjustmentBehavior, persistTaps)
    }
    apply()
    // List creates its collection view during the first commit, so apply again on the next frame.
    const frame = requestAnimationFrame(apply)
    return () => cancelAnimationFrame(frame)
  }, [getNative, scrollEnabled, bounces, pagingEnabled, keyboardDismissMode, contentInsetAdjustmentBehavior, persistTaps])

  const wantsEvents = options.onScroll !== undefined || options.onContentSizeChange !== undefined || options.onMetrics !== undefined
  useEffect(() => {
    if (!wantsEvents) return
    let id: number | undefined
    let lastEmit = 0
    let lastWidth = -1
    let lastHeight = -1
    let lastX = Number.NaN
    let lastY = Number.NaN
    const attach = () => {
      const view = getNative()
      if (!view || id !== undefined) return
      id = bchatNative().observeScroll(view, (metrics) => {
        const current = latest.current
        current.onMetrics?.(metrics)
        if (metrics.contentWidth !== lastWidth || metrics.contentHeight !== lastHeight) {
          lastWidth = metrics.contentWidth
          lastHeight = metrics.contentHeight
          current.onContentSizeChange?.(metrics.contentWidth, metrics.contentHeight)
        }
        if (metrics.x === lastX && metrics.y === lastY) return
        lastX = metrics.x
        lastY = metrics.y
        if (!current.onScroll) return
        const now = Date.now()
        const throttle = current.scrollEventThrottle ?? 0
        if (throttle > 0 && now - lastEmit < throttle) return
        lastEmit = now
        current.onScroll(toScrollEvent(metrics))
      })
    }
    // List creates its collection view during the first commit, so retry once on the next frame.
    attach()
    const frame = id === undefined ? requestAnimationFrame(attach) : undefined
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (id !== undefined) bchatNative().unobserveScroll(id)
    }
  }, [getNative, wantsEvents])
}

function persistTapsMode(value: ScrollBehaviorOptions['keyboardShouldPersistTaps']): 'always' | 'never' | 'handled' {
  if (value === true) return 'always'
  if (value === 'always' || value === 'handled') return value
  return 'never'
}

export function scrollTo(view: NativeView | null, x: number, y: number, animated: boolean) {
  if (view) bchatNative().scrollTo(view, x, y, animated)
}

export function scrollMetrics(view: NativeView | null): NativeScrollMetrics | undefined {
  if (!view) return undefined
  try {
    return bchatNative().getScrollMetrics(view)
  } catch {
    return undefined
  }
}
