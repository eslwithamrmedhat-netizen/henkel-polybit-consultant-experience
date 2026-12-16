#!/usr/bin/env bash
# Runs the portable AmrDailyCore test suite.
# On a Mac: uses the local Swift toolchain. On Linux without Swift: uses the official swift Docker image.
set -euo pipefail
cd "$(dirname "$0")/../Packages/AmrDailyCore"
if command -v swift >/dev/null 2>&1; then
  swift test "$@"
else
  docker run --rm -v "$PWD":/pkg -w /pkg swift:6.2-noble swift test "$@"
fi
