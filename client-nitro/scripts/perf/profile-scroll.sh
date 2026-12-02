#!/bin/sh
# Limiter check for the scroll metric (not a measurement: sampling slows the app).
# With the side's simulator booted and the app on the inbox, opens CS 35L, samples the
# app process with `sample` during the same swipe sequence as capture.mjs, and prints
# where the busy samples land, by thread and by binary image.
#   sh scripts/perf/profile-scroll.sh <udid> <executable name> <out dir>
set -eu
UDID="$1"; EXE="$2"; OUT="$3"; mkdir -p "$OUT"
AXE=/Users/aravind/.local/bin/axe
xcrun simctl launch --terminate-running-process "$UDID" com.bchatdevx.bchat >/dev/null
sleep 6
$AXE tap -x 201 -y 196 --udid "$UDID" >/dev/null
sleep 4
PID=$(ps -A -o pid=,command= | grep "/Devices/$UDID/" | grep "\.app/$EXE" | grep -v grep | awk '{print $1}' | head -1)
sample "$PID" 20 1 -mayDie -file "$OUT/sample.txt" >/dev/null 2>&1 &
SP=$!
sleep 1
for D in up up up up down down down down up up up up; do
  if [ "$D" = up ]; then F=350; T=650; else F=650; T=350; fi
  $AXE swipe --start-x 200 --start-y $F --end-x 200 --end-y $T --duration 0.5 --post-delay 0.6 --udid "$UDID" >/dev/null
done
wait $SP || true
python3 "$(dirname "$0")/sample-by-image.py" "$OUT/sample.txt"
