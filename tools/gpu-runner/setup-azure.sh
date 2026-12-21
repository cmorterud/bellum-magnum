#!/usr/bin/env bash
# One-time Azure setup for the GPU CI runner (tools/gpu-runner/README.md).
# Run it in Azure Cloud Shell (Bash), signed in as an owner of the CI-only subscription:
#
#   bash setup-azure.sh [--subscription <id>] [--email <address>] [--region japanwest] [--yes]
#
# Without --subscription it lists your subscriptions to pick by number, and without
# --email the signed-in account's address. It shows what it picked and asks
# before changing anything (--yes skips the question).
#
# It creates, in that subscription only:
#   - resource group rg-gpu-ci with a network that refuses every inbound connection
#   - an image gallery for the runner image
#   - an app registration GitHub Actions signs in as through OIDC (no password or
#     key is stored anywhere), trusted only for this repository's `gpu` environment
#   - roles: Contributor on rg-gpu-ci only, Cost Management Reader on the subscription
#     (the launcher reads month-to-date spend and refuses to start a VM past the cap)
#   - a monthly budget that emails you at 50, 80 and 100%
# and prints the three values to paste into the `gpu` environment. Safe to run again.
set -euo pipefail

SUBSCRIPTION="" EMAIL="" LOCATION=japanwest YES=""
while [ $# -gt 0 ]; do
  case "$1" in
    --subscription) SUBSCRIPTION="$2"; shift 2 ;;
    --email) EMAIL="$2"; shift 2 ;;
    --region) LOCATION="$2"; shift 2 ;;
    --yes | -y) YES=1; shift ;;
    *) echo "Unknown option $1 (see the top of this file)"; exit 1 ;;
  esac
done
REPO="${GPU_REPO:-cmorterud/bellum-magnum}"
BUDGET="${GPU_BUDGET:-120}"
RG=rg-gpu-ci
GALLERY=gpu_ci_gallery
IMAGE=gpu-runner
APP=bellum-gpu-ci

say() { printf '\n== %s\n' "$*"; }

if [ -z "$SUBSCRIPTION" ]; then
  mapfile -t subs < <(az account list --query "[?state=='Enabled'].[id, name]" -o tsv)
  if [ "${#subs[@]}" -gt 1 ] && [ -z "$YES" ]; then
    echo "Which subscription is for CI?"
    for i in "${!subs[@]}"; do printf '  %d) %s\n' $((i + 1)) "${subs[$i]#*$'\t'}"; done
    read -r -p "Number: " pick
    if ! [[ "$pick" =~ ^[0-9]+$ ]] || [ "$pick" -lt 1 ] || [ "$pick" -gt "${#subs[@]}" ]; then
      echo "No subscription picked. Nothing changed."
      exit 1
    fi
    SUBSCRIPTION="${subs[$((pick - 1))]%%$'\t'*}"
  else
    SUBSCRIPTION=$(az account show --query id -o tsv)
  fi
fi
az account set --subscription "$SUBSCRIPTION"
SUB_NAME=$(az account show --query name -o tsv)
if [ -z "$EMAIL" ]; then
  EMAIL=$(az ad signed-in-user show --query "mail || otherMails[0] || userPrincipalName" -o tsv 2>/dev/null || true)
  [ -n "$EMAIL" ] || EMAIL=$(az account show --query user.name -o tsv)
  case "$EMAIL" in
    # A personal account as a guest: you_gmail.com#EXT#@tenant.onmicrosoft.com -> you@gmail.com
    *"#EXT#"*) EMAIL="${EMAIL%%#EXT#*}"; EMAIL="${EMAIL%_*}@${EMAIL##*_}" ;;
    # Signed in as live.com#you@example.com
    *#*) EMAIL="${EMAIL##*#}" ;;
  esac
fi
if ! [[ "$EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || [[ "$EMAIL" == *.onmicrosoft.com ]]; then
  read -r -p "Email for budget alerts: " EMAIL
fi
case "$EMAIL" in ?*@?*.?*) ;; *) echo "No email address for budget alerts; pass --email you@example.com"; exit 1 ;; esac

echo "Subscription: $SUB_NAME ($SUBSCRIPTION)"
echo "Region:       $LOCATION"
echo "Budget email: $EMAIL"
if [ -z "$YES" ]; then
  echo
  read -r -p "Set up the GPU runner in '$SUB_NAME'? Use only a subscription for CI. [y/N] " answer
  case "$answer" in y | Y | yes | YES) ;; *) echo "Nothing changed."; exit 0 ;; esac
fi
TENANT=$(az account show --query tenantId -o tsv)

say "Resource providers"
for p in Microsoft.Compute Microsoft.Network Microsoft.CostManagement Microsoft.Consumption; do
  az provider register --namespace "$p" --wait >/dev/null
done

say "Checking the T4 quota in $LOCATION"
# The family's id differs between API versions (standardNCASv3_T4Family and
# similar), so match on either the id or the portal name.
limit=$(az vm list-usage --location "$LOCATION" --query "[].[name.value, limit, name.localizedValue]" -o tsv |
  awk -F'\t' 'tolower($1 " " $3) ~ /ncas.*t4/ { print $2; exit }')
if [ -z "$limit" ]; then
  echo "Could not read the NCasT4_v3 quota here; continuing (check Quotas shows 4 for 'Standard NCASv3_T4 Family vCPUs')."
elif [ "$limit" -lt 4 ]; then
  echo "This subscription has $limit NCasT4_v3 vCPUs in $LOCATION; the runner needs 4."
  echo "Request 'Standard NCASv3_T4 Family vCPUs' = 4 under Quotas for this subscription, then run this again."
  exit 1
else
  echo "Quota: $limit NCasT4_v3 vCPUs (one runner needs 4)."
fi

say "Resource group $RG"
az group create -n "$RG" -l "$LOCATION" --tags purpose=gpu-ci -o none

say "Network: no inbound connections at all"
az network nsg create -g "$RG" -n gpu-ci-nsg -o none
az network nsg rule create -g "$RG" --nsg-name gpu-ci-nsg -n deny-all-inbound --priority 100 \
  --direction Inbound --access Deny --protocol '*' --source-address-prefixes '*' --source-port-ranges '*' \
  --destination-address-prefixes '*' --destination-port-ranges '*' -o none
az network vnet create -g "$RG" -n gpu-ci-vnet --address-prefixes 10.42.0.0/24 \
  --subnet-name runners --subnet-prefixes 10.42.0.0/26 -o none
az network vnet subnet update -g "$RG" --vnet-name gpu-ci-vnet -n runners --network-security-group gpu-ci-nsg -o none

say "Image gallery"
az sig create -g "$RG" --gallery-name "$GALLERY" -o none
if ! az sig image-definition show -g "$RG" --gallery-name "$GALLERY" --gallery-image-definition "$IMAGE" -o none 2>/dev/null; then
  az sig image-definition create -g "$RG" --gallery-name "$GALLERY" --gallery-image-definition "$IMAGE" \
    --publisher bellum-magnum --offer gpu-runner --sku ubuntu-2404 --os-type Linux --os-state Generalized \
    --hyper-v-generation V2 -o none
fi

say "Sign-in for GitHub Actions (OIDC, environment 'gpu' only)"
APP_ID=$(az ad app list --display-name "$APP" --query "[0].appId" -o tsv)
if [ -z "$APP_ID" ]; then APP_ID=$(az ad app create --display-name "$APP" --query appId -o tsv); fi
az ad sp show --id "$APP_ID" -o none 2>/dev/null || az ad sp create --id "$APP_ID" -o none
# GitHub sends the repository either by name or, for newer setups, with its
# numeric owner and repository ids (repo:owner@123/name@456:...). Trust both.
ids=$(curl -fsSL "https://api.github.com/repos/$REPO" | python3 -c 'import json,sys; r=json.load(sys.stdin); print(r["owner"]["id"], r["id"])' || true)
SUBJECTS=("repo:${REPO}:environment:gpu")
if [ -n "$ids" ]; then
  read -r owner_id repo_id <<<"$ids"
  SUBJECTS+=("repo:${REPO%%/*}@${owner_id}/${REPO##*/}@${repo_id}:environment:gpu")
else
  echo "Could not read the repository's ids from GitHub; only the name form is trusted."
fi
n=0
for SUBJECT in "${SUBJECTS[@]}"; do
  n=$((n + 1))
  existing=$(az ad app federated-credential list --id "$APP_ID" --query "[?subject=='$SUBJECT'].name" -o tsv)
  if [ -z "$existing" ]; then
    NAME="github-gpu-environment-$n"
    PARAMS="{
      \"name\": \"$NAME\",
      \"issuer\": \"https://token.actions.githubusercontent.com\",
      \"subject\": \"$SUBJECT\",
      \"audiences\": [\"api://AzureADTokenExchange\"]
    }"
    # After a repository rename the entry of that name still trusts the old
    # name: point it at the new one instead of creating a second of that name.
    if [ -n "$(az ad app federated-credential list --id "$APP_ID" --query "[?name=='$NAME'].name" -o tsv)" ]; then
      echo "Updating $NAME to trust $SUBJECT"
      az ad app federated-credential update --id "$APP_ID" --federated-credential-id "$NAME" --parameters "$PARAMS" -o none
    else
      az ad app federated-credential create --id "$APP_ID" --parameters "$PARAMS" -o none
    fi
  fi
done
SP_ID=$(az ad sp show --id "$APP_ID" --query id -o tsv)
RG_ID=$(az group show -n "$RG" --query id -o tsv)
for i in 1 2 3 4 5 6; do
  # A brand-new service principal can take a minute to be visible to role assignments.
  if az role assignment create --assignee-object-id "$SP_ID" --assignee-principal-type ServicePrincipal \
       --role Contributor --scope "$RG_ID" -o none 2>/dev/null; then break; fi
  [ "$i" = 6 ] && { echo "Could not assign Contributor on $RG"; exit 1; }
  sleep 15
done
az role assignment create --assignee-object-id "$SP_ID" --assignee-principal-type ServicePrincipal \
  --role "Cost Management Reader" --scope "/subscriptions/$SUBSCRIPTION" -o none

say "Budget: \$$BUDGET a month, emails at 50/80/100%"
START=$(date -u +%Y-%m-01)
# Some offers (credit subscriptions with a spending limit) refuse budgets; the
# spending limit and the launcher's GPU_MONTHLY_CAP still hold, so carry on.
if ! az rest --method put \
  --url "https://management.azure.com/subscriptions/$SUBSCRIPTION/providers/Microsoft.Consumption/budgets/gpu-ci?api-version=2023-05-01" \
  --body "{
    \"properties\": {
      \"category\": \"Cost\", \"amount\": $BUDGET, \"timeGrain\": \"Monthly\",
      \"timePeriod\": { \"startDate\": \"${START}T00:00:00Z\", \"endDate\": \"2030-12-31T00:00:00Z\" },
      \"notifications\": {
        \"half\":  { \"enabled\": true, \"operator\": \"GreaterThan\", \"threshold\": 50,  \"contactEmails\": [\"$EMAIL\"] },
        \"most\":  { \"enabled\": true, \"operator\": \"GreaterThan\", \"threshold\": 80,  \"contactEmails\": [\"$EMAIL\"] },
        \"all\":   { \"enabled\": true, \"operator\": \"GreaterThanOrEqualTo\", \"threshold\": 100, \"contactEmails\": [\"$EMAIL\"] }
      }
    }
  }" -o none; then
  echo "This subscription did not accept a budget; skipping the budget emails."
fi

cat <<DONE

Done. In GitHub: Settings > Environments > gpu > Environment variables, add:

  AZURE_CLIENT_ID        $APP_ID
  AZURE_TENANT_ID        $TENANT
  AZURE_SUBSCRIPTION_ID  $SUBSCRIPTION
  AZURE_LOCATION         $LOCATION

These are identifiers, not passwords: GitHub can only sign in with them from the
gpu environment of $REPO.
DONE
