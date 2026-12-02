import { bchatNative } from '../ui/native'

export type FileInfo =
  | { exists: true; uri: string; size: number; isDirectory: boolean; modificationTime: number }
  | { exists: false; uri: string; isDirectory: false }

/** expo-file-system's getInfoAsync for file:// URIs and absolute paths. */
export async function getInfoAsync(uri: string, _options?: { md5?: boolean; size?: boolean }): Promise<FileInfo> {
  const info = bchatNative().getFileInfo(uri)
  if (!info.exists) return { exists: false, uri: info.uri, isDirectory: false }
  return { exists: true, uri: info.uri, size: info.size, isDirectory: info.isDirectory, modificationTime: info.modificationTime }
}
