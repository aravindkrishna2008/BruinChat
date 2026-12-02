package com.margelo.nitro.app.bchatnative

import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.NitroViewGroup
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

// BChat ships on iOS only; on Android this renders as a plain view.
class HybridNativeDashedBorder
private constructor(
  override val nativeState: ViewState,
) : HybridNativeDashedBorderSpec(), NativeView, ViewOperations by nativeState {
  override var strokeColor: Double = 255.0
  override var lineWidth: Double = 1.0
  override var radius: Double = 0.0
  override var dotted: Boolean = false

  init {
    nativeState.bind(this)
  }

  companion object : HybridNativeDashedBorderSpec.Companion {
    override fun constructor(): HybridNativeDashedBorder {
      val view = NitroViewGroup(AndroidHost.context)
      return HybridNativeDashedBorder(ViewState(view))
    }
  }
}
