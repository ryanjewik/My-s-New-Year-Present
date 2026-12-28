# The live line between two open scrapbooks, for each other's cursors. Nothing sent over it is kept.
# Build the login check first: npm run build in lambdas/files

data "archive_file" "live" {
  type        = "zip"
  source_file = "${path.module}/../lambdas/files/dist/live.mjs"
  output_path = "${path.module}/.build/live.zip"
}

resource "aws_iam_role" "live" {
  name = "${var.name}-live"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "live" {
  name = "logs"
  role = aws_iam_role.live.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource = "${aws_cloudwatch_log_group.live.arn}:*"
    }]
  })
}

resource "aws_cloudwatch_log_group" "live" {
  name              = "/aws/lambda/${var.name}-live"
  retention_in_days = 14
}

# Decides who may connect, listen and speak: only the two of us.
resource "aws_lambda_function" "live" {
  function_name    = "${var.name}-live"
  role             = aws_iam_role.live.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "live.handler"
  filename         = data.archive_file.live.output_path
  source_code_hash = data.archive_file.live.output_base64sha256
  memory_size      = 512
  timeout          = 10

  environment {
    variables = {
      NEON_URL = var.neon_url
    }
  }

  depends_on = [aws_cloudwatch_log_group.live, aws_iam_role_policy.live]
}

resource "aws_lambda_permission" "live" {
  statement_id  = "live-line"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.live.function_name
  principal     = "appsync.amazonaws.com"
  source_arn    = aws_appsync_api.live.api_arn
}

resource "aws_appsync_api" "live" {
  name = "${var.name}-live"

  event_config {
    auth_provider {
      auth_type = "AWS_LAMBDA"
      lambda_authorizer_config {
        authorizer_uri = aws_lambda_function.live.arn
        # Cursors send many messages, so an answer is remembered for a while
        authorizer_result_ttl_in_seconds = 300
      }
    }
    connection_auth_mode {
      auth_type = "AWS_LAMBDA"
    }
    default_publish_auth_mode {
      auth_type = "AWS_LAMBDA"
    }
    default_subscribe_auth_mode {
      auth_type = "AWS_LAMBDA"
    }
  }
}

# Channels that start with /book
resource "aws_appsync_channel_namespace" "book" {
  api_id = aws_appsync_api.live.api_id
  name   = "book"
}
