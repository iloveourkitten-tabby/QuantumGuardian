#!/usr/bin/env bash
# Builds the voice add-on and the combined single-file game.
set -euo pipefail
cd "$(dirname "$0")"
npm install
npx esbuild src/voice.js --bundle --format=iife --target=chrome100 --minify --legal-comments=eof \
  --outfile=../dist/quantum-key-courier-voice.js
cat ../src/quantum-key-courier.js ../dist/quantum-key-courier-voice.js > ../dist/quantum-key-courier-with-voice.js
cp ../src/quantum-key-courier.js ../dist/quantum-key-courier.js
echo "Built files in ../dist"
