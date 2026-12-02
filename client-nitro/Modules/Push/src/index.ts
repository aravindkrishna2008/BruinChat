// The subset of expo-notifications / expo-device that BChat uses, on the Push module.
import { Push } from './Push.nitro'

export { Push } from './Push.nitro'

export type PermissionStatus = 'granted' | 'denied' | 'undetermined'

let instance: Push | undefined
const push = () => (instance ??= new Push())

export function isDevice(): boolean {
  return push().isDevice
}

export async function getPermissionsAsync(): Promise<{ status: PermissionStatus }> {
  return { status: (await push().getPermissionStatus()) as PermissionStatus }
}

export async function requestPermissionsAsync(): Promise<{ status: PermissionStatus }> {
  return { status: (await push().requestPermission()) as PermissionStatus }
}

export async function getDevicePushTokenAsync(): Promise<{ type: 'ios'; data: string }> {
  return { type: 'ios', data: await push().getDevicePushToken() }
}

const EXPO_PUSH_TOKEN_URL = 'https://exp.host/--/api/v2/push/getExpoPushToken'

/**
 * Trades the APNs token for an Expo push token (`ExponentPushToken[...]`), with the request body
 * expo-notifications sends, so the server's expo-server-sdk can deliver to it.
 */
export async function getExpoPushTokenAsync({ projectId }: { projectId: string }): Promise<{ type: 'expo'; data: string }> {
  const native = push()
  const deviceToken = await native.getDevicePushToken()
  const response: Response = await fetch(EXPO_PUSH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'apns',
      deviceId: native.installationId.toLowerCase(),
      development: native.apsEnvironment === 'development',
      appId: native.bundleIdentifier,
      deviceToken,
      projectId,
    }),
  })
  if (!response.ok) {
    throw new Error(`Error encountered while fetching Expo token: ${response.status} ${await response.text()}`)
  }
  const body = await response.json()
  const token = body?.data?.expoPushToken
  if (typeof token !== 'string') throw new Error(`Malformed response from server: ${JSON.stringify(body)}`)
  return { type: 'expo', data: token }
}
