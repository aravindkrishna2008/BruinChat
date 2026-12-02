import { useLayoutEffect } from 'react'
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

/** expo-status-bar's StatusBar: sets the app-wide status bar style while mounted. */
export function StatusBar(props: StatusBarProps) {
  const { style = 'auto', hidden, animated = false } = props
  useLayoutEffect(() => {
    bchatNative().setStatusBarStyle(style, animated)
  }, [style, animated])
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
