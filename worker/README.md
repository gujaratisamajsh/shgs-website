# SHGS Zeffy Worker

Deploy this backend separately from GitHub Pages. Never commit the Zeffy API key.

## Prerequisites
- Cloudflare account
- Node.js and npm
- Wrangler CLI: `npm install -g wrangler`
- Zeffy API key from Zeffy Settings → Integrations

## Create and initialise D1
From this `worker` directory:

```bash
npx wrangler login
npx wrangler d1 create shgs-zeffy
```

Copy the returned database_id into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`. Then:

```bash
npx wrangler d1 execute shgs-zeffy --remote --file=schema.sql
```

## Store the API key as a secret
```bash
npx wrangler secret put ZEFFY_API_KEY
```
Paste the key only into the secure terminal prompt. Do not put it in GitHub files, browser JavaScript, or chat.

## Deploy and test
```bash
npx wrangler deploy
```
Copy the deployed Worker URL (for example `https://shgs-zeffy-sync.<your-subdomain>.workers.dev`). Test `/health` and `/api/site-data`.

The Cron Trigger runs every five minutes. The first sync occurs on the next scheduled trigger.

## Connect the public site
After Worker deployment, edit the root `site-config.js` and set `window.SHGS_API_BASE` to the Worker URL. Commit that change to GitHub.

## Security / data scope
This Worker exposes public campaign metadata only. It does not expose member, donor or payment records. The API key is stored as a Cloudflare secret. Keep D1 access restricted to authorised administrators.