# Anto's private academic MCP

This adds read-only tools to list selected papers, search arXiv and INSPIRE-HEP, preview DOI/author/journal metadata, check duplicate arXiv IDs, and preview INSPIRE citation counts. Optional staging tools can prepare new papers or update metadata, figures, and citations in a draft pull request. Staging is disabled in the initial deployment. The existing site sync/build pipeline remains responsible for site generation. Nothing merges or publishes automatically. See [OPERATIONS.md](OPERATIONS.md) for costs, testing, maintenance, troubleshooting, and complete removal.

## Architecture

Claude Desktop or Codex → local stdio MCP bridge → AWS Lambda (authenticated via AWS IAM) → arXiv / INSPIRE-HEP / GitHub → draft PR → human review → existing Amplify deployment.

The local bridge only transports requests; the Lambda performs all research requests. No public MCP endpoint or continuously running computer is required. An optional AgentCore Gateway tool schema is supplied for a future remotely hosted MCP endpoint.

## Deploy

1. Confirm Amplify production is connected to main and that staging branches do not auto-deploy undesired previews. Keep the setup PR separate from deployment approval.
2. Install AWS CLI, AWS SAM CLI, and Python 3.12 on your Mac. Authenticate using your existing AWS IAM Identity Center or other authorized short-lived AWS credentials; never paste keys into chat or the repository.
3. From this directory, deploy read-only first:

   ```sh
   aws sts get-caller-identity --profile YOUR_PROFILE
   sam validate --lint
   sam build
   sam deploy --guided --profile YOUR_PROFILE
   ```

   Choose your AWS region, a separate stack name such as academic-mcp, allow SAM to create the scoped IAM role, and leave GitHubSecretArn blank for the initial read-only installation. Note the FunctionName and FunctionArn outputs. SAM may create an S3 deployment artifact bucket. Set a small AWS Budget alert in Billing; alerts do not hard-cap spending. The stack has no API Gateway, public Lambda URL or VM. Lambda, logs and artifact storage may have usage charges.

4. Give your laptop's AWS identity only lambda:InvokeFunction on the exact FunctionArn for everyday use. Use a deployment/admin role only when deploying. Test with:
   ```sh
   aws lambda invoke --function-name YOUR_FUNCTION_NAME --profile YOUR_PROFILE \
     --cli-binary-format raw-in-base64-out \
     --payload '{"tool":"list_publications","arguments":{}}' response.json
   cat response.json
   ```

## Connect Claude Desktop and Codex

Create a Python virtualenv in this directory and install dependencies:
```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

For Claude Desktop on macOS, edit ~/Library/Application Support/Claude/claude_desktop_config.json, preserving any other MCP servers. Replace all placeholders with real absolute paths and values:
```json
{
  "mcpServers": {
    "anto-research": {
      "command": "/ABSOLUTE/PATH/academic_mcp/.venv/bin/python",
      "args": ["/ABSOLUTE/PATH/academic_mcp/bridge.py"],
      "env": {
        "AWS_PROFILE": "YOUR_PROFILE",
        "AWS_DEFAULT_REGION": "YOUR_REGION",
        "ACADEMIC_LAMBDA": "YOUR_FUNCTION_NAME"
      }
    }
  }
}
```
Restart Claude Desktop. Run aws sso login --profile YOUR_PROFILE whenever your SSO session expires.

For Codex CLI or a local Codex app sharing ~/.codex/config.toml, append:
```toml
[mcp_servers.anto-research]
command = "/ABSOLUTE/PATH/academic_mcp/.venv/bin/python"
args = ["/ABSOLUTE/PATH/academic_mcp/bridge.py"]
tool_timeout_sec = 90

[mcp_servers.anto-research.env]
AWS_PROFILE = "YOUR_PROFILE"
AWS_DEFAULT_REGION = "YOUR_REGION"
ACADEMIC_LAMBDA = "YOUR_FUNCTION_NAME"
```
Restart Codex and inspect MCP server status. This local AWS-IAM bridge does not grant cloud-only ChatGPT sessions access; a separately authenticated remote endpoint is needed for those.

## Enable draft updates (optional)

- In GitHub settings create a fine-grained PAT limited to antolonappan/webpage with Actions: Read and write; do not give it Contents or Administration write. Use a short expiry. Store the raw token as a plaintext-format secret in AWS Secrets Manager (encrypted at rest; not a JSON object). Never put it in this public repo. Secrets Manager generally adds a monthly per-secret charge.
- Redeploy with the exact secret ARN as the GitHubSecretArn parameter. The Lambda can read only that secret. For a customer-managed KMS key, grant scoped decrypt separately if necessary.
- In the repo Actions settings, allow GitHub Actions to create pull requests. The workflow uses the repository's built-in token to create a branch and draft PR. If creation is disallowed, the pushed branch remains available for review.
- Manually dispatch Academic MCP — draft publication with an approved new arXiv ID first. The workflow also supports `update` for reviewed DOI, venue, date, or figure limit, and `refresh` for INSPIRE citations and figure regeneration. Verify the branch diff and the build. Review author identity, title, metadata, figures and reuse permissions. Mark the draft ready and merge only yourself. Do not enable auto-merge.
- Ask Claude or Codex: "Find my recent papers missing from the site. Show them first, then stage only the one I approve."

## Optional remote AgentCore Gateway

In your AWS console create an AgentCore Gateway in the Lambda's region with authenticated inbound access (never NONE). Create a Lambda target using the deployed function ARN and tools.json inline tool schema. Gateway execution role should have lambda:InvokeFunction only on that function. The handler supports Gateway's prefixed tool names. For remote Claude/ChatGPT/Codex clients configure a compatible OAuth provider and authorization before allowing access; IAM-auth Gateway is not directly interchangeable with generic OAuth connectors. Do not create a gateway until the local IAM path is tested. This optional configuration is not automated or tested here.

## Limits and validation

Name matching is not unique identity verification; candidates are never automatically staged. Discovery searches recent arXiv and INSPIRE records under Lonappan and will miss some papers, non-arXiv publications and some alternate name spellings. The workflow accepts modern arXiv IDs and never allows arbitrary site changes. The current site pipeline determines figure handling. Concurrent updates may cause a draft PR to need rebasing; inspect its diff. Unit tests are offline and do not prove live service integration.

```sh
python3 -m unittest discover -s tests -v
```

Official documentation:
- https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/using-sam-cli-deploy.html
- https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-add-target-lambda.html
- https://modelcontextprotocol.io/docs/develop/connect-local-servers
- https://developers.openai.com/codex/mcp
