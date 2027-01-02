# Play counts

The public site counts visits and battles with [GoatCounter](https://www.goatcounter.com):
no cookies, no stored identifiers, no consent banner needed. The code is in `src/analytics.ts`.

## What is counted

| Count | When |
| --- | --- |
| page view of `/sector-control/` | each page load, with the referring site |
| `match/<map>/<mode>` | a battle deployed from the briefing (every deploy, including "Deploy again") |
| `finish/<map>/<mode>/<result>` | a battle played to the end (victory, defeat or draw) |
| `next/<result>/<choice>` | what a lone player starts from the results: `again` (the same battle), `mode` (another mode on that map) or `map` (another map) |
| `survey/<step>` | the one question on the results of a battle played alone (`src/survey.ts`): `shown` (he scrolled to it), `sent` or `refused` ("Don't ask again") |
| `training/<lesson>` | a training lesson, once per visit |
| `coop/join` | a co-op room joined |
| `first-visit/1-play` … `6-second-battle` | how far someone new gets, each step once (`src/first-visit.ts`): pressed Play, the first solo battle began, fired a shot, took a flag, saw the results, began a second battle. The drop from one to the next is where visitors leave. |

GoatCounter lists the events under Pages, marked as events.

## Turning it on

1. Sign up at <https://www.goatcounter.com/signup> (free for non-commercial sites). The site code you pick becomes `<code>.goatcounter.com`.
2. In GitHub, open the repository's Settings, then Secrets and variables, Actions, Variables, and add a repository variable `VITE_GOATCOUNTER_CODE` set to that code (just the code, not the URL).
3. Re-run the latest main build, or merge anything. The next production deploy starts counting.

## What never counts

Builds without the variable (local dev and PR previews), `localhost`, automated browsers (`navigator.webdriver`, so CI render reviews), and the review URLs (`?autoplay`, `?demo`, `?playtest`, `?renderReview`, `?coopReview`, `?perf`).

## War Office tally

The home page shows a running tally of the whole war across every
player: shells landed, rounds fired, soldiers fallen, wounded carried back and
positions taken (bots count too). It is separate from GoatCounter and holds no
personal data: only five numbers.

- `src/war-tally.ts` counts simulation events. A battle sends what it counted
  about once a minute and at the end, as a `text/plain` POST (no CORS
  preflight) to `/war-office` on the co-op Worker.
- Only the live site reports: the same rules as play counts above (no
  localhost, PR previews, automated browsers, or autoplay/demo/playtest/
  renderReview/coopReview/perf URLs), and never Training. Co-op battles are
  reported by the co-op room on the Worker, not by its guests.
- `worker/war-office.ts` is one SQLite Durable Object (`WAR_OFFICE`). It refuses
  batches over the per-minute caps in `batchCaps`, more than 6 batches a minute
  from one address, and more than 600 a minute overall. GETs are served from a
  30-second copy in each Worker isolate.
- No new secrets: it deploys with the co-op Worker (migration `v3`).
- To reset or correct the tally, edit the `totals` row of the `WarOffice`
  object in the Cloudflare dashboard (Durable Objects, Data Studio).
- If the War Office can't be reached (offline, DNS, blocked by an ad
  blocker, timeout after 8 s, error status, unreadable reply), the board stays
  hidden or keeps its last figures, reports are dropped, and the client waits
  30 s, then 1, 2, 4… up to 30 minutes before trying again. The wait is kept
  in `sessionStorage`, so reloading doesn't retry at once. Nothing throws into
  the game; tests in `src/war-office-offline.test.ts`.

## The shared front

Every battle won moves one line on the website's map of the fronts
(`src/shared-front.ts` has the rules). It is off for players for now:
`frontForEverybody` in that file turns it on, `?front` shows the live one and
`?front=demo` a week made up in the page, which sends nothing.

- A battle won alone is one POST to `/shared-front`: the map and the side it was
  won for, nothing else. The server works out how far that moves the line, so a
  page can't ask for more. The same visits are left out as for the tally above.
- A battle won online is told of by its room (`worker/war-reports.ts`), once,
  when a real player fought on the side that won.
- `worker/front-book.ts` keeps it in the `WarOffice` object: where the line
  stands, this week's wins for each part and side, and how past weeks ended.
  The week turns over by itself on Monday at 00:00 UTC, the first time anybody asks.
- Limits: 6 wins in 10 minutes and 60 a day from one address, counted in memory
  only, and 240 a minute overall.
- With the server out of reach the map looks as it does without the front.
- To correct it, edit `front_line` in the `WarOffice` object in the Cloudflare
  dashboard (Durable Objects, Data Studio).

## Field reports (errors and hitches)

Real players' browsers report what went wrong for them, so problems on
machines we never test still reach us (`src/field-reports.ts`, Worker
`worker/field-reports.ts`, Analytics Engine dataset `field_reports`, kept
three months).

- **Errors**: uncaught errors, unhandled promise rejections and errors caught
  by the frame loop. Each distinct error is sent once per page, at most five
  per page. URLs are cut to file names; the message is cut to 300 characters
  and the stack to eight lines.
  Left out: the full stack of a script that Chrome and the Google app on an
  iPhone add to every page (`src/browser-script-error.ts`).
- **Battle summaries**: one per battle of at least 20 s of play, at the final
  whistle or when the page closes. Frames of play only (not paused, tab
  visible): hitches over 100, 250, 500 and 1000 ms, worst frame, median/p95/p99
  frame time, and how long the page took to draw its first frame.
- **Crashed pages**: a page the browser kills (out of memory, a crashed tab)
  can't report itself. While it is on screen it keeps a small note in the
  browser and renews it every 10 s; closing or hiding the page removes the note
  (`src/open-pages.ts`). The next visit reports a note nobody renews: loading,
  ready or in battle, and how far in.
  The page also marks in IndexedDB that it was left (`src/left-marks.ts`), because
  Chrome can take a minute to write the note's removal to disk, and a phone may end
  Chrome sooner: that used to be reported as a crash.
  A tab closed while it hung counts too, and so does a power cut.
- **Server errors** (`worker/server-faults.ts`): what a co-op room or the Worker
  failed with, each once a room, with its stack, battlefield and build. A room
  Cloudflare ends mid-battle (memory, processor time, a move to another machine)
  is noticed when its players come back to it.
- **Context** on all the browser's reports: build, platform (site, crazygames, itch), map, mode,
  quality, GPU name, co-op or solo, soldiers a side, screen scale, CPU cores
  and memory band. The Worker adds the browser and OS family and the country.
  No address, identifier or full User-Agent is kept.
- Same "never" rules as play counts (no localhost, PR previews, automated
  browsers or review URLs), except co-op pages do report. `?reports=0` turns
  it off for a page.

Read them on the owner's private health page ([HEALTH.md](HEALTH.md)) or locally. Never from a
workflow: this repository is public, so its runs and artifacts can be read by anyone
(Cody, 2026-12-30):
`CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... npm run field-reports -- --hours 168`.
The report groups battles by battlefield, quality, GPU, browser, build and
platform (hitches a minute, share of battles with a 1 s freeze, p95/p99), and
lists errors by how many pages hit them, with stacks for the top five.

### Alerts

**Error alerts** (`tools/error-alerts.mjs`) looks at the last day's errors, crashed
pages and server errors and opens one GitHub issue, "Players are hitting
errors", assigned to the repository's owner so that GitHub emails them. It tells
of an error not seen in the past 30 days, or one with at least 5 reports in a day
and 3 times its usual number. A crashed page or a cut-off room needs 3 in a day.
More trouble comes as comments, and the issue closes after 3 days without any of it.
The issue is public: report text shows only as short code, without addresses.

The Worker also **emails** the owner within a few minutes (`worker/error-watch.ts`),
by the same rules (`src/error-pattern.ts`), at most once every 15 minutes and 12
times a day. It needs the Worker's secret `OWNER_EMAIL`
([PLAYING_NOW.md](PLAYING_NOW.md#emails)); without it nothing is sent.
For a day after a release it also compares the release with the week before
([HEALTH.md](HEALTH.md#after-a-release)).

GitHub starts scheduled runs when it has room, hours apart at times, so the
check also runs after PR checks, production deploys and a few other workflows.
Run it by hand with **Only say what it would do** to test it.

## Who is playing now

The owner's private page at `/health/playing` counts people in a battle at this moment, alone or online: [PLAYING_NOW.md](PLAYING_NOW.md). The one at `/health` shows how many people play, how the game loads and runs for them, and every error: [HEALTH.md](HEALTH.md).
