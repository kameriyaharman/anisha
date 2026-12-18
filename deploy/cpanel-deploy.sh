#!/bin/bash
# Runs on the cPanel server after each git pull (via .cpanel.yml).
# Installs any new dependencies inside the Node.js app's virtualenv and restarts the app.
set -e
APP="$HOME/anisha"
cd "$APP"

ACT=$(ls -d "$HOME"/nodevenv/anisha/*/bin/activate 2>/dev/null | sort -V | tail -1)
if [ -n "$ACT" ]; then
  # shellcheck disable=SC1090
  source "$ACT"
  npm install --omit=dev --no-audit --no-fund
  # keep the working tree clean so the next pull is not blocked
  git checkout -- package-lock.json 2>/dev/null || true
else
  echo "Node.js app virtualenv not found; skipping npm install"
fi

mkdir -p tmp
touch tmp/restart.txt
echo "deployed $(git rev-parse --short HEAD) at $(date)"
