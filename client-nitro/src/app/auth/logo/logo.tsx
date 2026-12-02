import { useEffect } from "react";
import { useRouter } from "../../../navigation/router";
import { Placeholder } from "../../../navigation/Placeholder";
import { resolveSignedInRoute } from "../../../lib/session";

// Placeholder for the splash (U1 ports its gradient and logo); the session
// check below is the Expo screen's, unchanged.
export default function Logo() {
  const router = useRouter();

  // Show the logo for at least a second while checking for a saved session,
  // so returning users skip sign-in.
  useEffect(() => {
    let cancelled = false;
    const minDelay = new Promise<void>((resolve) => setTimeout(() => resolve(), 1000));
    Promise.all([resolveSignedInRoute(), minDelay]).then(([route]) => {
      if (!cancelled) router.replace(route);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return <Placeholder route="/auth/logo/logo" />;
}
