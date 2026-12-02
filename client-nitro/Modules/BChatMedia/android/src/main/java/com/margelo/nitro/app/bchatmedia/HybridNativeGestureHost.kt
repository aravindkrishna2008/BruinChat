package com.margelo.nitro.app.bchatmedia

import com.margelo.nitro.core.Callback
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.NitroViewGroup
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

// BChat ships on iOS only; on Android this renders as a plain view.
class HybridNativeGestureHost
private constructor(
  override val nativeState: ViewState,
) : HybridNativeGestureHostSpec(), NativeView, ViewOperations by nativeState {
  override var passesTouchesThrough: Boolean = false
  override var pinchEnabled: Boolean = false
  override var onPinch: Callback<(state: Double, scale: Double, focalX: Double, focalY: Double) -> Unit>? = null
  override var touchEnabled: Boolean = false
  override var onTouch: Callback<(state: Double, x: Double, y: Double) -> Unit>? = null

  init {
    nativeState.bind(this)
  }

  companion object : HybridNativeGestureHostSpec.Companion {
    override fun constructor(): HybridNativeGestureHost {
      val view = NitroViewGroup(AndroidHost.context)
      return HybridNativeGestureHost(ViewState(view))
    }
  }
}
