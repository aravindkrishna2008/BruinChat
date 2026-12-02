import { MMKV } from 'nitro-mmkv'
import { bchatNative } from '../ui/native'

let storage: MMKV | undefined
const mmkv = () => (storage ??= new MMKV())

/** @react-native-async-storage/async-storage's API over MMKV (synchronous underneath). */
export const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return mmkv().getString(key) ?? null
  },
  async setItem(key: string, value: string): Promise<void> {
    mmkv().set(key, value)
  },
  async removeItem(key: string): Promise<void> {
    mmkv().remove(key)
  },
  async multiRemove(keys: readonly string[]): Promise<void> {
    for (const key of keys) mmkv().remove(key)
  },
  async getAllKeys(): Promise<readonly string[]> {
    return mmkv().getAllKeys()
  },
  async clear(): Promise<void> {
    mmkv().clearAll()
  },
}

/** Reads an AsyncStorage item synchronously, for state that must be right on the first frame. */
export function getItemSync(key: string): string | null {
  return mmkv().getString(key) ?? null
}

/** expo-secure-store's keychainAccessible constants. */
export const AFTER_FIRST_UNLOCK = 0
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1
export const ALWAYS = 2
export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 3
export const ALWAYS_THIS_DEVICE_ONLY = 4
export const WHEN_UNLOCKED = 5
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6

export interface SecureStoreOptions {
  keychainAccessible?: number
  keychainService?: string
  requireAuthentication?: boolean
}

/** expo-secure-store's API on the iOS Keychain, reading and writing items in the same layout. */
export const SecureStore = {
  AFTER_FIRST_UNLOCK,
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  ALWAYS,
  WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  ALWAYS_THIS_DEVICE_ONLY,
  WHEN_UNLOCKED,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  async getItemAsync(key: string, _options?: SecureStoreOptions): Promise<string | null> {
    return bchatNative().secureGetItem(key) ?? null
  },
  async setItemAsync(key: string, value: string, options?: SecureStoreOptions): Promise<void> {
    bchatNative().secureSetItem(key, value, options?.keychainAccessible ?? WHEN_UNLOCKED)
  },
  async deleteItemAsync(key: string, _options?: SecureStoreOptions): Promise<void> {
    bchatNative().secureDeleteItem(key)
  },
}
