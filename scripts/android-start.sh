#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

if [ -z "${PREFIX:-}" ] || [ ! -d "$PREFIX" ]; then
  echo "Run this script inside Termux on Android."
  exit 1
fi

cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  echo "No .env file found. First run: npm run android:setup"
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Install it with: pkg install nodejs-lts"
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Node.js 20 or newer is required. Current: $(node --version)"
  exit 1
fi

mkdir -p cat-data/database cat-data/storage cat-data/persist logs
chmod 700 cat-data cat-data/database cat-data/storage cat-data/persist logs

# Optional Termux:API wake lock. If the add-on is absent, continue without it.
if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock || true
fi

echo "Starting CAT CPN CLOUD on this phone. Press CTRL+C to stop."
echo "The database, storage and Host Agent remain bound to localhost."
echo "The main API listens on port 3000 for devices on the same trusted Wi-Fi."
exec node src/cloudRuntime.js
