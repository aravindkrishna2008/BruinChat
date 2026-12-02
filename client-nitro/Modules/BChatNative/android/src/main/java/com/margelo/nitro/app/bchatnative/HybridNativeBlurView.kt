package com.margelo.nitro.app.bchatnative

import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.NitroViewGroup
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

// BChat ships on iOS only; on Android this renders as a plain view.
class HybridNativeBlurView
private constructor(
  override val nativeState: ViewState,
) : HybridNativeBlurViewSpec(), NativeView, ViewOperations by nativeState {
  override var intensity: Double = 50.0
  override var tint: String = "default"

  init {
    nativeState.bind(this)
  }

  companion object : HybridNativeBlurViewSpec.Companion {
    override fun constructor(): HybridNativeBlurView {
      val view = NitroViewGroup(AndroidHost.context)
      return HybridNativeBlurView(ViewState(view))
    }
  }
}
