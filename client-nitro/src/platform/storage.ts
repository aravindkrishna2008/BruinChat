// STUB: owned by F1
// In-memory stand-in with the contract's AsyncStorage / SecureStore signatures.
const asyncValues = new Map<string, string>();
const secureValues = new Map<string, string>();

export const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return asyncValues.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    asyncValues.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    asyncValues.delete(key);
  },
  async multiRemove(keys: string[]): Promise<void> {
    for (const key of keys) asyncValues.delete(key);
  },
};

export const SecureStore = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WHEN_UNLOCKED_THIS_DEVICE_ONLY" as const,
  async getItemAsync(key: string): Promise<string | null> {
    return secureValues.get(key) ?? null;
  },
  async setItemAsync(key: string, value: string, _options?: { keychainAccessible?: string }): Promise<void> {
    secureValues.set(key, value);
  },
  async deleteItemAsync(key: string): Promise<void> {
    secureValues.delete(key);
  },
};
