# Hands out short-lived upload and download links to signed-in members.
# Build it first: npm run build in lambdas/files

data "archive_file" "files" {
  type        = "zip"
  source_file = "${path.module}/../lambdas/files/dist/index.mjs"
  output_path = "${path.module}/.build/files.zip"
}

resource "aws_iam_role" "files" {
  name = "${var.name}-files"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

# A signed link can only do what this role can do.
resource "aws_iam_role_policy" "files" {
  name = "photos-and-logs"
  role = aws_iam_role.files.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = "${aws_s3_bucket.photos.arn}/media/*"
      },
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject"]
        Resource = "${aws_s3_bucket.photos.arn}/music/*"
      },
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.files.arn}:*"
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "files" {
  name              = "/aws/lambda/${var.name}-files"
  retention_in_days = 14
}

resource "aws_lambda_function" "files" {
  function_name    = "${var.name}-files"
  role             = aws_iam_role.files.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.files.output_path
  source_code_hash = data.archive_file.files.output_base64sha256
  # It needs little memory, but more of it comes with more processor, which makes links about four times faster
  memory_size = 1024
  timeout     = 15

  environment {
    variables = {
      BUCKET   = aws_s3_bucket.photos.bucket
      NEON_URL = var.neon_url
    }
  }

  depends_on = [aws_cloudwatch_log_group.files, aws_iam_role_policy.files]
}

# Public address, but the function itself refuses anyone without a member's login.
resource "aws_lambda_function_url" "files" {
  function_name      = aws_lambda_function.files.function_name
  authorization_type = "NONE"

  cors {
    allow_origins = local.origins
    allow_methods = ["POST"]
    allow_headers = ["authorization", "content-type"]
    max_age       = 3600
  }
}

# AWS needs both of these for a public function address.
resource "aws_lambda_permission" "files_url" {
  statement_id           = "public-url"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.files.function_name
  principal              = "*"
  function_url_auth_type = "NONE"
}

resource "aws_lambda_permission" "files_invoke" {
  statement_id             = "public-url-invoke"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.files.function_name
  principal                = "*"
  invoked_via_function_url = true
}
