# CLAUDE.md — Wishlist app

Context for Claude Code sessions working in this repo. README.md has the user-facing setup.

## What this is
Maran's family wishlist app (first list: the new home). Guests log in by email code, pick items (locked for others,
quantity items can be split), or report a gift voucher bought from a listed store. Admins manage lists/items/photos/stores.
Built to host several events later (birthday, wedding…), so everything is keyed by event.

## Stack (decided, don't change without asking)
- AWS, region **eu-north-1 (Stockholm)** for everything incl. SES. The account sits in an AWS Organization whose SCP denies all regional services outside eu-north-1 (Zürich/Frankfurt were tried and are blocked).
- CloudFront single domain: `/*` → S3 web, `/api/*` → API Gateway HTTP API → one Lambda (Node 22, arm64), `/photos/*` → S3 photos.
- DynamoDB single table `wishlist` (pk/sk, TTL attr `ttl`).
- Custom email-code auth + HS256 JWT (no Cognito). Admins = `ADMIN_EMAILS` env (from `admin_emails` tfvar).
- Terraform: `infra/bootstrap` (state bucket + GitHub OIDC role, local state) and `infra/app` (S3 backend via `backend.hcl`).
- Frontend: React 19 + Vite + react-router, plain CSS (`web/src/styles.css`), design from the mockups (green #2F6B4F, Inter + Space Grotesk).

## Data model (table `wishlist`)
| pk | sk | what |
|---|---|---|
| `AUTH#email` | `CODE` | hashed login code, attempts, ttl |
| `USER#email` | `PROFILE` | name |
| `USER#email` | `EVENT#id` | membership (role owner/guest, title) |
| `EVENT#id` | `META` | title, type, address, welcome, ownerEmail, inviteCode, splashPhotos, showClaimers, maxPerGuest (CHF cap per guest, 0 = none) |
| `EVENT#id` | `ITEM#id` | name, room, price, qty, claimedQty, claims{email:n}, claimNames, note, links[], image, priority |
| `EVENT#id` | `STORE#id` / `VOUCHER#ts` / `MEMBER#email` | voucher stores, reported vouchers, guests |
| `INVITE#code` | `META` | eventId |
| `EVENT#id` | `GLINK#guestId` | personal guest link: token, name, message, openedAt, revoked |
| `GUESTLINK#token` | `META` | eventId, guestId (deleted on rotate/revoke) |

Claiming is a single conditional UpdateItem on the item (`qty = :qty AND claimedQty <= :qty - n`), never two writes.
Personal links (`/g/:token`) log a named guest in without email as the synthetic user `guest:<guestId>` (same claims/vouchers/budget
rules as everyone else; never an admin). Guests never receive other people's names. Owners get names only when `showClaimers` is on (surprise mode off).
Per-guest limit: `maxPerGuest` (default 200 for new lists) caps a guest's picks × `priceNum(price)` plus their vouchers;
items whose parsed price exceeds it cannot be picked. The limit is a *quiet guardrail*: no budget meters, no "left to spend",
no voucher nudges; guests only ever see it in the bottom sheet when a pick would cross it. Prices stay free text (`priceNum`
reads the first number, `fmtPrice` shows bare numbers as CHF).

## Commands
- API tests: `cd api && npm test` (dynalite in-memory DynamoDB). Must pass before deploying.
- Typecheck: `cd api && npx tsc --noEmit`, `cd web && npm run build`.
- Local run: `cd api && ADMIN_EMAILS=me@x.com npm run dev` + `cd web && VITE_BACKEND=http://localhost:8787 npm run dev`.
- Deploy: `AWS_PROFILE=wishlist ./scripts/deploy.sh` (needs `infra/app/backend.hcl` from bootstrap and `infra/app/terraform.tfvars`).

## Deployment status
First deploy done 2026-11-28: app at https://d2lnkwidm6ojnt.cloudfront.net, Stockholm, state in the bootstrap bucket.
SES sender verified; SES still in sandbox until production access is granted (only verified addresses receive codes).
Redeploy: `AWS_PROFILE=wishlist ./scripts/deploy.sh` (asks before `terraform apply`; `AUTO_APPROVE=1` skips).
Note: the IAM user is limited by an org SCP (e.g. no `account:*`, `ses:GetAccount` works in eu-north-1 only).

## Conventions
- Keep the Lambda dependency-free apart from the AWS SDK (bundled by esbuild into `api/dist/index.mjs`).
- Validate every input in the handler (`str`, `int`, `httpUrl` helpers). Photo keys must start with `photos/<eventId>/`.
- No secrets in the repo. `backend.hcl` and `terraform.tfvars` are gitignored.
- Two languages, EN + DE (Swiss spelling, informal "du"). Every UI string goes through `t('key')` from `web/src/i18n.ts`
  (both dictionaries live there; add a key to both). The client sends `x-lang`; the API keeps English messages in code and
  translates them in `api/src/i18n.ts` (`translateError`, add new messages there) and picks email templates (`mail.*`) by the
  user's language stored on `USER#email PROFILE.lang`.
