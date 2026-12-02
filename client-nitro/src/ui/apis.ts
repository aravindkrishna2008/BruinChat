import { useEffect, useState } from 'react'
import { Appearance as NitroAppearance, Keyboard as NitroKeyboard, useColorScheme as useNitroColorScheme, useRootContext, type ColorSchemeName } from 'nitro-ui-renderer'
import { bchatNative } from './native'
import { flattenStyle, type AnyStyle, type ImageStyle, type StyleProp, type TextStyle, type ViewStyle } from './styles'

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle }

const absoluteFillObject = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const satisfies ViewStyle

/** React Native's StyleSheet. Styles are plain objects; conversion is memoized per object. */
export const StyleSheet = {
  create<T extends NamedStyles<T>>(styles: T & NamedStyles<T>): T {
    return styles
  },
  flatten<T>(style: StyleProp<T>): T {
    return flattenStyle(style)
  },
  compose<T>(a: StyleProp<T>, b: StyleProp<T>): StyleProp<T> {
    return a && b ? [a, b] : a || b
  },
  absoluteFill: absoluteFillObject as ViewStyle,
  absoluteFillObject: absoluteFillObject as ViewStyle,
  hairlineWidth: 1 / (bchatNative().screenScale || 3),
}

export interface ScaledSize { width: number; height: number; scale: number; fontScale: number }

function windowSize(): ScaledSize {
  const [width = 0, height = 0] = bchatNative().windowSize
  return { width, height, scale: bchatNative().screenScale, fontScale: 1 }
}

type DimensionsListener = (dimensions: { window: ScaledSize; screen: ScaledSize }) => void

/** React Native's Dimensions. `window` is the key window; `screen` the main screen. */
export const Dimensions = {
  get(dimension: 'window' | 'screen'): ScaledSize {
    if (dimension === 'window') return windowSize()
    const [width = 0, height = 0] = bchatNative().screenSize
    return { width, height, scale: bchatNative().screenScale, fontScale: 1 }
  },
  addEventListener(_type: 'change', _listener: DimensionsListener) {
    return { remove() {} }
  },
}

/** React Native's useWindowDimensions, following the current root's size changes. */
export function useWindowDimensions(): ScaledSize {
  const controller = useRootContext()
  const [size, setSize] = useState(windowSize)
  useEffect(() => {
    const subscription = controller.addOnSizeChangedListener(() => {
      const next = windowSize()
      setSize((previous) => (previous.width === next.width && previous.height === next.height ? previous : next))
    })
    return () => subscription.remove()
  }, [controller])
  return size
}

export function useColorScheme(): ColorSchemeName {
  return useNitroColorScheme()
}

/**
 * React Native's Appearance. setColorScheme sets every window's overrideUserInterfaceStyle (and
 * that of windows created later), so UIKit chrome such as tab bars, alerts and keyboards follows it.
 */
export const Appearance = {
  getColorScheme(): ColorSchemeName {
    return NitroAppearance.getColorScheme()
  },
  setColorScheme(scheme: ColorSchemeName | 'unspecified' | null | undefined) {
    NitroAppearance.setColorScheme(scheme === 'light' || scheme === 'dark' ? scheme : 'auto')
  },
  addChangeListener(listener: (preferences: { colorScheme: ColorSchemeName }) => void) {
    return NitroAppearance.addOnColorSchemeChangedListener((colorScheme) => listener({ colorScheme }))
  },
}

/** React Native's Keyboard (dismiss only; NitroUI reports the inset through useKeyboardInset). */
export const Keyboard = {
  dismiss() {
    void NitroKeyboard.dismiss()
  },
}

type PlatformSpec<T> = { ios?: T; android?: T; native?: T; default?: T; web?: T }

/** React Native's Platform for this iOS-only app. */
export const Platform = {
  OS: 'ios' as const,
  isPad: false,
  select<T>(spec: PlatformSpec<T>): T | undefined {
    return 'ios' in spec ? spec.ios : 'native' in spec ? spec.native : spec.default
  },
}

export type { AnyStyle }

type ReduceMotionListener = (enabled: boolean) => void

/** React Native's AccessibilityInfo, for the Reduce Motion setting only. */
export const AccessibilityInfo = {
  isReduceMotionEnabled(): Promise<boolean> {
    return Promise.resolve(bchatNative().reduceMotionEnabled)
  },
  addEventListener(_event: 'reduceMotionChanged', listener: ReduceMotionListener) {
    const id = bchatNative().observeReduceMotion(listener)
    return { remove: () => bchatNative().unobserveReduceMotion(id) }
  },
}
