import { bchatNative } from '../ui/native'

export interface VideoThumbnailsOptions {
  /** Milliseconds into the video. */
  time?: number
  /** JPEG quality from 0 to 1. */
  quality?: number
  headers?: Record<string, string>
}

export interface VideoThumbnailsResult {
  uri: string
  width: number
  height: number
}

/** expo-video-thumbnails' getThumbnailAsync: writes a JPEG frame to the caches directory. */
export function getThumbnailAsync(uri: string, options: VideoThumbnailsOptions = {}): Promise<VideoThumbnailsResult> {
  return bchatNative().getVideoThumbnail(uri, options.time ?? 0, options.quality ?? 1)
}
