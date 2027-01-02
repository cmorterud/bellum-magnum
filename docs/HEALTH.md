# Game health

The owner's private page at `https://bellummagnum.com/health`, opened in the same way as [the page of who is playing now](PLAYING_NOW.md): [OWNER_SIGN_IN.md](OWNER_SIGN_IN.md). It answers three questions: how many people play, what happens in their visits and how the game loads and runs for them, and which errors were reported.

## What a page reports

`src/visits.ts` sends one event at a time to `POST /visit`; `src/visit-events.ts` holds its shape.

| Event | When |
| --- | --- |
| `here` | The site is open and somebody touched it |
| `press`, `link` | The loading cover went up: by a click on Play, or from a link or a refresh |
| `phone` | On a phone or tablet with no mouse: he was `told` that the game needs a computer, tapped `play`, took the `link` for his computer, or went to `try` the phone version. No loading begins here, so these are apart from the Play presses |
| `loading` | Still loading after 10, 20, 30 and 60 seconds, then every minute for 15 minutes, with what the cover says. Also when the page goes out of sight, which the text ends with, and when it comes back |
| `ready` | Loaded, and waiting for a click. The first of this and the next row says when each step was done, in seconds, and the longest the page stood still if over a second (`src/loading-steps.ts`). One that begins with `again` is "Play again" or Restart: the same battlefield built afresh, without a new page |
| `battle`, `screen` | The battle, or a lobby or briefing, is on screen, with how long it took |
| `failed` | The cover says what went wrong |
| `minute` | After the first ten seconds of play and then each minute: frames a second, hitches, freezes, ping and how much of it the connection was uneven (`src/visit-minutes.ts`). With them, what it asked of the machine (`src/visit-machine.ts`), as "work 30.4 (draw 22.1), picture 70%, chip 141.3, battle 46%, memory 380+170 MB, 2 cores, 4 GB": the page's own milliseconds in a frame, and how many of them went into drawing, where the page also waits for a graphics chip that can't keep up (some 2 is usual); the canvas's width as a share of the page's; the graphics chip's milliseconds in a picture, where the browser can tell; how much of the time the battle's worker was busy; the page's own objects and what it has given the graphics card; and the processor's cores and the memory, as roughly as the browser says them. A minute in which the picture stopped for a quarter of a second or more begins with the longest stop: "froze 3.1 s at 4 s: game 0.0 s, page 0.1 s, timers 3.0 s" is 3.1 seconds, after 4 seconds of battle (pauses left out), of which the game's own frame took none and everything the page did 0.1 (`src/page-tasks.ts`; Chrome and Edge only). What is left was the browser, the graphics driver or the computer. "timers" says how much of it the page's timers stood still as well: near nothing when only the pictures stopped, nearly all of it when the whole page or computer did |
| `end` | The battle's result, kills and deaths |
| `notes` | What the player did in the battle so far (`src/battle-notes.ts`): with each `minute`, when the battle ends and when the page closes. Each holds all of the battle, so the latest is the one to read, and one who quits or crashes leaves it behind |
| `clicks` | How the website and the menus answered clicks and keys since the last one (`src/click-waits.ts`): how many there were, how many took over 0.2 and over 0.5 seconds to the next picture, and the slowest one's name in our code. Sent when the loading cover goes up, when the page goes out of sight and when it closes; then it also says whether the last press was slow, if it was in the last 30 seconds. Presses in the battle itself are left out, and typed keys are never named |
| `error` | A script error |
| `left` | The page was closed, and how far into a loading |

`src/loading-cover.ts` tells of every loading, so a new way into a battle is covered as long as it raises the cover.

## Who counts

- Nothing is sent until the page gets a real key press, pointer movement or touch, which leaves out search engines and AI crawlers. Localhost, previews, automated browsers and browsers their owner left out never report ([ANALYTICS.md](ANALYTICS.md)).
- Our own test runs don't count (`src/test-run.ts`): a build made by hand or for a pull request sends nothing, and the Worker keeps nothing from one or from a browser without a window. What got in before that, and a Linux machine that draws with SwiftShader as test containers do, is left out when the page asks; it says how many there were. **To test what a page sends, never let it reach the live site:** hiding `navigator.webdriver` and answering `/visit` in Playwright's `route` is not enough, since the goodbye of a closing page slips past the route. Replace `navigator.sendBeacon` in an init script, and build with `CI=1`, or the page stays silent.
- Somebody "played" when a `minute` was sent. It is only sent when somebody touched the controls in that minute.
- A visit is a random number kept until the tab closes. To count people over a day or a week without an id, the browser keeps when it last played, and each `minute` says roughly how long ago that was (to 5 minutes, an hour or a day). A person is counted in a period when his last time was before it began. One browser is one person.
- He is new when that `minute` says that the browser had never played. The rest came back. Counting began on 29 December 2026, so everybody looked new that day; private windows and a cleared browser look new each time.
- A visitor who opens a link and leaves without touching anything is not counted, even if the game never opened.

Frames a second, for a visit and for a map, are over all the time played: each `minute` says how many seconds it covers. A battle's first is only ten, and until 30 December 2026 it counted as much as a whole one, so one freeze at the start made a computer that ran at 60 look like 48.

Each visit says roughly where the player is and, online, where the battle's server ran. Its ping, unevenness and server are those of the latest online battle. Once he has left that battle they stand on a line of their own, "Earlier online battle": a battle played alone has no server and no ping.

## How fast clicks are answered

Cody, 1 January 2027: a user interface that lags makes people leave. The browser times each press itself (Event Timing: Chrome and Edge, Firefox from 144, Safari from 26.2); an older one sends no `clicks`, so it is missing here and not counted as fast. Over 0.2 seconds is slow and over 0.5 very slow, as in [Google's measure](https://web.dev/articles/inp).

To see whether slow clicks drive people away, hold two shares against each other: how often the last click before leaving was slow, and how often any click was. Both alike means that they don't matter; the first well above the second, over some hundred visits, means that they do. A page closed while it hung counts as a slow last click. The sums begin at 07:00 UTC on 3 January 2027: before that, presses in many battles were told as clicks in a menu. What can't be seen: with the mouse held by the game the browser keeps Escape to itself, so opening the menu that way isn't timed.

## Which link brought them

A link posted with a clip carries a name: `https://bellummagnum.com/?from=ig-40-soldiers`. Any name of small letters, digits and dashes works, up to 40 long, on every page of the site, and nothing has to be set up first. Use one for each clip and each site, such as `ig-40-soldiers` and `yt-40-soldiers`. `src/came-from.ts` keeps the name with the tab, every event of the visit carries it, and the link a phone sends to its owner's computer takes it along. The page shows the visits, how many were on a phone, how many played and for how long over the last 30 days. Someone who comes back later by typing the address is not counted to the link. Every link a player sends with **Invite a friend** (`src/friend-invite.ts`) carries the name `friend`, shown as "A friend's invite", so don't give that name to a link of your own.

## Where it goes

`worker/visits.ts` checks each event and writes it to the Analytics Engine dataset `visits`, kept three months, with the browser and system family, the graphics chip's model name (`worker/chip-name.ts` drops the driver and version), the country, in the United States and Canada also west, middle or east (`worker/health-places.ts`), and no address or city. An online battle's server tells its players' pages where it runs as they take their seats, and each event of that battle carries it; one without it ran in the live Worker. `worker/health.ts` reads it back, with the field reports and room statistics, through the Worker's Analytics SQL binding (`ANALYTICS_SQL` in `worker/wrangler.jsonc`), which needs no token. The questions are in `worker/health-queries.ts` and the rules for "fine", "look" and "wrong" in `worker/health-report.ts`. What can't be read is shown as unknown, never as fine.

Cloudflare limits how often an account may ask, without saying how often. On 29 December 2026 one open page asked everything three to seven times every 30 seconds, and in the evening every question was refused. So `worker/health-kept.ts` asks each question only as often as its answer changes, from every minute (visits) to every 15 (the month's use), and all copies of the Worker share the answers through the `PlayingNow` object. After a refusal it waits, 1 minute at first and up to 15, and the page shows the last good answers, how old they are and what Cloudflare said. The records themselves are written another way and don't depend on it.

The binding is in beta. `MAX` and `MIN` are refused on these tables (use `APPROX_MAX`), and both arms of a `CASE` must be the same type. It also answers about half the time from a copy with rows missing, and doesn't say so, so `worker/health-kept.ts` asks every question three to seven times and takes the answer given most often, never an empty one while there is another.

About one event in twenty never arrives, and nobody is told. So a battle's `minute`, `notes`, `end` and `left` name the loading they came from, and any of them says that it opened. "Went silent" is what is left: no word for two and a half minutes, not even that the page closed or went out of sight. The page may have crashed or hung, the phone may have lost its connection, or the last words got lost. A page that crashed in sight is also reported by the next visit from that browser, under Errors: the time there is when the report came, and the version is the one that crashed. Such reports from before release 2dd24665 (30 December 2026) may be false (`src/left-marks.ts`).

A Play press that opens another page ends one loading and begins the next. The two count as one.

When a file of the game is lost on the way, the page opens itself again, once (`src/newer-page.ts`). The loading that lost it then ends with "Getting the game's files again", and `failed` comes only if the second try fails too.

The page shows single visits of the last six hours only. To compare whole visits over days, ask `/health/events?from=<seconds>&to=<seconds>`, behind the same sign-in, for every event of at most 24 hours (5,000 at most, the latest first; `before` is when the browser last played, 0 for never). It asks the database once, so ask a few times and put the rows together. Keep what it gives out of the repository and out of every workflow.

Events show up to a minute or more after they happen, so a loading counts as long only once the page has said so itself, after 60 seconds. On 29 December 2026 an iPhone's battle that opened after 17 seconds stood there as "72 s so far", because only its word at 10 seconds had arrived.

A Play press that never opened a battle and a "page crashed" report can be the same event seen twice, so don't add them up.

## After a release

The first visit after a release starts `worker/release-watch.ts`, kept by the same object as the error emails (`worker/error-watch.ts`). It looks after 15, 30, 45 and 60 minutes, then every two hours for up to a day while fewer than 30 visits have played. Each look holds the visits that began since the release against those of the week before: how many pressed Play and got no battle, met a script error, or played below 25 pictures a second. One clearly worse, by at least three visits and more than luck explains, is emailed to the owner, once for each thing. The page has a line with the latest look. With few players it can only see a release that is badly broken; the live check after each release looks at the rest. The way back is in [DEPLOY.md](DEPLOY.md).

## What players do in a battle

Each visit's story has a few sentences for each battle: shots, hits, kills, deaths and what killed him, flags, his first kill and flag, what he used, whether he called artillery while it was ready, and the last things before he left. "What players do in a battle" adds up the battles of the last week of 20 seconds or more. Artillery counts only battles in which it was ready for 10 seconds. Training is left out. "Map by map" says the same of each map on its own: how long battles lasted, who stayed to the end, how often players killed and died, what killed them, and the stories of the latest twelve who left early. A story ends with how he left: he closed the page, he went to another app or tab, or the page stopped without a word, which is a crash or a phone that ended it, and nobody's wish to leave. Battles from before 1 January 2027 that were closed are often told as stopped: two notes went out in the same second, and the database keeps no finer time. `worker/battle-stories.ts` writes all three.

## What players say

After a battle played alone, the results ask one question, "What would make this better?" (`src/survey.ts`, a pilot). It is asked after three battles at most in a browser, and never again after an answer or "Don't ask again"; not in training, online or on a phone. `POST /survey` keeps the words, the battlefield, the mode, the result, the version and the hour in one Durable Object (`worker/survey.ts`, `PLAYER_ANSWERS`) for three months, with no id, address or browser. Email addresses, links and long numbers are taken out before anything is kept. "Delete" on the page removes an answer for good, for one that says who somebody is. How many were asked is counted in GoatCounter (`survey/shown`).

Each answer is also emailed to the owner (`worker/survey-mail.ts`), with its map, mode and result, from the sender of the error emails and to the same `OWNER_EMAIL` secret ([PLAYING_NOW.md](PLAYING_NOW.md#emails)). The first goes at once, and those of the next 15 minutes share one. Deleting an answer on the page does not delete the email.

To end the pilot, take the call to `askSurvey` out of `src/app/results.ts`.

## What online play costs

Two checks count the calendar month (UTC), with the prices in `worker/plan-use.ts`:

- **The $5 plan.** An estimate: Durable Object requests counted by Cloudflare, plus 180 for each minute a player spends online (60 inputs a second, 20 messages to a request), of the million included. A further million costs 15 cents. Rooms' time in memory is counted too, but players use up the requests long before it. Battles on servers of their own are counted as if they ran in the live Worker, so the real share may be lower. Cloudflare's billing month can begin on another day.
- **Battle servers.** The hours `worker/battles/server-book.ts` holds against our own limit ([BATTLE_SERVERS.md](BATTLE_SERVERS.md#what-it-may-cost)).

Under the table of maps, "Where online battles ran" lists the last week's battles on servers: where each ran, the data centers its players came in through, and their pings (`worker/battles/server-place.ts`). A battle shows up once its server has stopped, a minute or so after the last player left.
