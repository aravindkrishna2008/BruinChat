# Running the NitroUI app against the fixture backend

The fixture backend runs the real `../server` (Express + socket.io) against an
in-memory MongoDB with seeded users, chats and messages. Use it to check a
ported screen on a simulator without production data.

## 1. Start the backend

```sh
(cd ../server && npm ci)            # once
node scripts/fixture-backend.mjs --as normal   # --port defaults to 3000
```

It listens on port 3000, or the next free port if 3000 is busy, and prints
that URL. The script sets its own `JWT_SECRET`, turns on review login
(`reviewer@bchat.test` / `fixture-review-password`), puts rate limits in
shadow mode, and prints a JWT for every seeded user. To get them again, call
`curl localhost:3000/__fixture/users`; `GET /__fixture/db/user/<key|id>` returns one user's stored profile fields.

| `--as`       | id                         | user                                              |
| ------------ | -------------------------- | ------------------------------------------------- |
| `normal`     | `650000000000000000000001` | @ana, onboarded, in CS 35L + MATH 32B, DM with ben |
| `second`     | `650000000000000000000002` | @ben, DM with ana                                 |
| `third`      | `650000000000000000000003` | @cam                                              |
| `admin`      | `650000000000000000000004` | @ada, role admin (1 pending report)               |
| `terms`      | `650000000000000000000005` | @tess, has not accepted the terms                 |
| `onboarding` | `650000000000000000000006` | @quinn, no year (questionnaire)                   |
| `many`       | `650000000000000000000007` | @maya, 26 class chats (inbox pagination)          |
| `empty`      | `650000000000000000000008` | @eli, no courses or chats (empty inbox)           |
| `muted`      | `650000000000000000000009` | @dana, muted 5 days, pending user report          |
| `banned`     | `650000000000000000000010` | @evan, banned (server rejects its token)          |
| `decline`    | `650000000000000000000011` | @dara, terms not accepted (decline path)          |
| `u6banned`   | `650000000000000000000020` | @bo, banned; fixture fakes `/api/users/me` so the app reaches `/banned` |
| `review`     | from server                | App Review demo user                              |
| `signed-out` | -                          | no token                                          |

Chats:

- CS 35L `652000000000000000000001`: 34 messages, including a thread root
  with 2 replies, reactions, an image, a reply-to and a mention.
- MATH 32B `652000000000000000000002`.
- PHYSICS 1A `652000000000000000000003`: ana is not a member.
- DM ana and ben `652000000000000000000016`.

There is one pending report, `654000000000000000000001`.

The backend cannot reach Cloudinary. Seeded media is signed with fixture
credentials, so image tiles and uploads fail unless real `CLOUDINARY_*`
values are set in the environment.

## 2. Point the app at it

The API URL is fixed when the app is built. NitroUI has no `process.env`, so
the override is the `FIXTURE_API_URL` line in `src/config.ts`:

```sh
bun scripts/use-fixture.ts                        # http://localhost:3000
bun scripts/use-fixture.ts http://localhost:3001  # if the backend moved
bun scripts/use-fixture.ts off                    # set it back before committing
```

`tests/config.test.ts` fails while the override is on, so a fixture build
cannot be committed by accident.

## 3. Build and launch (Release)

```sh
bun run ios --device <your-simulator-udid> --release
xcrun simctl launch --terminate-running-process <udid> com.bchatdevx.bchat
```

### Keychain (SecureStore) in CLI builds

`bun run ios` builds for the simulator with `CODE_SIGNING_ALLOWED=NO`, so
Xcode attaches no entitlements and Keychain calls would fail with
`errSecMissingEntitlement` (-34018), losing the session token. The app target
handles this itself: only when the SDK is the simulator and signing is off,
`OTHER_LDFLAGS` links `ios/Simulator.entitlements` (a keychain access group)
into the binary's `__TEXT,__entitlements` section, which is where the
simulator reads entitlements. Check a build with:

```sh
otool -s __TEXT __entitlements .nitro/build/Build/Products/Release-iphonesimulator/NitroUI.app/NitroUI | head -3
```

Builds that Xcode signs (running from Xcode, or a device build with a team)
get no extra flags and use the target's normal signing and capabilities.
Don't put `keychain-access-groups` into a signed entitlements file for the
simulator: an ad-hoc signature carrying it is refused at launch
(`OS_REASON_EXEC`).

## 4. Pick who is signed in

A fixture build fetches `GET /__fixture/launch` before it renders. The app
then stores that user's token, or clears it for `signed-out`. To switch
users, change the backend's launch setting and relaunch the app. No rebuild
is needed.

```sh
curl -X POST localhost:3000/__fixture/launch -H 'content-type: application/json' -d '{"as":"admin"}'
xcrun simctl launch --terminate-running-process <udid> com.bchatdevx.bchat
```

`{"as":"keep"}`, the default when `--as` is omitted, leaves the stored session as it is.

## 5. Dev probe and logs

Fixture builds add a "Dev probe" button to the placeholder screens, which
opens the route `/__dev/probe`. The probe shows:

- the result of `GET /api/users/me`;
- the user's chats;
- the socket state and the `joinChat` ack for the first class chat;
- the most recent `newMessage`.

It also has buttons that push routes with params, go back and sign out.

To trigger a `newMessage` from the shell:

```sh
TOKEN=$(curl -s localhost:3000/__fixture/users | node -pe 'JSON.parse(require("fs").readFileSync(0)).second.token')
curl -X POST localhost:3000/api/chats/652000000000000000000001/messages \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"text":"hello"}'
```

JS console output goes to os_log at Info level, so pass `--info`:

```sh
xcrun simctl spawn <udid> log stream --info --style compact \
  --predicate 'subsystem == "com.bchatdevx.bchat" AND category == "JavaScript"'
```

Fixture builds log:

- the navigation stack after each change, e.g.
  `[nav] tabs(home > profile > settings) > __dev/probe`;
- `[DevProbe] ...` lines from the probe;
- `[fixture] launch mode=...` at startup.
