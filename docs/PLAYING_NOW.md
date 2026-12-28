# Who is playing now

`https://bellummagnum.com/playing` shows the owner who is in a battle at this moment, alone or online, on which map, and today's total. It is closed to everybody until the steps below are done.

## How it works

- A page in a battle or in training posts to `/playing-now` about once a minute, and once more as it closes (`src/playing-now.ts`). It sends the map, the mode, alone / training / co-op / public battle, and two random ids: one for the tab's visit, one for the battle.
- `worker/playing-now.ts` keeps each battle for two days in one Durable Object (`PLAYING_NOW`) and deletes it after that. No address is stored. The [privacy page](../privacy/index.html) says all this and must stay true.
- Somebody counts as playing until 150 seconds after their page was last heard from, or until it closes.
- "Today" starts at midnight where the page is being read. A second tab or a later visit counts as another person. Training counts as a person but not as a battle.
- The same pages never report as for play counts: localhost, PR previews, automated browsers and review addresses ([ANALYTICS.md](ANALYTICS.md)). The owner's own play counts until they tick "Leave this browser out" on the page, once in each browser they play in.
- The page and its numbers (`/playing/data`) both need a sign-in token from Cloudflare Access, which the Worker checks itself (`worker/owner-only.ts`), so its `workers.dev` address gives nothing away.

## Emails

`worker/join-mail.ts` writes to the owner when someone who wasn't online before joins a co-op or public battle, at most once every 15 minutes, from `alerts@bellummagnum.com`. The email says the map and how many people are playing, nothing about who. To stop them, delete the `OWNER_EMAIL` secret.

## Switching it on

Once, in the [Cloudflare dashboard](https://dash.cloudflare.com), after the version with this page is live:

1. Open **Zero Trust**. The first time, it asks for a team name (any name, such as `bellum-magnum`) and a plan: pick **Free**.
2. **Access controls → Applications → Create new application → Self-hosted and private → Add public hostname**. Choose the domain `bellummagnum.com`, leave the subdomain empty and set the path to `playing`.
3. Under **Access policies**, create a policy with the action **Allow** and the rule **Include → Emails →** your own address. Keep **One-time PIN** as the way to sign in, and save the application.
4. Open the application again and copy its **Application Audience (AUD) Tag**, under **Additional settings**.
5. **Workers & Pages → sector-control-coop → Settings → Variables and Secrets**: add two entries of type **Secret**, `ACCESS_TEAM` (the team name from step 1) and `ACCESS_AUD` (the tag from step 4), then deploy them. Later deploys keep them. Saving them restarts running co-op rooms once, so pick a quiet moment.
   For an email when someone joins an online battle, add a third secret there, `OWNER_EMAIL`, with the address to write to. It must be a verified destination address under **Compute → Email Service → Email Routing**, as the one `contact@bellummagnum.com` forwards to is.
6. Open `https://bellummagnum.com/playing`, enter your address and type in the code Cloudflare emails you.

If the page says "This page is private." after signing in, one of the two secrets doesn't match.
