import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import {
  NativeMaskedView,
  View as NView,
  useRootContext,
  type LinearGradientBackground,
  type SharedViewProps,
  type StyleProps,
  type SharedStyleProps,
  type ViewRef,
} from 'nitro-ui-renderer'
import { DashedBorderHost } from 'app-bchatnative'
import { convertStyle, type AnyStyle, type ConvertedStyle, type CornerRadii, type Layout, type StyleProp, type ViewStyle } from './styles'

export type GestureRecognizer = NonNullable<SharedViewProps['gestureRecognizers']>[number]

export interface LayoutRectangle { x: number; y: number; width: number; height: number }
export interface LayoutChangeEvent { nativeEvent: { layout: LayoutRectangle } }

type MeasureCallback = (x: number, y: number, width: number, height: number, pageX: number, pageY: number) => void
type MeasureInWindowCallback = (x: number, y: number, width: number, height: number) => void

/** What a React Native `ref` on a View exposes, plus the underlying NitroUI view as `native`. */
export interface ViewHandle {
  readonly native: ViewRef | null
  measure(callback: MeasureCallback): void
  measureInWindow(callback: MeasureInWindowCallback): void
}

export function createViewHandle(getNative: () => ViewRef | null): ViewHandle {
  return {
    get native() { return getNative() },
    measure(callback) {
      const view = getNative()
      if (!view) return
      const frame = view.getFrame()
      const page = view.getFrameInWindow()
      callback(frame.x, frame.y, frame.width, frame.height, page.x, page.y)
    },
    measureInWindow(callback) {
      const view = getNative()
      if (!view) return
      const frame = view.getFrameInWindow()
      callback(frame.x, frame.y, frame.width, frame.height)
    },
  }
}

/** Accessibility and testing props React Native accepts; NitroUI 0.2.1 has no equivalent, so they are ignored. */
export interface IgnoredViewProps {
  testID?: string
  nativeID?: string
  accessible?: boolean
  accessibilityLabel?: string
  accessibilityHint?: string
  accessibilityRole?: string
  accessibilityState?: object
  accessibilityValue?: object
  accessibilityActions?: readonly object[]
  onAccessibilityAction?: (event: never) => void
  accessibilityElementsHidden?: boolean
  importantForAccessibility?: string
  accessibilityViewIsModal?: boolean
  collapsable?: boolean
  hitSlop?: number | object
  removeClippedSubviews?: boolean
  needsOffscreenAlphaCompositing?: boolean
  shouldRasterizeIOS?: boolean
  renderToHardwareTextureAndroid?: boolean
}

export interface ViewProps extends IgnoredViewProps {
  style?: StyleProp<ViewStyle>
  children?: ReactNode
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
  onLayout?: (event: LayoutChangeEvent) => void
  ref?: Ref<ViewHandle>
  /** NitroUI escape hatch: recognizers attached to the native view. */
  gestureRecognizers?: GestureRecognizer[]
  /** NitroUI escape hatch: a gradient background (used by LinearGradient). */
  gradient?: LinearGradientBackground
}

const fill: Layout = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }

/** Draws per-side borders that NitroUI cannot, as strips along the edges. */
function EdgeBorders({ edges }: { edges: NonNullable<ConvertedStyle['edges']> }) {
  return (
    <>
      {edges.top && <NView isUserInteractionEnabled={false} layout={{ position: 'absolute', top: 0, left: 0, right: 0, height: edges.top.width }} style={{ background: edges.top.color }} />}
      {edges.bottom && <NView isUserInteractionEnabled={false} layout={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: edges.bottom.width }} style={{ background: edges.bottom.color }} />}
      {edges.left && <NView isUserInteractionEnabled={false} layout={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: edges.left.width }} style={{ background: edges.left.color }} />}
      {edges.right && <NView isUserInteractionEnabled={false} layout={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: edges.right.width }} style={{ background: edges.right.color }} />}
    </>
  )
}

function DashedBorder({ dashed }: { dashed: NonNullable<ConvertedStyle['dashed']> }) {
  return (
    <DashedBorderHost
      isUserInteractionEnabled={false}
      layout={fill}
      strokeColor={dashed.color}
      lineWidth={dashed.width}
      radius={dashed.radius}
      dotted={dashed.dotted}
    />
  )
}

/** An alpha mask made of four quarters, each rounding its outer corner with its own radius. */
function CornerMask({ radii }: { radii: CornerRadii }) {
  const quarter = { position: 'absolute', width: '50%', height: '50%' } as const
  return (
    <>
      <NView layout={{ ...quarter, top: 0, left: 0 }} style={{ background: 'black', cornerRadius: radii.topLeft, maskedCorners: ['topLeft'] }} />
      <NView layout={{ ...quarter, top: 0, right: 0 }} style={{ background: 'black', cornerRadius: radii.topRight, maskedCorners: ['topRight'] }} />
      <NView layout={{ ...quarter, bottom: 0, left: 0 }} style={{ background: 'black', cornerRadius: radii.bottomLeft, maskedCorners: ['bottomLeft'] }} />
      <NView layout={{ ...quarter, bottom: 0, right: 0 }} style={{ background: 'black', cornerRadius: radii.bottomRight, maskedCorners: ['bottomRight'] }} />
    </>
  )
}

/** Fires onLayout after commits and root resizes whenever the view's frame changed. */
export function useOnLayout(onLayout: ((event: LayoutChangeEvent) => void) | undefined, getNative: () => ViewRef | null) {
  const last = useRef<LayoutRectangle | null>(null)
  const callback = useRef(onLayout)
  callback.current = onLayout
  const controller = useRootContext()
  const check = useCallback(() => {
    const view = getNative()
    if (!view || !callback.current) return
    const frame = view.getFrame()
    const previous = last.current
    if (previous && previous.x === frame.x && previous.y === frame.y && previous.width === frame.width && previous.height === frame.height) return
    last.current = { x: frame.x, y: frame.y, width: frame.width, height: frame.height }
    callback.current({ nativeEvent: { layout: last.current } })
  }, [getNative])
  useLayoutEffect(() => {
    if (onLayout) check()
  })
  useLayoutEffect(() => {
    if (!onLayout) return
    // Layout can settle after this commit (portals, list cells, text measurement).
    const frame = requestAnimationFrame(check)
    const subscription = controller.addOnSizeChangedListener(() => queueMicrotask(check))
    return () => {
      cancelAnimationFrame(frame)
      subscription.remove()
    }
  }, [controller, check, onLayout !== undefined])
}

export function splitDrawing(style: StyleProps, gradient: LinearGradientBackground | undefined): StyleProps {
  return gradient ? { ...style, background: gradient } : style
}

/** React Native's View on NitroUI: RN styles, onLayout, pointerEvents and measure refs. */
/** `useRef<View>(null)` types the ref as in React Native, where View is a class. */
export type View = ViewHandle

export function View(props: ViewProps) {
  const { style, children, pointerEvents, onLayout, ref, gestureRecognizers, gradient } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const nativeRef = useRef<ViewRef | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useImperativeHandle(ref, () => createViewHandle(getNative), [getNative])
  useOnLayout(onLayout, getNative)

  const events = pointerEvents ?? converted.pointerEvents
  const interactive = events === 'none' ? false : undefined
  const drawing = splitDrawing(converted.style, gradient)

  if (converted.corners) {
    // Differing corner radii: mask the content and draw the fill inside the mask.
    const { boxShadow: _shadow, background, borderColor: _border, ...outer } = drawing
    return (
      <NativeMaskedView
        ref={nativeRef as never}
        layout={converted.layout}
        style={outer as SharedStyleProps}
        isUserInteractionEnabled={interactive}
        gestureRecognizers={gestureRecognizers}
      >
        <NView isUserInteractionEnabled={false} layout={fill}>
          <CornerMask radii={converted.corners} />
        </NView>
        {background !== undefined && <NView isUserInteractionEnabled={false} layout={fill} style={{ background }} />}
        {children}
        {converted.edges && <EdgeBorders edges={converted.edges} />}
        {converted.dashed && <DashedBorder dashed={converted.dashed} />}
      </NativeMaskedView>
    )
  }

  return (
    <NView
      ref={nativeRef}
      layout={converted.layout}
      style={drawing}
      isUserInteractionEnabled={interactive}
      gestureRecognizers={gestureRecognizers}
    >
      {children}
      {converted.edges && <EdgeBorders edges={converted.edges} />}
        {converted.dashed && <DashedBorder dashed={converted.dashed} />}
    </NView>
  )
}
