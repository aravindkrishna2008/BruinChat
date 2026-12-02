import { useCallback, useImperativeHandle, useRef, type Ref } from 'react'
import { VideoHost, type NativeVideoView } from 'app-bchatmedia'
import { convertStyle, type AnyStyle, type StyleProp, type ViewStyle } from './styles'
import type { IgnoredViewProps } from './View'

export interface VideoViewHandle {
  /** Seeks exactly, in milliseconds. */
  seek(ms: number): void
  readonly currentTime: number
  readonly duration: number
}

export interface VideoViewProps extends IgnoredViewProps {
  source: string
  paused?: boolean
  muted?: boolean
  loop?: boolean
  contentFit?: 'contain' | 'cover'
  /** Seconds between onTimeUpdate calls. */
  timeUpdateEventInterval?: number
  style?: StyleProp<ViewStyle>
  onStatusChange?: (status: 'loading' | 'readyToPlay' | 'error', duration: number) => void
  onPlayingChange?: (playing: boolean) => void
  /** Position in milliseconds. */
  onTimeUpdate?: (position: number) => void
  onFirstFrameRender?: () => void
  ref?: Ref<VideoViewHandle>
}

/**
 * expo-video's VideoView and its player as one component (AVPlayerLayer, no native controls).
 * Times are milliseconds. Unmounting stops it, as releasing an expo-video player does. An unmuted
 * video takes the audio session (playback category), pausing other apps' music.
 */
export function VideoView(props: VideoViewProps) {
  const { source, paused = true, muted = false, loop = false, contentFit = 'contain', timeUpdateEventInterval = 0, style, ref } = props
  const converted = convertStyle(style as StyleProp<AnyStyle>)
  const nativeRef = useRef<NativeVideoView | null>(null)
  const getNative = useCallback(() => nativeRef.current, [])
  useImperativeHandle(ref, () => ({
    seek: (ms: number) => getNative()?.seek(ms),
    get currentTime() { return getNative()?.currentTime ?? 0 },
    get duration() { return getNative()?.duration ?? 0 },
  }), [getNative])
  return (
    <VideoHost
      ref={nativeRef as never}
      layout={converted.layout}
      style={converted.shared}
      source={source}
      paused={paused}
      muted={muted}
      loop={loop}
      contentFit={contentFit}
      timeUpdateInterval={timeUpdateEventInterval}
      onStatusChange={props.onStatusChange as ((status: string, duration: number) => void) | undefined}
      onPlayingChange={props.onPlayingChange}
      onTimeUpdate={props.onTimeUpdate}
      onFirstFrame={props.onFirstFrameRender}
    />
  )
}
