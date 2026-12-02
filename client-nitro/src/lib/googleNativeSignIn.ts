// Native Google sign-in via Google's own SDK (Modules/GoogleSignIn). The
// returned ID token's audience is the web client ID, which is what the server
// verifies.
import { GoogleSignIn } from "app-googlesignin";
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "../config";

const UCLA_HOSTED_DOMAIN = "g.ucla.edu";

let instance: GoogleSignIn | undefined;
const googleSignIn = () => (instance ??= new GoogleSignIn());

// Returns the Google ID token, or null if the user cancelled.
export async function signInWithNativeGoogle(): Promise<string | null> {
  // Only offer UCLA accounts. The server enforces the domain regardless.
  const result = await googleSignIn().signIn(GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, UCLA_HOSTED_DOMAIN);
  if (result.cancelled) return null;
  if (!result.idToken) {
    throw new Error("Google did not return an ID token. Check the web client ID.");
  }
  return result.idToken;
}

// Clears Google's cached account so the next sign-in shows the account picker.
export async function signOutOfNativeGoogle(): Promise<void> {
  try {
    googleSignIn().signOut();
  } catch {
    // Not signed in with Google.
  }
}
