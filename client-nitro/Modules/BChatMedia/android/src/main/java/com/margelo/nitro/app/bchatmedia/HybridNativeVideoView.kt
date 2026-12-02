package com.margelo.nitro.app.bchatmedia

import com.margelo.nitro.core.Callback
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.NitroViewGroup
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

// BChat ships on iOS only; on Android this renders as a plain view.
class HybridNativeVideoView
private constructor(
  override val nativeState: ViewState,
) : HybridNativeVideoViewSpec(), NativeView, ViewOperations by nativeState {
  override var source: String = ""
  override var paused: Boolean = true
  override var muted: Boolean = false
  override var loop: Boolean = false
  override var contentFit: String = "contain"
  override var timeUpdateInterval: Double = 0.0
  override val currentTime: Double get() = 0.0
  override val duration: Double get() = 0.0
  override var onStatusChange: Callback<(status: String, duration: Double) -> Unit>? = null
  override var onPlayingChange: Callback<(playing: Boolean) -> Unit>? = null
  override var onTimeUpdate: Callback<(position: Double) -> Unit>? = null
  override var onFirstFrame: Callback<() -> Unit>? = null

  override fun seek(ms: Double) {}

  init {
    nativeState.bind(this)
  }

  companion object : HybridNativeVideoViewSpec.Companion {
    override fun constructor(): HybridNativeVideoView {
      val view = NitroViewGroup(AndroidHost.context)
      return HybridNativeVideoView(ViewState(view))
    }
  }
}
