package com.margelo.nitro.app.bchatnative

import com.margelo.nitro.core.Promise

// BChat ships on iOS only; Android keeps compiling with inert or rejecting implementations.
class HybridBChatNative : HybridBChatNativeSpec() {
  override val appVersion: String get() = ""
  override val buildNumber: String get() = ""
  override val launchArguments: Array<String> get() = emptyArray()
  override val screenScale: Double get() = 1.0
  override val switchSize: DoubleArray get() = doubleArrayOf(51.0, 31.0)
  override val windowSize: DoubleArray get() = doubleArrayOf(0.0, 0.0)
  override val screenSize: DoubleArray get() = doubleArrayOf(0.0, 0.0)

  override fun presentModal(controller: com.margelo.nitro.renderer.HybridViewControllerSpec, transparent: Boolean, animationType: String): Promise<Unit> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun dismissModal(controller: com.margelo.nitro.renderer.HybridViewControllerSpec, animated: Boolean): Promise<Unit> =
    Promise.rejected(UnsupportedOperationException("iOS only"))

  private fun unsupported(): Nothing = throw UnsupportedOperationException("BChatNative is iOS only")

  override fun observeScroll(view: com.margelo.nitro.renderer.HybridViewSpec, listener: com.margelo.nitro.core.Callback<(metrics: NativeScrollMetrics) -> Unit>): Double = 0.0
  override fun unobserveScroll(id: Double) {}
  override fun getScrollMetrics(view: com.margelo.nitro.renderer.HybridViewSpec): NativeScrollMetrics = unsupported()
  override fun setScrollOptions(view: com.margelo.nitro.renderer.HybridViewSpec, scrollEnabled: Boolean, bounces: Boolean, pagingEnabled: Boolean, keyboardDismissMode: String, contentInsetAdjustment: String, keyboardShouldPersistTaps: String) {}
  override fun scrollTo(view: com.margelo.nitro.renderer.HybridViewSpec, x: Double, y: Double, animated: Boolean) {}

  override fun alert(title: String, message: String?, buttons: Array<NativeAlertButton>): Promise<Double> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun actionSheet(title: String?, message: String?, options: Array<NativeAlertButton>): Promise<Double> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun setStatusBarStyle(style: String, animated: Boolean) {}
  override fun setStatusBarHidden(hidden: Boolean) {}
  override fun setTabBarAppearance(appearance: NativeTabBarAppearance) {}
  override fun secureGetItem(key: String): String? = unsupported()
  override fun secureSetItem(key: String, value: String, accessible: Double): Unit = unsupported()
  override fun secureDeleteItem(key: String): Unit = unsupported()
  override fun requestMediaLibraryPermission(): Promise<NativePermissionResponse> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun getMediaLibraryPermission(): NativePermissionResponse = unsupported()
  override fun requestCameraPermission(): Promise<NativePermissionResponse> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun getCameraPermission(): NativePermissionResponse = unsupported()
  override fun launchImageLibrary(options: NativePickerOptions): Promise<NativePickerResult> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun launchCamera(options: NativePickerOptions): Promise<NativePickerResult> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun getFileInfo(uri: String): NativeFileInfo = unsupported()
  override fun getVideoThumbnail(uri: String, timeMs: Double, quality: Double): Promise<NativeThumbnail> =
    Promise.rejected(UnsupportedOperationException("iOS only"))

  override fun constrainPanGestures(view: com.margelo.nitro.renderer.HybridViewSpec, direction: String, ratio: Double) {}
  override fun observePressState(view: com.margelo.nitro.renderer.HybridViewSpec, listener: com.margelo.nitro.core.Callback<(pressed: Boolean) -> Unit>): Double = 0.0
  override fun unobservePressState(id: Double) {}
  override fun setAccessibility(view: com.margelo.nitro.renderer.HybridViewSpec, accessibility: NativeAccessibility, onAction: com.margelo.nitro.core.Callback<(name: String) -> Unit>) {}
  override val reduceMotionEnabled: Boolean get() = false
  override fun observeReduceMotion(listener: com.margelo.nitro.core.Callback<(enabled: Boolean) -> Unit>): Double = 0.0
  override fun unobserveReduceMotion(id: Double) {}

  companion object : HybridBChatNativeSpec.Companion {
    override fun constructor() = HybridBChatNative()
  }
}
