# The website: files in a private bucket, served by CloudFront.
# Put a new version online with: npm run deploy, in web

locals {
  neon = regex("^https://(?P<id>[^.]+)\\.(?P<rest>[^/]+)(?P<path>/.+)$", var.neon_url)

  site_url = "https://${var.domain}"
  # Every address the app may call the Lambdas and the photo bucket from
  origins = distinct(concat(var.site_origins, [local.site_url]))
}

resource "aws_s3_bucket" "site" {
  bucket_prefix = "${var.name}-site-"
  # Everything here can be built again
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Only this CloudFront distribution can read the bucket.
resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "${var.name}-site"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.site.arn}/*"
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.site.arn } }
    }]
  })
}

data "aws_cloudfront_cache_policy" "files" {
  name = "Managed-CachingOptimized"
}
data "aws_cloudfront_cache_policy" "nothing" {
  name = "Managed-CachingDisabled"
}
data "aws_cloudfront_origin_request_policy" "everything" {
  name = "Managed-AllViewerExceptHostHeader"
}

# Pages like /timeline aren't files, so they all get index.html and the app takes it from there.
# Logins only work on the main address, so www and CloudFront's own address lead there.
resource "aws_cloudfront_function" "pages" {
  name    = "${var.name}-pages"
  runtime = "cloudfront-js-2.0"
  code    = <<-JS
    function handler(event) {
      var request = event.request;
      if (request.headers.host.value !== "${var.domain}") {
        return { statusCode: 301, statusDescription: "Moved", headers: { location: { value: "https://${var.domain}" + request.uri } } };
      }
      if (!request.uri.split("/").pop().includes(".")) request.uri = "/index.html";
      return request;
    }
  JS
}

# Logins go through this site's own address, because Safari blocks cookies from other ones.
# web/vite.config.ts does the same while developing.
resource "aws_cloudfront_function" "logins" {
  name    = "${var.name}-logins"
  runtime = "cloudfront-js-2.0"
  code    = <<-JS
    function handler(event) {
      var request = event.request;
      request.uri = request.uri.replace(/^\/neon-auth/, "${local.neon.path}/auth");
      return request;
    }
  JS
}

resource "aws_cloudfront_response_headers_policy" "site" {
  name = "${var.name}-site"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      override                   = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }

  # Keeps it out of search results
  custom_headers_config {
    items {
      header   = "X-Robots-Tag"
      value    = "noindex, nofollow"
      override = true
    }
  }
}

resource "aws_cloudfront_distribution" "site" {
  comment             = var.name
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  aliases             = [var.domain, "www.${var.domain}"]
  default_root_object = "index.html"
  # North America and Europe only, which is the cheapest
  price_class = "PriceClass_100"

  origin {
    origin_id                = "site"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  origin {
    origin_id   = "logins"
    domain_name = "${local.neon.id}.neonauth.${local.neon.rest}"
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id           = "site"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.files.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.site.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.pages.arn
    }
  }

  # Never cached: every answer belongs to one person
  ordered_cache_behavior {
    path_pattern             = "/neon-auth/*"
    target_origin_id         = "logins"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.nothing.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.everything.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.logins.arn
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.site.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}
