import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/GoogleSignIn'

export interface GoogleSignInResult {
  /** The Google ID token; absent when the user cancelled. */
  idToken?: string
  cancelled: boolean
}

/** Google's native sign-in (GoogleSignIn-iOS). */
@iOS({ language: 'swift', implementation: { className: 'HybridGoogleSignIn' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridGoogleSignIn' } })
export declare class GoogleSignIn extends HybridObject {
  public constructor()
  /** Presents Google's sign-in sheet. `serverClientId` is the audience of the returned ID token. */
  signIn(clientId: string, serverClientId: string, hostedDomain: string): Promise<GoogleSignInResult>
  signOut(): void
}
