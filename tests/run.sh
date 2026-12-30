#!/bin/sh
# tests/run.sh <entry.ts> [args]: bundle a test entry and run it in Electron
set -e; f=$1; shift; mkdir -p dist/test; b=dist/test/$(basename "$f" .ts).js
npx esbuild "$f" --bundle --outfile="$b" --platform=node --format=cjs --external:electron --log-level=warning --loader:.json=json
[ -x vendor/linux/ffmpeg ] && export CLICKFORGE_FFMPEG=$PWD/vendor/linux/ffmpeg CLICKFORGE_FFPROBE=$PWD/vendor/linux/ffprobe
NODE_OPTIONS= xvfb-run -a node_modules/.bin/electron --no-sandbox tests/electron-run.cjs "$b" "$@" 2>&1 | grep -v -E "dbus|ERROR:|WARNING:|libva|NODE_OPTION|GPU stall" || true
