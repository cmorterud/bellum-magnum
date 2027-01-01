# The owner's sign-in

Two pages are for the owner alone: [the game's health](HEALTH.md) at `/health` and [who is playing now](PLAYING_NOW.md) at `/health/playing`. `worker/owner-only.ts` decides who gets in, and tells everybody else "This page is private."

- **Signed in through Cloudflare Access.** Access stands in front of everything under `/health`, signs people in, and adds a signed token to each request it lets through. The Worker checks the token again, so the pages stay shut if Access is ever taken away.
- **The private link**, ending in `?key=…`. The repository holds only the key's SHA-256. Once Access guards `/health`, the link opens nothing without signing in first. It goes away once the sign-in is seen to work.

Players' pages post to `/playing-now`, `/visit` and `/survey`. Access must never cover those, which is why both pages sit under `/health`. `/playing` sends on to the new address.

## Setting it up

Done on 31 December 2026. To do it again, in the [Cloudflare dashboard](https://dash.cloudflare.com). It is free for up to 50 people.

1. Open **Zero Trust**. The first time, it asks for a team name (any name, such as `bellum-magnum`) and a plan: pick **Free**. It wants a payment method, and charges nothing.
2. **Access controls → Applications → Create new application → Self-hosted and private → Add public hostname**. Choose the domain `bellummagnum.com`, leave the subdomain empty and set the path to `health`.
3. Under **Access policies**, create a policy with the action **Allow** and the rule **Include → Emails →** your own address, the one you sign in to Cloudflare with. Create the application.
4. Open the private link in a private window. Cloudflare asks you to sign in, and then the page opens.

Then, in the repository:

5. Ask for `https://bellummagnum.com/health` without signing in. The answer sends you to `https://<team>.cloudflareaccess.com/…?kid=<audience tag>&…`. Put both in `ownerSignIn` and release. Check that the tag is the one under the application's **Additional settings**.
6. Once `/health` opens without the key, take `hasKey` and `ownerKeyHash` out.

Sign-in is with the Cloudflare account. A team made before June 2026 may offer a code by email instead (**Integrations → Identity providers** has both).

## Reading the pages from a script

A script can't sign in. Make a service token (**Access controls → Service credentials → Service Tokens**), add a second policy to the application with the action **Service Auth** and the rule **Include → Service Token**, and send its two parts as the headers `CF-Access-Client-Id` and `CF-Access-Client-Secret`. Never put them in the repository or in a workflow: what players' browsers report stays out of public logs.

## If you are locked out

Delete the application in Cloudflare. `/health` is then guarded by the Worker alone, and the private link works again for as long as it exists.

## Changing the link

Run this, keep the first line it prints (the key) and put the second in `ownerKeyHash`. The old link stops working with the next deploy.

```
node -e 'const c=require("crypto"),k=c.randomBytes(24).toString("base64url");console.log(k);console.log(c.createHash("sha256").update(k).digest("hex"))'
```
