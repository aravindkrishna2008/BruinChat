package com.margelo.nitro.app.googlesignin

import com.margelo.nitro.core.Promise

class HybridGoogleSignIn : HybridGoogleSignInSpec() {
  override fun signIn(clientId: String, serverClientId: String, hostedDomain: String): Promise<GoogleSignInResult> =
    Promise.rejected(UnsupportedOperationException("iOS only"))

  override fun signOut() {}

  companion object : HybridGoogleSignInSpec.Companion {
    override fun constructor() = HybridGoogleSignIn()
  }
}
