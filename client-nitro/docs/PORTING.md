# Porting BChat (Expo / React Native) to NitroUI 0.2.1 — iOS

Authoritative guide for worker agents. Grounded in the **installed** SDK (`node_modules/nitro-ui-*@0.2.1`, `nitro-core@1.0.0-alpha.nightly.137`, Hermes `static_h 260318099`, Bun 1.3.14, Xcode 27 / iOS 27.2 simulator).

Legend: **[run]** = executed on the iOS simulator (harness or app build, 2026-12-01). **[tsc]** = example typechecked against 0.2.1 types. **[src]** = read in SDK source. **unverified** = inferred, not tested.

Screenshots of the probe Release build: `nitro-probe/shot-release-home.png` (tabs, SF Symbols, font, shadow card) and `nitro-probe/shot-release-1.png` (Chat 42 pushed via the `router` shim; anchored List and composer).

All probes live in `/private/tmp/claude-501/-Users-aravind-Projects-BruinChat/106cdead-3074-4e20-8d8a-ebab31e39591/scratchpad/nitro-probe/app` (a copy of this app's iOS host with bundle id `com.example.nitroprobe`). Its `src/examples/*` and `__tests__/*.harness.ts(x)` hold the full versions of the snippets below. Copy from there, not from memory.

NitroUI is **not React Native**. Nothing from `react-native`, `expo-*`, `react-native-*`, `@react-navigation/native`, `@expo/vector-icons`, or `react-native-safe-area-context` will bundle or run. The bundler is Rolldown with `platform: 'neutral'`, `mainFields: ['module','main']`. It does **not** apply the package.json `browser` or `react-native` fields, and it has no `.ios.tsx` / `.native.tsx` platform extensions **[src: nitro-ui-bundler/src/buildOptions.ts]**. An unresolved import is a build **error**.

---

## 0. Ground rules and gotchas (read first)

1. **Imports are split across three entry points.**
   - `nitro-ui-renderer`: components (`View`, `Text`, `TextInput`, `Image`, `ScrollView`, `ScrollViewContent`, `List`, `MaskedView`), hooks, gestures, `registerApp`, `renderRoot`, `Application`, `ViewController`, `Window`, `Keyboard`, `Appearance`, `registerView`, `viewPropsSetters`.
   - `nitro-ui-renderer/hybrids`: **`ImageLoader`, `ImageFactory`, `Fonts`, `Screen`, `Label`**, and the native `View` *type* that specs extend. These are not exported from the root **[tsc]**.
   - `nitro-ui-core`: `Platform`, `Linking`.
   - `LayoutStyleProps` is not exported from the root. Use `NonNullable<ViewProps['layout']>`.
2. **Add direct dependencies for anything you import.** Once `Modules/*` contains a workspace package, Bun 1.3 installs with the **isolated** linker, and transitive packages stop resolving from `src/`. In the probe, `@react-navigation/core` became unresolvable right after `nitro-ui module` ran **[run]**. Before porting, run `bun add @react-navigation/core@7.24.0 nitro-networking@0.2.1` (plus `nitro-mmkv@0.2.1` if you need storage). Keep the versions exactly as `nitro-ui-navigation` pins them so there is one copy of the React Navigation context.
3. **`process.env` is the string `"development"`** **[run: `PROCESS {"env":"development"}`]**. Every `process.env.EXPO_PUBLIC_*` reads as `undefined`, and there is no `.env` support. Put config in a `src/config.ts` constants module. `process.env.NODE_ENV` and `__DEV__` are replaced at bundle time.
4. **Use relative imports.** Whether the bundler honors tsconfig `paths` aliases such as `@/lib/...` is unverified.
5. **Styles are split into props.** There is no `style={[a, b]}`, no `StyleSheet`, and no `className`. See §3.
6. **JS runs on the UI thread.** Keep row renders cheap. Dev builds warn when a List row bind takes more than 8.3 ms.
7. **After adding or removing a native module**, run `bun run nitro-ui prepare --clean` before building. An incremental build after adding a module failed with `module 'HermesJSI' is defined in both ...pcm` until a clean prepare **[run]**.

---

## 1. Entry, providers, mounting

`src/index.tsx` (starter, keep it):

```tsx
import { registerApp } from 'nitro-ui-renderer'
import { App } from './App'
registerApp(App)
```

- `registerApp(App)` installs runtime globals (its first import is `nitro-ui-runtime`). It then calls `Application.registerRoot`, which creates a `ViewController` with a white background, `renderRoot(<App/>)` and a `Window` per scene **[src: registerApp.ts]**.
- Providers (auth context, socket context, theme) go **inside** `App`, as plain React context. There is no `SafeAreaProvider` or `GestureHandlerRootView`.
- Custom window or splash screen: use `Application.registerRoot((scene) => { const c = new ViewController(); const w = new Window(scene, c); w.showSplashScreen('launch_screen'); renderRoot(<Ready window={w}/>, c); return w })`, then call `window.hideSplashScreen()` in a layout effect. This needs `launch_screen.storyboard` plus `UILaunchStoryboardName`. The starter uses an empty `UILaunchScreen` dict.
- Code that captures globals at import time (a socket client, API base URL) must load after the runtime. Anything imported from `App.tsx` is fine because `index.tsx` imports `nitro-ui-renderer` first and ESM evaluates it first.
- Debug builds start in a **dev launcher** that needs the dev server. Release builds run the embedded `main.hbc` **[src: NitroUIAppDelegate.swift]**.

---

## 2. Primitive mapping (RN → Nitro)

| React Native | NitroUI 0.2.1 | Notes |
|---|---|---|
| `View` | `View` (`nitro-ui-renderer`) | Props: `layout`, `style`, `gestureRecognizers`, `isUserInteractionEnabled`, `ref` (`ViewRef` = native `ContainerView`). |
| `Text` | `Text` | `children: string \| string[]` only. **No nested `<Text>` spans** (no inline bold or links). Props: `color fontSize fontWeight font lineHeight textAlign numberOfLines ellipsizeMode`. |
| `TextInput` | `TextInput` | Uncontrolled (`defaultValue` plus `ref.setText`). Many props are missing; see §7. |
| `Image` | `Image` | `image={ImageLoader \| Image}`, `resizeMode` (`cover` (default), `contain`, `center`, `stretch`), `recyclingKey`, `decodeSize`, `style.tintColor`. **No `source={{uri}}`**; see §8. |
| `ScrollView` | `ScrollView` + **one** `ScrollViewContent` child | Defaults to `flex:1`. Props are only `showsVertical/HorizontalScrollIndicator` and `contentInsetAdjustmentBehavior`. **No** `onScroll`, `scrollTo`, `horizontal`, `refreshControl`, `keyboardDismissMode`, or `pagingEnabled`. |
| `FlatList` | `List` + `createListDataSource` | Native recycling, self-sizing rows. `horizontal`, `refreshControl`, `contentPadding`, `anchorItem`, `estimatedItemSize`. **No** `inverted`, `onEndReached`, `scrollToIndex/End`, `ListHeader/Footer/Empty`, or `onScroll`. See §6. |
| `SectionList` | `List` with several row types | For example `{ header: {...}; row: {...} }`. Headers are not sticky. |
| `Pressable` / `TouchableOpacity` / `TouchableHighlight` | `View` + `TapGestureRecognizer` (+ `LongPressGestureRecognizer` for pressed state) | Build one shared `Pressable` (§4). |
| `Modal` | Stack screen with `presentation: 'modal'` (sheet), or an in-screen absolute overlay, or `presentModal` (presented `ViewController` + second React root) | See §5 and §2a. |
| `ActivityIndicator` | **missing** | Write a native view wrapping `UIActivityIndicatorView` (§12), or a rotating SF Symbol via `view.animate` / `setRotation`. |
| `Switch` | **missing** | Native view (`UISwitch`) or a JS toggle built from `View` + `Pressable`. |
| `KeyboardAvoidingView` | `useKeyboardInset()` + `paddingBottom` | §7. |
| `SafeAreaView` / `useSafeAreaInsets` | `useSafeAreaInsets()` from `nitro-ui-renderer` | Insets are relative to the **closest** view controller. Each navigation screen has its own. |
| `StatusBar` / `expo-status-bar` | **missing** | Follows the system or VC default (unverified). Needs native `preferredStatusBarStyle` work if required. |
| `Alert.alert` | **missing** | App-local module around `UIAlertController`. The pattern is verified in §12. |
| `Linking.openURL` | `Linking.openURL(url): Promise<void>` (`nitro-ui-core`) | No `canOpenURL`, `getInitialURL`, or `addEventListener('url')`. |
| `Dimensions` / `useWindowDimensions` | `useRootContext().view.getFrame()` + `controller.addOnSizeChangedListener` | `Screen` (`size`, `displayScale`) is reachable only through `Window.screen`, which needs custom `registerRoot`. |
| `useColorScheme` | `useColorScheme()` (`nitro-ui-renderer`) | `Appearance.getColorScheme()`, `addOnColorSchemeChangedListener`, `setColorScheme('light'\|'dark'\|'auto')`. |
| `Platform` | `Platform.OS`, `Platform.select({ ios, android })` (`nitro-ui-core`) | `select` requires **both** keys. No `Platform.Version`. |
| `Animated` / Reanimated | Imperative `view.animate(sec, AnimationCurve.X, () => {...}).startAnimation()` / `view.animateSpring(sec, damping, fn)` on a `ref` | No `Animated.Value`, interpolation, `LayoutAnimation`, or gesture-driven worklets. `requestAnimationFrame` exists for JS-driven frames. |
| `RefreshControl` | `List` prop `refreshControl={{ refreshing, onRefresh, tintColor?, progressViewOffset? }}` | Not available on `ScrollView`. |
| `expo-linear-gradient` | `View style.background = { type: 'linear-gradient', colors, locations?, start?, end? }` | Points are normalized (0–1). |
| `expo-blur` `BlurView` | **missing** (only `LiquidGlassView` from `nitro-ui-glass`, iOS 26+) | Use a native view (`UIVisualEffectView`) for a classic blur. |
| `MaskedView` | `MaskedView maskElement={...}` | |
| `react-native-safe-area-context` | `useSafeAreaInsets` | |
| `react-native-gesture-handler` `Swipeable` | `PanGestureRecognizer` + `view.setTranslation` | §4. |

### 2a. Modal options

1. **Route modal (preferred for full screens):** `<Stack.Screen name="X" options={{ presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />`. This gives a native page sheet with swipe-to-dismiss, which pops the route. A card pushed after a modal is pushed onto the **underlying** navigation controller, not inside the sheet **[src: HybridNavigationStack.swift]**. If you need a stack inside a modal, nest a navigator in the modal screen.
2. **Overlay inside the current screen** (RN `<Modal transparent>` confirm boxes, emoji picker): an absolutely positioned full-size `View`. It cannot cover the native nav bar or tab bar.
3. **`presentModal(presenter, render)`** (`src/examples/Modal.tsx`): `new ViewController()`, `renderRoot(<Body/>, vc)`, then `presenter.present(vc, true, cb)`. Close it with `vc.dismiss(true, cb)`. Present and dismiss were verified **[run]**. The second root does **not** inherit React context. `renderRoot` has no unmount, so render `null` through a store when done.

---

## 3. Styling: RN `style` → `layout` + `style` + Text props

Nothing accepts style arrays or `StyleSheet` objects. Each host has three channels:

- `layout` (`LayoutStyleProps`, Starlight flexbox). The default direction is **column**, as in RN.
  `position ('static'|'relative'|'absolute') top right bottom left flex flexDirection flexWrap gap rowGap columnGap flexShrink flexGrow justifyContent alignItems alignSelf width height aspectRatio min/maxWidth min/maxHeight margin marginHorizontal marginVertical marginTop/Bottom/Left/Right padding paddingTop/Bottom/Left/Right paddingHorizontal paddingVertical overflow ('visible'|'hidden'|'scroll') borderWidth`.
  Lengths are numbers (points) or `'NN%'`. Margins also accept `'auto'`.
- `style` (drawing): `background` (color or linear gradient; View only), `opacity`, `cornerRadius`, `maskedCorners: ('topLeft'|'topRight'|'bottomLeft'|'bottomRight')[]`, `cornerCurve ('circular'|'continuous')`, `borderColor`, `translateX/Y/Z`, `scale`, `scaleX/Y/Z`, `rotate` (degrees, number), `boxShadow: [{offsetX, offsetY, blurRadius?, spreadDistance?, color, inset?}]` (View). Image adds `tintColor` and `filter: [{ dropShadow }]`.
- **Text-only props** on `<Text>`: `color fontSize fontWeight('regular'|'medium'|'semibold'|'bold') font(FontAsset) lineHeight textAlign('start'|'center'|'end'|'justify') numberOfLines ellipsizeMode('tail'|'clip')`.

Colors are `0xRRGGBBAA` numbers or CSS strings (`'#2774AE'`, `'#0000001a'`, `rgba()`, `hsl()`, named). An invalid color **throws** when set.

```tsx
// RN: <View style={[styles.card, pressed && {opacity: .6}]}> with
// card: { flexDirection:'row', padding:16, marginBottom:8, backgroundColor:'#fff', borderRadius:12,
//         borderWidth:1, borderColor:'#eee', shadowColor:'#000', shadowOpacity:.1, shadowRadius:8, shadowOffset:{width:0,height:2} }
<View
  layout={{ flexDirection: 'row', padding: 16, marginBottom: 8, borderWidth: 1 }}
  style={{ background: '#fff', cornerRadius: 12, borderColor: '#eee', opacity: pressed ? 0.6 : 1,
           boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 16, color: 'rgba(0,0,0,0.1)' }] }}
/>
```

Notes:
- RN `shadowRadius` r is roughly `blurRadius` 2r (CSS blur semantics, unverified visually). Fold `shadowOpacity` into the color alpha. Map `elevation` to `boxShadow`.
- `borderWidth` lives in **layout**. `borderColor` lives in **style**.
- Imperatively animated values persist until React sets that prop again, because only changed keys are re-applied **[src: StylePropSetters.applyStyleProps]**.

### Converter helper (recommended in `src/ui/rnStyle.ts`; signature only)

The mapping is regular enough for a shim that eases mechanical porting of existing `StyleSheet.create` objects:

```ts
type RNStyle = Record<string, unknown>            // flattened RN style (arrays pre-flattened, falsy entries dropped)
type Layout = NonNullable<ViewProps['layout']>
export function rnStyle(...styles: Array<RNStyle | false | null | undefined>): {
  layout: Layout
  style: StyleProps                                 // from 'nitro-ui-renderer'
  text: Pick<TextProps, 'color' | 'fontSize' | 'fontWeight' | 'font' | 'lineHeight' | 'textAlign'>
}
```

Mapping rules:
- Layout keys of the same name go to `layout` unchanged.
- `backgroundColor` maps to `style.background`. `borderRadius` maps to `style.cornerRadius`. `borderColor` and `opacity` pass through.
- `transform: [{translateX},{scale},{rotate:'45deg'}]` flattens to `translateX`, `scale`, and `rotate: 45`.
- `shadow*` / `elevation` become a single `boxShadow`.
- `fontWeight` `'400'|'normal'` maps to `regular`, `'500'` to `medium`, `'600'` to `semibold`, `'700'|'bold'` to `bold`. With a custom font, pick the right `FontAsset` instead (§9).
- `textAlign` `left` maps to `start`, `right` to `end`, and `center` stays `center`.

**Keys that don't map** (drop, warn, or hand-port):
- `zIndex`. Paint order is child order, so reorder children.
- `display:'none'`. Render conditionally, or call imperative `view.setHidden(true)`.
- `flexBasis`, `alignContent`, `start`/`end`/`marginStart`/`paddingEnd`, `direction`, `inset`.
- Per-side border widths and colors (`borderTopWidth`, `borderBottomColor`, ...). Use a 1pt child `View` as a hairline.
- Per-corner radii with different values. Only one `cornerRadius` + `maskedCorners` is available.
- `borderStyle`.
- `fontStyle` (italic: import an italic font file), `letterSpacing`, `textDecorationLine`, `textTransform` (transform the string), `textShadow*`, `includeFontPadding`, `fontVariant`.
- `tintColor` on non-Image views.
- `overflow:'scroll'` semantics other than ScrollView.
- `aspectRatio` strings.
- `resizeMode` inside style: it is a prop on `Image`.

---

## 4. Interaction

Recognizers are native objects. Create them once (`useMemo`/`useState`), keep their callbacks reading the latest props, and pass them as an array: `gestureRecognizers={[tap]}`. Each callback receives `(recognizer, view)`. `Text` enables user interaction automatically when given recognizers. Call `recognizer.dispose()` when permanently done (optional).

- `TapGestureRecognizer`: `onTap`, `numberOfTapsRequired`, `numberOfTouchesRequired`.
- `LongPressGestureRecognizer`: `onLongPress` fires on every state change (`Began`, `Changed`, `Ended`, `Cancelled`). Also `minimumPressDuration` (s, default 0.5), `allowableMovement`, `numberOfTapsRequired`.
- `PanGestureRecognizer`: `onPan`, `translation(inView)`, `velocity(inView)`, `min/maximumNumberOfTouches`.
- `GestureRecognizerState` enum: `Possible, Began, Changed, Ended, Cancelled, Failed`. Base fields: `state`, `isEnabled`, `numberOfTouches`.
- There is no simultaneous-gesture or require-to-fail API. Several recognizers on one view each fire, following UIKit defaults (unverified for exact conflicts).

Shared `Pressable` (full file `src/examples/Pressable.tsx`) **[tsc]** **[run: rendered in Release build]**:

```tsx
const recognizers = useMemo(() => {
  const tap = new TapGestureRecognizer()
  tap.onTap = () => ref.current.onPress?.()
  const highlight = new LongPressGestureRecognizer()          // touch-down feedback
  highlight.minimumPressDuration = 0
  highlight.onLongPress = (r) => {
    if (r.state === GestureRecognizerState.Began) setPressed(true)
    else if (r.state >= GestureRecognizerState.Ended) setPressed(false)   // Ended | Cancelled | Failed
  }
  const long = new LongPressGestureRecognizer()
  long.onLongPress = (r) => { if (r.state === GestureRecognizerState.Began) ref.current.onLongPress?.() }
  return [tap, long, highlight]
}, [ref])
return <View layout={layout} style={{ ...style, opacity: pressed ? 0.6 : 1 }} gestureRecognizers={recognizers}>{children}</View>
```

The docs' press-scale variant avoids re-renders: in `onLongPress(r, view)`, call `view.animate(0.12, AnimationCurve.EaseOut, () => view.setScale(0.96, 0.96, 1)).startAnimation()` on `Began` and scale back on `Ended`/`Cancelled`.

Whether tap and the 0-duration long press coexist on one view was not exercised end to end with real touches. Verify on device.

**Swipe-to-reveal / drag:** use `PanGestureRecognizer.onPan`. Read `r.translation(view.parent!)` and apply `view.setTranslation(x, 0, 0)` directly; don't route through React state. On `Ended`, call `view.animateSpring(0.35, 0.8, () => view.setTranslation(target, 0, 0)).startAnimation()`.

**Accessibility:** **missing.** No `accessibilityLabel`, `accessibilityRole`, `accessible`, or `testID` on any host **[src: grep "accessib" returns no hits in renderer/navigation/glass]**. UIKit `UILabel` text is read by VoiceOver by default, but custom buttons are not announced as buttons. This is a gap to report. It needs a renderer patch per `nitro-ui-missing-api`.

---

## 5. Navigation (`nitro-ui-navigation`)

The API is React Navigation core 7.24 routers plus native UIKit containers:
- `NavigationContainer` is `BaseNavigationContainer`: no linking, no theme, no `onReady` beyond the core.
- `createStackNavigator<ParamList>()` wraps a `UINavigationController`.
- `createBottomTabNavigator<ParamList>()` wraps a `UITabBarController`.
- Also exported: `useNavigation`, `useRoute`, `SharedElement`, and the types `StackNavigationProp`, `TabNavigationProp`, `StackNavigationOptions`, `TabNavigationOptions`.

Import `CommonActions`, `StackActions`, `createNavigationContainerRef`, and `NavigatorScreenParams` from `@react-navigation/core` (direct dependency, see §0.2).

**Stack screen options:**
- `title`, `headerShown` (default true), `headerTintColor`.
- `presentation: 'card'|'modal'`. Sheet tuning: `sheetAllowedDetents: number[]` (fractions), `sheetInitialDetentIndex: number|'last'`, `sheetGrabberVisible`, `sheetCornerRadius`.
- `sharedElementId` (iOS 18+ zoom transition), `onAndroidBackPress`.

**Tab options:** `title`, `tabBarIcon: { sfSymbol: 'house' } | ImageLoader | Image`, `tabBarBadge: number|string`, `lazy` (default true).

**Not available:**
- `headerRight`/`headerLeft`/header buttons, `headerLargeTitle`, `headerBackTitle`, `headerStyle`/background, `headerTransparent`, search bar.
- Tab bar tint or hiding, `tabBarStyle`.
- Navigator-level `screenOptions` styling beyond the options listed above.
- `gestureEnabled`, `animation` types, `fullScreenModal`/`transparentModal`.
- **Deep linking** (`linking` prop, `getInitialURL`, URL events).

Header buttons workaround: set `headerShown: false` and render a JS header row (`useSafeAreaInsets().top` padding, back chevron SF Symbol, title, right buttons). Hiding the bar may disable UIKit's edge-swipe back (unverified), so test interactive pop. Otherwise keep the native header and put screen actions in the content.

Tabs have **no** navigation bar: tab screens are direct children of `UITabBarController` **[src: HybridNavigationTabs.swift]**. For a titled header in a tab, nest a stack inside that tab. A detail pushed on the **root** stack covers the tab bar. A detail pushed inside a tab's nested stack keeps the tab bar.

Verified structure **[tsc]** **[run: Release build, push via ref shim, screenshot]**:

```tsx
export type TabRoutes = { Home: undefined; Profile: undefined; Settings: undefined }
export type RootRoutes = {
  Tabs: NavigatorScreenParams<TabRoutes> | undefined
  Chat: { id: string }; ChatInfo: { id: string }; Legal: { doc: string }; Login: undefined
}
const Root = createStackNavigator<RootRoutes>()
const Tab = createBottomTabNavigator<TabRoutes>()

function Tabs() {
  return (
    <Tab.Navigator>
      <Tab.Screen name="Home" component={Home} options={{ title: 'Chats', tabBarIcon: { sfSymbol: 'bubble.left.and.bubble.right' }, tabBarBadge: 3 }} />
      <Tab.Screen name="Profile" component={Profile} options={{ tabBarIcon: { sfSymbol: 'person.crop.circle' } }} />
    </Tab.Navigator>
  )
}
export function App() {
  return (
    <NavigationContainer ref={navigationRef}>
      <Root.Navigator initialRouteName={signedIn ? 'Tabs' : 'Login'}>
        <Root.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Root.Screen name="Chat" component={ChatScreen} options={({ route }) => ({ title: `Chat ${route.params.id}` })} />
        <Root.Screen name="ChatInfo" component={ChatInfo} options={{ presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />
        <Root.Screen name="Login" component={Login} options={{ headerShown: false }} />
      </Root.Navigator>
    </NavigationContainer>
  )
}
// in a screen:
const navigation = useNavigation<StackNavigationProp<RootRoutes, 'Chat'>>()
const { params } = useRoute<{ key: string; name: 'Chat'; params: RootRoutes['Chat'] }>()
navigation.push('Chat', { id: '123' }); navigation.replace('Login'); navigation.goBack(); navigation.popToTop()
navigation.navigate('Tabs', { screen: 'Profile' }); navigation.setOptions({ title: 'x' })
navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Tabs' }] }))
```

### Translating the expo-router tree (recommendation)

BChat has **26 `router.push`, 21 `router.replace`, and 12 `router.back`** call sites, plus `useLocalSearchParams` in most screens.

**Keep a thin shim.** Rewriting 59 call sites to typed `navigation.*` calls is churn with no behavior gain. The shim also gives one place to add deep-link parsing later.

Shim file: `src/navigation/router.ts` (full code in `src/examples/router.ts`) **[tsc]** **[run: `router.push('/chat/42')` opened "Chat 42" in the Release build]**.
1. Map the file tree to one flat typed `RootRoutes`:
   - `app/chat/[id].tsx` → `Chat {id}`
   - `app/chat/[id]/info.tsx` → `ChatInfo {id}`
   - `app/chat/[id]/search.tsx` → `ChatSearch {id}`
   - `app/chat/[id]/thread/...` → `ChatThread {id, threadId}`
   - `app/legal/[doc].tsx` → `Legal {doc}`
   - `app/admin/[targetType]/...` → `Admin... {targetType}`
   - `app/tabs/_layout.tsx` → the `Tabs` bottom-tab navigator, with `home`/`profile`/`settings`/`admin` as tab routes.
   - `app/auth/_layout.tsx` and `questionnaire/step*` → either root-stack routes with `headerShown:false` or a nested `Auth` stack.
   - `app/_layout.tsx` (root Stack + auth gate) → `App` with `Root.Navigator`. The gate becomes `initialRouteName` plus `router.reset(...)` on login/logout.
2. Build a `navigationRef = createNavigationContainerRef<RootRoutes>()` and pass it to `<NavigationContainer ref={navigationRef}>`.
3. Add a regex path table to `resolvePath(href)`. Implement `router.push/replace/navigate/back/canGoBack/dismissAll/reset` with `StackActions.push/replace`, `CommonActions.navigate/reset`, and `StackActions.popToTop`.
4. Write `useLocalSearchParams<T>() = (useRoute().params ?? {}) as T`. Params arrive as typed values, not strings; keep IDs as strings.
5. `<Redirect href>` becomes `useEffect(() => router.replace(href))`, or choose `initialRouteName`. `Stack.Screen options` in a screen body become `navigation.setOptions`. `useFocusEffect` → use `useNavigation().addListener('focus', ...)` (core) or `useIsFocused` from `@react-navigation/core`.
6. `router.back()` from a modal pops it. `router.dismiss()` maps to `goBack`.

**Deep links / notification taps:**
- There is no JS API to receive URLs. You need an app-local module that the app-owned `ios/NitroUI/SceneDelegate.swift` (`final class SceneDelegate: NitroUISceneDelegate`) feeds by overriding `scene(_:openURLContexts:)` and `scene(_:willConnectTo:options:)` (call `super`). The module exposes `getInitialURL()` and `addListener`. Then call `router.navigate(url)` through the same `resolvePath`. This is unverified, and it is also where GoogleSignIn's URL handling goes.

---

## 6. Lists (chat)

`List<Types>` takes a **stable** `ListDataSource` (`createListDataSource<Types>(config?)`). Changing the source identity resets scroll and cells.

**Items:** `{ key, type, data, width?, height? }`. Identity is `type + key`; duplicates throw. Treat items as immutable.

**Data source operations:**
- `replaceData(items, animated=false)` diffs by identity.
- `insertItem(i, item)`, `updateItem(i, item)`, `removeItem(i)`, and `moveItem(a, b)` all animate.
- `getItem`, `itemCount`, `release()`.
- `isContentEqualByType` lets unchanged rows skip rebind.

**Chat layout recommendations (there is no `inverted`):**
- Keep **chronological order** (oldest first). Pin the newest message with `anchorItem={{ type: 'message', key: lastId, alignment: 1 }}`. The list keeps that row aligned to the bottom edge **until the user drags**. Changing the key (a new message arrives) requests a new anchor, which acts as "scroll to end on new message".
- After the user has scrolled up, there is no API to "jump to bottom" except re-setting `anchorItem`: remove it, then set it again with the latest key.
- **Prepend history:** `replaceData([...older, ...current])`, or call `insertItem(0, ...)` repeatedly. Position preservation while prepending is not documented. Keep `anchorItem` on the message the user was viewing to hold position (unverified behavior; test it).
- There is no `onEndReached` or scroll events. Trigger "load older" from a visible "Load earlier messages" row (a row type at index 0) using `useEffect` on mount of that row, or from a tap. Rows mount when bound, so the mount of the top row is a usable signal (unverified for timing).
- Rows size to content on the scroll axis. Set `estimatedItemSize` close to the real row height (defaults to 44).
- Keyboard and safe area: wrap the list and composer in a `View` with `paddingBottom: insets.bottom + useKeyboardInset()`. Use `contentPadding` for list-end spacing.
- Remote images in rows: pass `recyclingKey={url}` and reuse loaders (§8).
- Pull-to-refresh: `refreshControl={{ refreshing, onRefresh }}`.

Excerpt (`src/examples/ChatList.tsx`) **[tsc]** **[run: Release build screenshot shows anchored bubbles + composer]**:

```tsx
const source = useMemo(() => createListDataSource<Rows>({ isContentEqualByType: { message: (a, b) => a.data === b.data } }), [])
useEffect(() => { source.replaceData(messages.map((m) => ({ key: m.id, type: 'message', data: m }))) }, [messages, source])
<View layout={{ flex: 1, paddingBottom: insets.bottom + keyboard }}>
  <List dataSource={source} estimatedItemSize={56}
    anchorItem={last && { type: 'message', key: last.id, alignment: 1 }}
    contentPadding={{ top: 8, bottom: 8 }}
    renderers={{ message: ({ item }) => <Bubble m={item.data} />, dayHeader: ({ item }) => <Text>{item.data.label}</Text> }} />
  <Composer />
</View>
```

Row components may hold state, but **state belongs to the recycled cell**. Key any per-item state by `item.key`.

---

## 7. Text input & keyboard

**`TextInput` props:**
- `multiline` is fixed at mount; change it with a new `key`.
- `placeholder`, `defaultValue` (initial only).
- `onTextChanged({ text, selectedTextRange, markedTextRange })`, `onSelectionChanged`.
- `onBeforeTextChange(edit) => string`: return `edit.proposedText` to accept, `edit.text` to reject, or a transformed string. This is how to implement `maxLength`, input filtering, and auto-capitalizing in JS.
- Standard `layout`/`style`/`gestureRecognizers`.

**`ref` (`TextInputRef`):** `text`, `isFocused`, `setText(t)` (no events), `focus()`, `blur()`, `addOnTextChangedListener`, `setOnBeforeTextChange`.

**Defaults:** 44pt tall, or 120 for multiline. `overflow: hidden`.

**Missing (all unverified alternatives):**
- `value` (controlled).
- `secureTextEntry`, `keyboardType`, `autoCapitalize`, `autoCorrect`, `returnKeyType`, `onSubmitEditing`, `onFocus`/`onBlur`, `editable`, `autoFocus` (use `ref.focus()` in an effect).
- Text color, font, and size of the input. There is no `color`/`fontSize` prop; it uses the system default.
- `placeholderTextColor`, `textContentType`/autofill, `selectionColor`, `maxLength` (use `onBeforeTextChange`).

BChat uses `secureTextEntry` ×1, `keyboardType` ×1, `onSubmitEditing` ×1, `returnKeyType` ×2, `autoCapitalize` ×5, `editable` ×2, and `autoFocus` ×2. These need either a renderer patch (preferred, per `nitro-ui-missing-api`: add props to `TextInput.nitro.ts` + Swift `HybridTextInput`) or a custom native input view.

**Multiline composer growth works [run]:** `layout={{ height: undefined, minHeight: 36, maxHeight: 160 }}` measured 36 → 102 → 160 (capped) as lines were added. Passing `height: undefined` overrides the 120pt default so the native fitting size is used.

```tsx
<TextInput ref={setInput} multiline defaultValue="" placeholder="Message"
  onTextChanged={(c) => setDraft(c.text)}
  onBeforeTextChange={(e) => (e.proposedText.length > 2000 ? e.text : e.proposedText)}
  layout={{ flex: 1, height: undefined, minHeight: 36, maxHeight: 120, paddingHorizontal: 12, borderWidth: 1 }}  // borderWidth is LAYOUT; without it borderColor draws nothing (seen in screenshot)
  style={{ borderColor: '#c7c7cc', cornerRadius: 18 }} />
// send: input.setText(''); setDraft('')
```

**Keyboard:**
- `useKeyboardInset()` gives the points covered by a docked keyboard **above the bottom safe area**, animated with the keyboard. Use `paddingBottom: insets.bottom + keyboardInset`.
- `Keyboard.dismiss({ animated?, keepFocus? }): Promise<void>`.
- Dismiss on background tap: add a `TapGestureRecognizer` that calls `Keyboard.dismiss()`.
- There is no `keyboardDismissMode="interactive"` on List/ScrollView (unverified). The inset follows interactive dismissal if UIKit performs it.

---

## 8. Images & icons

- **Bundled:** `import logo from './assets/logo.png'` gives an `ImageLoader` (`.svg .png .jpg .jpeg .webp`, with `@2x`/`@3x` variants collected). Use it as `<Image image={logo} layout={{ width, height }} resizeMode="contain" />`. SVGs stay vector. The Xcode "Bundle JavaScript" phase writes the asset catalog; rebuild after adding images.
- **Remote:** there is no `source={{uri}}`. Wrap each URL in an `ImageLoader` whose callback returns bytes. **Cache loaders by URL** in a module-level `Map` so cells and screens reuse decoded images (`allowCaching` defaults to true, per loader instance, in memory). The view requests and drops images as cells appear and disappear. Set `recyclingKey={url}` in lists.

```ts
import { ImageLoader } from 'nitro-ui-renderer/hybrids'
const loaders = new Map<string, ImageLoader>()
export function remoteImage(url: string) {
  let l = loaders.get(url)
  if (!l) { l = new ImageLoader(async () => { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() }); loaders.set(url, l) }
  return l
}
```

  **Disk caching:**
  - iOS `fetch` uses `URLSession(configuration: .default)` **[src: HybridNetworking.swift]**, so it shares `URLCache.shared` (Apple's small default) and honors HTTP cache headers.
  - For a bigger disk cache, set `URLCache.shared = URLCache(memoryCapacity: 32<<20, diskCapacity: 256<<20)` in `AppDelegate.application(_:didFinishLaunching...)` before `super` (unverified; standard iOS).
  - There is no prefetch API.
  - Cap the map size (LRU) for long sessions.
  - Request display-size renditions: Cloudinary `w_<pt*3>,h_...,c_fill`, using a scale of 3 on Pro Max.
- **Local file / picked photo:** `ImageFactory.loadFromFileAsync(path)` (path without `file://`) returns a native `Image`; pass it directly to `image`.
- **Image utilities:** `resize/crop/rotate/toEncodedImageDataAsync('jpg', q)/saveToTemporaryFileAsync('jpg', q)/toBase64Async`.
- **Icons (replacing `@expo/vector-icons`, 17 import sites):** use **SF Symbols**, iOS-only. `ImageFactory.loadFromSymbol(name)` returns an `Image` (verified: `paperplane.fill` → 21×20.3) **[run]**. Tint it with `style={{ tintColor }}` and size it with `layout`. Cache by name (`src/examples/Icons.tsx`):

```tsx
const symbols = new Map<string, NativeImage>()
export const sfSymbol = (n: string) => symbols.get(n) ?? (symbols.set(n, ImageFactory.loadFromSymbol(n)), symbols.get(n)!)
export const Icon = ({ name, size = 24, color = 'black' }) =>
  <Image image={sfSymbol(name)} resizeMode="contain" layout={{ width: size, height: size }} style={{ tintColor: color }} />
```

  Create a single `src/ui/Icon.tsx` with an Ionicons → SF Symbol name table, for example:

  | Ionicons | SF Symbol |
  |---|---|
  | `chevron-back` | `chevron.backward` |
  | `send` | `paperplane.fill` |
  | `settings-outline` | `gearshape` |
  | `person-circle-outline` | `person.crop.circle` |
  | `chatbubbles-outline` | `bubble.left.and.bubble.right` |
  | `image-outline` | `photo` |
  | `close` | `xmark` |
  | `ellipsis-horizontal` | `ellipsis` |
  | `search` | `magnifyingglass` |
  | `add` | `plus` |
  | `heart` / `heart-outline` | `heart.fill` / `heart` |
  | `trash-outline` | `trash` |
  | `flag-outline` | `flag` |
  | `ban` | `nosign` |
  | `archive-outline` | `archivebox` |
  | `notifications-outline` | `bell` |
  | `log-out-outline` | `rectangle.portrait.and.arrow.right` |
  | `camera-outline` | `camera` |
  | `play` | `play.fill` |

  `loadFromSymbol` throws on an unknown name, so wrap it in a fallback. `sf-symbols-typescript`'s `SFSymbol` type (installed with navigation) can type the names. For brand icons that have no SF Symbol (Google "G" logo), bundle SVGs.
- **Tab icons:** `tabBarIcon: { sfSymbol: 'house' }`. SF Symbol tab icons, the badge, `Icon` tinting, and SVG `tintColor` all rendered in the Release build **[run: `shot-release-home.png`]**.

---

## 9. Fonts (Quicksand)

Copy the TTFs into `src/assets/fonts/` from `@expo-google-fonts/quicksand` (500Medium, 600SemiBold, 700Bold, 400Regular, ...). **Each import is one exact face**, so `fontWeight` does not select a weight of a custom font. Import a file per weight:

```tsx
import quicksandBold from './assets/fonts/Quicksand_700Bold.ttf'   // FontAsset (branded string)
<Text font={quicksandBold} fontSize={20} lineHeight={26}>BChat</Text>
```

The bundler packages used fonts into the asset catalog and registers each when its module runs **[src: nitro-ui-bundler/src/nativeAssets.ts]** **[tsc]** **[run: Quicksand Bold rendered in the Release build, screenshot `nitro-probe/shot-release-home.png`]**. Rebuild the app after adding fonts. No `Info.plist UIAppFonts` is needed.

Recommended: `src/ui/fonts.ts` exporting `{ regular, medium, semibold, bold }` plus an `AppText` wrapper whose `weight` prop picks the asset. `Fonts.registerFont(name, ArrayBuffer)` (hybrids) exists for runtime-downloaded fonts.

---

## 10. Runtime globals (verified on simulator) **[run: harness `typeof` dump, Debug build, iOS 27.2 sim]**

| Global | Status | Evidence / notes |
|---|---|---|
| `fetch`, `Headers`, `AbortController`, `AbortSignal` (`AbortSignal.timeout`), `ReadableStream` | ✅ | Installed by `nitro-networking/src/installNetworkingGlobals.ts`. GET to an https endpoint returned 200. POST JSON to a local server returned the body and the `Authorization` header. Streaming `response.body` is supported. |
| `WebSocket` (global) | ❌ `undefined` | `nitro-networking` exports a **class** `WebSocket` with a non-WHATWG API (`addOnOpenedListener`, `addOnMessageReceivedListener`, `addOnErrorListener`, `addOnClosedListener`, `send(): Promise`, `close()`). There are no custom headers. |
| `XMLHttpRequest` | ❌ | |
| `FormData`, `Blob`, `FileReader` | ❌ | `fetch` **accepts** polyfill-shaped bodies: an object with `append` + `forEach`, or `getParts()`. File parts `{ uri: 'file://…', name, type }` are read natively. The multipart upload with a tiny shim (`src/examples/FormData.ts`) produced the correct `multipart/form-data` with `filename="photo.jpg"` **[run]**. |
| `URL`, `URLSearchParams` | ✅ | Ada-backed. `new URL('/chat/123?x=1', base)` parsed correctly. |
| `TextEncoder`, `TextDecoder` | ✅ | Hermes extensions. |
| `atob`, `btoa` | ✅ | Hermes built-ins (`btoa('hi')` = `aGk=`). |
| `crypto` / `crypto.getRandomValues` / `randomUUID` | ❌ | Needs an app-local module (`SecRandomCopyBytes`) or a JS PRNG. BChat uses `expo-crypto`, so port that call to a module. |
| `structuredClone`, `setImmediate`, `Event`, `EventTarget`, `DOMException`, `navigator`, `window`, `self` | ❌ | |
| `setTimeout`/`setInterval` (+clear), `queueMicrotask`, `requestAnimationFrame`/`cancelAnimationFrame`, `performance.now()` | ✅ | `setTimeout` **requires** the delay argument per its type. |
| `console.log/info/debug/warn/error/assert` | ✅ | Goes to os_log, subsystem = bundle id, category `JavaScript` (see §13). |
| `Intl` | ✅ | `DateTimeFormat`, `toLocaleString('en-US')` work. |
| `Function('...')` / `new Function` | ✅ (Debug) | Returned the global object. Release (Hermes bytecode) is unverified. socket.io's UMD build uses it to find the global; it was verified only in Debug. |
| `process` | ⚠️ `{ env: "development" }` | §0.3. |
| `Buffer`, `require`, `global` | ❌ | Use `globalThis`. |

### socket.io-client verdict

**Doesn't work as-is.** `import { io } from 'socket.io-client'` **fails to bundle**: engine.io-client's ESM imports `polling-xhr.node.js`, which pulls in `xmlhttprequest-ssl`, which does `require('fs')`, which becomes an `UNRESOLVED_IMPORT` error **[run: `nitro-ui bundle`]**. Even if it bundled, it would find no `WebSocket` or `XMLHttpRequest` global.

**Working recipe [run: harness against a local socket.io 4.8.3 server]:** connect, server `welcome` event with `auth` + `query`, `emitWithAck` round trip, and a binary `ArrayBuffer` ack all passed. Three pieces:
1. `src/net/installWebSocket.ts` (full code `src/examples/installWebSocket.ts`) defines a WHATWG-style class over `nitro-networking`'s `WebSocket`. It provides `readyState`, `onopen`/`onmessage`/`onerror`/`onclose`, `binaryType`, `send` (sends are chained to preserve order), and `close`. It is assigned to `globalThis.WebSocket`. Import it **first**.
2. Import the self-contained UMD browser build: `import ioUMD from 'socket.io-client/dist/socket.io.js'` (it is in the package `exports`), cast with `as typeof import('socket.io-client').io`.
3. Pass `transports: ['websocket']` (polling needs XHR). `extraHeaders` cannot be sent, so pass the JWT through socket.io's `auth: { token }` or the query string. The server must read `socket.handshake.auth`.

---

## 11. Storage

- **AsyncStorage → `nitro-mmkv@0.2.1`** (published; **[run]** round trip passed in a harness). Install it with `bun add nitro-mmkv@0.2.1`, then rebuild. It is auto-linked by `prepare` and pulls `Tencent/MMKV 2.4.2` through SwiftPM.

  ```ts
  import { MMKV } from 'nitro-mmkv'
  const storage = new MMKV()                    // or new MMKV({ id: 'cache' })
  storage.set('token', jwt); storage.getString('token'); storage.remove('token')
  // set(string|number|boolean|ArrayBuffer), getString/getNumber/getBoolean/getBuffer, contains, getAllKeys, clearAll, trim, length, byteSize
  ```

  It is **synchronous** and unencrypted. Port the 5 AsyncStorage call sites with an `AsyncStorage`-shaped adapter: `getItem` → `Promise.resolve(storage.getString(k) ?? null)`, `setItem`, `removeItem`, `multiRemove`. That keeps call sites unchanged.
- **Secure storage (expo-secure-store → Keychain):** there is no package. Write an app-local `SecureStore` module (`getItem`/`setItem`/`deleteItem` via `SecItemCopyMatching`/`SecItemAdd`/`SecItemDelete`, `kSecClassGenericPassword`, `kSecAttrAccessibleAfterFirstUnlock`). Use synchronous methods; they are cheap. The simulator keychain works without entitlements on unsigned simulator builds (unverified).

---

## 12. Native code (app-local modules and native views)

### Workflow **[run: end-to-end in probe]**

```sh
bun run nitro-ui module SystemUI        # Name: ^[A-Z][A-Za-z0-9]*$, not starting with NitroUI/NitroModules
```

This creates:
- `Modules/SystemUI/` with `package.json` (`app-systemui`, `workspace:*` dep added to the app)
- `nitro.json` (`environment: "bare"`)
- `Package.swift`
- `src/SystemUI.nitro.ts`, `src/index.ts`
- `ios/HybridSystemUI.swift`
- an Android Kotlin stub

It then runs `bun install` + prepare.

1. Edit the spec `src/SystemUI.nitro.ts`. Keep `export * from '#nitro/SystemUI'` and both platform decorators.
2. `bun run nitro-ui prepare`. Inspect the generated `Modules/SystemUI/nitrogen/generated/apple/swift/HybridSystemUISpec.swift` for exact signatures.
3. Implement `ios/HybridSystemUI.swift`. **Also update the Kotlin stub** so its signatures match, because each declared platform needs an implementation. For iOS-only methods, reject with `Promise.rejected(UnsupportedOperationException(...))`.
4. Run `bun run nitro-ui prepare --clean` (§0.7), then build. Use it with `import { SystemUI } from 'app-systemui'; const ui = new SystemUI()`.

**Type mapping (verified from the generated code):**

| TypeScript | Swift |
|---|---|
| `number` | `Double` |
| `string \| undefined` | `String?` |
| `string[]` | `[String]` |
| interface | generated struct, init with labels, e.g. `AlertResult(buttonIndex:dismissed:)` |
| `Promise<T>` | `any Promise<T>` |
| callback `(x: number) => void` | `any Callback<(Double), Void>` |
| `readonly x: string` | `var x: String { get }` |

- **Create promises** with a contextual type: `let p: any Promise<T> = .pending()`, then `p.resolve(result:)` or `p.reject(error: RuntimeError("msg"))`. Or use `return .async { ... }`. `Promise<T>.pending()` does **not** compile **[run]**.
- **Call callbacks** with `onTick.callAndForget(value)`, `callSync`, or `await onTick.callAsync(...)`.
- **Main thread:** JS calls arrive on the main thread, so wrap UIKit work in `MainActor.assumeIsolated { ... }`. The scaffold uses Swift 5 language mode and minimal concurrency.

**Presenting a UIViewController** (verified with `UIAlertController`, auto-dismiss resolving the Promise) **[run]**:

```swift
internal import NitroModules
internal import UIKit

final class HybridSystemUI: HybridSystemUISpec {
  func alert(title: String, message: String?, buttons: [String], autoDismissMs: Double) throws -> any Promise<AlertResult> {
    let promise: any Promise<AlertResult> = .pending()
    MainActor.assumeIsolated {
      guard let presenter = Self.topViewController() else { promise.reject(error: RuntimeError("No presenter")); return }
      let c = UIAlertController(title: title, message: message, preferredStyle: .alert)
      for (i, label) in buttons.enumerated() {
        c.addAction(UIAlertAction(title: label, style: .default) { _ in promise.resolve(result: AlertResult(buttonIndex: Double(i), dismissed: false)) })
      }
      presenter.present(c, animated: true)
    }
    return promise
  }
  func countdown(n: Double, onTick: any Callback<(Double), Void>) throws -> any Promise<Void> {
    return .async { var r = n; while r > 0 { r -= 1; try await Task.sleep(nanoseconds: 50_000_000); onTick.callAndForget(r) } }
  }
  @MainActor static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    var top = (scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? scenes.first?.windows.first)?.rootViewController
    while let p = top?.presentedViewController, !p.isBeingDismissed { top = p }
    return top
  }
}
```

Use the same pattern for the following. Keep a strong reference to delegates and sessions on the hybrid instance until completion. Implement `ASWebAuthenticationPresentationContextProviding` with the key window.
- `PHPickerViewController`: resolve with temp file paths, then load with `ImageFactory.loadFromFileAsync` or upload via `FormData { uri: 'file://…' }`.
- `AVPlayerViewController`: full-screen video.
- `ASWebAuthenticationSession`: OAuth / `expo-auth-session` / `expo-web-browser`.
- `SFSafariViewController`.
- `UIActivityViewController`.
- An action sheet (`.actionSheet`).

### Info.plist, entitlements, URL schemes

- `ios/` is permanent and app-owned. Edit `ios/NitroUI/Info.plist` directly; the target uses `INFOPLIST_FILE` + `GENERATE_INFOPLIST_FILE`. Add:
  - `NSPhotoLibraryUsageDescription`
  - `NSCameraUsageDescription`
  - `NSMicrophoneUsageDescription` (video)
  - `CFBundleURLTypes` (Google reversed client ID)
  - `GIDClientID`
- Keep `NSAllowsLocalNetworking` for the dev server. `http://` LAN API URLs need ATS exceptions.
- **Entitlements:** none are configured (no `CODE_SIGN_ENTITLEMENTS`). Add capabilities in Xcode (Signing & Capabilities), which creates `NitroUI.entitlements`. The CLI builds simulator apps with `CODE_SIGNING_ALLOWED=NO`, so signed-only capabilities (push, associated domains, Sign in with Apple) only take effect in signed device builds.
- **Bundle id** is `com.example.bchat`; change it in Xcode / `project.pbxproj`.

### Third-party native SDKs (GoogleSignIn, etc.)

- **SwiftPM: yes.** Add `.package(url:..., from:)` to the module's `Package.swift` and `.product(name:package:)` to the Swift target's dependencies. `nitro-mmkv` does exactly this with `https://github.com/Tencent/MMKV.git` and it built **[run]**.
  - For GoogleSignIn: `.package(url: "https://github.com/google/GoogleSignIn-iOS", from: "8.0.0")` and product `GoogleSignIn` (unverified build).
  - Forward URLs by overriding `scene(_:openURLContexts:)` in `SceneDelegate.swift` and calling `GIDSignIn.sharedInstance.handle(url)`.
  - SPM packages can also be added to the app target in Xcode.
- **CocoaPods: no.** There is no Podfile and the CLI does not run pods. Prefer SPM variants, or vendor xcframeworks.

### Native views (video player, blur, gradient-free effects, ActivityIndicator, Switch)

- Scaffold with `bun run nitro-ui module PlayerView`. Use **`node_modules/nitro-ui-glass`** as the template; it is the smallest SDK native view:
  - Spec: `src/specs/NativeLiquidGlassView.nitro.ts` declares `class NativeX extends View` (`View` imported from `nitro-ui-renderer/hybrids`), with props as fields.
  - Swift: `ios/HybridNativeLiquidGlassView.swift` declares `final class HybridX: HybridXSpec`. It sets `typealias AllowedChildrenType = any View` and defines `let view = <UIView subclass>`, `let layoutNode = LayoutNode()`, `var parentReference: (any HybridViewSpec)?`, `var gestureRecognizers: [any HybridGestureRecognizerSpec] = []`, plus prop `didSet`s. It adds `appendChild`/`insertBefore`/`removeChild` if it hosts children.
  - JS: `src/LiquidGlassView.ts` uses `declare module 'nitro-ui-renderer' { interface ViewDefinitionMap { X: { view: NativeX; props: XProps } } }` and `export const X = registerView('X', () => new NativeX(), { ...viewPropsSetters, myProp: (v, val) => { v.myProp = val ?? default } })`.
  - `Package.swift`: add `.package(path: "../nitro-ui-renderer")` and `.product(name: "NitroUIRenderer", package: "nitro-ui-renderer")` to the shared deps. Add `"nitro-ui-renderer": "0.2.1"` to the module `package.json`.
- Give leaf views an explicit `layout` width and height (intrinsic measurement is more work). For video, `AVPlayerLayer` in a `UIView` subclass works, with `source`, `paused`, `muted` props and `onEnd` callback fields (callbacks are allowed in specs).
- Blur: `UIVisualEffectView(effect: UIBlurEffect(style:))`.
- Status bar: needs native VC work. Spinner: `UIActivityIndicatorView` with `startAnimating()` in init.

---

## 13. Build, run, verify (iOS simulator)

Use simulator **`94A23568-EEFF-4731-AC48-9B5ACD81FD77`** (iPhone 18 Pro Max). **Never** touch `56DA01E6-768B-40BE-BD83-15166A75C3D4`. Run all commands from `client-nitro/`.

```sh
bun run typecheck                                      # tsc --noEmit (TS 7)
bun run nitro-ui prepare [--clean]                     # after module/spec/app.json changes
# A) Release build: embeds main.hbc, no dev server, best for screenshots/CI
bun run ios --device 94A23568-EEFF-4731-AC48-9B5ACD81FD77 --release
# B) Debug + Fast Refresh: terminal 1 / terminal 2
bun run start                                          # dev server on :8081 (NITRO_DEV_SERVER_URL overrides)
bun run ios --device 94A23568-EEFF-4731-AC48-9B5ACD81FD77   # builds Debug, installs, launches with -NitroUIDevServerURL http://localhost:8081
# relaunch without rebuilding:
xcrun simctl launch --terminate-running-process 94A23568-EEFF-4731-AC48-9B5ACD81FD77 com.example.bchat -NitroUIDevServerURL http://localhost:8081
# screenshot
xcrun simctl io 94A23568-EEFF-4731-AC48-9B5ACD81FD77 screenshot /tmp/shot.png
# JS console output (console.* -> os_log)
xcrun simctl spawn 94A23568-EEFF-4731-AC48-9B5ACD81FD77 log stream --style compact --predicate 'subsystem == "com.example.bchat" AND category == "JavaScript"'
```

- Build output goes to `.nitro/build` (DerivedData). The app path is `.nitro/build/Build/Products/<Debug|Release>-iphonesimulator/BChat.app` (the Xcode target and scheme stay `NitroUI`; `PRODUCT_NAME` is `BChat`).
- Timings in the probe on this Mac: a Debug build from scratch (compiles Hermes from source) took about 3 min. A Release build from scratch took 151 s. Incremental builds are much faster.
- A Debug build **without** a reachable dev server shows the dev launcher, not your app.
- Only one build may run at a time per `ios/` and `.nitro/build`. Parallel worker agents must **serialize builds** (use a lock file or a single build owner). Do not run `bun install` while a build is running.

### Automated checks: `nitro-ui-harness` **[run]**

- `bun add -d nitro-ui-harness@0.2.1`, then create `*.harness.ts(x)` files anywhere in the app.
- Run `bun run nitro-ui test --platform ios --device 94A23568-EEFF-4731-AC48-9B5ACD81FD77 [--skip-build] [-t 'name'] [file-regex]`. `--skip-build` reuses the last Debug build, and JS-only test changes need no rebuild. One file took about 1 s.
- API: `describe/it/expect` (Jest-like), `fn/spyOn`, `render(<El/>)` (into the app window; resolves after commit), `waitFor`.
- Host servers go in `app.json` under `"harness": { "servers": [{ "command": [...], "port": N }] }`.
- **Limits:** it **cannot synthesize taps or typing**. There is no element query or testID, and no snapshots or module mocks. Drive behavior by calling component logic or refs directly (`ref.setText`, `getFrame()`, invoking `recognizer.onTap?.(recognizer, view)` manually; unverified), and use screenshots for visuals. Real tap automation needs XCUITest or `idb` (not installed or verified).
- `console.log` inside tests does **not** show in the harness output ("Console output:" was empty). Read it with `log show` (above) or embed values in assertion messages.

---

## 14. Gaps vs. what BChat (Expo) uses

Usage counts come from grepping `client/app,components,lib`.

| Need (BChat usage) | 0.2.1 status | Plan |
|---|---|---|
| `Alert.alert` (36) | missing | `SystemUI` module (`UIAlertController` alert + action sheet). Pattern verified. |
| `Modal` (44) | partial | Route `presentation:'modal'`, in-screen overlay, or `presentModal` (§2a). |
| `ActivityIndicator` (33) | missing | Native view `UIActivityIndicatorView`. |
| `Animated` (56) / Reanimated | imperative only | `ref` + `view.animate/animateSpring`. No declarative, interpolated, or gesture-driven API. |
| `FlatList` (23) | `List` | No `inverted`/`onEndReached`/`scrollTo`; use `anchorItem`. |
| `LinearGradient` (17) | ✅ | `style.background` gradient. |
| `Switch` (8) | missing | Native view or JS toggle. |
| `KeyboardAvoidingView` (6) | ✅ | `useKeyboardInset`. |
| `BlurView` (4) | missing (glass only, iOS 26+) | Native view. |
| `RefreshControl` (4) | List only | — |
| `StatusBar` (4) | missing | Ignore or native. |
| TextInput `secureTextEntry`, `keyboardType`, `autoCapitalize`, `returnKeyType`, `onSubmitEditing`, `editable`, `autoFocus`, text color/font | missing | Renderer patch to `TextInput` (preferred), file upstream. `autoFocus` → `ref.focus()`. `maxLength` → `onBeforeTextChange`. |
| Nested/rich `Text`, links in text | missing | Split into a row of `Text`s, or a native attributed label. |
| Accessibility props, `testID` | missing | Renderer patch. Report upstream. |
| Header buttons (`headerRight`) | missing | JS header with `headerShown:false`. |
| Deep links / `expo-linking` URL events / notification taps | missing | Module fed by `SceneDelegate`. |
| `socket.io-client` | needs shim | §10 recipe (verified). |
| `crypto` (`expo-crypto`) | missing | Module (`SecRandomCopyBytes` / CryptoKit SHA-256). |
| `FormData`/`Blob` | missing global | Use the FormData shim. File-URI parts verified. |
| `expo-image-picker` | missing | `PHPickerViewController` module. |
| `expo-video` / `expo-video-thumbnails` | missing | `AVPlayerLayer` native view + `AVAssetImageGenerator` module. |
| `expo-file-system` | missing | Use `Image.saveToTemporaryFileAsync`, or write a small FileManager module. |
| `expo-secure-store` | missing | Keychain module. |
| `@react-native-async-storage` | ✅ via `nitro-mmkv` | Adapter. |
| `@react-native-google-signin` / `expo-auth-session` / `expo-web-browser` | missing | GoogleSignIn SPM in a module, or `ASWebAuthenticationSession` module. `Linking.openURL` covers "open in Safari". |
| `expo-notifications` / `expo-device` | missing | `UNUserNotificationCenter` + APNs token module. The `AppDelegate` is app-owned (`NitroUIAppDelegate` subclass). |
| `expo-constants` (`expoConfig.version`) | missing | Hardcode it, or read `Bundle.main.infoDictionary` via a module. |
| `@expo/vector-icons` (17 files) | n/a | SF Symbols `Icon` (§8). |
| `@expo-google-fonts/quicksand` | ✅ | Import the TTFs (§9). |
| `react-native-safe-area-context` (23) | ✅ | `useSafeAreaInsets`. |
| `rn-emoji-keyboard` | missing | Rebuild in JS (a `List` grid of emoji `Text`) or skip. |
| `ScrollView` scroll events, `scrollTo`, `horizontal`, paging | missing | Use `List horizontal` for carousels. |
| `Dimensions` / `PixelRatio` | partial | `getFrame` / size listener. `displayScale` only via custom `registerRoot` → `window.screen`. |
| `process.env.EXPO_PUBLIC_*` | missing | `src/config.ts`. |
| Android | out of scope | — |

SDK version check: `npm view nitro-ui-renderer versions` shows `0.2.1` is the latest (2026-12-01), so no newer release closes these gaps yet.
