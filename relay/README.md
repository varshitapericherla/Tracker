# AI relay (Cloudflare Worker)

Google's free Gemini API refuses requests from Render's Singapore region
("User location is not supported"). The Tracker API therefore sends its AI calls through
this Worker, which runs near US East and forwards them to Google unchanged.

Free: Cloudflare Workers' free plan allows 100,000 requests a day.

## Deploy

```powershell
cd relay
npx.cmd wrangler login
npx.cmd wrangler deploy
npx.cmd wrangler secret put RELAY_SECRET   # paste a long random value
```

Then on Render, tracker-api → Environment:

- `GEMINI_BASE_URL` = `https://tracker-ai-relay.<your-subdomain>.workers.dev/v1beta`
- `GEMINI_RELAY_SECRET` = the same value as RELAY_SECRET

Only `/v1beta/interactions` is relayed, and only with the right `x-relay-secret` header.
