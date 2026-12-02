#!/bin/sh
# One measured run of one side (the unit run-all.sh repeats), for driving rounds from a
# foreground shell.   sh scripts/perf/one-run.sh <A|B> <round> <udidA> <udidB> <outdir> <backend-log>
set -eu
SIDE="$1"; R="$2"; A="$3"; B="$4"; OUT="$5"; BLOG="$6"
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "$SIDE" = A ]; then U=$A; O=$B; else U=$B; O=$A; fi
xcrun simctl shutdown "$O" >/dev/null 2>&1 || true
echo "round $R side $SIDE $(sh "$HERE/quiet.sh") $(date +%T) nice=$(ps -o nice= -p $$ | tr -d ' ')" | tee -a "$OUT/run-all.log"
node "$HERE/capture.mjs" --side "$SIDE" --udid "$U" --config "$HERE/bench.config.json" \
  --out "$OUT/r$R-$SIDE" --backend-log "$BLOG" > "$OUT/r$R-$SIDE.capture.log" 2>&1 \
  || echo "round $R side $SIDE FAILED (see $OUT/r$R-$SIDE.capture.log)" | tee -a "$OUT/run-all.log"
node -e 'const m=require(process.argv[1]); console.log(m.error||"ok", "swipes", JSON.stringify(m.events.swipeMs), "stalled", !!m.events.swipeStalled, "idle", m.events.loadAtLaunch?.[4], m.events.loadAtScroll?.[4])' "$OUT/r$R-$SIDE/meta.json"
