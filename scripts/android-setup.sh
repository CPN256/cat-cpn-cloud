#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

if [ -z "${PREFIX:-}" ] || [ ! -d "$PREFIX" ]; then
  echo "Run this script inside Termux on Android."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Install it with: pkg install nodejs-lts"
  exit 1
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "CAT CPN CLOUD needs Node.js 20 or newer. Current: $(node --version)"
  echo "Update Node.js in Termux with: pkg update && pkg upgrade && pkg install nodejs-lts"
  exit 1
fi

cd "$(dirname "$0")/.."
echo "Installing CAT CPN CLOUD dependencies..."
npm install --omit=dev
if [ ! -f .env ]; then
  node scripts/init-node-env.js
fi
mkdir -p cat-data/database cat-data/storage cat-data/persist logs
chmod 700 cat-data cat-data/database cat-data/storage cat-data/persist logs
echo
echo "CAT CPN CLOUD Android setup is ready."
echo "Start the server in the foreground with: npm run android:start"
echo "Keep this Termux session open while testing."
