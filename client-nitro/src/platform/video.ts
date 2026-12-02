import { bchatMedia } from '../ui/native'

export { bchatMedia }

/**
 * A video's length in milliseconds, from its metadata, without playing it. Stands in for the
 * hidden expo-video player the Expo client loads just to read `duration`.
 */
export function getVideoDurationAsync(uri: string): Promise<number> {
  return bchatMedia().getVideoDuration(uri)
}
