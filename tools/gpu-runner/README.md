# GPU runner (Azure T4)

A real GPU for CI, safe on a public repository. Each GPU job gets a fresh
Azure `Standard_NC4as_T4_v3` VM (4 vCPU, NVIDIA T4) that runs that one job
and is then deleted. Today it runs the GPU profile (`.github/workflows/gpu-profile.yml`).

It turns itself on: once the `gpu` environment holds every value below and an
image exists, GPU jobs run. Until then they skip with a note saying what is
missing. To stop it, set the repository variable `GPU_RUNNER` to `off`.

A T4 on Linux is not an M3 Mac. These profiles show what changed between
commits on one machine; `npm run profile` on the Mac stays the final word.

## How a run goes

1. **guard** (GitHub-hosted, no secrets): `guard.mjs` allows the nightly run, a
   manual run, or a pull request *from this repository* with the `gpu-profile`
   label. Fork pull requests never start a VM.
2. **launch** (hosted, environment `gpu`): signs in to Azure with OIDC (no stored
   password), refuses if this month's spend has reached `GPU_MONTHLY_CAP`, waits
   up to 15 minutes (45 for the nightly) for the T4 quota (below), asks
   GitHub for a just-in-time runner whose only label is the VM's name
   (`gpu-<run id>-<attempt>`), and starts the VM from the gallery image.
3. **profile** (the VM): no secrets, read-only token, no Azure sign-in.
4. **teardown** (hosted, always): deletes the VM, NIC, public IP and runner.
5. **sweep** (`gpu-sweep.yml`, every 30 min): deletes any runner VM older than
   90 minutes and leftover pieces, in case a teardown never ran.

The VM's subnet refuses every inbound connection. The OS disk is ephemeral.
The SSH key is generated and thrown away at launch.

## Setting it up (once)

1. **Azure subscription** used only for this, with 4 vCPUs of
   "Standard NCASv3_T4 Family" quota in the region you'll use (default `japanwest`).
2. **Azure setup**: open Azure Cloud Shell (Bash) and run
   ```
   curl -fsSLO https://raw.githubusercontent.com/cmorterud/bellum-magnum/main/tools/gpu-runner/setup-azure.sh
   bash setup-azure.sh
   ```
   It lists your subscriptions to pick by number, uses your account's email, shows
   them and asks before changing anything (`--subscription <id>`, `--email`,
   `--region` to choose others; region defaults to `japanwest`). It prints `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` and
   `AZURE_LOCATION`.
3. **GitHub App** (Settings > Developer settings > GitHub Apps > New): any name,
   no webhook, repository permission **Administration: Read and write** only,
   "Only on this account". Install it on `sector-control` only. Note its
   **Client ID** and generate a **private key** (.pem).
4. **Environment** (repo Settings > Environments > New environment `gpu`; leave
   deployment branches unrestricted so labelled PRs can use it):
   - variables: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`,
     `AZURE_LOCATION` (from step 2), `GPU_APP_CLIENT_ID` (step 3)
   - secret: `GPU_APP_KEY` = the whole .pem file
5. **Fork safety** (Settings > Actions > General > "Approval for running fork
   pull request workflows from contributors"): **Require approval for all
   external contributors**.
6. **Image**: Actions > "GPU runner image" > Run workflow on main (~30-60 min).
   From then on the nightly profile runs, and a pull request labelled
   `gpu-profile` is profiled against the newest nightly. Actions > "GPU profile"
   > Run workflow tries it at once.

Optional repository variables (Settings > Secrets and variables > Actions):
`GPU_RUNNER` = `off` to stop it, `GPU_MONTHLY_CAP` (default 120).

## Sharing the quota with another project

The quota fits one VM. When something else holds it, a GPU job looks again every
30 seconds for up to 15 minutes, or 45 for the nightly profile
(`QUOTA_WAIT_MINUTES` on the launch step; keep it under an hour, when the GitHub
App token runs out), and
goes back to waiting if the cores are taken just as it starts its VM. After that
a profile or image build fails, and README media stays green and films on hosted
runners. The
nightly profile is skipped instead, green with a warning, while main has a
profile under 36 hours old: one busy night is no failure, two in a row are.

calculus-belli is that project, and it uses this resource group too. The sweep
deletes every VM in `rg-gpu-ci` older than 90 minutes, whichever project started
it, so its jobs must stay well under that. `GPU_MONTHLY_CAP` counts the whole
subscription's spend, so the other project's VMs use it up too.

## Costs

$0.768 an hour in Japan West, only while a VM exists (about 10-15 minutes for
a profile). The subscription's budget emails at 50, 80 and 100% of `GPU_BUDGET` a month (120; $40 when first set up),
and the launcher stops starting VMs once month-to-date spend reaches
`GPU_MONTHLY_CAP` (Azure's cost data lags by several hours).

## Rebuilding the image

Run "GPU runner image" again (monthly, or for a newer Chrome or driver). Runs
use the newest version. Old versions can be deleted in the gallery.
