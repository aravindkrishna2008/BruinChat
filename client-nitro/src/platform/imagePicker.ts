import type { NativePermissionResponse } from 'app-bchatnative'
import { bchatNative } from '../ui/native'

export type MediaType = 'images' | 'videos' | 'livePhotos'

export interface ImagePickerOptions {
  mediaTypes?: MediaType | MediaType[]
  allowsEditing?: boolean
  /** Only square crops are available on iOS, as with expo-image-picker. */
  aspect?: [number, number]
  quality?: number
  allowsMultipleSelection?: boolean
  selectionLimit?: number
  orderedSelection?: boolean
  videoMaxDuration?: number
  /** Accepted for parity: images are always exported compatibly and videos as H.264 up to 1280x720. */
  preferredAssetRepresentationMode?: string
  videoExportPreset?: number
  videoQuality?: number
  exif?: boolean
  base64?: boolean
}

export interface ImagePickerAsset {
  uri: string
  type: 'image' | 'video'
  fileName: string
  mimeType: string
  fileSize: number
  width: number
  height: number
  duration: number | null
  assetId?: string | null
}

export type ImagePickerResult =
  | { canceled: true; assets: null }
  | { canceled: false; assets: ImagePickerAsset[] }

export type PermissionStatus = 'granted' | 'denied' | 'undetermined'

export interface PermissionResponse {
  status: PermissionStatus
  granted: boolean
  canAskAgain: boolean
  expires: 'never'
  accessPrivileges?: 'all' | 'limited' | 'none'
}

/** expo-image-picker's enums, for option objects written against it. */
export const UIImagePickerPreferredAssetRepresentationMode = { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' } as const
export const VideoExportPreset = { Passthrough: 0, LowQuality: 1, MediumQuality: 2, HighestQuality: 3, H264_640x480: 4, H264_960x540: 5, H264_1280x720: 6 } as const
export const UIImagePickerControllerQualityType = { High: 0, Medium: 1, Low: 2, VGA640x480: 3 } as const

function permission(response: NativePermissionResponse): PermissionResponse {
  return {
    status: response.status as PermissionStatus,
    granted: response.granted,
    canAskAgain: response.canAskAgain,
    expires: 'never',
    accessPrivileges: response.accessPrivileges as PermissionResponse['accessPrivileges'],
  }
}

function nativeOptions(options: ImagePickerOptions = {}) {
  const types = options.mediaTypes === undefined ? ['images'] : Array.isArray(options.mediaTypes) ? options.mediaTypes : [options.mediaTypes]
  return {
    mediaTypes: types.map((type) => (type === 'livePhotos' ? 'images' : type)),
    allowsEditing: options.allowsEditing ?? false,
    quality: options.quality ?? 1,
    allowsMultipleSelection: options.allowsMultipleSelection ?? false,
    selectionLimit: options.selectionLimit ?? 0,
    orderedSelection: options.orderedSelection ?? false,
    videoMaxDuration: options.videoMaxDuration ?? 0,
  }
}

function result(native: { canceled: boolean; assets: { uri: string; type: string; fileName: string; mimeType: string; fileSize: number; width: number; height: number; duration?: number }[] }): ImagePickerResult {
  if (native.canceled) return { canceled: true, assets: null }
  return {
    canceled: false,
    assets: native.assets.map((asset) => ({
      uri: asset.uri,
      type: asset.type as 'image' | 'video',
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
      width: asset.width,
      height: asset.height,
      duration: asset.duration ?? null,
      assetId: null,
    })),
  }
}

export async function requestMediaLibraryPermissionsAsync(_writeOnly?: boolean): Promise<PermissionResponse> {
  return permission(await bchatNative().requestMediaLibraryPermission())
}

export async function getMediaLibraryPermissionsAsync(_writeOnly?: boolean): Promise<PermissionResponse> {
  return permission(bchatNative().getMediaLibraryPermission())
}

export async function requestCameraPermissionsAsync(): Promise<PermissionResponse> {
  return permission(await bchatNative().requestCameraPermission())
}

export async function getCameraPermissionsAsync(): Promise<PermissionResponse> {
  return permission(bchatNative().getCameraPermission())
}

/** Picks from the photo library. Results are copied to file:// URIs in the caches directory. */
export async function launchImageLibraryAsync(options?: ImagePickerOptions): Promise<ImagePickerResult> {
  return result(await bchatNative().launchImageLibrary(nativeOptions(options)))
}

/** Captures with the camera. Rejects on devices without one (including the simulator). */
export async function launchCameraAsync(options?: ImagePickerOptions): Promise<ImagePickerResult> {
  return result(await bchatNative().launchCamera(nativeOptions(options)))
}
