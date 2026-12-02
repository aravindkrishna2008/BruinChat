import { BChatMedia } from 'app-bchatmedia'
import { BChatNative } from 'app-bchatnative'

let instance: BChatNative | undefined

/** The app-local native services module, created on first use. */
export function bchatNative(): BChatNative {
  instance ??= new BChatNative()
  return instance
}

let media: BChatMedia | undefined

/** The app-local media module (video, audio session, extra gestures), created on first use. */
export function bchatMedia(): BChatMedia {
  media ??= new BChatMedia()
  return media
}
