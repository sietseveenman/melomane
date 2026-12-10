#!/usr/bin/env bash
# Builds the app as the release in RELEASE (major.minor, e.g. 1.0) and copies dist/ to the
# server with rsync. The release shows in Settings → App. After a successful upload, RELEASE
# moves on to the next minor release (1.0 → 1.1, 1.9 → 1.10); commit it to keep it. For a
# new major release, set RELEASE to e.g. 2.0 by hand before deploying.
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

# RELEASE itself doesn't count: it stays changed after a deploy until committed.
if [[ -n "$(git status --porcelain -- . ':!RELEASE')" ]]; then
  echo "Warning: uncommitted changes will be deployed too." >&2
fi

release="$(tr -d '[:space:]' < RELEASE 2>/dev/null || true)"
if [[ ! "$release" =~ ^([0-9]+)\.([0-9]+)$ ]]; then
  echo "RELEASE should hold a release like 1.0, not '$release'." >&2
  exit 1
fi
next="${BASH_REMATCH[1]}.$((10#${BASH_REMATCH[2]} + 1))"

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
echo "$next" > RELEASE

echo "Deployed release $release ($(git rev-parse --short HEAD)) to $DEPLOY_TARGET"
echo "RELEASE is now $next, for the next deploy: commit it to keep it."
