# Battle servers

Online battles can run on a server of their own: one Cloudflare Container a room, with processors of its own. Rooms in the live Worker share a machine with other people's programs, and now and then one runs late: players see "Connection uneven". The owner decided on 2026-12-29 to release online play on containers.

Whether players' battles use them is the Actions variable `COOP_SERVERS` (`on` or `off`) from the next deploy. Unset means what `.github/workflows/ci.yml` says beside its name.

## How a battle finds its server

- The live Worker (`worker/battle-place.ts`) checks the player as before, then asks the battle servers' Worker, `bellum-magnum-battles` (`worker/battles/door.ts`), for the room.
- One Durable Object a room (`worker/battles/battle-server.ts`) starts the container, passes the players' sockets to it, looks at it every 30 seconds, and stops it a minute or so after the last player has gone.
- The container (`worker/battles/Dockerfile`, `server.capnp`, `inside.ts`) runs the game's own room, `FortVauxRoom`, in workerd, Cloudflare's runtime. It can't reach the internet. What the room tells the squad list, the War Office, the statistics and the error watch goes through `links.ts` and `room-links.ts`, where a room can speak only for itself.

A new server takes some seconds to start, so a page that joins by itself (Play online, a squad's next battlefield) asks for it as it opens (`POST /coop/<room>/soon`, from `src/boot.ts`), and the server starts while the page loads the battlefield. If nobody comes, it stops within about a minute.

A new server plays a battle against itself for a few seconds while the first players join (`warm-up.ts`), and stops as theirs begins. Until the runtime has compiled the code used most, battles run late: held to 0.6 of a processor on a development machine, a battle's first 15 seconds were late 19% of the time without it and 3% with it (Spring Offensive and Ypres, two battles each).

**The live Worker keeps the room itself, as before,** when servers are off, when the limits below are reached, when the servers are of another build than the page, when one isn't up within 10 seconds, or when the answer takes more than 13 whatever the cause. Players notice nothing but an occasional late battle. A room that starts in one place stays there while anyone is in it.

It is a Worker of its own because containers need a wider key than the live site's deploy key.

## Where servers run

Cloudflare picks the place. It usually keeps a room's Durable Object near whoever asked for it first, but doesn't promise that the container runs beside it. So each server leaves a line in `coop_room_stats` when it stops: its data center, the ones its players came in through, and their round trips (`server-place.ts`). `tools/coop-rooms.mjs` lists them under "Battle servers", and a battle's `/stats` says where it runs. Nothing finer than a data center is kept.

## What it may cost

A server may use two processors and has 1 GiB of memory. Memory is charged by the size asked for, 0.9 cents an hour, and processor time as it is used, 7 cents for an hour of a busy one. A two-player battle uses about a quarter: about 3 cents an hour in all. The $5 a month plan includes 25 GiB-hours and 375 processor-minutes, about 25 hours of such battles. Data sent costs 2.5 cents a GB after the first TB.

Cloudflare's spending limits don't cover containers, and with this kind (`durable_object` scheduling) it takes no limit on how many run at once. `worker/battles/server-book.ts` keeps both down:

| Variable | Default | What it limits |
|---|---|---|
| `COOP_MAX_SERVERS` | 50 | Servers at once |
| `COOP_SERVER_HOURS` | 300 | Hours of servers in a calendar month (UTC). Battles already running are played out. |

A room can keep only one of its processors busy. Three hundred hours of that would come to about $24 above the plan. Data comes on top: a full battle sends some 6 to 15 GB an hour, so 300 hours of nothing but full ones would add about $20 to $90. The owner chose both limits on 2026-12-30. Past either limit, new battles run in the live Worker.

## Deploying

Every production deploy updates the servers beside the site (`battles` in `ci.yml`), with the secret `ROOM_TRIAL_TOKEN` of the `room-trial` environment. It never holds the site up. **If that token has ended, or the deploy fails**, the run shows a warning, the servers stay on the old build, and new battles run in the live Worker until it is put right. A deploy doesn't end a battle that is running.

The token is an account API token made from **Edit Cloudflare Workers**, with **Workers Containers** edit added. It has to create Workers, so it can't be limited to one: it reaches the live game's Worker too. Only the branch `main` may use the environment.

## Timing it

The workflow **Battle server timing** puts up a copy only it can open and plays battles there, in turn with the live rooms if asked. "Late" is the share of snapshots more than 80 ms behind, for two players with no page (`tools/coop-line.ts`). **Co-op profile (live)** with way `line` times what players get. On the copy, `line` also says how long a round trip takes to Cloudflare's edge, on to the battle's Durable Object and on to its server, which is where a ping goes.

## Where a server runs

Cloudflare chooses, and lets us say neither where nor near whom. From Los Angeles on 30 December 2026 some battles ran in San Jose, others in Seattle or Dallas, whose servers are 30 to 40 ms further from the battle's Durable Object. So four servers start for each battle, one is kept, and the others stop within a second or so. Kept is the one with the shortest way for the player it was started for: from where he comes in to the object that started the server, and on to the server (`waysTo` and `start` in `battle-server.ts`). Nobody waits for the others once one is within 8 ms of the shortest way to any of the objects.

Each of the four has an object of its own, asked for from where the player comes in, so that Cloudflare places each near him by itself. Until 1 January 2027 the first object made the other three, which then stood beside it. When no server was free near that one place, all four were far away, and only the way from the object counted. The owner's health data lists what was tried for each battle (`places`, `tried`). They count towards the limits for as long as they run. The variable `COOP_SERVER_TRIES` sets a lower number, and "Battle server timing" has the same choice as `tries`. Timing the ways takes at most 1.5 seconds. An object that fails or never answers counts as far away, and the servers start all the same: the timing only makes the choice better and never decides whether there is a server.

Twenty battles from Portland and Seattle that evening, whose objects were in Los Angeles or San Jose: 17 got a server within 3 ms of the object, where the median ping in the game was 43 to 65 ms. In the other three all that started were in Dallas or Seattle, at 71 to 97 ms. In at least six of the 17, the first server asked for was 13 to 36 ms away. Players were seated after 3 to 8 seconds, against 3 to 14 with one server an hour or so before.

With **players** set, it plays full public battles of up to 32 instead (`tools/crowd-line.ts`), several at once if asked, and with **fallback** each one again in a plain Worker, as players get it when no server is to be had. The copy tells the live game nothing, so these battles never show in its lists or counts.

Before containers, with a room's processor held to a share on a development machine (Spring Offensive, Ypres and Mons, three 60-second battles each):

| Room's processor | Late, mean | Late, worst battle |
|---|---|---|
| One whole processor | 0% | 0% |
| Half | 5% | 14% |
| A quarter | 54% | 95% |
| Live rooms, same day (Spring Offensive and Ypres, six each) | 28% | 77% |

On Cloudflare, three full battles of 32 players at once, 60 seconds each (Spring Offensive and Ypres, night of 30 December 2026). A full battle takes about two thirds of a development machine's processor:

| Processors a server | Battles | Steps a second (60 are due) | Late, mean | Late, worst battle |
|---|---|---|---|---|
| One | 18 | 56.4 to 60.0 | 24% | 99.8% |
| Two | 23 | 58.9 to 60.0 | 0.4% | 5.9% |

It depends on the city: with one, San Jose and Los Angeles were slow and Dallas kept up; the worst with two was in San Jose. A 24th battle found no server within its ten seconds, right after a deploy; in the game the live Worker takes that one. In a plain Worker one such battle at a time was 9 to 12% late.

Cloudflare's documentation promises neither that a container's processor is always free nor that it runs near its Durable Object, so it has to be timed.

## On a development machine

With Docker running:

```sh
npm run battles:build
npx wrangler dev --local -c worker/wrangler.jsonc -c worker/battles/wrangler.jsonc --port 8820 --var COOP_ORIGIN:http://127.0.0.1:8820
```

`COOP_URL=http://127.0.0.1:8820` with `tools/coop-line.ts` then plays on a server. `docker ps` shows one container a battle, with a helper beside each.

Two traps. A socket that passes through a Durable Object doesn't count as use of the container: without the look every 30 seconds, Cloudflare stopped it mid-battle when its inactivity timeout ran out. And the object itself is put away between two looks, so what it must remember goes in storage.

## Taking it down

Set `COOP_SERVERS` to `off` and deploy; after that nothing is charged. To remove it for good, take the `BATTLES` service out of `worker/wrangler.jsonc` and the `battles` job out of `ci.yml`, deploy, then `npx wrangler delete --config worker/battles/wrangler.jsonc`, `npx wrangler containers list` and `npx wrangler containers delete <id>`. Delete the token and the `room-trial` environment. The free plan is under **Workers & Pages → Plans**.
