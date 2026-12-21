#!/usr/bin/env bash
# Starts the dev server with the multi-device bench (dev/devices.html), after asking for a
# username and password to log every device in with (see devLogin in vite.config.ts and
# autoLogin in dev/devices.ts). The password isn't echoed, and only the dev server gets it,
# through its environment: it stays out of the shell history and isn't stored anywhere.
# No username: the dev server starts without logging in.
set -euo pipefail
cd "$(dirname "$0")/.."

read -rp "Username (empty: no auto-login): " username
if [[ -z "$username" ]]; then
  exec pnpm exec vp dev --host --open /dev/devices.html "$@"
fi
read -rsp "Password for $username: " password
echo

DEV_USERNAME="$username" DEV_PASSWORD="$password" \
  exec pnpm exec vp dev --host --open /dev/devices.html "$@"
