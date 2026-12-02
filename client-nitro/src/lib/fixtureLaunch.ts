// Fixture builds only (FIXTURE_API_URL set): before the first screen, ask the
// fixture backend which session to start with, so a worker can relaunch the
// app signed in as any seeded user, or signed out. See docs/RUNNING.md.
import { FIXTURE_API_URL } from "../config";
import { clearAuthToken, setAuthToken } from "./api";

export async function applyFixtureLaunch(): Promise<void> {
  if (!FIXTURE_API_URL) return;
  try {
    const res: Response = await fetch(`${FIXTURE_API_URL}/__fixture/launch`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.mode === "token" && typeof data.token === "string") await setAuthToken(data.token);
    else if (data.mode === "signed-out") await clearAuthToken();
    console.log(`[fixture] launch mode=${data.mode}${data.as ? ` as=${data.as}` : ""}`);
  } catch (err) {
    console.warn(`[fixture] launch config unavailable: ${String(err)}`);
  }
}
