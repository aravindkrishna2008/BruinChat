import { bchatNative } from '../ui/native'

/** The app version from Info.plist (CFBundleShortVersionString), like `Constants.expoConfig.version`. */
export const appVersion: string = bchatNative().appVersion

/** expo-constants' shape for the fields BChat reads. */
export const Constants = {
  expoConfig: { version: appVersion },
}
