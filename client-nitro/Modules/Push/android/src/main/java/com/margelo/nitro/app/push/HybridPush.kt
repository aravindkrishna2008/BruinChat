package com.margelo.nitro.app.push

import com.margelo.nitro.core.Promise

class HybridPush : HybridPushSpec() {
  override val isDevice: Boolean = true
  override val bundleIdentifier: String = ""
  override val installationId: String = ""
  override val apsEnvironment: String? = null

  override fun getPermissionStatus(): Promise<String> = Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun requestPermission(): Promise<String> = Promise.rejected(UnsupportedOperationException("iOS only"))
  override fun getDevicePushToken(): Promise<String> = Promise.rejected(UnsupportedOperationException("iOS only"))

  companion object : HybridPushSpec.Companion {
    override fun constructor() = HybridPush()
  }
}
