#!/bin/sh
# Alternates A,B,A,B... for RUNS rounds (round 0 is a discarded warm-up). Before every
# measured run it waits for a quiet machine (quiet.sh) and shuts down the other side's
# simulator, so only the measured one is booted.
#   RUNS=7 sh scripts/perf/run-all.sh <udidA> <udidB> <outdir> <backend-log>
set -eu
A="$1"; B="$2"; OUT="$3"; BLOG="$4"
RUNS="${RUNS:-7}"; START="${START:-0}"
HERE="$(cd "$(dirname "$0")" && pwd)"
r=$START
while [ "$r" -lt "$RUNS" ]; do
  for SIDE in A B; do
    if [ "$SIDE" = A ]; then U=$A; O=$B; else U=$B; O=$A; fi
    xcrun simctl shutdown "$O" 2>/dev/null || true
    LOAD=$(sh "$HERE/quiet.sh")
    echo "round $r side $SIDE load $LOAD $(date +%T)"
    node "$HERE/capture.mjs" --side "$SIDE" --udid "$U" --config "$HERE/bench.config.json" \
      --out "$OUT/r$r-$SIDE" --backend-log "$BLOG" > "$OUT/r$r-$SIDE.capture.log" 2>&1 \
      || echo "round $r side $SIDE FAILED (see $OUT/r$r-$SIDE.capture.log)"
  done
  r=$((r + 1))
done
