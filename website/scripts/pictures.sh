#!/bin/bash
# Renders the home page's pictures into assets/pictures/.
# The pictures are composed by the hugocxl.com repository (scripts/shots/compose.mjs there, which
# holds Snapshot's shot layouts and reads the screenshot library); this script only encodes them,
# at the widths the page's srcset names. The results are committed, so the site's build needs neither.
# Usage: scripts/pictures.sh <hugocxl.com checkout> [screenshot library folder]
set -euo pipefail
cd "$(dirname "$0")/.."
SITE="${1:?Usage: scripts/pictures.sh <hugocxl.com checkout> [screenshot library folder]}"
[ -z "${2:-}" ] || export SHOTS_LIBRARY="$2"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

for shot in hero setup menu-light menu-dark; do
    SHOTS_OUT="$WORK" node "$SITE/scripts/shots/compose.mjs" "snapshot/$shot"
done
rm -rf assets/pictures
mkdir -p assets/pictures
for picture in "$WORK"/snapshot/*; do
    name="$(basename "${picture%.*}")"
    case "$name" in
        hero-*) widths="1000 1600 2600" ;;
        *) widths="840 1680" ;;
    esac
    for width in $widths; do
        cwebp -quiet -q 80 -alpha_q 90 -resize "$width" 0 "$picture" -o "assets/pictures/$name-$width.webp"
    done
done
ls -l assets/pictures
