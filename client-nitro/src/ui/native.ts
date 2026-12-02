import { BChatNative } from 'app-bchatnative'

let instance: BChatNative | undefined

/** The app-local native services module, created on first use. */
export function bchatNative(): BChatNative {
  instance ??= new BChatNative()
  return instance
}
