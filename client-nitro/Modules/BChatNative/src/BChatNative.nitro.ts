import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View, ViewController } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/BChatNative'

/** A UIAlertController action. `style` is `default`, `cancel` or `destructive`. */
export interface NativeAlertButton {
  text: string
  style: string
}

/** Mirrors expo-image-picker's PermissionResponse. */
export interface NativePermissionResponse {
  /** `granted`, `denied` or `undetermined`. */
  status: string
  granted: boolean
  canAskAgain: boolean
  /** `all`, `limited` or `none` for the photo library; undefined for the camera. */
  accessPrivileges?: string
}

export interface NativePickerOptions {
  /** Any of `images`, `videos`. */
  mediaTypes: string[]
  allowsEditing: boolean
  /** JPEG quality from 0 to 1. */
  quality: number
  allowsMultipleSelection: boolean
  /** 0 means no limit. */
  selectionLimit: number
  orderedSelection: boolean
  /** Seconds; 0 means the system default. */
  videoMaxDuration: number
}

/** Mirrors expo-image-picker's ImagePickerAsset. */
export interface NativePickedAsset {
  /** A file:// URI in the app's caches directory. */
  uri: string
  /** `image` or `video`. */
  type: string
  fileName: string
  mimeType: string
  fileSize: number
  width: number
  height: number
  /** Milliseconds, for videos. */
  duration?: number
}

export interface NativePickerResult {
  canceled: boolean
  assets: NativePickedAsset[]
}

/** Mirrors expo-file-system's FileInfo. */
export interface NativeFileInfo {
  exists: boolean
  isDirectory: boolean
  size: number
  /** Seconds since 1970. */
  modificationTime: number
  uri: string
}

/** A UIScrollView's position and sizes, in points. */
export interface NativeScrollMetrics {
  x: number
  y: number
  contentWidth: number
  contentHeight: number
  layoutWidth: number
  layoutHeight: number
  insetTop: number
  insetBottom: number
  insetLeft: number
  insetRight: number
  /** True while the user's finger is down or the scroll is decelerating from a drag. */
  userScrolling: boolean
}

/**
 * Tab bar styling from @react-navigation/bottom-tabs' screenOptions. Colors are processColor values;
 * fonts are bundled font asset names. Unset fields keep the system look.
 */
export interface NativeTabBarAppearance {
  activeTintColor?: number
  inactiveTintColor?: number
  backgroundColor?: number
  borderColor?: number
  labelFont?: string
  labelFontSize?: number
  badgeColor?: number
  badgeFont?: string
}

/** React Native accessibility props, resolved to UIKit's (see src/ui/accessibility.ts). */
export interface NativeAccessibility {
  /** isAccessibilityElement; undefined keeps the view's default. */
  accessible?: boolean
  /** Without one, an accessibility element reads its descendants' labels, as in React Native. */
  label?: string
  hint?: string
  value?: string
  /** UIAccessibilityTraits names, such as `button`, `header`, `selected` or `notEnabled`. */
  traits: string[]
  elementsHidden: boolean
  viewIsModal: boolean
  /** accessibilityActions names. `activate`, `increment`, `decrement`, `escape` and `magicTap` are UIKit's standard actions; others become custom actions. */
  actions: string[]
  /** One per action; empty uses the name. */
  actionLabels: string[]
}

export interface NativeThumbnail {
  uri: string
  width: number
  height: number
}

/** App-local platform services: dialogs, keychain, media, files and app info. */
@iOS({ language: 'swift', implementation: { className: 'HybridBChatNative' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridBChatNative' } })
export declare class BChatNative extends HybridObject {
  public constructor()

  /** CFBundleShortVersionString. */
  readonly appVersion: string
  /** CFBundleVersion. */
  readonly buildNumber: string
  /** ProcessInfo arguments, including simctl launch arguments. */
  readonly launchArguments: string[]
  /** Points per pixel of the main screen. */
  readonly screenScale: number
  /** The intrinsic UISwitch size on this OS, as [width, height]. */
  readonly switchSize: number[]
  /** The key window's size in points, as [width, height]. */
  readonly windowSize: number[]
  /** The main screen's size in points, as [width, height]. */
  readonly screenSize: number[]

  /**
   * Presents a controller full screen from the topmost presented controller, like React Native's Modal.
   * `animationType` is `none`, `slide` or `fade`. Transparent controllers keep the presenter visible.
   */
  presentModal(controller: ViewController, transparent: boolean, animationType: string): Promise<void>
  dismissModal(controller: ViewController, animated: boolean): Promise<void>

  /**
   * Scroll helpers for ScrollView and List hosts. Each acts on the view itself when it is a
   * UIScrollView, otherwise on its first scrolling descendant.
   * Returns an observer id for unobserveScroll.
   */
  observeScroll(view: View, listener: (metrics: NativeScrollMetrics) => void): number
  unobserveScroll(id: number): void
  getScrollMetrics(view: View): NativeScrollMetrics
  /**
   * `keyboardDismissMode` is `none`, `on-drag` or `interactive`. `contentInsetAdjustment` is
   * `automatic`, `scrollableAxes`, `never` or `always`. `keyboardShouldPersistTaps` is `always`,
   * `handled` or `never`, with React Native's tap-to-dismiss behavior for the last two.
   */
  setScrollOptions(view: View, scrollEnabled: boolean, bounces: boolean, pagingEnabled: boolean, keyboardDismissMode: string, contentInsetAdjustment: string, keyboardShouldPersistTaps: string): void
  scrollTo(view: View, x: number, y: number, animated: boolean): void

  /** Presents an alert. Resolves with the index of the tapped button. */
  alert(title: string, message: string | undefined, buttons: NativeAlertButton[]): Promise<number>
  /** Presents an action sheet. Resolves with the tapped index, or -1 when dismissed without a choice. */
  actionSheet(title: string | undefined, message: string | undefined, options: NativeAlertButton[]): Promise<number>
  /** `light`, `dark`, `inverted` or `auto`. */
  setStatusBarStyle(style: string, animated: boolean): void
  setStatusBarHidden(hidden: boolean): void
  /** Applies to every tab bar, current and future. */
  setTabBarAppearance(appearance: NativeTabBarAppearance): void

  /** Keychain generic password lookup, compatible with expo-secure-store's item layout. */
  secureGetItem(key: string): string | undefined
  /** `accessible` is an expo-secure-store keychainAccessible constant. Throws on failure. */
  secureSetItem(key: string, value: string, accessible: number): void
  secureDeleteItem(key: string): void

  requestMediaLibraryPermission(): Promise<NativePermissionResponse>
  getMediaLibraryPermission(): NativePermissionResponse
  requestCameraPermission(): Promise<NativePermissionResponse>
  getCameraPermission(): NativePermissionResponse
  launchImageLibrary(options: NativePickerOptions): Promise<NativePickerResult>
  launchCamera(options: NativePickerOptions): Promise<NativePickerResult>

  /** Accepts a file:// URI or an absolute path. */
  getFileInfo(uri: string): NativeFileInfo
  /** Writes a JPEG frame of a local or remote video at `timeMs` to the caches directory. */
  getVideoThumbnail(uri: string, timeMs: number, quality: number): Promise<NativeThumbnail>

  /**
   * Lets the UIPanGestureRecognizers attached to `view` begin only for drags along `direction`
   * (`left`, `right`, `horizontal` or `vertical`) whose main-axis movement exceeds `ratio` times the
   * cross-axis movement. Other drags fail the pan, so an enclosing scroll view can take them.
   */
  constrainPanGestures(view: View, direction: string, ratio: number): void

  /**
   * Calls `listener(true)` when a touch lands on `view` and `listener(false)` when it lifts, moves
   * off, or a scroll view takes it, without affecting the view's recognizers. Touches that start on
   * a nested observed view go to that one only. Returns an id for unobservePressState.
   */
  observePressState(view: View, listener: (pressed: boolean) => void): number
  unobservePressState(id: number): void

  /** Applies accessibility props to the view; `onAction` receives the name of a performed action. */
  setAccessibility(view: View, accessibility: NativeAccessibility, onAction: (name: string) => void): void

  /** UIAccessibility.isReduceMotionEnabled. */
  readonly reduceMotionEnabled: boolean
  /** Calls `listener` when Reduce Motion is turned on or off. Returns an id for unobserveReduceMotion. */
  observeReduceMotion(listener: (enabled: boolean) => void): number
  unobserveReduceMotion(id: number): void
}
