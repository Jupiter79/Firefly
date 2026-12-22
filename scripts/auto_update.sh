#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="/home/Firefly"
cd "$REPO_DIR"

git fetch origin main --quiet
LOCAL="$(git rev-parse HEAD)"
REMOTE="$(git rev-parse origin/main)"

if [ "$LOCAL" = "$REMOTE" ]; then
  exit 0
fi

echo "[updater] Update detected: $LOCAL -> $REMOTE"
CHANGED_FILES="$(git diff --name-only "$LOCAL" "$REMOTE")"

git pull --ff-only origin main

if echo "$CHANGED_FILES" | grep -qE '^package(-lock)?\.json$'; then
  echo "[updater] Installing dependencies..."
  npm ci --omit=dev
fi

echo "[updater] Applying PostgreSQL schema migrations..."
npm run db:init

if echo "$CHANGED_FILES" | grep -qE '^src/commands/'; then
  echo "[updater] Redeploying global slash commands..."
  npm run commands:deploy
fi

echo "[updater] Restarting firefly.service..."
sudo systemctl restart firefly.service
echo "[updater] Deployment complete!"
