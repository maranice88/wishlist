# Wishlist

A small web app for sharing a gift wishlist with friends and family: a new home, a birthday, a wedding.
Guests log in with an email code, pick an item (it's locked so nobody else buys it) or send a gift voucher.
You manage lists, items, photos and voucher stores from the admin screens.

## How it works

```
Browser ──► CloudFront ──┬─ /*        → S3 (React app)
                         ├─ /api/*    → API Gateway → Lambda (Node 22) → DynamoDB
                         └─ /photos/* → S3 (photos)
Lambda ──► SES for login codes and "someone picked X" emails
```

- **Region:** Stockholm `eu-north-1` for everything, including SES (the account's organization policy allows only this region).
- **Login:** 6-digit email code (10 min, 5 tries) → signed token valid 90 days. No passwords, no Cognito.
- **Locking:** a pick is one conditional DynamoDB update (`claimedQty <= qty - n`), so two guests tapping at the same moment can never both get the item. Covered by tests.
- **Multi-event:** everything hangs off an event (`EVENT#id`). The new home is just the first list; birthdays etc. are more lists.
- **Surprise mode** (default): you see *that* something was picked, not *who*. Switch it off per list in Settings.
- **Admins** are the emails in `admin_emails`. They can create lists. Guests join a list through its invite link.

Cost for family-sized use: about CHF 1–2/month (mostly CloudFront/S3 request minimums; Lambda and DynamoDB stay in the free tier).

## First-time deploy (from your Mac)

Needs: Node 20+, Terraform 1.10+, AWS CLI v2, an AWS profile (`aws configure --profile wishlist`).

```bash
export AWS_PROFILE=wishlist

# 1. One time: state bucket (+ GitHub deploy role). Writes infra/app/backend.hcl
cd infra/bootstrap && terraform init && terraform apply && cd ../..

# 2. Your settings
cp infra/app/terraform.tfvars.example infra/app/terraform.tfvars   # edit admin_emails + from_email

# 3. Build, test, deploy
./scripts/deploy.sh
```

Then:

1. **Verify the sender:** AWS emails a verification link to `from_email`. Click it, or no codes are sent.
2. **Get SES out of the sandbox.** New AWS accounts can only email *verified* addresses, so guests would not get their codes. In the AWS console go to **SES (Stockholm) → Account dashboard → Request production access**. Use case: "transactional login codes for a private family wishlist, ~50 recipients". Approval usually takes about a day. Until then you can test by verifying your own addresses under SES → Identities.
3. Open the `app_url` from the deploy output, log in with an admin email, create your list, add items and stores, then share the invite link.

Redeploy after changes: `./scripts/deploy.sh`.

### Optional: deploy from GitHub Actions

The bootstrap also creates an OIDC role that only `main` of `maranice88/wishlist` may assume, so no keys are stored in GitHub.
Add repository **variables**: `AWS_ROLE_ARN`, `TF_STATE_BUCKET` (both from the bootstrap output), `ADMIN_EMAILS` (comma separated), `FROM_EMAIL`.
After that, every push to `main` deploys.

## Local development

```bash
cd api && npm install && ADMIN_EMAILS=you@example.com npm run dev     # API + in-memory DB on :8787, login codes printed here
cd web && npm install && VITE_BACKEND=http://localhost:8787 npm run dev   # app on http://localhost:5173
```

Photo uploads and the link "Fetch" need real AWS (S3 / internet), everything else works locally.
Tests: `cd api && npm test` (runs the API against an in-memory DynamoDB, including the double-pick race).

## Layout

```
api/            Lambda: src/handler.ts (routes), src/lib.ts (auth, db, email), src/preview.ts (product link fetch)
web/            React + Vite app: src/pages/*
infra/bootstrap one-time state bucket + GitHub OIDC role
infra/app       everything else (DynamoDB, S3, CloudFront, API Gateway, Lambda, SES)
scripts/deploy.sh
```

## Good to know

- The DynamoDB table has deletion protection and point-in-time recovery on. To tear everything down, turn deletion protection off first.
- Your own domain later: add an ACM certificate in `us-east-1` plus `aliases` on the CloudFront distribution, and add the domain to the photos bucket CORS.
- Logs: CloudWatch log group `/aws/lambda/wishlist-api`.
