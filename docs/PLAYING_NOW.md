# Who is playing now

The owner has a private link, `https://bellummagnum.com/playing?key=…`, that shows who is in a battle at this moment, alone or online, on which map, and today's total. Without the key it answers "This page is private."

## How it works

- A page in a battle or in training posts to `/playing-now` about once a minute, and once more as it closes (`src/playing-now.ts`). It sends the map, the mode, alone / training / co-op / public battle, and two random ids: one for the tab's visit, one for the battle.
- `worker/playing-now.ts` keeps each battle for two days in one Durable Object (`PLAYING_NOW`) and deletes it after that. No address is stored. The [privacy page](../privacy/index.html) says all this and must stay true.
- Somebody counts as playing until 150 seconds after their page was last heard from, or until it closes.
- "Today" starts at midnight where the page is being read. A second tab or a later visit counts as another person. Training counts as a person but not as a battle.
- The same pages never report as for play counts: localhost, PR previews, automated browsers and review addresses ([ANALYTICS.md](ANALYTICS.md)). The owner's own play counts until they tick "Leave this browser out" on the page, once in each browser they play in.
- The page and its numbers (`/playing/data`) both need the key. The repository holds only the key's SHA-256 (`worker/owner-only.ts`). Anyone given the link can see the counts, so share it with that in mind.

## Emails

`worker/join-mail.ts` writes to the owner when someone who wasn't online before joins a co-op or public battle, at most once every 15 minutes, from `alerts@bellummagnum.com`. The email says the map and how many people are playing, nothing about who. To stop them, delete the `OWNER_EMAIL` secret; that also stops the emails about new errors ([ANALYTICS.md](ANALYTICS.md#alerts)).

To start them, open **Workers & Pages → sector-control-coop → Settings → Variables and Secrets** in the [Cloudflare dashboard](https://dash.cloudflare.com), add a **Secret** named `OWNER_EMAIL` with the address to write to, and deploy it. Later deploys keep it. The address must be a verified destination under Email Routing, as the one `contact@bellummagnum.com` forwards to is. Saving it restarts running co-op rooms once.

## Changing the link

Run this, keep the first line it prints (the key) and put the second in `ownerKeyHash`. The old link stops working with the next deploy.

```
node -e 'const c=require("crypto"),k=c.randomBytes(24).toString("base64url");console.log(k);console.log(c.createHash("sha256").update(k).digest("hex"))'
```
