internal import Foundation
internal import NitroModules
internal import Security

/// Generic-password items laid out like expo-secure-store's, so a token saved by the Expo build
/// of the same bundle id is still readable after an in-place update.
enum Keychain {
  private static let service = "app:no-auth"
  private static let legacyService = "app"

  private static func query(key: String, service: String) -> [CFString: Any] {
    let encodedKey = Data(key.utf8)
    return [
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: service,
      kSecAttrGeneric: encodedKey,
      kSecAttrAccount: encodedKey,
    ]
  }

  static func get(key: String) throws -> String? {
    for candidate in [service, legacyService] {
      var search = query(key: key, service: candidate)
      search[kSecMatchLimit] = kSecMatchLimitOne
      search[kSecReturnData] = true
      var item: CFTypeRef?
      let status = SecItemCopyMatching(search as CFDictionary, &item)
      if status == errSecItemNotFound { continue }
      guard status == errSecSuccess else { throw RuntimeError("Keychain read failed (\(status)).") }
      guard let data = item as? Data else { return nil }
      return String(data: data, encoding: .utf8)
    }
    return nil
  }

  static func set(key: String, value: String, accessible: Int) throws {
    let data = Data(value.utf8)
    var item = query(key: key, service: service)
    item[kSecValueData] = data
    item[kSecAttrAccessible] = accessibility(accessible)
    var status = SecItemAdd(item as CFDictionary, nil)
    if status == errSecDuplicateItem {
      let attributes: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: accessibility(accessible)]
      status = SecItemUpdate(query(key: key, service: service) as CFDictionary, attributes as CFDictionary)
    }
    guard status == errSecSuccess else { throw RuntimeError("Keychain write failed (\(status)).") }
    SecItemDelete(query(key: key, service: legacyService) as CFDictionary)
  }

  static func delete(key: String) throws {
    for candidate in [service, legacyService] {
      let status = SecItemDelete(query(key: key, service: candidate) as CFDictionary)
      guard status == errSecSuccess || status == errSecItemNotFound else {
        throw RuntimeError("Keychain delete failed (\(status)).")
      }
    }
  }

  /// expo-secure-store's keychainAccessible constants.
  private static func accessibility(_ value: Int) -> CFString {
    switch value {
    case 0: return kSecAttrAccessibleAfterFirstUnlock
    case 1: return kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    case 3: return kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly
    case 6: return kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    default: return kSecAttrAccessibleWhenUnlocked
    }
  }
}
