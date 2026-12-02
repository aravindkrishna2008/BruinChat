package com.margelo.nitro.app.bchatmedia

import com.margelo.nitro.core.Promise

// BChat ships on iOS only; Android keeps compiling with rejecting implementations.
class HybridBChatMedia : HybridBChatMediaSpec() {
  override fun releaseAudio(): Promise<Unit> = Promise.resolved(Unit)
  override fun getVideoDuration(uri: String): Promise<Double> =
    Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun constrainPanToSwipeDown(view: com.margelo.nitro.renderer.HybridViewSpec, ratio: Double) {}

  companion object : HybridBChatMediaSpec.Companion {
    override fun constructor() = HybridBChatMedia()
  }
}
