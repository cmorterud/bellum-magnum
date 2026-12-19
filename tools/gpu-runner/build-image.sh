#!/usr/bin/env bash
# Builds a new runner image version: a VM from Ubuntu 24.04, image-setup.sh,
# a reboot and image-verify.sh, then generalize and capture into the gallery.
# env: NAME (the build VM's name), AZURE_LOCATION, VERSION (e.g. 1.0.7)
set -euo pipefail
here=$(dirname "$0")
# shellcheck source=common.sh
. "$here/common.sh"
: "${NAME:?}" "${AZURE_LOCATION:?}" "${VERSION:?}"
run() { # runs a script on the VM as root; run-command hides exit codes, so look for the end marker
  local out
  out=$( { cat "$1"; echo; echo 'echo GPU_STEP_OK'; } >"$RUNNER_TEMP/step.sh"
    az vm run-command invoke -g "$RG" -n "$NAME" --command-id RunShellScript --scripts @"$RUNNER_TEMP/step.sh" \
      --query "value[0].message" -o tsv)
  echo "$out"
  grep -q '^GPU_STEP_OK$' <<<"$out" || { echo "::error::$(basename "$1") failed on the image VM"; exit 1; }
}
# Builds take turns, so any other build VM is one a failed cleanup left
# behind. It holds the whole GPU quota, so delete it first.
az vm list -g "$RG" --query "[?starts_with(name, 'gpu-image-')].name" -o tsv |
  while read -r old; do
    [ -n "$old" ] && [ "$old" != "$NAME" ] || continue
    echo "::warning::Deleting $old, left behind by an earlier build."
    delete_vm "$old"
  done
ssh-keygen -q -t ed25519 -N "" -f "$RUNNER_TEMP/throwaway"
az network public-ip create -g "$RG" -n "$NAME-ip" -l "$AZURE_LOCATION" --sku Standard --tags gpu-runner="$NAME" created="$(date -u +%s)" -o none
az network nic create -g "$RG" -n "$NAME-nic" -l "$AZURE_LOCATION" --vnet-name "$VNET" --subnet "$SUBNET" \
  --public-ip-address "$NAME-ip" --tags gpu-runner="$NAME" created="$(date -u +%s)" -o none
az vm create -g "$RG" -n "$NAME" -l "$AZURE_LOCATION" --size "$SIZE" --image Canonical:ubuntu-24_04-lts:server:latest \
  --nics "$NAME-nic" --os-disk-name "$NAME-os" --os-disk-size-gb 64 --security-type Standard \
  --admin-username azureuser --ssh-key-values "$RUNNER_TEMP/throwaway.pub" \
  --tags gpu-runner="$NAME" created="$(date -u +%s)" -o none
rm -f "$RUNNER_TEMP/throwaway" "$RUNNER_TEMP/throwaway.pub"
run "$here/image-setup.sh"
az vm restart -g "$RG" -n "$NAME" -o none
run "$here/image-verify.sh"
run "$here/image-generalize.sh"
# The deprovision runs two minutes after that step and powers the VM off.
for _ in $(seq 60); do
  state=$(az vm get-instance-view -g "$RG" -n "$NAME" --query "instanceView.statuses[?starts_with(code, 'PowerState/')].code | [0]" -o tsv)
  [ "$state" = PowerState/stopped ] && break
  sleep 15
done
[ "$state" = PowerState/stopped ] || { echo "::error::The image VM did not power off after deprovisioning ($state)"; exit 1; }
az vm deallocate -g "$RG" -n "$NAME" -o none
az vm generalize -g "$RG" -n "$NAME" -o none
az sig image-version create -g "$RG" --gallery-name "$GALLERY" --gallery-image-definition "$IMAGE" \
  --gallery-image-version "$VERSION" --virtual-machine "$(az vm show -g "$RG" -n "$NAME" --query id -o tsv)" \
  --replica-count 1 -o none
echo "Image $IMAGE $VERSION is ready."
