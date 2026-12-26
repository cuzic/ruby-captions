#!/bin/sh
# Signs extension/ on AMO as unlisted (self-distribution) and puts the .xpi in dist/.
# Credentials: ~/.config/caption-gear/amo.env (chmod 600) with
#   WEB_EXT_API_KEY=user:12345:678
#   WEB_EXT_API_SECRET=...
# from https://addons.mozilla.org/developers/addon/api/key/
set -eu
cd "$(dirname "$0")/.."
env_file="${AMO_ENV:-$HOME/.config/caption-gear/amo.env}"
[ -r "$env_file" ] || { echo "missing $env_file" >&2; exit 1; }
set -a; . "$env_file"; set +a
node --test test/
npx --yes web-ext@latest lint --source-dir extension --self-hosted
npx --yes web-ext@latest sign --source-dir extension --artifacts-dir dist --channel unlisted
