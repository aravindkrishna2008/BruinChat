package com.margelo.nitro.app.bchatnative

import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.NitroViewGroup
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

// BChat ships on iOS only; on Android this renders as a plain view.
class HybridNativeSwitch
private constructor(
  override val nativeState: ViewState,
) : HybridNativeSwitchSpec(), NativeView, ViewOperations by nativeState {
  override var value: Boolean = false
  override var enabled: Boolean = true
  override var onTrackColor: Double? = null
  override var offTrackColor: Double? = null
  override var thumbColor: Double? = null
  override var onValueChange: com.margelo.nitro.core.Callback<(value: Boolean) -> Unit>? = null

  init {
    nativeState.bind(this)
  }

  companion object : HybridNativeSwitchSpec.Companion {
    override fun constructor(): HybridNativeSwitch {
      val view = NitroViewGroup(AndroidHost.context)
      return HybridNativeSwitch(ViewState(view))
    }
  }
}
