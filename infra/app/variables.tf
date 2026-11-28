variable "project" {
  type    = string
  default = "wishlist"
}
variable "region" {
  type    = string
  default = "eu-central-2"
}
variable "ses_region" {
  type    = string
  default = "eu-central-1"
}
variable "admin_emails" {
  description = "Emails that may create and manage lists (you, your partner)."
  type        = list(string)
}
variable "from_email" {
  description = "Sender address for login codes. AWS sends a verification link to it on first apply."
  type        = string
}
