# BChat Expo → NitroUI port: program plan and worker contract

Goal: ship BChat as a NitroUI app on iOS with the same screens and behavior as the Expo client in `../client`. The Expo client stays as the reference. Android is out of scope for now.

Read first, in this order:
1. This file (contract; do not edit it — request changes in your report).
2. `docs/PORTING.md` (verified NitroUI 0.2.1 facts and recipes).
3. `AGENTS.md` and `.agents/skills/nitro-ui-migrate-react-native/SKILL.md`, plus `.agents/skills/nitro-ui-native-code/SKILL.md` if you write native code.
4. The original source of every file you port, under `../client`.

## Architecture (decided)

The app keeps the Expo client's file tree and RN-shaped component code. Host packages are replaced by three app-owned layers that mimic the subset of the RN / Expo API BChat uses, implemented on NitroUI:

| Layer | Path | Replaces |
|---|---|---|
| UI primitives | `src/ui/` (barrel `src/ui/index.ts`) | `react-native` components and `StyleSheet`, `react-native-safe-area-context`, `expo-linear-gradient`, `expo-blur`, `@expo/vector-icons`, `expo-status-bar` |
| Platform services | `src/platform/` (one file per service) | `Alert`, `Linking`, AsyncStorage, `expo-secure-store`, `expo-constants`, `expo-image-picker`, `expo-file-system`, `expo-video-thumbnails` |
| Navigation | `src/navigation/` (barrel `src/navigation/router.ts`) | `expo-router`, `@react-navigation/bottom-tabs` hooks |

Ported app files mirror the Expo tree under `src/`: `client/app/**` → `src/app/**`, `client/components/**` → `src/components/**`, `client/context/**` → `src/context/**`, `client/lib/**` → `src/lib/**`, `client/legal/**` → `src/legal/**`. Relative imports between app files therefore stay valid. Only host-package imports are rewritten, by the codemod (`scripts/port-file.ts`, owned by F2) to relative paths into the three layers.

Rules:
- Screens never import `nitro-ui-*` directly except for something the layers lack. Missing capability goes into the owning layer (request it if you do not own the layer).
- Web-only branches (`Platform.OS === "web"`, `*.web.ts`) are dropped, not ported.
- No `process.env.*`. Config lives in `src/config.ts` (F2): `API_URL`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `EAS_PROJECT_ID`. Production values come from `../client/eas.json`. A debug override for `API_URL` (fixture backend) must exist; F2 decides the mechanism and documents it in `docs/RUNNING.md`.
- Nested `<Text>` with different styles is unsupported by the renderer. Concatenate the strings in the primitive; hand-port spans whose styling matters (mentions, Markdown bold) and note it.

## Layer contracts

Signatures mirror the RN / Expo API that the Expo client actually calls (see `../client`). Mirror behavior, not every option.

### `src/ui` (F1)
- Components: `View`, `Text`, `TextInput`, `Image`, `ScrollView`, `FlatList`, `Pressable`, `TouchableOpacity`, `Modal`, `ActivityIndicator`, `Switch`, `KeyboardAvoidingView`, `RefreshControl`, `SafeAreaView` (with `edges`), `LinearGradient` (`colors`, `start`, `end`), `BlurView` (`intensity`, `tint`), `StatusBar` (`style`), `Icon` (`name: IoniconName`, `size`, `color`; covers the 32 Ionicons names in the Expo client via SF Symbols).
- APIs: `StyleSheet` (`create`, `flatten`, `absoluteFill`, `absoluteFillObject`, `hairlineWidth`), `Dimensions`, `useWindowDimensions`, `useSafeAreaInsets`, `useColorScheme`, `Keyboard` (`dismiss`), `Platform` (`OS: "ios"`, `select`).
- Types: `StyleProp`, `ViewStyle`, `TextStyle`, `ImageStyle`, `LayoutChangeEvent`, `NativeScrollEvent`, `NativeSyntheticEvent`.
- Styles take RN style objects and arrays. Converting to NitroUI `layout`/`style`/text props is memoized per style object.
- `Text` resolves `fontFamily` `Quicksand_500Medium`, `Quicksand_600SemiBold` and `Quicksand_700Bold` to bundled fonts.
- `Image` takes `source={{ uri }}` and `source={require(...)}`, with a shared remote-image loader cache keyed by URL.
- `TextInput` supports at least `value`, `onChangeText`, `placeholder`, `placeholderTextColor`, `multiline`, `maxLength`, `secureTextEntry`, `keyboardType`, `returnKeyType`, `onSubmitEditing`, `autoCapitalize`, `autoCorrect`, `autoFocus`, `textContentType`, `editable`, `onFocus`, `onBlur`, `onSelectionChange`, text color and font. Missing renderer support is a `bun patch` of `nitro-ui-renderer`.
- Animation (`Animated`, `LayoutAnimation`, `PanResponder`) is not part of F1. Units port those by hand onto NitroUI's imperative animation API.

### `src/platform` (F1)
- `alert.ts`: `Alert.alert(title, message?, buttons?: { text: string; style?: "default" | "cancel" | "destructive"; onPress?: () => void }[])`, which presents a `UIAlertController`. Also `showActionSheet({ title?, message?, options: { text, style? }[] }): Promise<number | null>`.
- `storage.ts`: `AsyncStorage` with `getItem`, `setItem`, `removeItem` and `multiRemove`, backed by nitro-mmkv. Also `SecureStore` with `getItemAsync`, `setItemAsync(key, value, { keychainAccessible? })`, `deleteItemAsync` and `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, backed by the Keychain.
- `linking.ts`: `Linking.openURL(url)` for `mailto:` and `https:`.
- `constants.ts`: `appVersion` (CFBundleShortVersionString).
- `imagePicker.ts`: `requestMediaLibraryPermissionsAsync`, `requestCameraPermissionsAsync`, `launchImageLibraryAsync` and `launchCameraAsync`.
  - They take the option subset `../client` passes: `mediaTypes`, `allowsEditing` with `aspect: [1, 1]`, `quality`, `allowsMultipleSelection`, `selectionLimit`, `orderedSelection`, `videoMaxDuration`, and H.264 export.
  - They return `{ canceled, assets: { uri, type: "image" | "video", fileName, mimeType, fileSize, width, height, duration }[] }`, with `file://` URIs in the app's caches directory.
- `fileSystem.ts`: `getInfoAsync(uri)` → `{ exists, isDirectory, size }`.
- `videoThumbnails.ts`: `getThumbnailAsync(uri, { time })` → `{ uri, width, height }`.
- Info.plist strings: photos, camera and microphone, copied from `../client/app.json`.

### `src/navigation` (F2)
- `router.ts` exports:
  - `useRouter()` and a module-level `router`, each with `push(href)`, `replace(href)`, `back()`, `canGoBack()` and `dismissTo(href)`;
  - `useLocalSearchParams<T>()`, `useFocusEffect(cb)`, `useBottomTabBarHeight()`;
  - `Redirect`, `Link` (which opens external `https:` URLs too), and the type `Href`. An `Href` is a path string or `{ pathname, params }`.
- `routes.ts` is the single route table: path pattern → screen component, params and stack. It covers every route in `../client/app`.
- The tabs layout reproduces `../client/app/tabs/_layout.tsx`: home, profile, admin (only for admins, with a badge) and settings, plus its account gate.
- Every screen is `headerShown: false` with its own in-screen header, as in Expo.

### `src/lib`, `src/context`, `src/legal` (F2)
- Pure libs are copied byte-for-byte.
- `api.ts`, `socket.ts`, `session.ts`, `tokenStorage.ts`, `readState.ts`, `cloudinary.ts`, `mediaPicker.ts` and `messageMedia.ts` are ported onto the layers.
- The `googleNativeSignIn.ts` interface stays. Until U1 lands, its implementation throws `"Google Sign-In not yet ported"`.
- socket.io uses the verified recipe in `PORTING.md` §10. That means a `WebSocket` global shim installed in `src/index.tsx` before any import of socket.io, and a `FormData` shim for Cloudinary multipart.
- `context/ThemeContext.tsx` uses `useColorScheme` from `src/ui` and `AsyncStorage` from `src/platform/storage`.

Note on parallel branches: if your branch lacks a file another foundation worker owns, create it as a stub with the exact contract signature. Put `// STUB: owned by <unit>` on its first line. Integration takes the owner's version.

## Units and ownership

Phase 1, foundation. These run in parallel and are merged by the coordinator.
- **F1 ui+platform.** Owns `src/ui/**`, `src/platform/**`, `Modules/**`, `patches/**`, `src/assets/fonts/**`, `src/dev/**`, Info.plist permission keys, and the `patchedDependencies` and native deps in `package.json`. Evidence is the kitchen-sink screen `src/dev/KitchenSink.tsx`, which exercises every primitive and service on the simulator. It is reachable in debug through a route or launch argument that F1 documents.
- **F2 core+nav+tooling.** Owns `src/navigation/**`, `src/lib/**`, `src/context/**`, `src/legal/**`, `src/config.ts`, `src/index.tsx`, `src/App.tsx`, `src/app/**` (placeholder screens only), `scripts/**`, `tests/**` and `docs/RUNNING.md`. It also owns the app identity: bundle id `com.bchatdevx.bchat`, display name `BChat`, version `1.1.0`, app icon from `../client/src/assets/icon.png`, and the `bchat` URL scheme.
  - Deliverables:
    - the codemod `scripts/port-file.ts`;
    - the fixture backend `scripts/fixture-backend.mjs`, which runs `../server` against mongodb-memory-server with seed data: the review login enabled, a normal onboarded user with class chats and messages, an admin user, a pending report and a DM;
    - the lib tests running under `bun test`;
    - all 31 routes navigable as placeholders.

Phase 2, after foundation merges. Each unit runs `scripts/port-file.ts` on its files, then fixes what the codemod reports.
- **U1 auth + onboarding.**
  - Files: `app/index.tsx`, `app/auth/**`, `lib/session.ts`.
  - Adds the Google Sign-In module (`Modules/GoogleSignIn`, through the GoogleSignIn-iOS SPM package; `hostedDomain` `g.ucla.edu`, iOS URL scheme from `../client/app.json`) behind `lib/googleNativeSignIn.ts`.
  - Also ports the splash logo.
- **U2 inbox.**
  - Files: `app/tabs/home.tsx`, `app/direct.tsx`, `components/conversation/ConversationInbox.tsx`, `components/GradientButton.tsx`.
  - Inbox pagination, pull to refresh, read state and starting a DM.
- **U3 conversation.**
  - Files: `app/chat/[id].tsx`, `app/chat/[id]/thread/[threadId].tsx`, `ConversationScreen`, `MessageBubble`, `SwipeToReply`, `MessageActionsOverlay`, `ReactionEmojiPicker` (vendor `emojis.json`), `UserProfileSheet`, `ReportModal`.
  - Also a first `ChatMedia` and `chatMediaList` that show image and video tiles inline, without the fullscreen viewer.
  - Composer media: picker, camera, thumbnails, Cloudinary upload.
- **U6 profile, settings, misc.** Files: `app/tabs/profile.tsx`, `app/tabs/settings.tsx`, `app/blocked.tsx`, `app/reports.tsx`, `app/archived.tsx`, `app/about.tsx`, `app/banned.tsx`, `app/legal/[doc].tsx`, `components/Markdown.tsx`.
- **U7 admin.** Files: `app/tabs/admin.tsx`, `app/admin/[targetType]/[targetId].tsx`.
- **U8 push.**
  - Adds `Modules/Push`: permission, APNs registration, and an Expo push token from the `exp.host` `getExpoPushToken` endpoint with the APNs device token and `EAS_PROJECT_ID`, so the server's expo-server-sdk keeps working.
  - Also wires `registerForPushNotifications` in the root layout and adds the `aps-environment` entitlement.

Phase 3, after phase 2 merges.
- **U4 media viewing.**
  - Files: `ChatMedia`, `chatMediaList`, `MediaPreview`, `MediaGallery`, `MediaViewer`, `mediaOverlay`.
  - Adds a native video player view (AVPlayerLayer) and ports `modules/audio-session`.
  - Moves the gestures and animations onto NitroUI's gesture and animation APIs.
- **U5 chat info + search.** Files: `app/chat/[id]/info.tsx`, `app/chat/[id]/search.tsx`.

## Worker protocol

1. **Worktree.** Run `git -C /Users/aravind/Projects/BruinChat-nitro worktree add /Users/aravind/Projects/BruinChat-nitro-<unit> -b port/<unit> feat/nitro-ui`, then `cd client-nitro && bun install`. Work only there. Install `../server` deps there with `npm ci` if you run the fixture backend.
2. **Simulator.** Create your own with `xcrun simctl create "BChat-<unit>" "iPhone 18 Pro" com.apple.CoreSimulator.SimRuntime.iOS-27-2`, then boot it. Never touch another simulator.
3. **Build.** Use the Release build from `PORTING.md` §13. Builds are slow, so batch changes between builds. Run `bun run nitro-ui prepare --clean` after adding a module.
4. **Drive the UI.** Use `axe` (`~/.local/bin/axe`; see `axe --help`). `axe describe-ui --udid <udid>` gives frames, and `axe tap -x <x> -y <y> --udid <udid>` and `axe type '<text>' --udid <udid>` drive the app. Take screenshots with `xcrun simctl io <udid> screenshot <path>`.
5. **Evidence.** Save it to `/private/tmp/claude-501/-Users-aravind-Projects-BruinChat/106cdead-3074-4e20-8d8a-ebab31e39591/scratchpad/evidence/<unit>/`. Name each screenshot after the state it proves.
6. **Checks.** Before every commit, run `bun run typecheck` and `bun test` and get both to exit 0. Write no new comments except for a non-obvious why.
7. **Commit.** Commit on `port/<unit>` in small units, each verified before the next. End each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push, open PRs, or touch `main`, `feat/nitro-ui` or other branches.
8. **Scope.** Write only the paths your unit owns. If you need anything outside them, list it under "Requests" in your report rather than editing.
9. **Port faithfully.** Same copy, order, defaults, colors, spacing and states as the Expo source. If a feature cannot be ported, keep the control and report the gap. Do not silently remove or invent behavior.
10. **Report** (≤40 lines):
    - head SHA;
    - what works, with evidence paths, saying for each whether it ran on the simulator against the fixture backend or only type-checked;
    - remaining gaps against the Expo source, by file;
    - requests outside your scope;
    - the simulator UDID you created.
