# Fort Vaux co-op prototype

Install the locked dependencies with `npm ci`. Start the frontend and the local Worker in separate terminals.

```sh
npm run dev -- --strictPort
npm run dev:coop
```

Open [the local Fort Vaux room](http://127.0.0.1:5173/?coop=fort-test) in a desktop browser. Click **Invite a friend** on the briefing screen to share the same room with your teammate. If the browser blocks clipboard access, the link appears selected for manual copying. Pick a kit in each browser and click **Join test match**. The first client waits at the briefing. Once a second player selects Join, the Worker starts the match. A waiting player can also press **Start now** to begin at once, alone if need be (handy for a solo playtest on the live server); others still drop in with the invite link while the round runs. Up to four people can share a room: a third and fourth player open the same invite at any time, even mid-round, and each takes over a bot soldier on your side where it stands, changing to their chosen kit on the spot (or at their next life if that soldier is busy with a gun, a tank or a wound). A fifth is told the room is full. To fight your friends instead, tick **Split the squad** under the side choice on the briefing, or pick **Squad: Split** in the muster between rounds: Players 2 and 4 then fight on the other side, against Players 1 and 3, and the invite link carries the choice (`?versus=1`, `CoopSetup.versus`, `seatSide` in `src/coop/protocol.ts`). Each side is still filled to full strength with bots, and teammate markers show only the friends on your own side. Click the battlefield to capture the mouse. A marker over each other player shows direction and distance. It names them by rank and name ("Sgt. J. Hartley", from their service record, `src/player-look.ts`), as the lobby and the scoreboard do; until the room has said it, "Teammate" or "Player 3". Their soldier wears the kit they have earned; someone who joins mid-battle puts it on when his model is next built (a change of class or the next battle), because building one in a running battle is a hitch for everybody. Press **H** to lower your weapon and raise a fist for “Hold the line!” Your teammate sees the gesture and a pulse on their marker for you. Moving stays available during the 0.7-second salute. Your partner can press **H** to answer. You can rebind the salute in Controls.

Escape opens a local menu while the match continues. A connection drop clears that player's input immediately. The seat stays reserved for a minute while the match continues, and the browser automatically tries to rejoin. After 5 seconds a bot fights for that player until they are back. You can also reload the tab, or open the invite again, within that minute. **Leave squad** gives your seat back to its bot at once, and the others play on. After a minute without a return the same happens. The room closes when the last player leaves.

Both players can hear the salute on the fist raise as a short wordless grunt.
Each seat has a distinct voice (seats 3 and 4 use the first two, pitched down and up). Your partner's call comes from their position, softens behind cover and
fades out between 24 and 32 metres. The text and marker still show the salute
and its answer when you are out of earshot.

Press **J** to call “On me!” with a two-note finger whistle, higher for the
first seat and lower for the second. Your partner gets a green diamond and distance
to the spot where you called for eight seconds. It pulses once and stays there if you move. With your hands free, your
soldier beckons. Weapon actions take priority and the call still goes through.
Each player can place a new marker every five seconds. Rebind **On me** in
Controls.

Press **Y** or the middle mouse button to point at whatever is under your
sights: an enemy, his tank, a flag, a wounded comrade or just a place. Your
squad (`src/player-squads.ts`) sees it with your name for eight seconds (six
for an enemy or tank) over the battle, on the minimap and on the map, and hears
one tick. With the map (**N**) open, Y points at the cursor. A squadmate who
points at your mark answers it, and yours then says they are going
(`pointOut` in `src/spotting.ts`).

After a completed round, the scoreboard stays open. Each player can choose a new kit and click **Ready for rematch** or cancel their ready state. The room waits five minutes for everyone still in it to be ready, or for the leader to move the squad; if it closes, **Rejoin the squad** (or the leader's **Move the squad** button) opens it again at the same address; a player who drops for more than 5 seconds no longer holds up the rest, and their seat is emptied after a minute, and a player who joins during the lobby readies up with the others. The next round uses the same invite and player seats with a fresh battlefield and score. A reconnect during the rematch lobby restores the previous result and ready selection.

Between rounds the players also vote on where to fight next (`src/coop/ballot.ts`). A squad of two or more is offered this battlefield again and three others (other missions, after a mission); it moves as soon as everyone here has voted, a tie going to the leader's pick, and the leader can still choose anything himself. A public battle offers the next three on its rotation for 15 seconds (8 once everyone has voted), then gives every page 36 seconds to build the winner. The leader's **Fight online together** button takes the whole squad into a public battle (`worker/go-online.ts`): the matchmaker finds one with room for them all, and that room keeps them places on one side, in one squad of four, for 90 seconds (`src/coop/party.ts`). Leaving that battle goes back to the squad's lobby.

For the Fort Vaux immersion check, start at the Barracks and follow the signs to the Cistern: east out of the Barracks and down the stair on the right. Listen for the longer reflections and water drips at the bottom, and for the short reflections of the Service Passage. From the Barracks, you can also follow the Sunken Yard signs south and cross to the East Casemate. The Yard has open-air wind and dry reports. Try the routes with audio muted to check that the signs and painted Cistern markers are enough to navigate.

For a short playback test, start the Worker with `npm run dev:coop -- --var COOP_TEST_SECONDS:75`. Normal rounds last eight minutes. On loopback, append `&coopReview=1` for browser automation that needs to exercise keyboard and mouse input without pointer lock. This also exposes the read-only `window.sectorCoopReview()` state in the two browsers.

The Worker owns the bots, damage, scores, world geometry, and match clock. Browser snapshots arrive every two simulation ticks. Each browser reconciles acknowledged input against its own soldier and interpolates the other soldiers. It draws one snapshot gap plus the measured jitter behind the newest snapshot (at most 250 ms), so an uneven connection moves soldiers steadily instead of freezing and jumping. When a lag spike delivers inputs in a bunch, the Worker folds the oldest together, keeping presses like fire and reload, so the delay doesn't linger. The top-right indicator shows every player's latency (input sent to input confirmed), with a warning when either connection degrades. `npm run test:coop-browser` plays the guest over a simulated 45 ms each-way link with up to 70 ms jitter. Set `NO_LAG=1` for a clean link, or `COOP_SCREENSHOTS=<dir>` to save both screens. Fort Vaux cover updates include cumulative damage so the browser can rebuild current collision after skipping an update.

Each snapshot includes a shared roster with the state needed for rendering and the scoreboard. The Worker adds the receiving player's own inventory, HUD details, and prediction state. The next snapshot is sufficient to catch up after a missed update.

A socket has five seconds to send a valid join before it is closed. Connected players can send up to 45 inputs per second on a sustained basis, with a short allowance for bursts. The normal client sends 30 inputs per second.

## Live playtest on the production site

The `publish` job of **Production deploy** (`production.yml`, running the pipeline in `ci.yml`) deploys `worker/coop.ts` to Cloudflare on main together with the built site, which the same Worker serves at `https://bellummagnum.com/`. The Worker and the game bundle share a protocol version, so they always ship in one deploy. Production runs fail early, naming what is missing, until the Cloudflare secrets below exist. [DEPLOY.md](DEPLOY.md) is the full runbook. The free Workers plan is enough, because Durable Objects with SQLite storage are included in it.

One-time setup:

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) and open **Workers & Pages** once, so the account gets a `<subdomain>.workers.dev` address.
2. Create an API token under **My Profile → API Tokens → Create Token** from the **Edit Cloudflare Workers** template, limited to your account.
3. Copy the **Account ID** from the Workers & Pages overview.
4. In the repository, under **Settings → Secrets and variables → Actions**, add the secret `CLOUDFLARE_ACCOUNT_ID`; put `CLOUDFLARE_API_TOKEN` (and optionally `COOP_TEST_ROOM`, a private room, below) in the **production** environment instead ([DEPLOY.md](DEPLOY.md#the-production-environment)).
5. Use **Run workflow** on main. The `publish` job's log prints the Worker's addresses: `https://bellummagnum.com` and `https://sector-control-coop.<subdomain>.workers.dev`.
6. The production build in `ci.yml` opens co-op rooms on its own origin, `https://bellummagnum.com`. If the Worker lives elsewhere, set the Actions **variable** `VITE_COOP_URL` to its URL and rerun **Production deploy** on main. PR builds never connect.

### Open squads

Anyone on the live site can play co-op. **Raise squad** on the co-op page (`/co-op/`) opens a new room on the battlefield, side, mode and bot difficulty picked there, named `sq-` plus 12 random letters and digits (about 60 bits, so nobody stumbles into someone else's squad). Its muster has **Invite a friend**; the link opens the co-op page, which greets the friend and lets them pick a kit before joining. Up to three friends join with it, and the battle starts when the second player joins. The Worker accepts any room of that shape from the site's origins, and allows one address 60 squad connections (joins, automatic rejoins and setup lookups) per ten minutes, counted in each Worker instance.

On the free Workers plan a busy day can use up the Durable Object allowance (100,000 requests and 13,000 GB-s a day; each player's 30 inputs a second count as one request per 20 messages, so an eight-minute four-player round uses roughly 2,900 requests and 60 GB-s, and the plan holds about 30 such rounds a day). Cloudflare then refuses co-op connections until the daily reset, without charging. The game has been on the $5 Workers Paid plan since 2026-12-29, which includes 1 million requests and 400,000 GB-s a month and charges for more ([HEALTH.md](HEALTH.md#what-online-play-costs)). To close open squads for a while, set the Actions variable `COOP_SQUADS` to `off` and run **Production deploy** with Deploy now; the private test rooms keep working. Delete the variable (or set `on`) to reopen.

**Join a squad.** The co-op page lists open squads with a free place: battlefield, side, players, whether the round has started, and a ping timed once per page against that squad's room. **Join** loads that battlefield and joins the squad. A squad is listed when its first player leaves **Open squad** on when raising it (the default, remembered per browser); switch it off for an invite-only squad. Rooms report to one `SquadLobby` Durable Object (`worker/squad-lobby.ts`) on every change and once a minute, and drop off after 150 seconds without a report or once full. Visitors read `GET /coop-squads`, cached for 10 seconds in each Worker instance. The board stays out of automated browsers, like the War Office board.

**Play with anyone.** Each card on the missions page has this button. It joins an open squad on that mission, one at the chosen level if there is one (`pickSquad` in `src/coop/squads.ts`), or else raises a squad that is listed whatever "Let anyone join" was last set to (`&anyone=1`). A stranger can come in at any stage: he starts beside a friend who is on his feet.

### Private test room

Optional. With the secret `COOP_TEST_ROOM` set, invite a tester with `https://bellummagnum.com/?coop=<COOP_TEST_ROOM>`; that room works even while `COOP_SQUADS` is off. The pipeline's live co-op test and the weekly co-op profile don't use it: they raise an invite-only squad on the co-op page and join by its invite link, exactly as players do. Every room is accepted only from the site's origins: `https://bellummagnum.com` and, while the old address redirects, `https://codymorterud.com`. If the site moves, set the Actions variable `COOP_ORIGIN` to the new origins (comma-separated, scheme and host, no path) and rerun the Worker deploy. To change the room, update the secret and rerun the deploy.


Run `npm run check:coop` to type-check the Worker, and `npm test -- src/coop src/coop-simulation.test.ts` for room and simulation tests.

Run `npm run build` followed by `npm run test:coop-browser` to run the automated playtest against a local Worker and the production build. Set `CHROME_PATH` if Chrome is installed somewhere other than `/usr/bin/google-chrome`. The playtest starts its own servers on ports 4173 and 8787 and also runs before every deploy, on Fort Vaux and Ypres.

## Profiling a live match over the internet

Each player records their own side of a real match on the live site, then sends the file.

1. Add `&netprofile` to the invite link, for example `https://bellummagnum.com/?coop=<room>&map=spring-offensive&netprofile`. Recording starts with the first snapshot of the round, and the file downloads at the final whistle. You can also press **F9** during any co-op match to start recording, then press **F9** again to save, or press Escape and pick **Save recording** in the menu. On most Macs it is **fn** and **F9** together. A red "Profiling" timer under the logo shows that a recording is running. A recording stops and saves by itself after 15 minutes or when the room closes.
2. The download is `sector-control-coop-<host|guest>-<map>-<time>.json.gz`. "host" is the player who joined first and picked the battlefield. The Worker runs the battle for both players.
3. Put both files in one folder and run `npm run profile:net -- host.json.gz guest.json.gz`. It prints a side-by-side table and writes `profiles/coop-<time>/summary.md` and `summary.json`. Add `--compare <earlier folder>` for a before/after table.

The file contains:

- Frame times and GPU time, where the browser offers timer queries.
- The game's main-thread stages.
- Every snapshot's arrival time, server tick, size and JSON parse time, plus the jitter, playout delay and input round trip at that moment.
- How long the game took to apply each snapshot, and how long it waited to be drawn.
- Inputs sent each second, and inputs held back because the upload was backed up.
- Marks for lost connections, resyncs, a hidden tab or lost focus, the menu opening and closing, and the mouse being asked for, taken, let go or refused.
- Once a second, the room's own numbers from the Worker: ticks run, ticks owed, catch-up bursts, timer gaps, snapshot size, each seat's inputs, folded inputs, input backlog and unsent socket bytes.

Don't take the room's word for its own timing. A Worker's clock stands still while code runs, and while a timer waits it stops at the moment that timer is due, so a late timer reads as on time. On 2026-12-28 rooms up to a second behind reported a perfect 60 steps a second. `worker/steady-timer.ts` finds the true time from the players' inputs. What the snapshots' arrival says (jitter, snapshots a second) is the check. To time a live room with no browser in the way, run the "Co-op profile (live)" workflow with "way" set to `line` (`tools/coop-line.ts`).

The recording never includes the room code, the seat token, an address or a name. It holds timings, sizes and the browser's own description of the machine: user agent, core count, screen size, GPU name and the browser's network estimate. Nothing is uploaded. The file stays in the player's downloads until they send it. Without `&netprofile` or F9, none of this runs. The Worker only adds its numbers to a player's snapshots while that player's client says it is recording, every half second.

### Room stats from Cloudflare

The co-op Worker also keeps its own numbers for every round, whether or not anyone is recording:

- Open `https://bellummagnum.com/coop/<room>/stats` in a browser, using the same private room code as the invite. It returns JSON with the round, battlefield, phase and players connected, plus both pings. It also has last-minute and five-minute summaries: ticks a second, ticks owed, timer gaps, snapshots a second, snapshot size and KB a second to each player, inputs, folded inputs, input backlog and unsent bytes. Running totals cover joins, rounds, players dropped for falling behind, rejected joins by reason, and errors. The last 300 one-second windows come at the end. The numbers restart when Cloudflare restarts the room object.
- Each minute of a round, and at the final whistle, the room writes one `coopRoom` JSON line to the Worker's log. Read it live with `npx wrangler tail sector-control-coop`, or later on the Logs (Observability) tab of sector-control-coop under Workers & Pages in the Cloudflare dashboard. Workers Logs is on in `worker/wrangler.jsonc` (console lines only, no log per invocation), so every deploy keeps those lines.
- CPU time per request can't be measured from inside a Worker. It appears on the same dashboard page under Metrics.


## Simulated co-op match (nightly, CPU only)

Every night at 08:23 UTC the "Co-op simulated match (nightly)" workflow plays a full simulated co-op round, intro included, on every battlefield, one runner per map, with no browser and no Worker. One `CoopRoom` runs on the Worker's 60 Hz timer (`--30hz` for 30), with the same catch-up rule and the same per-seat snapshot strings. Four real `CoopClient`s join it over lagged, jittery, in-order links with 40, 90, 140 and 220 ms round trips, and bot brains play their controls off the clock. Simulated time is used, but every CPU cost is real. A slow tick holds back its own snapshot by its own length, as it would in the Durable Object, so each player's input-to-confirm latency includes the room's tick time on that machine.

The run summary has one row per map: the room's tick mean, p95, p99 and max; steps over their budget (17 ms at 60 Hz); the room's share of one core; snapshot size, raw and deflated; each page's snapshot handling; and each player's latency. It also lists the top stages of the room's time and the slowest ticks with what filled them. A trend table compares tonight with the median of the last seven nights. It flags a move of more than 25%, since a shared runner varies 10 to 20% from night to night. The history is kept in the `coop-sim-history` artifact, and each scheduled night adds to it.

`npm run bench:room -- [--map spring-offensive] [--players 32] [--seconds 60] [--30hz]` measures a full public battle's room by itself: its share of a core, each kind of step against its budget, the slowest steps with what filled them, and what each player downloads.

Use "Run workflow" for chosen maps, a short round (`seconds`), or a V8 CPU profile per map, which opens in Chrome DevTools under Performance. Locally, run `npm run sim:coop -- --maps spring-offensive [--seconds 120] [--rtt 40,90] [--cpu-prof]`. Results go to `playtest-artifacts/coop-sim/`. What it doesn't measure: drawing and GPU (use `npm run profile`), and the real network and Cloudflare (the weekly "Co-op profile (live)").

## A full public battle

`npm run test:full-battle` starts the Worker on this machine and has 32 automatic players fight three public battles in a row on it, over real connections with a delay added. They arrive over 45 seconds and vote the room from map to map. Meanwhile some leave, close or reload the page, lose the connection for 1, 12 or 40 seconds, or stall, and once a battle everybody is cut off for two seconds. It fails when the room's clock runs slow, memory passes Cloudflare's 128 MB, a player gets stuck or stays more than five seconds behind the battle for a minute, two players disagree about the battle, or the server reports an error. Never aim it at the live server.

A quick look takes about three minutes: `npm run test:full-battle -- --maps spring-offensive --seconds 80 --calm`. `--calm` keeps everybody connected, `--seconds` shortens each battle, and full-length battles take about 45 minutes. Results go to `playtest-artifacts/full-battle/`. It needs four processor cores, and editing `src/` or `worker/` restarts the server and ends the battle, so run it from another worktree while you work.
