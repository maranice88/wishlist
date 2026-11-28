---
name: dev
description: Run the wishlist app locally (API with in-memory DynamoDB on :8787, Vite web app on :5173) and log in with a printed code. Use when asked to run, start, try or demo the app locally.
---

# Run locally

Two terminals (or two background Bash calls):
```bash
cd api && ADMIN_EMAILS=you@example.com npm run dev      # API on http://localhost:8787, prints "API on ..." when ready
cd web && VITE_BACKEND=http://localhost:8787 npm run dev # app on http://localhost:5173
```
- The API uses dynalite (in-memory DynamoDB) started by `api/dev-server.ts`; data is lost on restart.
- Login codes are **printed in the API terminal** as JSON (`DEV_LOG_CODES=1`), not emailed. Grep the API output for
  `Your login code:` to find the 6 digits.
- `ADMIN_EMAILS` decides who can create lists; use the email you will log in with.
- Photo uploads (presigned S3 POST) and product-link "Fetch" need real AWS/internet and do not work locally.
- To test the web app against the deployed backend: `VITE_BACKEND=https://d2lnkwidm6ojnt.cloudfront.net npm run dev`
  (Vite proxies `/api` and `/photos`).

## Checks before calling a change done
```bash
cd api && npm test && npx tsc --noEmit
cd web && npm run build      # runs tsc --noEmit + vite build
```
