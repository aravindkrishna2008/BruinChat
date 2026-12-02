// STUB: owned by F1
export type MediaType = "images" | "videos";

export const VideoExportPreset = { H264_1280x720: "H264_1280x720" } as const;
export const UIImagePickerPreferredAssetRepresentationMode = { Compatible: "compatible" } as const;
export const UIImagePickerControllerQualityType = { Medium: "medium" } as const;

export type ImagePickerOptions = {
  mediaTypes?: MediaType[];
  allowsEditing?: boolean;
  aspect?: [number, number];
  quality?: number;
  allowsMultipleSelection?: boolean;
  selectionLimit?: number;
  orderedSelection?: boolean;
  videoMaxDuration?: number;
  videoExportPreset?: (typeof VideoExportPreset)[keyof typeof VideoExportPreset];
  videoQuality?: (typeof UIImagePickerControllerQualityType)[keyof typeof UIImagePickerControllerQualityType];
  preferredAssetRepresentationMode?: (typeof UIImagePickerPreferredAssetRepresentationMode)[keyof typeof UIImagePickerPreferredAssetRepresentationMode];
};

export type ImagePickerAsset = {
  uri: string;
  type: "image" | "video";
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  width: number;
  height: number;
  duration: number | null;
};
export type ImagePickerResult = { canceled: true; assets: null } | { canceled: false; assets: ImagePickerAsset[] };
type Permission = { granted: boolean; status: "granted" | "denied" | "undetermined" };

const denied = async (): Promise<Permission> => ({ granted: false, status: "denied" });
const canceled = async (_options?: ImagePickerOptions): Promise<ImagePickerResult> => ({ canceled: true, assets: null });

export const requestMediaLibraryPermissionsAsync = denied;
export const requestCameraPermissionsAsync = denied;
export const launchImageLibraryAsync = canceled;
export const launchCameraAsync = canceled;
