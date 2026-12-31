# Who is playing now

`https://bellummagnum.com/health/playing` shows the owner who is in a battle at this moment, alone or online, on which map, and today's total. Everybody else is told "This page is private." ([OWNER_SIGN_IN.md](OWNER_SIGN_IN.md)).

## How it works

- A page in a battle or in training posts to `/playing-now` about once a minute, and once more as it closes (`src/playing-now.ts`). It sends the map, the mode, alone / training / co-op / public battle, and two random ids: one for the tab's visit, one for the battle.
- `worker/playing-now.ts` keeps each battle for two days in one Durable Object (`PLAYING_NOW`) and deletes it after that. No address is stored. The [privacy page](../privacy/index.html) says all this and must stay true.
- Somebody counts as playing until 150 seconds after their page was last heard from, or until it closes.
- "Today" starts at midnight where the page is being read. A second tab or a later visit counts as another person. Training counts as a person but not as a battle.
- The same pages never report as for play counts: localhost, PR previews, automated browsers and review addresses ([ANALYTICS.md](ANALYTICS.md)). The owner's own play counts until they tick "Leave this browser out" on the page, once in each browser they play in.
- The page and its numbers (`/health/playing/data`) are for the owner alone. `/playing`, the old address, sends on to it.

## Emails

`worker/join-mail.ts` writes to the owner when someone who wasn't online before joins a co-op or public battle, at most once every 15 minutes, from `alerts@bellummagnum.com`. The email says the map and how many people are playing, nothing about who. To stop them, delete the `OWNER_EMAIL` secret; that also stops the emails about new errors ([ANALYTICS.md](ANALYTICS.md#alerts)).

To start them, open **Workers & Pages → sector-control-coop → Settings → Variables and Secrets** in the [Cloudflare dashboard](https://dash.cloudflare.com), add a **Secret** named `OWNER_EMAIL` with the address to write to, and deploy it. Later deploys keep it. The address must be a verified destination under Email Routing, as the one `contact@bellummagnum.com` forwards to is. Saving it restarts running co-op rooms once.
