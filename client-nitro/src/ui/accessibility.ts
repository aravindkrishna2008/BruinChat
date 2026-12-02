import { useLayoutEffect, useRef } from 'react'
import type { ViewRef } from 'nitro-ui-renderer'
import type { NativeAccessibility } from 'app-bchatnative'
import { bchatNative } from './native'

export interface AccessibilityState {
  disabled?: boolean
  selected?: boolean
  checked?: boolean | 'mixed'
  busy?: boolean
  expanded?: boolean
}

export interface AccessibilityValue {
  min?: number
  max?: number
  now?: number
  text?: string
}

export interface AccessibilityActionInfo {
  name: string
  label?: string
}

export interface AccessibilityActionEvent {
  nativeEvent: { actionName: string }
}

/** React Native's iOS accessibility props. */
export interface AccessibilityProps {
  accessible?: boolean
  accessibilityLabel?: string
  accessibilityHint?: string
  accessibilityRole?: string
  accessibilityState?: AccessibilityState
  accessibilityValue?: AccessibilityValue
  accessibilityActions?: readonly AccessibilityActionInfo[]
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void
  accessibilityElementsHidden?: boolean
  accessibilityViewIsModal?: boolean
}

// React Native's role to UIAccessibilityTraits table (accessibilityPropsConversions.h).
const ROLE_TRAITS: Record<string, string[]> = {
  button: ['button'],
  togglebutton: ['button'],
  link: ['link'],
  image: ['image'],
  img: ['image'],
  imagebutton: ['image', 'button'],
  keyboardkey: ['keyboardKey'],
  key: ['keyboardKey'],
  text: ['staticText'],
  search: ['searchField'],
  adjustable: ['adjustable'],
  header: ['header'],
  heading: ['header'],
  summary: ['summaryElement'],
  switch: ['switch'],
  tabbar: ['tabBar'],
}

/**
 * Converts React Native accessibility props to what UIKit takes, following RCTViewComponentView:
 * checkbox and radio roles and checked, expanded and busy states are spoken in the value.
 * Returns undefined when nothing is set and the view keeps UIKit's defaults.
 */
export function toNativeAccessibility(props: AccessibilityProps, defaultAccessible?: boolean): NativeAccessibility | undefined {
  const {
    accessible = defaultAccessible, accessibilityLabel, accessibilityHint, accessibilityRole, accessibilityState,
    accessibilityValue, accessibilityActions, accessibilityElementsHidden, accessibilityViewIsModal,
  } = props
  if (
    accessible === undefined && accessibilityLabel === undefined && accessibilityHint === undefined &&
    accessibilityRole === undefined && accessibilityState === undefined && accessibilityValue === undefined &&
    accessibilityActions === undefined && !accessibilityElementsHidden && !accessibilityViewIsModal
  ) return undefined

  const traits = [...(ROLE_TRAITS[accessibilityRole ?? ''] ?? [])]
  if (accessibilityState?.selected) traits.push('selected')
  if (accessibilityState?.disabled) traits.push('notEnabled')

  const value: string[] = []
  if (accessibilityRole === 'checkbox') value.push('checkbox')
  if (accessibilityRole === 'radio') value.push('radio button')
  const checked = accessibilityState?.checked
  if (checked === true) value.push('checked')
  if (checked === false) value.push('unchecked')
  if (checked === 'mixed') value.push('mixed')
  if (accessibilityState?.expanded) value.push('expanded')
  if (accessibilityState?.busy) value.push('busy')
  if (accessibilityValue?.text !== undefined) value.push(accessibilityValue.text)
  else if (accessibilityValue?.now !== undefined) {
    const { now, min, max } = accessibilityValue
    value.push(min !== undefined && max !== undefined && max > min ? `${Math.round(((now - min) / (max - min)) * 100)}%` : String(now))
  }

  return {
    accessible,
    label: accessibilityLabel,
    hint: accessibilityHint,
    value: value.length > 0 ? value.join(', ') : undefined,
    traits,
    elementsHidden: accessibilityElementsHidden ?? false,
    viewIsModal: accessibilityViewIsModal ?? false,
    actions: (accessibilityActions ?? []).map((action) => action.name),
    actionLabels: (accessibilityActions ?? []).map((action) => action.label ?? ''),
  }
}

/** Applies accessibility props to the native view after each commit that changes them. */
export function useAccessibility(props: AccessibilityProps, getNative: () => ViewRef | null, defaultAccessible?: boolean) {
  const options = toNativeAccessibility(props, defaultAccessible)
  const handler = useRef(props.onAccessibilityAction)
  handler.current = props.onAccessibilityAction
  const key = options && JSON.stringify(options)
  const applied = useRef<{ view: ViewRef; key: string } | null>(null)
  useLayoutEffect(() => {
    const view = getNative()
    if (!view || !options || !key) return
    if (applied.current?.view === view && applied.current.key === key) return
    applied.current = { view, key }
    bchatNative().setAccessibility(view, options, (actionName) => handler.current?.({ nativeEvent: { actionName } }))
  })
}
