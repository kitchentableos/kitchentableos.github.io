#!/bin/sh
# Copy the app's real screens into the demo. Run it again whenever the app's page changes:  ./build.sh ../kitchen-table-os
set -e
src="${1:-../kitchen-table-os}/kitchen/static"
cd "$(dirname "$0")"
cp "$src/app.css" "$src/app.js" "$src/talk.js" "$src/hud.js" demo/
cp "$src/icon.svg" icon.svg
sed -e 's#/static/icon#../icon#g; s#/static/##g' -e '/rel="manifest"/d' -e '/apple-touch-icon/d' \
    -e 's#<script src="hud.js">#<script src="mock.js"></script>\
<script src="hud.js">#' -e 's#<title>.*</title>#<title>Kitchen Table OS demo</title><meta name="robots" content="noindex">#' "$src/index.html" > demo/index.html
echo "demo built"
