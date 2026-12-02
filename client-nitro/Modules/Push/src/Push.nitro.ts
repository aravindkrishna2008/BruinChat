import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Push'

/** Notification permission and APNs registration (UNUserNotificationCenter + UIApplication). */
@iOS({ language: 'swift', implementation: { className: 'HybridPush' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridPush' } })
export declare class Push extends HybridObject {
  public constructor()
  /** False on the simulator. */
  readonly isDevice: boolean
  readonly bundleIdentifier: string
  /** A UUID kept for this install; Expo's push service keys tokens by it. */
  readonly installationId: string
  /** The APNs environment the app is signed for: 'development', 'production' or undefined. */
  readonly apsEnvironment?: string
  /** 'granted' | 'denied' | 'undetermined' */
  getPermissionStatus(): Promise<string>
  /** Asks for alert, badge and sound; resolves the resulting status. */
  requestPermission(): Promise<string>
  /** Registers with APNs and resolves the device token as lowercase hex. */
  getDevicePushToken(): Promise<string>
}
