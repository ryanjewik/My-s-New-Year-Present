# Cuts the background out of a photo to make a sticker.
# Build it first: npm run model, then npm run build, in lambdas/stickers

# The model is too big to go inside the function, so the function reads it from here.
resource "aws_s3_object" "sticker_model" {
  bucket      = aws_s3_bucket.photos.id
  key         = "models/isnet-general-use.onnx"
  source      = "${path.module}/../lambdas/stickers/model/isnet-general-use.onnx"
  source_hash = filemd5("${path.module}/../lambdas/stickers/model/isnet-general-use.onnx")
}

data "archive_file" "stickers" {
  type             = "zip"
  source_dir       = "${path.module}/../lambdas/stickers/dist"
  output_path      = "${path.module}/.build/stickers.zip"
  output_file_mode = "0644"
}

resource "aws_iam_role" "stickers" {
  name = "${var.name}-stickers"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "stickers" {
  name = "photos-and-logs"
  role = aws_iam_role.stickers.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject"]
        Resource = ["${aws_s3_bucket.photos.arn}/media/*/display", "${aws_s3_bucket.photos.arn}/models/*"]
      },
      {
        Effect   = "Allow"
        Action   = ["s3:PutObject"]
        Resource = "${aws_s3_bucket.photos.arn}/media/*"
      },
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.stickers.arn}:*"
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "stickers" {
  name              = "/aws/lambda/${var.name}-stickers"
  retention_in_days = 14
}

resource "aws_lambda_function" "stickers" {
  function_name = "${var.name}-stickers"
  role          = aws_iam_role.stickers.arn
  runtime       = "nodejs22.x"
  # Not arm64: ONNX Runtime crashes on AWS's own processors.
  architectures    = ["x86_64"]
  handler          = "index.handler"
  filename         = data.archive_file.stickers.output_path
  source_code_hash = data.archive_file.stickers.output_base64sha256
  # It needs about 1.7 GB. More memory also means a faster processor, and 3008 is the most a new account allows.
  memory_size = 3008
  timeout     = 120

  environment {
    variables = {
      BUCKET   = aws_s3_bucket.photos.bucket
      NEON_URL = var.neon_url
    }
  }

  depends_on = [aws_cloudwatch_log_group.stickers, aws_iam_role_policy.stickers, aws_s3_object.sticker_model]
}

# Public address, but the function itself refuses anyone without a member's login.
resource "aws_lambda_function_url" "stickers" {
  function_name      = aws_lambda_function.stickers.function_name
  authorization_type = "NONE"

  cors {
    allow_origins = var.site_origins
    allow_methods = ["POST"]
    allow_headers = ["authorization", "content-type"]
    max_age       = 3600
  }
}

resource "aws_lambda_permission" "stickers_url" {
  statement_id           = "public-url"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.stickers.function_name
  principal              = "*"
  function_url_auth_type = "NONE"
}

resource "aws_lambda_permission" "stickers_invoke" {
  statement_id             = "public-url-invoke"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.stickers.function_name
  principal                = "*"
  invoked_via_function_url = true
}
