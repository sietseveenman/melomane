#!/usr/bin/env bash
# Builds the app and copies dist/ to the server with rsync.
#
# The target is DEPLOY_TARGET, an rsync destination such as `me@homeserver:/srv/melomane`.
# Set it in the environment or in .env.local (gitignored):  DEPLOY_TARGET=me@homeserver:/srv/melomane
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -z "${DEPLOY_TARGET:-}" && -f .env.local ]]; then
  DEPLOY_TARGET="$(sed -n 's/^DEPLOY_TARGET=//p' .env.local | tail -n 1)"
fi
if [[ -z "${DEPLOY_TARGET:-}" ]]; then
  echo "DEPLOY_TARGET is not set (e.g. me@homeserver:/srv/melomane)." >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Warning: uncommitted changes will be deployed too." >&2
fi

pnpm build

# --delay-updates puts all new files in place at the end, so a page load mid-upload doesn't mix
# builds. --delete-after then removes the previous build's files.
rsync -avz --delay-updates --delete-after dist/ "${DEPLOY_TARGET%/}/"

echo "Deployed $(git rev-parse --short HEAD) to $DEPLOY_TARGET"
