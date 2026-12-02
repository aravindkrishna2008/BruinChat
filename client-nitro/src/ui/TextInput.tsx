import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import {
  TextInput as NTextInput,
  type TextInputAutoCapitalize,
  type TextInputChange,
  type TextInputClearButtonMode,
  type TextInputEdit,
  type TextInputKeyboardType,
  type TextInputRef,
  type TextInputReturnKeyType,
} from 'nitro-ui-renderer'
import { convertStyle, type AnyStyle, type StyleProp, type TextStyle } from './styles'
import type { IgnoredViewProps, LayoutChangeEvent } from './View'
import { useAccessibility } from './accessibility'
import { useOnLayout } from './View'
import type { NativeSyntheticEvent } from './scroll'

export interface TextInputSelectionChangeEventData { selection: { start: number; end: number } }
export interface TextInputSubmitEditingEventData { text: string }
export interface TextInputFocusEventData { text: string }

/** What a React Native `ref` on a TextInput exposes. */
export interface TextInputHandle {
  readonly native: TextInputRef | null
  focus(): void
  blur(): void
  clear(): void
  isFocused(): boolean
}

export interface TextInputProps extends IgnoredViewProps {
  value?: string
  defaultValue?: string
  onChangeText?: (text: string) => void
  placeholder?: string
  placeholderTextColor?: string
  multiline?: boolean
  maxLength?: number
  secureTextEntry?: boolean
  keyboardType?: TextInputKeyboardType
  returnKeyType?: TextInputReturnKeyType
  onSubmitEditing?: (event: NativeSyntheticEvent<TextInputSubmitEditingEventData>) => void
  blurOnSubmit?: boolean
  autoCapitalize?: TextInputAutoCapitalize
  autoCorrect?: boolean
  autoFocus?: boolean
  textContentType?: string
  autoComplete?: string
  editable?: boolean
  clearButtonMode?: TextInputClearButtonMode
  selectionColor?: string
  onFocus?: (event: NativeSyntheticEvent<TextInputFocusEventData>) => void
  onBlur?: (event: NativeSyntheticEvent<TextInputFocusEventData>) => void
  onSelectionChange?: (event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => void
  onLayout?: (event: LayoutChangeEvent) => void
  /** Web-only in BChat; accepted and ignored. */
  onKeyPress?: (event: never) => void
  scrollEnabled?: boolean
  textAlignVertical?: string
  numberOfLines?: number
  style?: StyleProp<TextStyle>
  ref?: Ref<TextInputHandle>
}

/** React Native's default TextInput font size on iOS. */
const DEFAULT_FONT_SIZE = 14

/**
 * React Native's TextInput on NitroUI. `value` is emulated as a controlled prop: the native text
 * follows it after every render, and `maxLength` rejects longer edits natively.
 */
export type TextInput = TextInputHandle

export function TextInput(props: TextInputProps) {
  const {
    value, defaultValue, onChangeText, placeholder, placeholderTextColor, multiline = false, maxLength,
    secureTextEntry, keyboardType, returnKeyType, onSubmitEditing, blurOnSubmit, autoCapitalize, autoCorrect,
    autoFocus, textContentType, editable, clearButtonMode, selectionColor, onFocus, onBlur, onSelectionChange,
    onLayout, style, ref,
  } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const input = useRef<TextInputRef | null>(null)
  const getNative = useCallback(() => input.current as never, [])
  useOnLayout(onLayout, getNative)
  useAccessibility(props, getNative)

  useImperativeHandle(ref, () => ({
    get native() { return input.current },
    focus: () => { input.current?.focus() },
    blur: () => { input.current?.blur() },
    clear: () => { input.current?.setText('') },
    isFocused: () => input.current?.isFocused ?? false,
  }), [])

  // Controlled value: after each render the native text matches the prop.
  useLayoutEffect(() => {
    if (value !== undefined && input.current && input.current.text !== value) input.current.setText(value)
  })

  useLayoutEffect(() => {
    if (autoFocus) input.current?.focus()
  }, [])

  const limit = maxLength
  const onBeforeTextChange = useCallback((edit: TextInputEdit) => {
    if (limit === undefined || edit.proposedText.length <= limit) return edit.proposedText
    if (edit.text.length >= limit) return edit.text
    return edit.proposedText.slice(0, limit)
  }, [limit])

  const textEvent = () => ({ nativeEvent: { text: input.current?.text ?? '' } })
  const { text: font } = converted
  const layout = { ...converted.layout, height: converted.layout.height }

  return (
    <NTextInput
      ref={(native) => { input.current = native }}
      key={multiline ? 'multiline' : 'single'}
      multiline={multiline}
      defaultValue={value ?? defaultValue ?? ''}
      placeholder={placeholder}
      layout={layout}
      style={converted.shared}
      onTextChanged={(change: TextInputChange) => onChangeText?.(change.text)}
      onSelectionChanged={onSelectionChange ? (change: TextInputChange) => {
        const range = change.selectedTextRange ?? { start: change.text.length, end: change.text.length }
        onSelectionChange({ nativeEvent: { selection: { start: range.start, end: range.end } } })
      } : undefined}
      onBeforeTextChange={limit === undefined ? undefined : onBeforeTextChange}
      onSubmitEditing={onSubmitEditing ? () => onSubmitEditing(textEvent()) : undefined}
      onFocus={onFocus ? () => onFocus(textEvent()) : undefined}
      onBlur={onBlur ? () => onBlur(textEvent()) : undefined}
      blurOnSubmit={blurOnSubmit}
      secureTextEntry={secureTextEntry}
      keyboardType={keyboardType}
      returnKeyType={returnKeyType}
      autoCapitalize={autoCapitalize}
      autoCorrect={autoCorrect}
      textContentType={textContentType}
      editable={editable}
      clearButtonMode={clearButtonMode}
      color={font.color}
      placeholderTextColor={placeholderTextColor}
      selectionColor={selectionColor}
      fontSize={font.fontSize ?? DEFAULT_FONT_SIZE}
      font={font.font}
    />
  )
}
