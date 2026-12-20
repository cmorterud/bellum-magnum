#!/usr/bin/env bash
# Starts one throwaway GPU VM that registers a just-in-time runner for this
# workflow run only. Runs on a GitHub-hosted runner, signed in to Azure.
#
# env: NAME (VM name, also the runner's only label), GH_TOKEN (GitHub App
# token with Administration: write), AZURE_LOCATION, GPU_MONTHLY_CAP (dollars),
# QUOTA_WAIT_MINUTES (default 0: how long to wait for another GPU job's VM to go)
set -euo pipefail
here=$(dirname "$0")
# shellcheck source=common.sh
. "$here/common.sh"
: "${NAME:?}" "${GH_TOKEN:?}" "${AZURE_LOCATION:?}"
CAP="${GPU_MONTHLY_CAP:-120}"

# 0. No image yet (setup done, "GPU runner image" not run): say so, start nothing.
if [ -z "$(az sig image-version list -g "$RG" --gallery-name "$GALLERY" --gallery-image-definition "$IMAGE" --query "[0].name" -o tsv 2>/dev/null)" ]; then
  echo "::notice::No GPU runner image yet. Run Actions > GPU runner image on main once; GPU jobs start after that."
  echo "ready=false" >>"$GITHUB_OUTPUT"
  exit 0
fi

# 1. The spending cap: Azure budgets only send emails, so the launcher itself
#    refuses to start a VM once this month's spend reaches the cap.
SUB=$(az account show --query id -o tsv)
spent=$(az rest --method post \
  --url "https://management.azure.com/subscriptions/$SUB/providers/Microsoft.CostManagement/query?api-version=2023-11-01" \
  --body '{"type":"ActualCost","timeframe":"MonthToDate","dataset":{"granularity":"None","aggregation":{"total":{"name":"Cost","function":"Sum"}}}}' \
  --query "properties.rows[0][0]" -o tsv 2>/dev/null || echo "")
if [ -z "$spent" ]; then
  echo "::warning::Could not read this month's Azure spend (new subscriptions take a day); the budget emails still apply."
elif awk -v s="$spent" -v c="$CAP" 'BEGIN { exit !(s >= c) }'; then
  echo "::error::This month's GPU spend is \$$spent, at or over the \$$CAP cap. Raise GPU_MONTHLY_CAP to continue."
  exit 1
else
  printf 'GPU spend this month: $%.2f of $%s\n' "$spent" "$CAP"
fi

# 1b. One VM fills the T4 quota. A workflow that can fall back (README media)
#     waits a while for another GPU job to finish instead of failing at once.
cores() { # "used limit" for the NCasT4_v3 family
  az vm list-usage -l "$AZURE_LOCATION" --query "[].[name.value, currentValue, limit]" -o tsv |
    awk -F'\t' 'tolower($1) ~ /ncas.*t4/ { print $2, $3; exit }'
}
deadline=$(( SECONDS + ${QUOTA_WAIT_MINUTES:-0} * 60 ))
while read -r used limit < <(cores) && [ -n "${limit:-}" ] && [ $(( used + 4 )) -gt "$limit" ]; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "::error::Another GPU job's VM is using the T4 quota ($used of $limit cores)."
    exit 1
  fi
  echo "The T4 quota is in use ($used of $limit cores); waiting for the other GPU job to finish."
  sleep 60
done

# 2. A one-job runner config. Its label is this VM's name, which only this run knows.
jit=$(gh api -X POST "repos/$REPO/actions/runners/generate-jitconfig" \
  -f name="$NAME" -F runner_group_id=1 -f "labels[]=$NAME" -f work_folder=_work)
echo "runner_id=$(jq -r .runner.id <<<"$jit")" >>"$GITHUB_OUTPUT"
config=$(jq -r .encoded_jit_config <<<"$jit")
boot="$RUNNER_TEMP/runner-boot.sh"
sed "s|__JITCONFIG__|$config|" "$here/runner-boot.sh.tpl" >"$boot"

# 3. The VM: newest image, inbound closed by the subnet's security group, OS disk
#    on the VM's local SSD (ephemeral: it vanishes with the VM). The SSH key is
#    made here and thrown away; nobody can sign in, and nothing can reach port 22.
ssh-keygen -q -t ed25519 -N "" -f "$RUNNER_TEMP/throwaway"
image_id=$(az sig image-definition show -g "$RG" --gallery-name "$GALLERY" --gallery-image-definition "$IMAGE" --query id -o tsv)
az network public-ip create -g "$RG" -n "$NAME-ip" -l "$AZURE_LOCATION" --sku Standard --tags gpu-runner="$NAME" created="$(date -u +%s)" -o none
az network nic create -g "$RG" -n "$NAME-nic" -l "$AZURE_LOCATION" --vnet-name "$VNET" --subnet "$SUBNET" \
  --public-ip-address "$NAME-ip" --tags gpu-runner="$NAME" created="$(date -u +%s)" -o none
az vm create -g "$RG" -n "$NAME" -l "$AZURE_LOCATION" --size "$SIZE" --image "$image_id" \
  --nics "$NAME-nic" --nic-delete-option Delete \
  --ephemeral-os-disk true --ephemeral-os-disk-placement ResourceDisk --os-disk-caching ReadOnly --os-disk-name "$NAME-os" \
  --security-type Standard --admin-username azureuser --ssh-key-values "$RUNNER_TEMP/throwaway.pub" \
  --custom-data "$boot" --tags gpu-runner="$NAME" created="$(date -u +%s)" -o none
rm -f "$boot" "$RUNNER_TEMP/throwaway" "$RUNNER_TEMP/throwaway.pub"
echo "ready=true" >>"$GITHUB_OUTPUT"
echo "VM $NAME is up; its runner takes this run's GPU job."
