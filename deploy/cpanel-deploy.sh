#!/bin/bash
# Runs on the cPanel server after each git pull (via .cpanel.yml).
# Installs any new dependencies and restarts the Node.js app (cPanel Application Manager / Passenger).
set -e
APP="$HOME/anisha"
cd "$APP"

NPM=$(ls -d /opt/cpanel/ea-nodejs*/bin/npm 2>/dev/null | sort -V | tail -1)
if [ -n "$NPM" ]; then
  export PATH="$(dirname "$NPM"):$PATH"
  npm install --omit=dev --no-audit --no-fund
  # keep the working tree clean so the next pull is not blocked
  git checkout -- package-lock.json 2>/dev/null || true
else
  echo "cPanel Node.js not found; skipping npm install"
fi

mkdir -p tmp
touch tmp/restart.txt
echo "deployed $(git rev-parse --short HEAD) at $(date)"
