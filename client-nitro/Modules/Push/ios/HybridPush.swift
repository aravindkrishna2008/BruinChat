public import Foundation
internal import NitroModules
internal import UIKit
internal import UserNotifications

final class HybridPush: HybridPushSpec {
  var isDevice: Bool {
    #if targetEnvironment(simulator)
    return false
    #else
    return true
    #endif
  }

  var bundleIdentifier: String { Bundle.main.bundleIdentifier ?? "" }

  var installationId: String {
    let key = "BChatPushInstallationId"
    if let existing = UserDefaults.standard.string(forKey: key) { return existing }
    let created = UUID().uuidString
    UserDefaults.standard.set(created, forKey: key)
    return created
  }

  var apsEnvironment: String? {
    #if targetEnvironment(simulator)
    // Simulator tokens come from the APNs sandbox; there is no provisioning profile to read.
    return "development"
    #else
    return Self.provisionedApsEnvironment()
    #endif
  }

  func getPermissionStatus() throws -> any Promise<String> {
    let promise: any Promise<String> = .pending()
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      promise.resolve(result: Self.status(settings.authorizationStatus))
    }
    return promise
  }

  func requestPermission() throws -> any Promise<String> {
    let promise: any Promise<String> = .pending()
    let center = UNUserNotificationCenter.current()
    center.requestAuthorization(options: [.alert, .badge, .sound]) { _, error in
      if let error {
        promise.reject(error: RuntimeError(error.localizedDescription))
        return
      }
      center.getNotificationSettings { settings in
        promise.resolve(result: Self.status(settings.authorizationStatus))
      }
    }
    return promise
  }

  func getDevicePushToken() throws -> any Promise<String> {
    let promise: any Promise<String> = .pending()
    MainActor.assumeIsolated {
      PushRegistration.waitForToken { result in
        switch result {
        case .success(let token): promise.resolve(result: token)
        case .failure(let error): promise.reject(error: RuntimeError(error.localizedDescription))
        }
      }
      UIApplication.shared.registerForRemoteNotifications()
    }
    return promise
  }

  private static func status(_ status: UNAuthorizationStatus) -> String {
    switch status {
    case .authorized, .provisional, .ephemeral: return "granted"
    case .denied: return "denied"
    default: return "undetermined"
    }
  }

  private static func provisionedApsEnvironment() -> String? {
    guard
      let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
      let data = try? Data(contentsOf: url),
      let start = data.range(of: Data("<?xml".utf8)),
      let end = data.range(of: Data("</plist>".utf8), in: start.lowerBound..<data.endIndex),
      let plist = try? PropertyListSerialization.propertyList(
        from: data.subdata(in: start.lowerBound..<end.upperBound), options: 0, format: nil) as? [String: Any],
      let entitlements = plist["Entitlements"] as? [String: Any]
    else { return nil }
    return entitlements["aps-environment"] as? String
  }
}

/// The app delegate forwards APNs registration results here.
public enum PushRegistration {
  @MainActor private static var waiting: [(Result<String, any Error>) -> Void] = []

  @MainActor static func waitForToken(_ completion: @escaping (Result<String, any Error>) -> Void) {
    waiting.append(completion)
  }

  @MainActor public static func didRegister(deviceToken: Data) {
    finish(.success(deviceToken.map { String(format: "%02x", $0) }.joined()))
  }

  @MainActor public static func didFailToRegister(error: any Error) {
    finish(.failure(error))
  }

  @MainActor private static func finish(_ result: Result<String, any Error>) {
    let callbacks = waiting
    waiting = []
    callbacks.forEach { $0(result) }
  }
}
