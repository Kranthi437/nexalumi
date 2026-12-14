# Build and test validation record

Validated: 2026-12-14 (Windows, Node.js v24.22.0)

## Backend

- `npm test` in `server/`: **76 passed, 0 failed**.
- Tests use mocked threat-provider responses; they do not contact live threat feeds or visit malicious URLs.

## Frontend

- `npm test` in `web/`: **11 passed, 0 failed**.
- `npm run lint` (oxlint): no findings.
- `npm run build`: succeeded.

## Live provider verification (local API, benign URLs only)

- URLhaus: completed lookups.
- AlienVault OTX: completed lookups.
- PhishTank: **disabled**. Its API returned an HTTP 403 Cloudflare challenge for every request, so it is commented out of the active provider registry.
- Google Web Risk: disabled (unchanged).
- Message check, email check (including SPF/DMARC DNS inspection), bulk link check, rate limiting and request-size limits were exercised against the running API.

## Deployment

- The frontend at https://www.trynexalumi.com is served by Vercel.
- The API destination configured in `web/vercel.json` (`trynexalumi.onrender.com`) returned **404** at validation time, so live checks on the deployed site fail until the Render service is redeployed or the rewrite is updated.

This validation record is not a production certification. Complete `docs/DEPLOYMENT.md` and `docs/SECURITY.md` release checks before public launch.
