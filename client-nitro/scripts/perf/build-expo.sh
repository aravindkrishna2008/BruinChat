#!/bin/sh
# Side A: Release, JS-bundle-embedded simulator build of the Expo client (../../client)
# pointed at the fixture backend. The generated ios/ and node_modules are not committed.
#   sh scripts/perf/build-expo.sh http://localhost:3110
set -eu
API_URL="${1:-http://localhost:3110}"
CLIENT="$(cd "$(dirname "$0")/../../../client" && pwd)"
cd "$CLIENT"
# IPHONEOS_DEPLOYMENT_TARGET=15.1 (Expo SDK 54's minimum) is passed to every target because
# Xcode 27 refuses the 9.0-13.4 targets of some pods' resource bundles.
# Same env as eas.json build.production, except the API URL.
export EXPO_PUBLIC_API_URL="$API_URL"
export EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID="570423026036-kbhbmrnc8bag2ph2p1311roqe853pqvn.apps.googleusercontent.com"
export EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID="570423026036-ic6kv2r4pncr3fp025cmg9uemd96niqm.apps.googleusercontent.com"
[ -d node_modules ] || npm ci
npx expo prebuild --platform ios --no-install
(cd ios && pod install)
WS=$(ls -d ios/*.xcworkspace | head -1)
SCHEME=$(basename "$WS" .xcworkspace)
xcodebuild -workspace "$WS" -scheme "$SCHEME" -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath ios/build \
  IPHONEOS_DEPLOYMENT_TARGET=15.1 build
# iOS 27 traps apps linked against the iOS 27 SDK that have not adopted the UIScene
# lifecycle (_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption); Expo SDK 54's
# AppDelegate has not. A store build of this source comes from an Xcode 26 SDK and runs in
# the pre-27 compatibility mode, so record SDK 26.0 in the binary (no code change) and re-sign.
APP=$(ls -d ios/build/Build/Products/Release-iphonesimulator/*.app | head -1)
EXE="$APP/$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$APP/Info.plist")"
vtool -set-build-version iossim 15.1 26.0 -replace -output "$EXE.sdk26" "$EXE"
mv "$EXE.sdk26" "$EXE"; chmod +x "$EXE"
codesign --force --sign - --timestamp=none --preserve-metadata=identifier,entitlements "$APP"
vtool -show-build "$EXE" | grep sdk
echo "$APP"
