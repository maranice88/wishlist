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
| `EVENT#id` | `META` | title, type, address, welcome, ownerEmail, inviteCode, splashPhotos, showClaimers |
| `EVENT#id` | `ITEM#id` | name, room, price, qty, claimedQty, claims{email:n}, claimNames, note, links[], image, priority |
| `EVENT#id` | `STORE#id` / `VOUCHER#ts` / `MEMBER#email` | voucher stores, reported vouchers, guests |
| `INVITE#code` | `META` | eventId |

Claiming is a single conditional UpdateItem on the item (`qty = :qty AND claimedQty <= :qty - n`), never two writes.
Guests never receive other people's names. Owners get names only when `showClaimers` is on (surprise mode off).

## Commands
- API tests: `cd api && npm test` (dynalite in-memory DynamoDB). Must pass before deploying.
- Typecheck: `cd api && npx tsc --noEmit`, `cd web && npm run build`.
- Local run: `cd api && ADMIN_EMAILS=me@x.com npm run dev` + `cd web && VITE_BACKEND=http://localhost:8787 npm run dev`.
- Deploy: `AWS_PROFILE=wishlist ./scripts/deploy.sh` (needs `infra/app/backend.hcl` from bootstrap and `infra/app/terraform.tfvars`).

## First deploy checklist (not yet done as of this commit)
1. `aws sts get-caller-identity` works with the user's profile.
2. `cd infra/bootstrap && terraform init && terraform apply`.
3. Create `infra/app/terraform.tfvars` from the example. Ask the user for admin emails + sender email.
4. `./scripts/deploy.sh`. Terraform was written without being able to run `terraform validate`, so run
   `terraform -chdir=infra/app init -backend-config=backend.hcl && terraform -chdir=infra/app validate` first and fix anything it reports.
5. The user clicks the SES verification email, and requests SES production access (Stockholm) so guests can receive codes.

## Conventions
- Keep the Lambda dependency-free apart from the AWS SDK (bundled by esbuild into `api/dist/index.mjs`).
- Validate every input in the handler (`str`, `int`, `httpUrl` helpers). Photo keys must start with `photos/<eventId>/`.
- No secrets in the repo. `backend.hcl` and `terraform.tfvars` are gitignored.
