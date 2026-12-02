import { processColor, type SharedStyleProps, type BoxShadow, type ColorValue, type Corner, type FontAsset, type LinearGradientBackground, type StyleProps, type TextProps, type ViewProps } from 'nitro-ui-renderer'
import type { ImageStyleProps } from 'nitro-ui-renderer'
import { resolveFont } from './fonts'

export type Layout = NonNullable<ViewProps['layout']>
type DimensionValue = number | `${number}%` | 'auto' | undefined

type TransformEntry =
  | { translateX: number }
  | { translateY: number }
  | { scale: number }
  | { scaleX: number }
  | { scaleY: number }
  | { rotate: string | number }
  | { rotateZ: string | number }
  | { perspective: number }
  | { skewX: string }
  | { skewY: string }

/** The React Native style keys BChat uses, plus their common neighbors. */
export interface ViewStyle {
  position?: 'absolute' | 'relative' | 'static'
  top?: DimensionValue
  right?: DimensionValue
  bottom?: DimensionValue
  left?: DimensionValue
  start?: DimensionValue
  end?: DimensionValue
  inset?: DimensionValue
  flex?: number
  flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse'
  flexWrap?: 'wrap' | 'nowrap' | 'wrap-reverse'
  flexGrow?: number
  flexShrink?: number
  flexBasis?: DimensionValue
  gap?: number
  rowGap?: number
  columnGap?: number
  justifyContent?: 'flex-start' | 'flex-end' | 'center' | 'space-between' | 'space-around' | 'space-evenly'
  alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline'
  alignSelf?: 'auto' | 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline'
  alignContent?: string
  width?: DimensionValue
  height?: DimensionValue
  minWidth?: DimensionValue
  maxWidth?: DimensionValue
  minHeight?: DimensionValue
  maxHeight?: DimensionValue
  aspectRatio?: number | string
  margin?: DimensionValue
  marginHorizontal?: DimensionValue
  marginVertical?: DimensionValue
  marginTop?: DimensionValue
  marginBottom?: DimensionValue
  marginLeft?: DimensionValue
  marginRight?: DimensionValue
  marginStart?: DimensionValue
  marginEnd?: DimensionValue
  padding?: DimensionValue
  paddingHorizontal?: DimensionValue
  paddingVertical?: DimensionValue
  paddingTop?: DimensionValue
  paddingBottom?: DimensionValue
  paddingLeft?: DimensionValue
  paddingRight?: DimensionValue
  paddingStart?: DimensionValue
  paddingEnd?: DimensionValue
  overflow?: 'visible' | 'hidden' | 'scroll'
  display?: 'flex' | 'none'
  zIndex?: number
  direction?: string
  backgroundColor?: ColorValue
  opacity?: number
  borderWidth?: number
  borderTopWidth?: number
  borderBottomWidth?: number
  borderLeftWidth?: number
  borderRightWidth?: number
  borderStartWidth?: number
  borderEndWidth?: number
  borderColor?: ColorValue
  borderTopColor?: ColorValue
  borderBottomColor?: ColorValue
  borderLeftColor?: ColorValue
  borderRightColor?: ColorValue
  borderRadius?: number
  borderTopLeftRadius?: number
  borderTopRightRadius?: number
  borderBottomLeftRadius?: number
  borderBottomRightRadius?: number
  borderCurve?: 'circular' | 'continuous'
  borderStyle?: 'solid' | 'dashed' | 'dotted'
  shadowColor?: ColorValue
  shadowOpacity?: number
  shadowRadius?: number
  shadowOffset?: { width: number; height: number }
  elevation?: number
  transform?: readonly TransformEntry[]
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
}

export interface TextStyle extends ViewStyle {
  color?: ColorValue
  fontFamily?: string
  fontSize?: number
  fontWeight?: 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | number
  fontStyle?: 'normal' | 'italic'
  lineHeight?: number
  letterSpacing?: number
  textAlign?: 'auto' | 'left' | 'right' | 'center' | 'justify'
  textAlignVertical?: 'auto' | 'top' | 'bottom' | 'center'
  textDecorationLine?: 'none' | 'underline' | 'line-through' | 'underline line-through'
  textDecorationColor?: ColorValue
  textDecorationStyle?: string
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize'
  textShadowColor?: ColorValue
  textShadowOffset?: { width: number; height: number }
  textShadowRadius?: number
  includeFontPadding?: boolean
  fontVariant?: readonly string[]
  writingDirection?: string
  verticalAlign?: string
  userSelect?: string
}

export interface ImageStyle extends ViewStyle {
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center' | 'repeat'
  tintColor?: ColorValue
  overlayColor?: ColorValue
}

type Falsy = undefined | null | false | ''
interface RecursiveArray<T> extends ReadonlyArray<T | RecursiveArray<T>> {}
/** React Native's style prop: an object, a falsy value, or a (nested) array of them. */
export type StyleProp<T> = T | RecursiveArray<T | Falsy> | Falsy

export type AnyStyle = TextStyle & ImageStyle

const flattenCache = new WeakMap<object, AnyStyle>()
const EMPTY: AnyStyle = Object.freeze({}) as AnyStyle

/** Merges nested style arrays left to right, like React Native's StyleSheet.flatten. */
export function flattenStyle<T>(style: StyleProp<T>): T {
  if (!style) return EMPTY as T
  if (!Array.isArray(style)) return style as T
  const cached = flattenCache.get(style)
  if (cached) return cached as T
  const result: Record<string, unknown> = {}
  const visit = (value: unknown) => {
    if (!value) return
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry)
      return
    }
    Object.assign(result, value)
  }
  visit(style)
  flattenCache.set(style, result as AnyStyle)
  return result as T
}

export type BorderSide = { width: number; color: ColorValue }
export type CornerRadii = { topLeft: number; topRight: number; bottomLeft: number; bottomRight: number }

export interface ConvertedStyle {
  layout: Layout
  style: StyleProps
  /** `style` without gradients or shadows, for hosts other than View. */
  shared: SharedStyleProps
  /** Per-side borders that NitroUI can't draw; the View draws them as edge strips. */
  edges?: { top?: BorderSide; right?: BorderSide; bottom?: BorderSide; left?: BorderSide }
  /** A dashed or dotted border, which the View draws as a stroked overlay. */
  dashed?: { width: number; color: ColorValue; radius: number; dotted: boolean }
  /** Corner radii that differ per corner; the View masks them. */
  corners?: CornerRadii
  hidden: boolean
  pointerEvents?: ViewStyle['pointerEvents']
  text: Pick<TextProps, 'color' | 'fontSize' | 'fontWeight' | 'font' | 'lineHeight' | 'textAlign' | 'letterSpacing' | 'textDecorationLine'> & {
    textTransform?: TextStyle['textTransform']
  }
  image: ImageStyleProps
  resizeMode?: ImageStyle['resizeMode']
}

const layoutKeys = new Set<string>([
  'position', 'top', 'right', 'bottom', 'left', 'flex', 'flexDirection', 'flexWrap', 'gap', 'rowGap', 'columnGap',
  'flexShrink', 'flexGrow', 'justifyContent', 'alignItems', 'alignSelf', 'width', 'height', 'minWidth', 'maxWidth',
  'minHeight', 'maxHeight', 'margin', 'marginHorizontal', 'marginVertical', 'marginTop', 'marginBottom', 'marginLeft',
  'marginRight', 'padding', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal',
  'paddingVertical', 'overflow',
])

const fontWeights: Record<string, NonNullable<TextProps['fontWeight']>> = {
  normal: 'regular', '100': 'regular', '200': 'regular', '300': 'regular', '400': 'regular',
  '500': 'medium', '600': 'semibold', bold: 'bold', '700': 'bold', '800': 'bold', '900': 'bold',
}

function degrees(value: string | number): number {
  if (typeof value === 'number') return value
  const number = parseFloat(value)
  return value.endsWith('rad') ? (number * 180) / Math.PI : number
}

/** Applies a color's alpha multiplier, for folding shadowOpacity into the shadow color. */
function withOpacity(color: ColorValue, opacity: number): ColorValue {
  const rgba = processColor(color)
  const alpha = Math.round((rgba & 0xff) * Math.min(Math.max(opacity, 0), 1))
  return ((rgba & 0xffffff00) | alpha) >>> 0
}

function sidePadding(style: AnyStyle, side: 'Top' | 'Right' | 'Bottom' | 'Left'): DimensionValue {
  const axis = side === 'Top' || side === 'Bottom' ? style.paddingVertical : style.paddingHorizontal
  const logical = side === 'Left' ? style.paddingStart : side === 'Right' ? style.paddingEnd : undefined
  return style[`padding${side}`] ?? logical ?? axis ?? style.padding
}

const cache = new WeakMap<object, ConvertedStyle>()

/**
 * Converts a React Native style into NitroUI's layout, drawing and typography channels.
 * Results are memoized per style object (StyleSheet.create entries and flattened arrays).
 */
export function convertStyle(input: StyleProp<AnyStyle>): ConvertedStyle {
  const style = flattenStyle(input)
  const cached = cache.get(style)
  if (cached) return cached
  const converted = convert(style)
  cache.set(style, converted)
  return converted
}

function convert(style: AnyStyle): ConvertedStyle {
  const layout: Record<string, unknown> = {}
  const drawing: Record<string, unknown> = {}
  const text: ConvertedStyle['text'] = {}
  const image: Record<string, unknown> = {}
  const result: ConvertedStyle = { layout: layout as Layout, style: drawing as StyleProps, shared: {}, text, image: image as ImageStyleProps, hidden: false }

  for (const key in style) {
    const value = (style as Record<string, unknown>)[key]
    if (value === undefined || value === null) continue
    if (layoutKeys.has(key)) {
      layout[key] = value
      continue
    }
    switch (key) {
      case 'start': layout.left = value; break
      case 'end': layout.right = value; break
      case 'marginStart': layout.marginLeft = value; break
      case 'marginEnd': layout.marginRight = value; break
      case 'paddingStart': layout.paddingLeft ??= value; break
      case 'paddingEnd': layout.paddingRight ??= value; break
      case 'inset':
        layout.top ??= value; layout.right ??= value; layout.bottom ??= value; layout.left ??= value
        break
      case 'flexBasis':
        // Starlight has no flex-basis; a zero basis with grow behaves like RN's flex:1 family already.
        break
      case 'aspectRatio':
        if (typeof value === 'number') layout.aspectRatio = value
        else if (typeof value === 'string') {
          const [w, h] = value.split('/').map(Number)
          if (w && h) layout.aspectRatio = w / h
        }
        break
      case 'display': result.hidden = value === 'none'; break
      case 'pointerEvents': result.pointerEvents = value as ViewStyle['pointerEvents']; break
      case 'backgroundColor': drawing.background = value; break
      case 'opacity': drawing.opacity = value; break
      case 'borderColor': drawing.borderColor = value; break
      case 'borderRadius': drawing.cornerRadius = value; break
      case 'borderCurve': drawing.cornerCurve = value; break
      case 'transform':
        for (const entry of value as TransformEntry[]) {
          const [name, amount] = Object.entries(entry)[0] ?? []
          if (name === 'translateX' || name === 'translateY' || name === 'scale' || name === 'scaleX' || name === 'scaleY') {
            drawing[name] = amount
          } else if (name === 'rotate' || name === 'rotateZ') {
            drawing.rotate = degrees(amount as string | number)
          }
        }
        break
      case 'color': text.color = value as ColorValue; break
      case 'fontSize': text.fontSize = value as number; break
      case 'lineHeight': text.lineHeight = value as number; break
      case 'letterSpacing': text.letterSpacing = value as number; break
      case 'textDecorationLine': text.textDecorationLine = value as TextStyle['textDecorationLine']; break
      case 'textTransform': text.textTransform = value as TextStyle['textTransform']; break
      case 'fontWeight': text.fontWeight = fontWeights[String(value)] ?? 'regular'; break
      case 'textAlign':
        text.textAlign = value === 'left' ? 'start' : value === 'right' ? 'end' : value === 'auto' ? undefined : (value as 'center' | 'justify')
        break
      case 'tintColor': image.tintColor = value; break
      case 'resizeMode': result.resizeMode = value as ImageStyle['resizeMode']; break
    }
  }

  if (style.fontFamily) {
    const font = resolveFont(style.fontFamily)
    if (font) text.font = font
  }

  // Shadows: RN iOS draws one only when shadowOpacity > 0; CALayer shadowRadius r ~ CSS blur 2r.
  if ((style.shadowOpacity ?? 0) > 0) {
    const shadow: BoxShadow = {
      offsetX: style.shadowOffset?.width ?? 0,
      offsetY: style.shadowOffset?.height ?? -3,
      blurRadius: (style.shadowRadius ?? 3) * 2,
      color: withOpacity(style.shadowColor ?? 'black', style.shadowOpacity ?? 0),
    }
    drawing.boxShadow = [shadow]
  }

  // Borders: uniform borders map natively; per-side widths or colors become edge strips.
  const sides = ['Top', 'Right', 'Bottom', 'Left'] as const
  const widths = sides.map((side) => style[`border${side}Width`] ?? (side === 'Left' ? style.borderStartWidth : side === 'Right' ? style.borderEndWidth : undefined) ?? style.borderWidth ?? 0)
  const colors = sides.map((side) => style[`border${side}Color`] ?? style.borderColor ?? 'black')
  const uniform = widths.every((w) => w === widths[0]) && colors.every((c) => c === colors[0])
  const maxWidth = Math.max(...widths)
  if ((style.borderStyle === 'dashed' || style.borderStyle === 'dotted') && maxWidth > 0) {
    // RN strokes one path at the widest side's width, and draws nothing when side colors differ.
    delete drawing.borderColor
    sides.forEach((side, index) => {
      const padding = sidePadding(style, side)
      if (typeof padding === 'string') return
      layout[`padding${side}`] = (padding ?? 0) + widths[index]!
    })
    if (colors.every((c) => c === colors[0])) {
      result.dashed = { width: maxWidth, color: colors[0]!, radius: style.borderRadius ?? 0, dotted: style.borderStyle === 'dotted' }
    }
  } else if (uniform) {
    if (widths[0]! > 0) {
      layout.borderWidth = widths[0]
      drawing.borderColor = colors[0]
    }
  } else {
    delete drawing.borderColor
    const edges: NonNullable<ConvertedStyle['edges']> = {}
    sides.forEach((side, index) => {
      const width = widths[index]!
      if (width <= 0) return
      const key = side.toLowerCase() as 'top' | 'right' | 'bottom' | 'left'
      edges[key] = { width, color: colors[index]! }
      // RN insets content by the border width, so fold it into the padding on that side.
      const padding = sidePadding(style, side)
      if (typeof padding === 'string') return
      layout[`padding${side}`] = (padding ?? 0) + width
    })
    result.edges = edges
  }

  // Corner radii: equal radii use maskedCorners; differing radii are masked by the View.
  const base = style.borderRadius ?? 0
  const radii: CornerRadii = {
    topLeft: style.borderTopLeftRadius ?? base,
    topRight: style.borderTopRightRadius ?? base,
    bottomLeft: style.borderBottomLeftRadius ?? base,
    bottomRight: style.borderBottomRightRadius ?? base,
  }
  const hasPerCorner = style.borderTopLeftRadius !== undefined || style.borderTopRightRadius !== undefined ||
    style.borderBottomLeftRadius !== undefined || style.borderBottomRightRadius !== undefined
  if (hasPerCorner) {
    const rounded = (Object.keys(radii) as Corner[]).filter((corner) => radii[corner] > 0)
    const values = new Set(rounded.map((corner) => radii[corner]))
    if (values.size <= 1) {
      drawing.cornerRadius = rounded.length > 0 ? radii[rounded[0]!] : 0
      drawing.maskedCorners = rounded
    } else {
      result.corners = radii
      drawing.cornerRadius = 0
    }
  }

  if (result.hidden) {
    // display:none takes no space and hides its subtree.
    layout.position = 'absolute'
    layout.width = 0
    layout.height = 0
    layout.overflow = 'hidden'
    drawing.opacity = 0
  }

  const shared: Record<string, unknown> = { ...drawing }
  delete shared.boxShadow
  if (typeof shared.background === 'object') delete shared.background
  result.shared = shared as SharedStyleProps
  Object.assign(image, shared)
  return result
}

export type { LinearGradientBackground, FontAsset }
