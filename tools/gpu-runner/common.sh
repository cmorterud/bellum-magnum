# shellcheck shell=bash disable=SC2034
# Shared names for the GPU runner scripts (sourced, not run).
RG=rg-gpu-ci
GALLERY=gpu_ci_gallery
IMAGE=gpu-runner
VNET=gpu-ci-vnet
SUBNET=runners
SIZE=Standard_NC4as_T4_v3
REPO="${GITHUB_REPOSITORY:-cmorterud/sector-control}"

# Deletes one runner VM and everything made for it. Missing pieces are fine.
delete_vm() {
  local name="$1"
  az vm delete -g "$RG" -n "$name" --yes --force-deletion true -o none 2>/dev/null ||
    az vm delete -g "$RG" -n "$name" --yes -o none 2>/dev/null || true
  az network nic delete -g "$RG" -n "$name-nic" -o none 2>/dev/null || true
  az network public-ip delete -g "$RG" -n "$name-ip" -o none 2>/dev/null || true
  az disk delete -g "$RG" -n "$name-os" --yes -o none 2>/dev/null || true
}
