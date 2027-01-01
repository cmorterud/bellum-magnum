# Production deploy runbook

Production is the **Production deploy** workflow (`.github/workflows/production.yml`), which runs the pipeline in `ci.yml` every night and by hand. See [CI_PIPELINE.md](CI_PIPELINE.md) for the jobs. This page lists the settings that live outside the repository: the one-time steps, and what to do when something drifts.

The game is hosted on Cloudflare: one Worker, `sector-control-coop`, serves the built site as static assets at `https://bellummagnum.com/` and runs the co-op rooms, the War Office tally and the Training leaderboard on the same origin. Each production run ships both with `wrangler deploy --assets ...`, so the site and co-op server are the same version. It deploys twice: first the live pages with the new build's files beside them, then, once those files have answered for two minutes, the new pages. Cloudflare's locations take a deploy one after another, and a new page answered by one location could otherwise ask another for a file it doesn't have yet. The Worker is configured in code: `worker/wrangler.jsonc` (name, Durable Objects and migrations, logs). Change it there, never in the Cloudflare dashboard, because each deploy overwrites dashboard edits.

## What production needs

The first job of every production run (**Check production settings**, in `build`) fails at once and names anything missing from this table.

| Name | Kind | Required | What it is |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | production environment secret | yes | Cloudflare account API token limited to **Specified Workers → `sector-control-coop`**, role **Editor**. It lets `wrangler deploy` publish the site and Worker and set its secret, and reaches nothing else in the account. |
| `CLOUDFLARE_ACCOUNT_ID` | secret | yes | The Account ID shown on the Cloudflare **Workers & Pages** overview. A repository secret: the **Error alerts** workflow needs it too. |
| `COOP_STATS_TOKEN` | secret | for **Error alerts** | A Cloudflare API token with only **Account → Account Analytics → Read**, for **Error alerts** and for reading reports on your own computer. It can't change anything, so it stays a repository secret. |
| `COOP_TEST_ROOM` | production environment secret | no | An optional private co-op room only its holders can open, even with `COOP_SQUADS` off: at least 24 letters, digits, `-` or `_` (for example `openssl rand -hex 16`). The live co-op test and the co-op profile don't use it: they raise their own invite-only squad like players. Delete it if you don't use it. |
| `VITE_COOP_URL` | variable | no | Where the game opens co-op rooms. Defaults to `https://bellummagnum.com` (the same Worker that serves the site). Leave it unset unless the Worker moves. |
| `VITE_GOATCOUNTER_CODE` | variable | no | GoatCounter code for play counts ([ANALYTICS.md](ANALYTICS.md)). Without it the site counts nothing. |
| `COOP_ORIGIN` | variable | no | The browser origins the Worker accepts, comma-separated (scheme and host, no path). Defaults to `https://bellummagnum.com,https://codymorterud.com`. Set it if the site moves. |
| `COOP_SQUADS` | variable | no | `off` closes open co-op squads (anyone's `?coop=sq-…` rooms) while the private test rooms keep working. Unset means open. See [COOP_TEST.md](COOP_TEST.md#open-squads). |
| `COOP_TICK_RATE` | variable | no | `30` puts co-op rooms and public battles back to 30 steps a second from the next deploy. Unset means 60 (players on foot, rounds and grenades move 60 times a second; bots, vehicles and guns 30). Pages follow whatever rate the room says it runs at. |
| `COOP_MAX_ROOMS` | variable | no | How many open squads and public battles may run a round at once, across the game (default 1,000, also the most it can be; one address may lead 2). A squad over the cap is told the front is full. Cost is held down by Cloudflare: the free plan stops at its daily allowance, and on the paid plan **Billing → Spend limits** stops usage at an amount you choose, with some delay. Players then read that online play may be full for today, and solo keeps working. Set a lower number here to stop sooner. |
| `COOP_SERVERS` | variable | no | `on` runs online battles on servers of their own from the next deploy, `off` in the live Worker. [BATTLE_SERVERS.md](BATTLE_SERVERS.md) has this and the next three. |
| `COOP_MAX_SERVERS`, `COOP_SERVER_HOURS` | variables | no | How many battle servers may run at once (default 50), and for how many hours a month in all (default 300). Past either, battles run in the live Worker. |
| `ROOM_TRIAL_TOKEN` | room-trial environment secret | for battle servers | The key that deploys them. Without a working one the site still deploys, with a warning, and battles run in the live Worker. |

Variables, `CLOUDFLARE_ACCOUNT_ID` and `COOP_STATS_TOKEN` live under the repository's **Settings → Secrets and variables → Actions**. PR runs leave every `VITE_` value empty and deploy nothing.

### The production environment

The deploy token can replace the live site, so it lives in the **production** environment, not with the repository's secrets. A repository secret can be read by a workflow on any branch of this repository, including a branch's own edited workflow in a pull request; an environment secret only by jobs that name the environment, and the environment only lets `main` in. Set it up once:

1. **Settings → Environments → production** (it exists after the first deploy). Under **Deployment branches and tags**, choose **Selected branches and tags** and add the rule `main`.
2. In the same page, under **Environment secrets**, add `CLOUDFLARE_API_TOKEN` (same value) and, if you use it, `COOP_TEST_ROOM`.
3. **Settings → Secrets and variables → Actions**: delete the repository copies of `CLOUDFLARE_API_TOKEN` and `COOP_TEST_ROOM`.
4. Create `COOP_STATS_TOKEN` (table above) for **Error alerts**, which doesn't fall back to the deploy token.

While the repository copy still exists, each production run warns "Deploy token readable by every branch".

## One-time setup

1. **Cloudflare account.** Sign up at dash.cloudflare.com and open **Workers & Pages** once, so the account gets its `<subdomain>.workers.dev` address (here `codymorterud.workers.dev`). The free Workers plan is enough: Durable Objects with SQLite storage are included.
2. **API token.** Under **Manage account → Account API tokens**, create a token with the scope **Specified Workers**, `sector-control-coop`, and the role **Editor**. (On a new account the Worker doesn't exist yet: make the first deploy with a token from the **Edit Cloudflare Workers** template, then swap it.) Save it as the `CLOUDFLARE_API_TOKEN` secret of the **production** environment ([The production environment](#the-production-environment)). When the token expires or is rolled, replace the secret and re-run production.
3. **Account ID.** Save it as the `CLOUDFLARE_ACCOUNT_ID` secret.
4. **Private room (optional).** Only if you want a room that works even with open squads closed: generate a code and save it as the `COOP_TEST_ROOM` secret. Each deploy then stores it as a Worker secret. Deleting the GitHub secret later leaves the last stored copy on the Worker; remove that under **Workers & Pages → sector-control-coop → Settings → Variables and Secrets**.
5. **Domain.** `bellummagnum.com` is a zone in the same Cloudflare account. It is attached to the Worker by hand, once, under **Workers & Pages → sector-control-coop → Settings → Domains & Routes → Add → Custom domain**, with no DNS record on the apex beforehand; Cloudflare then creates the record and certificate. Deploys leave it alone, because a token limited to one Worker is refused it ("The zone does not exist on your account", code 10084). Optional: a redirect rule from `www.bellummagnum.com` to the apex.
6. **Old address.** `codymorterud.com/sector-control/` (any path, query and hash, so old co-op invites still work) forwards to the new address from the `cmorterud.github.io` repository: `public/sector-control/` and its `404.astro`. That page is what `node tools/old-address.mjs <dir>` writes; copy it there again if the forwarding logic changes. This repository's own GitHub Pages site is no longer used and can be turned off under **Settings → Pages**.
7. **Releases.** Under **Settings → General → Releases**, release immutability is on. The pipeline creates and publishes each release in one call and never reuses a tag name, so it needs nothing else.
8. Run **Production deploy** on `main`. The run deploys the site and Worker together, plays both live tests and stamps a `vYYYY.MM.DD.N` release.

## Recovering

- **"This client has a different game version. Refresh both tabs."** A tab opened before the latest deploy is talking to the new Worker. Refreshing the tab fixes it. If it persists, the Worker was deployed by hand from another commit. To fix it now, open **Actions → Production deploy → Run workflow** on `main` and tick **Deploy now**, the confirmation box and, for speed, **skip the game tests**. Players then refresh their tabs.
- **A run says a setting is missing.** Add the named secret or variable (table above) and re-run the failed jobs.
- **The deploy warns that Cloudflare refused the machine.** Cloudflare's bot detection sometimes answers a GitHub machine with 403 while the site is fine for everybody else. The deploy carries on, and the solo live test checks every file from another machine. If that one is refused too, re-run it.
- **Stage the site says "GitHub wants fewer requests a minute".** The release changes some 200 files or more, and GitHub takes only so many at once. It waits and goes on by itself, up to six minutes in all. Until it is done the site stays as it was, and online battles run in the live Worker.
- **The live co-op test fails but the solo test passes.** Read its log: a refusal message such as a game version mismatch or an unavailable room is printed in full, with the squad's name hidden. A wrong `COOP_ORIGIN` shows up as the room being unavailable. With `COOP_SQUADS` off the test is skipped with a notice, since nobody can raise a squad.
- **"The zone … does not exist on your account" in Deploy the site and co-op Worker.** The deploy names the custom domain again (`--domain`, or a route in `worker/wrangler.jsonc`), which the token may not touch. The new version is already live by then; only the domain step and the live tests are missing. Take the domain out of the deploy (step 5).
- **Stamp release fails.** The site and Worker are already live, so players are unaffected. The next production run stamps a release whose notes include this commit.
- **A release broke the site.** Go back, below.

## After a release

The live site tests play one battle from a direct link. `node tools/live-play.mjs` opens the website itself and presses Play, at once and after reading for a while (the battle is then built behind the website), and `PHONE_URL=https://bellummagnum.com node tools/phone-check.mjs --android` plays the phone version. Both only look at the live site. The Worker then watches how real players do for the first hour ([HEALTH.md](HEALTH.md#after-a-release)). When the site or Play is broken, go back first and mend `main` after.

## Going back

**Actions → Go back to an earlier release → Run workflow** puts the release before the live one back in about three minutes: the website, the live Worker and the battle servers, together. Leave the box blank, or name an older release by its commit (the one in the game's corner, at least 7 letters). **Only rehearse** does everything but change what is live. When many pull requests are being checked it first waits for a free GitHub machine: 9 minutes in the first practice (30 December 2026), so the way back is one job and waits once.

- **It tests nothing first.** The release was tested when it went out. Its own live tests play it afterwards.
- **Running battles go on.** Rooms keep the code they started on, as in any deploy. Pages still open on the version you left keep their files for a day; their next online battle asks them to refresh.
- **The nightly release then waits.** So does one that had begun before you went back. Mend `main`, then start **Production deploy** by hand: that ends the wait.
- **Storage stays.** Durable Object classes added since that release stay as empty shells, so nothing they hold is lost, and return with the next release (`tools/go-back.mjs`). A release that *removed* or renamed a class can't be undone this way, and the run says so before it changes anything. What players saved in their browsers is read by both versions as long as a change to it only adds (`src/save-store.ts`): an older version can't undo a migration.
- **Don't use Cloudflare's own rollback** (**Deployments**): it leaves the battle servers behind, and refuses once a class was added.
