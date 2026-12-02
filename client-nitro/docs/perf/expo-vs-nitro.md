# Expo vs NitroUI: performance on the iOS simulator

Side A is the Expo app as it ships from `main`; side B is the NitroUI port at `feat/nitro-ui`
`9c4f4e2`. Both are Release builds on identical iOS 27.2 simulators against one fixture backend.
These are simulator measurements, so only the A/B ratios carry over to a phone, not the absolute
values. 11 alternating runs per side (6 for scroll CPU), after one discarded warm-up round.

| Metric | Verdict | A Expo, median [range] | B NitroUI, median [range] | B vs A |
|---|---|---|---|---|
| Launch to inbox content visible | B faster | 2,563 ms [2,493–2,630] | 2,373 ms [2,277–2,477] | −190 ms (−7%) |
| Launch to inbox settled | B faster, mostly by skipping A's slide transition | 2,897 ms [2,825–2,947] | 2,373 ms [2,277–2,477] | −523 ms (−18%) |
| Open CS 35L: messages visible after tap | no practical difference (one recorded frame) | 126 ms [116–150] | 111 ms [104–122] | −15 ms |
| Open CS 35L: screen settled after tap | no measurable difference | 456 ms [448–497] | 457 ms [447–485] | ±0 |
| Memory footprint, inbox | B lower | 49.1 MB [48.8–49.5] | 34.3 MB [34.2–34.5] | −30% |
| Memory footprint, chat scrolled to top | B lower | 81.4 MB [80.9–81.9] | 44.3 MB [44.1–44.5] | −46% |
| App CPU time, scripted chat scroll | B lower | 2.2 s [2.1–2.3] | 1.2 s [1.2–1.3] | −45% |
| App bundle, arm64 only | B smaller | 40.1 MB | 27.6 MB | −31% |
| JS bundle (Hermes bytecode) | B smaller | 5.17 MB | 0.63 MB | −88% |

The differences in launch time come from app startup before the splash screen and from a
transition that only A plays. Opening a chat is bound by the push animation on both sides. The
memory difference is mostly Core Animation and Core Graphics bitmap memory in the chat, and the
scroll-CPU difference matches A's JavaScript thread, which B does not have during scrolling.
Frame rate and smoothness were not measured and cannot be claimed from a simulator.

## What was compared

| | A: Expo (reference) | B: NitroUI port |
|---|---|---|
| Source | `main` `client/` (Expo SDK 54, RN 0.81.5, New Architecture, Hermes) | `feat/nitro-ui` @ `9c4f4e2` `client-nitro/` (NitroUI 0.2.1, Hermes), includes U4 media viewer |
| Build | Release, JS bundle embedded: `npm ci`, `expo prebuild --platform ios`, `pod install`, `xcodebuild -configuration Release -sdk iphonesimulator` (`scripts/perf/build-expo.sh`) | Release: `bun run ios --build-only --release` with `bun scripts/use-fixture.ts http://localhost:3110` (turned off again before committing) |
| API | `EXPO_PUBLIC_API_URL=http://localhost:3110`, other env as `eas.json` production | `FIXTURE_API_URL = "http://localhost:3110"` |
| Session | normal fixture user @ana, signed in once through the App Review form; `scripts/perf/signin-proxy.mjs` answered that one request with @ana's token, then the real backend replaced it | normal fixture user @ana via `/__fixture/launch` once, then launch mode `keep` |
| Notifications prompt | never shown (the app skips push on simulators) | answered "Don't Allow" once (fixture builds run push setup on the simulator) |

Both talk to one fixture backend (`scripts/fixture-backend.mjs --port 3110`, started by
`scripts/perf/start-backend.sh`, which timestamps every request), so both see the same users,
chats and 34 CS 35L messages. Each side has its own fresh "iPhone 18 Pro" / iOS 27.2 simulator
(`BChat-B-expo`, `BChat-B-nitro`); only the measured one is booted.

Host: 18-core Apple silicon Mac, 48 GB, Xcode 27.2. Other agents' simulators and builds were
running on the same machine throughout (see "Noise control").

### Changes needed to run side A at all

- Xcode 27.2 refuses the 9.0 to 13.4 deployment targets of some pods' resource bundles, so the
  build passes `IPHONEOS_DEPLOYMENT_TARGET=15.1` (Expo SDK 54's own minimum) to every target.
- iOS 27 traps at launch (`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`,
  `EXC_BREAKPOINT`) any app linked against the iOS 27 SDK that has not adopted the UIScene
  lifecycle. Expo SDK 54's `AppDelegate` has not. A store build of `main` comes from an
  Xcode 26 SDK and runs in the pre-27 compatibility mode, so after building, the script records
  SDK 26.0 in the binary's `LC_BUILD_VERSION` (`vtool -set-build-version iossim 15.1 26.0`) and
  re-signs it. No source or native code changed. Side B links the iOS 27 SDK normally.

## Method

12 rounds alternate A then B. Round 0 is a discarded warm-up: the first launch after install
and the first boot. Rounds 0 to 4 ran through `scripts/perf/run-all.sh`, and rounds 5 to 11 one
run at a time through `scripts/perf/one-run.sh`, for the priority reason under Noise control.
Each run (`scripts/perf/capture.mjs`):

1. shuts down the other simulator, boots this one and waits 45 s;
2. waits until no build runs (`xcodebuild`, `swift-frontend`, `clang`, `ld`, `hermesc`, `pod`,
   Metro or `nitro-ui`) and CPU idle (top, 1 s sample) is at least 70% for rounds 0 to 3, or 50%
   after that;
3. terminates the app, starts `simctl io recordVideo` (H.264, variable frame rate: a frame is
   written whenever the screen changes, with its time), and runs `simctl launch`;
4. after 7 s plus 3 s, takes a screenshot and measures memory (`vmmap --summary`
   "Physical footprint", and `ps -o rss`);
5. records the screen again and taps the CS 35L row with `axe tap` (same point on both sides);
6. measures the app's and this simulator's `backboardd` CPU time (`ps -o time`) over a 5 s idle
   window, then over a scripted scroll: 12 `axe swipe`s of 300 pt / 0.5 s (4 up, 4 down, 4 up;
   3 reach the top on both sides) plus 1.5 s;
7. takes a screenshot at the top of the chat and measures memory again.

`scripts/perf/analyze.mjs` turns the recordings into endpoints with one definition for both
sides. Frames are compared at 96 px wide, greyscale, ignoring the status bar and home
indicator; a pixel "changed" if it differs by more than 24 grey levels.

| Endpoint | Definition |
|---|---|
| launch anim start | first frame that differs from the home screen by more than 2% of pixels (the system zoom starts) |
| first app frame | first frame differing by more than 2% from the launch screen (the frame 0.5 s after the zoom starts) |
| inbox content visible | first frame showing the final inbox, allowing it to be mid-way through a horizontal push (final frame shifted right by dx matches within 2%) |
| inbox settled | first frame after which every frame is within 1% of the final frame |
| tap | exit of the `axe tap` process (the touch has been delivered by then) |
| chat first change | first frame differing from the inbox by more than 0.5% |
| chat messages visible / settled | as for the inbox, against the final chat frame |

Launch times are measured from "launch anim start", so `simctl` overhead is excluded; the time
from the `simctl launch` command to that frame is reported separately and is the same on both
sides. The backend log gives a second, independent clock for the launch path.

Checks on every run ("did it happen", "did it error"): the last recorded frame matches the
screenshot taken afterwards, and the inbox, chat and chat-top screenshots match the warm-up
round's (verified by eye) within 0.5% of pixels (different screens score 29% or more; the same
screen on A versus B about 1.3%); the app was still running; the backend logged no 4xx/5xx; no
build process appeared during the run. Runs failing any check are excluded from the summary.

Raw per-run values: `runs.csv`. Recordings, screenshots and memory reports are not committed;
rerun with the scripts.

## Results

Medians with [min–max]. n is runs per side. p is a two-sided Mann-Whitney rank-sum test
(normal approximation). "Clock" says which clock the value comes from.

### 1. Cold launch (n = 11 per side)

| Endpoint | Clock | A | B | B − A | p |
|---|---|---|---|---|---|
| `simctl launch` → system zoom starts | video | 239 [228–246] | 235 [207–241] | −4 | 0.09 |
| splash route mounted (its `GET /api/users/me`), from `simctl launch` | backend | 1,762 [1,678–1,828] | 1,529 [1,424–1,635] | −233 | <0.001 |
| `GET /api/chats` sent, from `simctl launch` | backend | 2,737 [2,665–2,791] | 2,566 [2,486–2,662] | −171 | <0.001 |
| inbox content first visible, from zoom start | video | 2,563 [2,493–2,630] | 2,373 [2,277–2,477] | −190 | <0.001 |
| inbox settled, from zoom start | video | 2,897 [2,825–2,947] | 2,373 [2,277–2,477] | −523 | <0.001 |
| inbox settled, from `simctl launch` | both | 3,131 [3,058–3,186] | 2,595 [2,513–2,688] | −536 | <0.001 |

"First app frame" (the first pixels that are not the launch screen) is in `runs.csv`
(`firstFrameMs`) but is **not comparable**. B's first screen continues its launch screen almost
pixel for pixel (the ported splash logo), so the 2% threshold sometimes catches it at about
1.25 s and once at 2.25 s. The splash route's first request is used instead: both apps run the
same `logo.tsx` effect, which starts the session check and a 1,000 ms minimum timer on mount.

B is handicapped on this path. A fixture build fetches `GET /__fixture/launch` before its first
render (first request at 1,404 ms), and runs the push-permission check on the simulator, which A
skips. Neither cost was removed, so B's lead is if anything understated.

### 2. Open the CS 35L chat from the inbox (n = 11 per side)

| Endpoint (from the `axe tap` process exit) | A | B | B − A | p |
|---|---|---|---|---|
| chat screen with messages first visible (mid-push) | 126 [116–150] | 111 [104–122] | −15 | 0.001 |
| screen settled | 456 [448–497] | 457 [447–485] | +1 | 0.51 |
| `GET /api/chats/<id>/messages` received by the backend | 32 [26–41] | 35 [32–39] | +2 | 0.03 |
| first change of any kind | 95 [−5–140] | 89 [84–107] | — | 0.79 |

The recording delivers a frame about every 15 to 17 ms, so the 15 ms "visible" difference is one
frame, and the tap reference has its own uncertainty (see Limiters). Treat it as no practical
difference. "First change" is inconclusive on A. In some runs the row's press highlight crosses
the 0.5% threshold at touch-down, before `axe` exits (about −1 ms), and in others it does not
(about +95 ms, the push start). B never registers a highlight. Both apps show the messages
inside the incoming screen, and neither shows a loading state.

### 3. Memory (n = 11 per side)

| | A | B | B vs A | p |
|---|---|---|---|---|
| physical footprint at the inbox (vmmap) | 49.1 MB [48.8–49.5] | 34.3 MB [34.2–34.5] | −30% | <0.001 |
| physical footprint, chat scrolled to the top | 81.4 MB [80.9–81.9] | 44.3 MB [44.1–44.5] | −46% | <0.001 |
| peak footprint over the run | 103.0 MB [102.5–103.4] | 44.8 MB [44.5–45.0] | −57% | <0.001 |
| RSS at the inbox / chat top (`ps`) | 399 / 450 MB | 370 / 395 MB | −7% / −12% | <0.001 |

RSS mostly counts shared simulator frameworks mapped into both processes. Physical footprint,
which is what jetsam acts on, is the meaningful figure. Where the difference sits (median dirty
MB from `vmmap`, runs 1 to 9):

| Region | inbox A / B | chat top A / B |
|---|---|---|
| CoreAnimation | 1.9 / 1.6 | **14.7 / 2.5** |
| CG Raster Data | 1.3 / 1.1 | **12.5 / 1.1** |
| Malloc (small) | 18.9 / 14.7 | 26.4 / 19.1 |
| Untagged (JS heap and other VM) | 10.2 / 4.5 | 13.3 / 10.2 |
| Image IO | 4.0 / 0.0 | 4.0 / 0.0 |

### 4. CPU time during the scripted chat scroll (n = 6 per side)

| | A | B | B vs A | p |
|---|---|---|---|---|
| app process CPU time over 12 swipes + 1.5 s (≈18.3 s wall) | 2.2 s [2.1–2.3] | 1.2 s [1.2–1.3] | −45% | 0.005 |
| this simulator's `backboardd` CPU time, same window | 2.0 s [2.0–2.1] | 1.8 s [1.8–1.9] | −9% | 0.005 |
| app CPU time over 5 s idle on the chat, before the scroll | 0.0 | 0.0 | — | — |

Only runs whose 12 swipes each took less than 3 s, at full priority (`nice` 0), with CPU idle of
at least 50% when the scroll started, count here (rounds 6 to 11; see Noise control). Every
counted run ended at the top of the chat, matching the golden screenshot.

### 5. Size on disk (one build each; deterministic)

| | A | B |
|---|---|---|
| `.app` total (simulator build, arm64 + x86_64) | 70.2 MB | 54.8 MB |
| `.app` with every Mach-O thinned to arm64 | 40.1 MB | 27.6 MB |
| main executable, arm64 slice | 12.4 MB | 26.2 MB |
| embedded frameworks (universal): React, hermes, ReactNativeDependencies | 22.7 + 9.5 + 2.5 MB | none (statically linked) |
| JS bundle | `main.jsbundle` 5,172,877 B, Hermes bytecode v96 | `main.hbc` 630,660 B, Hermes bytecode v100 |
| JS bundle, gzip -9 | 2.20 MB | 0.33 MB |
| `Assets.car` | 0.40 MB | 0.52 MB |

A device App Store download is thinned and compressed differently, so expect a similar ratio,
not these numbers. (`scripts/perf/sizes.sh`)

## Limiters

Profiling was done in separate runs that are not reported above, because `sample` slows the app
down.

- **Launch.** Both apps hold the splash route for at least 1,000 ms (`logo.tsx`). That floor
  covers 974 ms of A's path and 1,037 ms of B's: about a third of A's launch-to-settled time
  and 40% of B's. The 536 ms difference (A minus B) adds up from its parts:
  - +233 ms before the splash route mounts;
  - −63 ms in the floor window, where B's is longer;
  - +33 ms from `/api/chats` to content visible;
  - +333 ms of the push from the splash to the tabs, which A animates and B does not (B replaces
    in place, showing a spinner for about 30 ms).

  The last item is a behaviour difference in the port, not speed. Without it B is about 200 ms
  (7%) faster. **Why** B reaches its splash route 233 ms sooner is not attributed. Sampling at
  launch was dominated by `dyld_sim` (72 to 78% of samples on both sides) and perturbed the
  launch so much that no Hermes or app code appeared in the window. The likely suspects are A
  loading and running an 8× larger bytecode bundle and initialising React Native and the Expo
  modules, but that is unverified. An Instruments App Launch trace on a device would settle it.
- **Chat open.** Both sides play a native push of about 330 ms (settled minus visible), and the
  messages request goes out about 30 ms after the tap is delivered and comes back from localhost
  at once. "Settled" is bound by the animation, which is why it is identical. The tap time is
  the `axe` process exit. `axe` spends about 0.55 s creating HID services and then touches, so
  the touch lands shortly before the exit. The offset is the same tool path on both sides, but
  its size is unknown (a few tens of ms), so absolute tap-to-X values may be early or late by
  that much.
- **Memory.** About 24 MB of the 37 MB gap at the chat top is Core Animation and CG raster
  memory, which is bitmap backing stores. A Fabric text view draws into its own layer bitmap, and
  A's `FlatList` mounts every message, not only the visible ones (34 messages, within its window).
  That would explain it, but it is not verified per layer. A further 4 MB is an Image IO decode
  present only in A (its splash image path), and 4 to 7 MB is malloc. At the inbox the largest
  gap is "Untagged" VM (+5.7 MB), consistent with A's larger Hermes heap.
- **Scroll CPU.** During the scroll, `sample` put 56% of A's busy samples on the main thread and
  41% on React's `com.facebook.react.runtime.JavaScript` thread (Hermes interpreter and React,
  which run virtualization and scroll handlers in JS). B had 94% on the main thread, spent in
  UIKit, NitroUI and Core Animation, with Hermes at about 1%. The JavaScript thread's share
  roughly equals A's extra CPU second. `sample` captured only 0.4 to 0.5 s of busy samples, far
  less than `ps` reports, so use it for proportions only. Whether B's main thread meets each
  frame deadline is a frame-timing question that this setup cannot answer.
- **Sizes.** A ships React Native, Hermes and the Expo modules as separate frameworks plus a
  5.2 MB bytecode bundle. B links its runtime into one 26 MB arm64 executable and ships 0.63 MB
  of bytecode, because the UI layer is native and not in JS.

## Noise control

Other agents were building and running simulators on this Mac throughout the series. Measures
taken:

- No measured phase overlapped a build. `capture.mjs` waits for quiet before launch, and from
  round 5 also before the tap and before the scroll, and records the build-process count at
  each phase. All counts are 0 except one, which came after r2-A's measurements had finished.
- The load average was useless as a gate. It sat at 15 to 48 while the CPU was 60 to 90% idle,
  with about 2,000 processes and several booted simulators. CPU idle from `top` is the gate:
  at least 70% for rounds 0 to 3, then at least 50%. From round 4 on, another worker's
  simulator spent hours downloading and unzipping system assets (about 170% CPU). Recorded
  idle: 61 to 92% at launch, 73 to 91% at the tap, 74 to 90% for every counted scroll.
- Rounds 0 to 5 were driven from a zsh background job, which zsh runs at `nice` 5
  (`BG_NICE`), and so was `axe`. Under load this stalled single `axe swipe` calls for up to
  13 minutes (r2-B, r3-A, r3-B, r4-A) and stretched one capture timer (r4-B). With `axe`
  throttled, the gesture also did less scrolling on both sides: app CPU was 0.5 s on B and
  1.5 s on A, against 1.2 and 2.2 s at `nice` 0. So scroll CPU counts only the `nice` 0 rounds
  (6 to 11). Launch, chat-open and memory medians were the same at both nice levels on each
  side, within run-to-run spread, so all 11 rounds count for those. The apps themselves always
  ran at `nice` 0, launched by the simulator's launchd.
- A and B alternated in every round, so drift and the other worker's load hit both sides alike.

## What this cannot tell you

- The simulator runs on the Mac's CPU and GPU, not an iPhone's. Absolute times, CPU seconds and
  memory will not match a device; read the A/B ratios, not the numbers.
- Frame rate, dropped frames and 120 Hz smoothness are not measured: the simulator's display
  pipeline and the screen recorder are not a device's, and no frame-rate claim is made.
- "Cold" launch here means the process was not running. The binaries stay in the Mac's file
  cache between runs, so this is closer to a warm launch on a device; dyld closures and
  page-in costs on a phone are not represented.
- Rendering on the simulator goes through `backboardd` and SimRenderServer on the Mac GPU, so
  render-server and GPU cost are only partly visible in the `backboardd` CPU column.
- The fixture backend is on localhost: network latency is near zero, which makes the 1 s splash
  floor and app work dominate more than they would on cellular.

A physical-device run would add: true cold launch (after reboot or memory pressure),
Instruments App Launch / Time Profiler / Animation Hitches traces, displayed-frame durations
during the scroll and the push animation, jetsam-relevant memory, and energy.

## Rerun

```sh
cd client-nitro
(cd ../server && npm ci)
sh scripts/perf/start-backend.sh 3110 /tmp/bchat-backend.log
sh scripts/perf/build-expo.sh http://localhost:3110         # side A
bun scripts/use-fixture.ts http://localhost:3110 && bun run ios --build-only --release && bun scripts/use-fixture.ts off   # side B
# create two simulators, install each .app, sign each in once (see "What was compared"),
# then fill in chat row coordinates in scripts/perf/bench.config.json if the layout moved
# Run from a foreground shell, or with zsh's BG_NICE off: a niced axe stalls and changes the gesture.
for R in 0 1 2 3 4 5 6; do for S in A B; do
  sh scripts/perf/one-run.sh $S $R <udid A> <udid B> <out dir> /tmp/bchat-backend.log
done; done
node scripts/perf/analyze.mjs <out dir> docs/perf/runs.csv --golden-A <out dir>/r0-A --golden-B <out dir>/r0-B
sh scripts/perf/sizes.sh ../client/ios/build/Build/Products/Release-iphonesimulator/BChat.app \
  .nitro/build/Build/Products/Release-iphonesimulator/NitroUI.app
```
