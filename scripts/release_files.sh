#!/bin/bash
# Copies only the public files of kombragroup.com into dist/ (what Cloudflare serves).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/headshots
cp -R index.html robots.txt ventures contact legal assets dist/
cp headshots/04-capability-govcon.jpg dist/headshots/
echo "dist: $(find dist -type f | wc -l | tr -d ' ') files"
