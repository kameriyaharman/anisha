#!/bin/bash
# Runs from cPanel cron every few minutes: pulls new commits from GitHub (main)
# and, when something changed, creates any new database tables from server/schema.sql.
cd "$HOME/anisha" || exit 1
LOG="$HOME/anisha-deploy.log"
old=$(git rev-parse HEAD)
git pull -q --ff-only origin main >>"$LOG" 2>&1 || { echo "$(date '+%F %T') pull failed" >>"$LOG"; exit 1; }
new=$(git rev-parse HEAD)
[ "$old" = "$new" ] && exit 0
PHP=$(command -v php || echo /usr/local/bin/php)
"$PHP" php/cli/import.php >>"$LOG" 2>&1
echo "$(date '+%F %T') deployed ${new:0:7}" >>"$LOG"
