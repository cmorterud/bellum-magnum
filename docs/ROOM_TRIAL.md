# Dedicated server trial

Online battles run in Cloudflare Durable Objects, on the free plan, and now and then one runs late: players see "Connection uneven". This trial finds out whether a battle on a server of its own (a Cloudflare Container) stays on time. It is separate from the live game: nothing in the game links to it, and no player reaches it.

**State on 2026-12-29:** built and tested on a development machine, not deployed yet. It needs the $5 a month Workers Paid plan; the owner agreed to one month of it, to test. Moving live battles is a separate decision.

## Why a whole processor should help

"Late" is the share of snapshots more than 80 ms behind, from two players with no page (`tools/coop-line.ts`). Spring Offensive, Ypres and Mons, three 60-second battles each, with the room's processor held to a share:

| Room's processor | Late, mean | Late, worst battle |
|---|---|---|
| One whole processor | 0% | 0% |
| Half | 5% | 14% |
| A quarter | 54% | 95% |
| Live, same day (Spring Offensive and Ypres, six each) | 28% | 77% |

The test machine has no internet in between, so this shows that the game's code is fast enough on a whole processor, not that Cloudflare will be on time. The trial's own image, held to one processor and 1 GiB, gave at most 0.1% on the same three battlefields with four players (two 40-second battles each), using up to 260 MiB. An earlier Spring Offensive battle there was 3.5% late, all of it in the first seconds.

Cloudflare's documentation promises neither that a container's processor is always free nor that it runs near its Durable Object. Only the trial can show that.

## How it works

- `worker/trial/door.ts` is a small Worker with one Durable Object a room. It starts a container for the room and passes the players' sockets to it. A container stops a minute after its last player leaves.
- The container (`worker/trial/Dockerfile`, `server.capnp`) runs the game's own Worker, unchanged, in workerd, Cloudflare's runtime. It has no way out to the internet and keeps nothing.
- Every request needs a key made for that run. Without it the answer is 404 and no container starts.
- Cloudflare's spending limits don't cover containers, and with this kind of container (`durable_object` scheduling) it takes no limit on how many run at once. Here the key holds the cost down: only the run itself can start one. Real players would need a count of our own first.

## Running it

Once, by the owner:

1. Take the Workers Paid plan in the Cloudflare dashboard, under **Workers & Pages → Plans**.
2. Make an account API token from **Edit Cloudflare Workers**, with **Workers Containers** edit added. It has to create a new Worker, so it can't be limited to one: it reaches the live game's Worker too. Give it an end date a month away.
3. In the repository's **Settings → Environments**, make `room-trial`, allow only the branch `main`, and add the token as the secret `ROOM_TRIAL_TOKEN`.

Then run the workflow **Dedicated server trial** from `main`. It builds the live release, puts the server up and plays battles on it and on the live rooms in turn. The run page has the table. Run it at different hours, about 10 PM in Detroit among them: that is when live rooms were at their worst.

**It helped if**, over at least ten battles on each map, the trial is late less than 2% of the time and never has a gap over 250 ms, while the live rooms beside it are as uneven as before.

On a development machine with Docker: `npm run trial:build`, then `npx wrangler dev --config worker/trial/wrangler.jsonc --var TRIAL_KEY:<any>`, and `tools/coop-line.ts` with `COOP_TRIAL_URL` and `COOP_TRIAL_KEY`.

## Cost

A container has a whole processor and 1 GiB of memory. Processor time is charged as it is used, so a smaller share would save nothing; memory is charged by the size asked for. That is 0.9 cents an hour for memory and 7 cents for an hour of a busy processor, of which a two-player battle uses about a quarter: about 3 cents an hour in all. The plan includes 25 GiB-hours and 375 processor-minutes a month, about 25 hours of such battles. Data sent costs 2.5 cents a GB after the first TB. Ten battles of a minute on two maps come to well under an hour.

## Taking it down

Nothing is charged while no battle runs. To remove it: `npx wrangler containers list` and `npx wrangler containers delete <id>`, then `npx wrangler delete --config worker/trial/wrangler.jsonc`. Delete the token and the `room-trial` environment. Going back to the free plan is under **Workers & Pages → Plans**.
