#!/bin/sh
# Starts the fixture backend detached on PORT (default 3110) and prefixes every
# log line with a host epoch timestamp in ms, so request times can be lined up
# with app-side measurements.   sh scripts/perf/start-backend.sh 3110 /path/backend.log
set -eu
PORT="${1:-3110}"
LOG="${2:-/tmp/bchat-perf-backend.log}"
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
nohup sh -c "node '$HERE/scripts/fixture-backend.mjs' --port $PORT --as keep 2>&1 | perl -MTime::HiRes=time -ne '\$|=1; printf \"%.3f %s\", time()*1000, \$_'" > "$LOG" 2>&1 &
for _ in $(seq 1 120); do
  curl -sf "http://localhost:$PORT/__fixture/launch" >/dev/null 2>&1 && { echo "backend up on $PORT, log $LOG"; exit 0; }
  sleep 1
done
echo "backend did not come up; see $LOG" >&2; exit 1
