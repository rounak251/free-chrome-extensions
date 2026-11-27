#!/bin/bash
# Copies shared/base.css into each extension's lib/ and builds the zip you upload to the
# Chrome Web Store. Run from anywhere: bash tools/pack.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/dist"
for ext in dobara clipcards pehlebhi; do
  rm -rf "$ROOT/$ext/lib" && mkdir -p "$ROOT/$ext/lib"
  cp "$ROOT/shared/base.css" "$ROOT/$ext/lib/"
  version=$(python3 -c "import json,sys; print(json.load(open('$ROOT/$ext/manifest.json'))['version'])")
  zip="$ROOT/dist/$ext-$version.zip"
  rm -f "$zip"
  (cd "$ROOT/$ext" && zip -qr "$zip" . -x 'store/*' -x '*.DS_Store' -x '*.md')
  echo "$zip ($(du -h "$zip" | cut -f1 | tr -d ' '))"
done
