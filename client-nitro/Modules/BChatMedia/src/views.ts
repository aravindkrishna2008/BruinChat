import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeGestureHost } from './NativeGestureHost.nitro'
import { NativeVideoView } from './NativeVideoView.nitro'

export interface VideoHostProps extends Omit<SharedViewProps, 'children'> {
  source?: string
  paused?: boolean
  muted?: boolean
  loop?: boolean
  contentFit?: 'contain' | 'cover'
  timeUpdateInterval?: number
  onStatusChange?: (status: string, duration: number) => void
  onPlayingChange?: (playing: boolean) => void
  onTimeUpdate?: (position: number) => void
  onFirstFrame?: () => void
}

export interface GestureHostProps extends SharedViewProps {
  passesTouchesThrough?: boolean
  onPinch?: (state: number, scale: number, focalX: number, focalY: number) => void
  onTouch?: (state: number, x: number, y: number) => void
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    BChatVideoView: { view: NativeVideoView; props: VideoHostProps }
    BChatGestureHost: { view: NativeGestureHost; props: GestureHostProps }
  }
}

export const VideoHost = registerView('BChatVideoView', () => new NativeVideoView(), {
  ...viewPropsSetters,
  source: (view, value) => { view.source = value ?? '' },
  paused: (view, value) => { view.paused = value ?? true },
  muted: (view, value) => { view.muted = value ?? false },
  loop: (view, value) => { view.loop = value ?? false },
  contentFit: (view, value) => { view.contentFit = value ?? 'contain' },
  timeUpdateInterval: (view, value) => { view.timeUpdateInterval = value ?? 0 },
  onStatusChange: (view, value) => { view.onStatusChange = value },
  onPlayingChange: (view, value) => { view.onPlayingChange = value },
  onTimeUpdate: (view, value) => { view.onTimeUpdate = value },
  onFirstFrame: (view, value) => { view.onFirstFrame = value },
})

export const GestureHost = registerView('BChatGestureHost', () => new NativeGestureHost(), {
  ...viewPropsSetters,
  passesTouchesThrough: (view, value) => { view.passesTouchesThrough = value ?? false },
  onPinch: (view, value) => {
    view.onPinch = value
    view.pinchEnabled = value !== undefined
  },
  onTouch: (view, value) => {
    view.onTouch = value
    view.touchEnabled = value !== undefined
  },
})
