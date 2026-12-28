#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../../.." && pwd -P)"
artifacts="$project_root/.artifacts"
mkdir -p -- "$artifacts"
if command -v cygpath >/dev/null 2>&1; then
  artifacts="$(cygpath -am "$artifacts")"
  export LOCALAPPDATA="$artifacts/playwright-cache"
fi
export XDG_CACHE_HOME="$artifacts/playwright-cache"
export npm_config_cache="$artifacts/npm"
export npm_config_update_notifier=false
export PLAYWRIGHT_BROWSERS_PATH="$artifacts/playwright-browsers"
export TMPDIR="$artifacts" TMP="$artifacts" TEMP="$artifacts"

if ! command -v npx >/dev/null 2>&1; then
  echo "Error: npx is required but not found on PATH." >&2
  exit 1
fi

has_session_flag="false"
for arg in "$@"; do
  case "$arg" in
    --session|--session=*)
      has_session_flag="true"
      break
      ;;
  esac
done

cmd=(npx --yes --package @playwright/cli playwright-cli)
if [[ "${has_session_flag}" != "true" && -n "${PLAYWRIGHT_CLI_SESSION:-}" ]]; then
  cmd+=(--session "${PLAYWRIGHT_CLI_SESSION}")
fi
cmd+=("$@")

exec "${cmd[@]}"
