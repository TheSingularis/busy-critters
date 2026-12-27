#!/usr/bin/env bash
# Wraps dist/safari in a macOS app and builds it without a signature. Needs a Mac with Xcode.
set -euo pipefail
cd "$(dirname "$0")/.."

# Older versions of Xcode have the same tool under its first name.
tool=safari-web-extension-packager
xcrun --find "$tool" >/dev/null 2>&1 || tool=safari-web-extension-converter
rm -rf artifacts/safari
mkdir -p artifacts/safari
xcrun "$tool" dist/safari --project-location artifacts/safari --app-name "Busy Critters" \
  --bundle-identifier io.github.thesingularis.BusyCritters --swift --macos-only --copy-resources --no-open --no-prompt --force
project=$(find artifacts/safari -name '*.xcodeproj' -maxdepth 3 | head -1)
xcodebuild -project "$project" -alltargets -configuration Release CODE_SIGNING_ALLOWED=NO build | tail -20
