#!/bin/sh
# Blocks until no build is running on this Mac and the CPU is mostly idle (top's
# 1-second sample, idle >= IDLE_MIN %, default 70), polling every 60 s. The load average
# is printed too but not used as the gate: with ~2,000 processes and several booted
# simulators on this Mac it lags far behind actual CPU use.
IDLE_MIN="${IDLE_MIN:-70}"
while :; do
  BUILDS=$( (pgrep -x 'xcodebuild|swift-frontend|clang|clang\+\+|ld|ibtool|actool|hermesc|swift-driver|pod'; \
             pgrep -f 'expo export|export:embed|nitro-ui (ios|bundle|prepare)|metro|react-native bundle') 2>/dev/null | wc -l | tr -d ' ')
  IDLE=$(top -l 2 -n 0 -s 1 | grep "CPU usage" | tail -1 | sed -E 's/.* ([0-9.]+)% idle.*/\1/')
  LOAD=$(sysctl -n vm.loadavg | tr -d '{}' | awk '{print $1, $2, $3}')
  if [ "$BUILDS" -eq 0 ] && awk "BEGIN{exit !($IDLE >= $IDLE_MIN)}"; then echo "idle=$IDLE load=$LOAD"; exit 0; fi
  echo "waiting: builds=$BUILDS idle=$IDLE load=$LOAD $(date +%T)" >&2
  sleep 60
done
