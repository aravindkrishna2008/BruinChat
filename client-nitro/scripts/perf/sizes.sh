#!/bin/sh
# Metric 5: on-disk size of each .app, its main executable (and per-architecture slice),
# embedded frameworks, JS bundle and the rest.   sh scripts/perf/sizes.sh <A.app> <B.app>
for APP in "$@"; do
  EXE="$APP/$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$APP/Info.plist")"
  JS=$(ls "$APP"/main.jsbundle "$APP"/main.hbc 2>/dev/null | head -1)
  echo "== $APP"
  echo "app_total_bytes $(find "$APP" -type f -exec stat -f %z {} + | awk '{s+=$1} END {print s}')"
  echo "app_du_kb $(du -sk "$APP" | cut -f1)"
  echo "executable_bytes $(stat -f %z "$EXE")"
  T=$(mktemp)
  for ARCH in $(lipo -archs "$EXE"); do
    lipo "$EXE" -thin "$ARCH" -output "$T" && echo "executable_${ARCH}_bytes $(stat -f %z "$T")"
  done
  # arm64-only total: every Mach-O thinned to arm64, every other file as is.
  ARM=0
  for F in $(find "$APP" -type f | tr ' ' '?'); do
    F=$(printf '%s' "$F" | tr '?' ' ')
    if lipo -archs "$F" >/dev/null 2>&1 && lipo -archs "$F" | grep -qw arm64 && [ "$(lipo -archs "$F" | wc -w)" -gt 1 ]; then
      lipo "$F" -thin arm64 -output "$T"; ARM=$((ARM + $(stat -f %z "$T")))
    else ARM=$((ARM + $(stat -f %z "$F"))); fi
  done
  echo "app_arm64_only_bytes $ARM"
  rm -f "$T"
  echo "frameworks_bytes $( [ -d "$APP/Frameworks" ] && find "$APP/Frameworks" -type f -exec stat -f %z {} + | awk '{s+=$1} END {print s+0}' || echo 0)"
  [ -d "$APP/Frameworks" ] && for F in "$APP"/Frameworks/*; do echo "  framework $(basename "$F") $(find "$F" -type f -exec stat -f %z {} + | awk '{s+=$1} END {print s}')"; done
  echo "js_bundle $(basename "$JS") $(stat -f %z "$JS") bytes; $(file -b "$JS")"
  echo "js_bundle_gzip_bytes $(gzip -9c "$JS" | wc -c | tr -d ' ')"
  echo "assets_car_bytes $(stat -f %z "$APP/Assets.car" 2>/dev/null || echo 0)"
done
