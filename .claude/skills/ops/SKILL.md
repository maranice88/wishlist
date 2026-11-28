---
name: ops
description: Operate and troubleshoot the deployed wishlist app - Lambda logs, SES sandbox/verification, CloudFront cache, DynamoDB data, cost. Use when something in production is failing, emails do not arrive, or the user asks about AWS state.
---

# Production operations (AWS profile `wishlist`, region eu-north-1)

Account facts: the IAM user is restricted by an AWS Organization policy. Only **eu-north-1** works; `account:*` and
anything in other regions is denied. CloudFront and IAM are global and fine.

## Quick status
```bash
URL=$(terraform -chdir=infra/app output -raw app_url)      # https://d2lnkwidm6ojnt.cloudfront.net
curl -s "$URL/api/health"
aws logs tail /aws/lambda/wishlist-api --region eu-north-1 --since 30m --format short | grep -v -E 'START|END|REPORT'
aws sesv2 get-account --region eu-north-1 --query '{production:ProductionAccessEnabled,sending:SendingEnabled,quota:SendQuota}'
aws sesv2 get-email-identity --email-identity <from_email> --region eu-north-1 --query VerifiedForSendingStatus
```

## Emails don't arrive
1. SES **sandbox** (`ProductionAccessEnabled: false`): only verified addresses receive mail. Ask the user to request
   production access in the console (SES → Account dashboard, region Stockholm). Meanwhile verify a guest's address:
   `aws sesv2 create-email-identity --email-identity guest@x.com --region eu-north-1` (they get a confirmation link).
2. Check Lambda logs for `MessageRejected` / `AccessDenied` on `ses:SendEmail`.
3. Codes are valid 10 minutes, 5 attempts; the user can simply request a new one.

## Web shows an old version
```bash
DIST=$(terraform -chdir=infra/app output -raw distribution_id)
aws cloudfront create-invalidation --distribution-id "$DIST" --paths '/*'
```

## Look at data (read-only unless the user asks)
```bash
aws dynamodb query --region eu-north-1 --table-name wishlist \
  --key-condition-expression 'pk = :p' --expression-attribute-values '{":p":{"S":"EVENT#<id>"}}' --output json | head -50
```
Guest claims are in the item's `claims`/`claimNames` maps. Never paste guest emails into chat unless asked.

## Rules
- Changing infra by hand (console/CLI) drifts from Terraform; prefer editing `infra/app/main.tf` and the `deploy` skill.
- The table has deletion protection + point-in-time recovery. Any delete/destroy needs the user's explicit OK.
- Never print access keys, the `JWT_SECRET` env var, or the account id.
