#!/usr/bin/env bash
# Erstellt dist/cockpit.zip aus dem Ordner extension/.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(grep -o '"version": *"[^"]*"' extension/manifest.json | grep -o '[0-9][0-9.]*')
mkdir -p dist
rm -f dist/cockpit.zip
(cd extension && zip -qr ../dist/cockpit.zip .)
echo "dist/cockpit.zip (Version $version)"
