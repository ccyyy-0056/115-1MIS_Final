#!/bin/zsh
set -e

cd -- "$(dirname -- "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

if ! command -v node > /dev/null || ! command -v npm > /dev/null ||
  ! node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 22 || (major === 22 && minor >= 12) ? 0 : 1)"; then
  printf '%s\n' 'Install Node.js 22.12 or later with npm, then open this file again.'
  exit 1
fi

npm ci
exec npm run demo
