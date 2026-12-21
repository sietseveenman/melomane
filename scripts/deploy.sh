#!/usr/bin/env bash
# Builds the app as the release in package.json's version (e.g. 1.3.0) and copies dist/ to the
# server with rsync. Deploys only a clean working tree. Bump the version with
# `pnpm version patch|minor|major`. The release shows in the player bar and Settings → App.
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
  echo "The working tree has uncommitted changes: commit or stash them before deploying." >&2
  exit 1
fi

release="$(node -p 'require("./package.json").version')"
if [[ ! "$release" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  echo "package.json's version should be a semantic version like 1.3.0, not '$release'." >&2
  exit 1
fi

pnpm build

# Progress: rsync 3.1+ (e.g. `brew install rsync`) shows one bar for the whole transfer;
# older ones, such as macOS's openrsync, show a line for each file.
# --no-inc-recursive makes rsync count all files first, so the overall percentage is right.
if rsync --help 2>&1 | grep -q -- '--info'; then
  progress=(-h --info=progress2,stats1 --no-inc-recursive)
else
  progress=(-vh --progress --stats)
fi

# --delay-updates puts all new files in place at the end, so a page load mid-upload doesn't mix
# builds. --delete-after then removes the previous build's files.
rsync -az "${progress[@]}" --delay-updates --delete-after dist/ "${DEPLOY_TARGET%/}/"

echo "Deployed release $release ($(git rev-parse --short HEAD)) to $DEPLOY_TARGET"
