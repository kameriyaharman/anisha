#!/bin/bash
# Runs from cPanel cron every few minutes: pulls new commits from GitHub (main)
# and, when something changed, creates any new database tables from server/schema.sql.
cd "$HOME/anisha" || exit 1
LOG="$HOME/anisha-deploy.log"
# Android APK: copy the newest build from the `apk` branch to php/public/downloads (only when it changed)
APKDIR="$HOME/anisha/php/public/downloads"
mkdir -p "$APKDIR"
apk_remote=$(git ls-remote origin refs/heads/apk 2>/dev/null | cut -f1)
if [ -n "$apk_remote" ] && [ "$apk_remote" != "$(cat "$APKDIR/.sha" 2>/dev/null)" ]; then
  if git fetch -q origin +refs/heads/apk:refs/remotes/origin/apk >>"$LOG" 2>&1 \
     && git show origin/apk:ANISHA-ONE.apk > "$APKDIR/anisha-one.apk.tmp"; then
    mv "$APKDIR/anisha-one.apk.tmp" "$APKDIR/anisha-one.apk"
    built=$(git show origin/apk:BUILD.txt 2>/dev/null | sed -n 's/.* on //p')
    commit=$(git show origin/apk:BUILD.txt 2>/dev/null | awk '{print $3}')
    printf '{"built":"%s","commit":"%s"}' "$built" "$commit" > "$APKDIR/apk-info.json"
    echo "$apk_remote" > "$APKDIR/.sha"
    echo "$(date '+%F %T') apk updated ${apk_remote:0:7}" >>"$LOG"
  else
    rm -f "$APKDIR/anisha-one.apk.tmp"; echo "$(date '+%F %T') apk fetch failed" >>"$LOG"
  fi
fi

old=$(git rev-parse HEAD)
git pull -q --ff-only origin main >>"$LOG" 2>&1 || { echo "$(date '+%F %T') pull failed" >>"$LOG"; exit 1; }
new=$(git rev-parse HEAD)
[ "$old" = "$new" ] && exit 0
PHP=$(command -v php || echo /usr/local/bin/php)
"$PHP" php/cli/import.php >>"$LOG" 2>&1
echo "$(date '+%F %T') deployed ${new:0:7}" >>"$LOG"
