# Instastalk API

Instagram profile and story API. Hosted on Vercel, usable from the bot and anywhere else.

## Endpoints

All endpoints except health need the API key, as header `x-api-key: YOUR_KEY` or query `?key=YOUR_KEY`.

- `GET /api/health` — service status, whether cookie and API key are set
- `GET /api/profile?username=<username or Instagram link>` — profile details
- `GET /api/stories?username=<username>` — story available or not, with download URLs
- `GET /api/instastalk?username=<username>` — profile and stories together
- `GET /api/cookie-test` — whether the server cookie is correct

## Environment variables (Vercel project settings)

- `INSTAGRAM_COOKIE` — dummy account cookie, Header String format. Never put this in code or GitHub.
- `API_KEY` — any long random text you choose. The bot and your other projects send this key.
- `PROXY_URL` — optional residential proxy, format `http://user:pass@host:port`. Instagram blocks datacenter IPs, so a residential proxy is usually needed.
- `IGAPI_KEY` — optional free key from igapi.app (100,000 requests / 30 days). When set, profile and stories are read through that service first.

After adding or changing environment variables, redeploy the project.

## Notes

- Profile answers are cached for 10 minutes and stories for 2 minutes, so Instagram is not hit again and again.
- If Instagram rate limits the server, the API returns `rate_limited`. Wait and try later, do not retry in a loop.
- Private account stories only work when the dummy account follows that account.

- Source lives on GitHub (ASDxTECH). Pushing to the main branch auto-deploys on Vercel.
