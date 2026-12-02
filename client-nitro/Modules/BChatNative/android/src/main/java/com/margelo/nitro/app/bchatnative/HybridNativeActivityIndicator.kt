package com.margelo.nitro.app.bchatnative

import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.NitroViewGroup
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

// BChat ships on iOS only; on Android this renders as a plain view.
class HybridNativeActivityIndicator
private constructor(
  override val nativeState: ViewState,
) : HybridNativeActivityIndicatorSpec(), NativeView, ViewOperations by nativeState {
  override var animating: Boolean = true
  override var hidesWhenStopped: Boolean = true
  override var color: Double? = null
  override var size: String = "small"

  init {
    nativeState.bind(this)
  }

  companion object : HybridNativeActivityIndicatorSpec.Companion {
    override fun constructor(): HybridNativeActivityIndicator {
      val view = NitroViewGroup(AndroidHost.context)
      return HybridNativeActivityIndicator(ViewState(view))
    }
  }
}
