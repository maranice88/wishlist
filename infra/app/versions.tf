terraform {
  required_version = ">= 1.10"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 5.80" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
    archive = { source = "hashicorp/archive", version = "~> 2.6" }
  }
  # Filled in by backend.hcl, which infra/bootstrap writes:  terraform init -backend-config=backend.hcl
  backend "s3" {}
}

provider "aws" {
  region = var.region
  default_tags { tags = { Project = var.project } }
}

# Everything runs in Stockholm (eu-north-1); SES has its own provider alias so it could move independently.
provider "aws" {
  alias  = "ses"
  region = var.ses_region
  default_tags { tags = { Project = var.project } }
}
