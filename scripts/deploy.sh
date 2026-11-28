#!/usr/bin/env bash
# Build and deploy everything. Run from the repo root on a machine with AWS credentials:
#   AWS_PROFILE=wishlist ./scripts/deploy.sh
# Needs: node 20+, terraform 1.10+, aws cli v2, infra/app/backend.hcl (from bootstrap), infra/app/terraform.tfvars
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f infra/app/backend.hcl ] || { echo "Missing infra/app/backend.hcl — run the bootstrap first (see README)"; exit 1; }
if [ ! -f infra/app/terraform.tfvars ] && [ -z "${TF_VAR_admin_emails:-}" ]; then
  echo "Missing infra/app/terraform.tfvars — copy terraform.tfvars.example and fill it in"; exit 1
fi

echo "▸ API: install, test, build"
(cd api && npm ci && npm test && npm run build)

echo "▸ Infrastructure"
terraform -chdir=infra/app init -input=false -backend-config=backend.hcl
terraform -chdir=infra/app apply -input=false ${AUTO_APPROVE:+-auto-approve}

WEB_BUCKET=$(terraform -chdir=infra/app output -raw web_bucket)
DIST_ID=$(terraform -chdir=infra/app output -raw distribution_id)
APP_URL=$(terraform -chdir=infra/app output -raw app_url)

echo "▸ Web: build and upload"
(cd web && npm ci && npm run build)
aws s3 sync web/dist "s3://$WEB_BUCKET" --delete --exclude index.html --cache-control "public, max-age=31536000, immutable"
aws s3 cp web/dist/index.html "s3://$WEB_BUCKET/index.html" --cache-control "no-cache" --content-type "text/html; charset=utf-8"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/index.html" "/" >/dev/null

echo "✓ Deployed: $APP_URL"
