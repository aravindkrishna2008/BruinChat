import { useLayoutEffect, useState } from 'react'
import { bchatNative } from './native'

export type StatusBarStyle = 'auto' | 'inverted' | 'light' | 'dark'

export interface StatusBarProps {
  style?: StatusBarStyle
  hidden?: boolean
  animated?: boolean
  /** Android only in expo-status-bar; ignored. */
  translucent?: boolean
  backgroundColor?: string
}

/** Mounted StatusBars, most recent last; the last one's style applies, as in expo-status-bar. */
const styleStack: { style: StatusBarStyle }[] = []

/** expo-status-bar's StatusBar: sets the app-wide status bar style while mounted. */
export function StatusBar(props: StatusBarProps) {
  const { style = 'auto', hidden, animated = false } = props
  const [entry] = useState(() => ({ style }))
  useLayoutEffect(() => {
    styleStack.push(entry)
    return () => {
      styleStack.splice(styleStack.indexOf(entry), 1)
      const top = styleStack[styleStack.length - 1]
      if (top) bchatNative().setStatusBarStyle(top.style, animated)
    }
  }, [entry])
  useLayoutEffect(() => {
    entry.style = style
    if (styleStack[styleStack.length - 1] === entry) bchatNative().setStatusBarStyle(style, animated)
  }, [entry, style, animated])
  useLayoutEffect(() => {
    if (hidden === undefined) return
    bchatNative().setStatusBarHidden(hidden)
  }, [hidden])
  return null
}

export function setStatusBarStyle(style: StatusBarStyle, animated = false) {
  bchatNative().setStatusBarStyle(style, animated)
}

export function setStatusBarHidden(hidden: boolean) {
  bchatNative().setStatusBarHidden(hidden)
}
