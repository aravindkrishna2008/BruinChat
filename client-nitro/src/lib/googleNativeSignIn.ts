// Native Google sign-in via Google's own SDK. The returned ID token's
// audience is the web client ID, which is what the server verifies.
// U1 implements this with the GoogleSignIn-iOS module (hostedDomain g.ucla.edu,
// client IDs from src/config.ts).

// Returns the Google ID token, or null if the user cancelled.
export async function signInWithNativeGoogle(): Promise<string | null> {
  throw new Error("Google Sign-In not yet ported");
}

// Clears Google's cached account so the next sign-in shows the account picker.
export async function signOutOfNativeGoogle(): Promise<void> {
  // Nothing is cached until sign-in is ported.
}
