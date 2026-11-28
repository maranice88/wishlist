---
name: deploy
description: Build, test and deploy the wishlist app to AWS (Stockholm) with ./scripts/deploy.sh. Use when asked to deploy, redeploy, ship to prod, or push a change live.
disable-model-invocation: true
---

# Deploy the wishlist app

Everything lives in **eu-north-1 (Stockholm)**. The AWS Organization policy on this account denies every other region;
do not propose or try another one. Profile: `AWS_PROFILE=wishlist`.

## Steps
1. Pre-flight (all must pass, otherwise stop and fix):
   ```bash
   cd api && npm test && npx tsc --noEmit && cd ..
   cd web && npm run build && cd ..
   aws sts get-caller-identity --query Arn --output text
   ```
2. If anything under `infra/` changed, show the plan summary first and wait for approval:
   ```bash
   terraform -chdir=infra/app init -input=false -backend-config=backend.hcl
   terraform -chdir=infra/app validate
   terraform -chdir=infra/app plan -input=false -no-color | grep -E '^(Plan:|  # )'
   ```
   Anything that says `destroy` or `replace` needs an explicit yes from the user. `aws_dynamodb_table.main` has deletion
   protection; never remove it to make a plan go through.
3. Deploy. `AUTO_APPROVE=1` only after the user approved the plan (or when there are no infra changes):
   ```bash
   AUTO_APPROVE=1 ./scripts/deploy.sh > /tmp/deploy.log 2>&1; echo $?
   grep -E '^▸|Error|Apply complete|✓ Deployed' /tmp/deploy.log
   ```
   The script: `npm ci && npm test && npm run build` in `api/`, terraform apply, `vite build`, `aws s3 sync` to the web
   bucket, CloudFront invalidation of `/` and `/index.html`.
4. Smoke test:
   ```bash
   URL=$(terraform -chdir=infra/app output -raw app_url)
   curl -s -o /dev/null -w '%{http_code}\n' "$URL/"            # 200
   curl -s "$URL/api/health"                                   # {"ok":true}
   ```
5. Report the URL and what changed. Never print AWS keys, the JWT secret or the account id.

## Frontend-only change
Still use `deploy.sh`; terraform will report "no changes" and the web upload + invalidation does the work.
Assets are content-hashed and cached a year; `index.html` is `no-cache`, so users get the new build on next load.

## Gotchas
- `infra/app/backend.hcl` and `infra/app/terraform.tfvars` are gitignored and only exist on this Mac. If missing, the
  bootstrap (`infra/bootstrap`, local state) writes `backend.hcl`; tfvars needs `admin_emails` and `from_email`.
- "explicit deny in a service control policy" = the org policy, not IAM. Don't try to fix it with IAM changes.
- GitHub Actions (`.github/workflows/deploy.yml`) only runs when repo variable `AWS_ROLE_ARN` is set; it is not set yet.
