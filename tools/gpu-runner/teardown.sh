#!/usr/bin/env bash
# Deletes this run's GPU VM and its runner registration, whatever happened.
# env: NAME, RUNNER_ID (may be empty), GH_TOKEN
set -uo pipefail
here=$(dirname "$0")
# shellcheck source=common.sh
. "$here/common.sh"
: "${NAME:?}"
delete_vm "$NAME"
if [ -n "${RUNNER_ID:-}" ]; then
  # Gone already after a finished job; still registered if the VM never picked one up.
  gh api -X DELETE "repos/$REPO/actions/runners/$RUNNER_ID" 2>/dev/null || true
fi
left=$(az resource list -g "$RG" --tag gpu-runner="$NAME" --query "length(@)" -o tsv)
if [ "${left:-0}" != 0 ]; then
  echo "::error::$left Azure resources for $NAME are still there; the sweep will retry."
  exit 1
fi
echo "Deleted $NAME."
