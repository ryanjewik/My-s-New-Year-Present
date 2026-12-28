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
