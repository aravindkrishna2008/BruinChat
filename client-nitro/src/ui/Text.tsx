import { Children, isValidElement, useCallback, useImperativeHandle, useMemo, useRef, type ReactNode, type Ref } from 'react'
import { Text as NText, TapGestureRecognizer, LongPressGestureRecognizer, GestureRecognizerState, type TextSpan, type ViewRef } from 'nitro-ui-renderer'
import { convertStyle, flattenStyle, type AnyStyle, type ConvertedStyle, type StyleProp, type TextStyle } from './styles'
import { createViewHandle, useOnLayout, type IgnoredViewProps, type LayoutChangeEvent, type ViewHandle } from './View'
import { useAccessibility } from './accessibility'

export interface TextProps extends IgnoredViewProps {
  style?: StyleProp<TextStyle>
  children?: ReactNode
  numberOfLines?: number
  ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip'
  onPress?: () => void
  onLongPress?: () => void
  onLayout?: (event: LayoutChangeEvent) => void
  allowFontScaling?: boolean
  maxFontSizeMultiplier?: number
  adjustsFontSizeToFit?: boolean
  minimumFontScale?: number
  selectable?: boolean
  suppressHighlighting?: boolean
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'
  ref?: Ref<ViewHandle>
}

/** React Native's default Text size on iOS. */
const DEFAULT_FONT_SIZE = 14

function transform(text: string, mode: TextStyle['textTransform']): string {
  switch (mode) {
    case 'uppercase': return text.toUpperCase()
    case 'lowercase': return text.toLowerCase()
    case 'capitalize': return text.replace(/\b\w/g, (c) => c.toUpperCase())
    default: return text
  }
}

type Run = { text: string; style: AnyStyle }

/** Walks nested <Text> children into styled runs, inheriting the parent's text style. */
function collectRuns(children: ReactNode, inherited: AnyStyle, runs: Run[]) {
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === 'boolean') return
    if (typeof child === 'string' || typeof child === 'number') {
      runs.push({ text: String(child), style: inherited })
      return
    }
    if (isValidElement<TextProps>(child) && child.type === Text) {
      const own = flattenStyle(child.props.style as StyleProp<AnyStyle>)
      collectRuns(child.props.children, { ...inherited, ...own }, runs)
    }
  })
}

function spanFor(run: Run, root: ConvertedStyle['text'], rootStyle: AnyStyle): TextSpan {
  const text = convertStyle(run.style).text
  const span: TextSpan = { text: transform(run.text, text.textTransform) }
  if (text.color !== undefined && text.color !== root.color) span.color = text.color
  if (text.fontSize !== undefined && text.fontSize !== root.fontSize) span.fontSize = text.fontSize
  if (text.font !== undefined && text.font !== root.font) span.font = text.font
  else if (text.fontWeight !== undefined && text.fontWeight !== root.fontWeight) span.fontWeight = text.fontWeight
  if (text.textDecorationLine !== root.textDecorationLine) span.textDecorationLine = text.textDecorationLine ?? 'none'
  if (text.letterSpacing !== undefined && text.letterSpacing !== root.letterSpacing) span.letterSpacing = text.letterSpacing
  const background = run.style.backgroundColor
  if (background !== undefined && background !== rootStyle.backgroundColor) span.backgroundColor = background
  return span
}

/**
 * React Native's Text on NitroUI. Nested <Text> children become styled spans; nested onPress
 * handlers are not supported (only the outer Text's onPress fires).
 */
export function Text(props: TextProps) {
  const { style, children, numberOfLines, ellipsizeMode, onPress, onLongPress, onLayout, pointerEvents, ref } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const nativeRef = useRef<ViewRef | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useImperativeHandle(ref, () => createViewHandle(getNative), [getNative])
  useOnLayout(onLayout, getNative)
  useAccessibility(props, getNative)

  const handlers = useRef({ onPress, onLongPress })
  handlers.current = { onPress, onLongPress }
  const pressable = onPress !== undefined || onLongPress !== undefined
  const recognizers = useMemo(() => {
    if (!pressable) return undefined
    const tap = new TapGestureRecognizer()
    tap.onTap = () => handlers.current.onPress?.()
    const long = new LongPressGestureRecognizer()
    long.onLongPress = (recognizer) => {
      if (recognizer.state === GestureRecognizerState.Began) handlers.current.onLongPress?.()
    }
    return [tap, long]
  }, [pressable])

  const { text: textStyle } = converted
  let content: string | undefined
  let spans: TextSpan[] | undefined
  const runs: Run[] = []
  const rootStyle = flattenStyle(style as StyleProp<AnyStyle>)
  collectRuns(children, rootStyle, runs)
  if (runs.every((run) => run.style === rootStyle)) {
    content = transform(runs.map((run) => run.text).join(''), textStyle.textTransform)
  } else {
    spans = runs.map((run) => spanFor(run, textStyle, rootStyle))
  }

  return (
    <NText
      ref={nativeRef as never}
      layout={converted.layout}
      style={converted.shared}
      color={textStyle.color ?? 'black'}
      fontSize={textStyle.fontSize ?? DEFAULT_FONT_SIZE}
      fontWeight={textStyle.font ? undefined : textStyle.fontWeight}
      font={textStyle.font}
      lineHeight={textStyle.lineHeight}
      textAlign={textStyle.textAlign}
      letterSpacing={textStyle.letterSpacing}
      textDecorationLine={textStyle.textDecorationLine}
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode === 'clip' ? 'clip' : 'tail'}
      gestureRecognizers={pointerEvents === 'none' ? undefined : recognizers}
      spans={spans}
    >
      {spans ? '' : content ?? ''}
    </NText>
  )
}
