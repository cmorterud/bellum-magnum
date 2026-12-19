#!/usr/bin/env bash
# The backstop: deletes any runner VM older than MAX_MINUTES (a teardown that
# never ran), leftover network pieces, and offline gpu-* runner registrations.
# env: MAX_MINUTES (default 90; image builds get 150), GH_TOKEN
set -uo pipefail
here=$(dirname "$0")
# shellcheck source=common.sh
. "$here/common.sh"
max=$(( ${MAX_MINUTES:-90} * 60 ))
now=$(date -u +%s)
reaped=0
while IFS=$'\t' read -r name created; do
  [ -n "$name" ] || continue
  limit=$max
  case "$name" in gpu-image-*) limit=$((150 * 60)) ;; esac
  if [ -z "$created" ] || [ "$created" = None ] || [ $(( now - created )) -gt "$limit" ]; then
    echo "::warning::Deleting $name, started $(( (now - ${created:-0}) / 60 )) minutes ago."
    delete_vm "$name"
    reaped=$((reaped + 1))
  fi
done < <(az vm list -g "$RG" --query "[].[name, tags.created]" -o tsv)
# A NIC or public IP whose VM is gone (a launch that failed half way), once it
# is over 15 minutes old so a launch in progress is left alone.
vms=" $(az vm list -g "$RG" --query "[].name" -o tsv | tr '\n' ' ') "
for kind in nic public-ip; do
  while IFS=$'\t' read -r name created; do
    [ -n "$name" ] || continue
    case "$vms" in *" $name "*) continue ;; esac
    if [ -z "$created" ] || [ "$created" = None ] || [ $(( now - created )) -gt 900 ]; then
      delete_vm "$name"
      reaped=$((reaped + 1))
    fi
  done < <(az network "$kind" list -g "$RG" --query "[].[tags.\"gpu-runner\", tags.created]" -o tsv | sort -u)
done
if [ -n "${GH_TOKEN:-}" ]; then
  gh api "repos/$REPO/actions/runners?per_page=100" \
    --jq '.runners[] | select(.status == "offline" and (.name | startswith("gpu-"))) | .id' |
    while read -r id; do gh api -X DELETE "repos/$REPO/actions/runners/$id" || true; done
fi
echo "Swept $reaped leftover runner VM(s)."
