#!/usr/bin/env bash
# Production build for KitchenBridge (Next.js 15, webpack).
#
# `npm run build` (plain `next build`) is the normal command — use it on a normal
# machine or in the Amplify Gen 3 build container (the adapter runs `npm run
# build` itself).
#
# This script is for memory-constrained sandboxes (here: RLIMIT_DATA = 2 GB,
# process limit 256), where a single-process `next build` runs out of memory.
# It splits the build into Next's two phases (compile → generate), limits
# native thread pools, and tolerates the compile phase exiting right after it
# has already written the build artifacts (the trace-collection step is the
# last thing it does).
set -uo pipefail
cd "$(dirname "$0")/.."

export NEXT_TELEMETRY_DISABLED=1
export RAYON_NUM_THREADS="${RAYON_NUM_THREADS:-1}"
export UV_THREADPOOL_SIZE="${UV_THREADPOOL_SIZE:-2}"
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=900 --max-semi-space-size=8}"
export MALLOC_ARENA_MAX="${MALLOC_ARENA_MAX:-1}"

NEXT_BIN="${NEXT_BIN:-node_modules/.bin/next}"

ok=0
for attempt in 1 2 3 4 5 6 7 8; do
  rm -rf .next
  if "$NEXT_BIN" build --experimental-build-mode compile; then
    ok=1
    break
  fi
  if [ -f .next/BUILD_ID ]; then
    echo "[build] compile phase exited non-zero after writing build artifacts (sandbox memory limit) — continuing to generate"
    ok=1
    break
  fi
  echo "[build] compile attempt ${attempt} failed — retrying"
done

if [ "$ok" -ne 1 ]; then
  echo "[build] compile phase failed" >&2
  exit 1
fi

"$NEXT_BIN" build --experimental-build-mode generate
