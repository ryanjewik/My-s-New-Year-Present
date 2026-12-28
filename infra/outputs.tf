output "files_url" {
  description = "Put this in web/.env.local as VITE_FILES_URL."
  value       = trimsuffix(aws_lambda_function_url.files.function_url, "/")
}

output "photos_bucket" {
  value = aws_s3_bucket.photos.bucket
}

output "stickers_url" {
  description = "Put this in web/.env.local as VITE_STICKERS_URL."
  value       = trimsuffix(aws_lambda_function_url.stickers.function_url, "/")
}

output "site_url" {
  description = "Where the app is. Add it to the trusted domains in Neon's auth settings, or logins won't work there."
  value       = local.site_url
  depends_on  = [aws_route53_record.site]
}

# Used by web/scripts/deploy.mjs
output "deploy" {
  value = {
    bucket       = aws_s3_bucket.site.bucket
    distribution = aws_cloudfront_distribution.site.id
    profile      = var.aws_profile
    region       = var.region
  }
}

output "live_host" {
  description = "Put this in web/.env.local as VITE_LIVE_HOST."
  value       = aws_appsync_api.live.dns["HTTP"]
}
