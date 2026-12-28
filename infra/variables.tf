variable "name" {
  description = "Prefix for everything this creates."
  type        = string
  default     = "our-year"
}

variable "region" {
  description = "AWS region. us-east-1 is where the Neon database is."
  type        = string
  default     = "us-east-1"
}

variable "aws_profile" {
  description = "Which AWS profile on this computer to use. See: aws configure list-profiles"
  type        = string
  default     = null
}

variable "neon_url" {
  description = "Same value as VITE_NEON_URL in web/.env.local."
  type        = string
}

variable "site_origins" {
  description = "Addresses the app is served from. Only these can upload or fetch photos."
  type        = list(string)
  default     = ["http://localhost:5173"]
}

variable "budget_email" {
  description = "Where to send a warning if AWS costs near $5 a month. Leave empty to skip."
  type        = string
  default     = ""
}
