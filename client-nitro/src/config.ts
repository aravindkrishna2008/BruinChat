// Production values mirror ../client/eas.json (build.production.env) and app.json (extra.eas.projectId).
export const PRODUCTION_API_URL = "https://api-production-7bc9.up.railway.app";
export const GOOGLE_WEB_CLIENT_ID = "570423026036-kbhbmrnc8bag2ph2p1311roqe853pqvn.apps.googleusercontent.com";
export const GOOGLE_IOS_CLIENT_ID = "570423026036-ic6kv2r4pncr3fp025cmg9uemd96niqm.apps.googleusercontent.com";
export const EAS_PROJECT_ID = "9eec16f8-598a-4c9a-bd4a-ab50ed0e0668";

// Debug override for the fixture backend, written by `bun scripts/use-fixture.ts`.
// Must be null in commits; tests/config.test.ts enforces it.
export const FIXTURE_API_URL: string | null = null;

export const API_URL = FIXTURE_API_URL ?? PRODUCTION_API_URL;
