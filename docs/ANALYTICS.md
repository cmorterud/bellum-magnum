# Play counts

The public site counts visits and battles with [GoatCounter](https://www.goatcounter.com):
no cookies, no stored identifiers, no consent banner needed. The code is in `src/analytics.ts`.

## What is counted

| Count | When |
| --- | --- |
| page view of `/sector-control/` | each page load, with the referring site |
| `match/<map>/<mode>` | a battle deployed from the briefing (every deploy, including "Deploy again") |
| `finish/<map>/<mode>/<result>` | a battle played to the end (victory, defeat or draw) |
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

## Field reports (errors and hitches)

Real players' browsers report what went wrong for them, so problems on
machines we never test still reach us (`src/field-reports.ts`, Worker
`worker/field-reports.ts`, Analytics Engine dataset `field_reports`, kept
three months).

- **Errors**: uncaught errors, unhandled promise rejections and errors caught
  by the frame loop. Each distinct error is sent once per page, at most five
  per page. URLs are cut to file names; the message is cut to 300 characters
  and the stack to eight lines.
- **Battle summaries**: one per battle of at least 20 s of play, at the final
  whistle or when the page closes. Frames of play only (not paused, tab
  visible): hitches over 100, 250, 500 and 1000 ms, worst frame, median/p95/p99
  frame time, and how long the page took to draw its first frame.
- **Context** on both: build, platform (site, crazygames, itch), map, mode,
  quality, GPU name, co-op or solo, soldiers a side, screen scale, CPU cores
  and memory band. The Worker adds the browser and OS family and the country.
  No address, identifier or full User-Agent is kept.
- Same "never" rules as play counts (no localhost, PR previews, automated
  browsers or review URLs), except co-op pages do report. `?reports=0` turns
  it off for a page.

Read them with the **Field reports** workflow (weekly, or Run workflow with
hours and an optional build) or locally:
`CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... npm run field-reports -- --hours 168`.
The report groups battles by battlefield, quality, GPU, browser, build and
platform (hitches a minute, share of battles with a 1 s freeze, p95/p99), and
lists errors by how many pages hit them, with stacks for the top five.

## Who is playing now

The owner's private page at `/playing` counts people in a battle at this moment, alone or online: [PLAYING_NOW.md](PLAYING_NOW.md).
