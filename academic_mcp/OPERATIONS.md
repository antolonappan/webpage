# Private academic MCP operations

## Architecture and boundaries

Claude Desktop or local Codex runs `bridge.py` as a stdio MCP server. The bridge signs an AWS Lambda `InvokeFunction` call using the selected AWS CLI profile. The Lambda has no Function URL, API Gateway route, or public inbound endpoint. It calls public arXiv, INSPIRE-HEP, and the public website config. The first deployment has no GitHub secret and cannot dispatch write workflows. CloudWatch retains Lambda logs for 14 days. SAM stores a deployment artifact in S3. The existing Amplify app remains connected to the site's `main` branch; the MCP stack does not modify that app.

When enabled in a later phase, draft updates dispatch `.github/workflows/academic-mcp.yml` on `main`. That workflow builds a separate branch, runs the existing `sync:research`, `build`, and `validate` scripts, saves a seven-day site preview artifact, and opens a **draft** PR. Only the owner may approve a website change and merge it. Metadata and figures from arXiv can be inaccurate or subject to reuse limits; inspect every generated figure and DOI. GitHub Actions must be allowed to create pull requests. A scoped GitHub Actions token belongs in Secrets Manager, never in Lambda environment variables or the repository.

## Initial deployment

Prerequisites: an AWS SSO profile with Lambda, CloudFormation, IAM role creation/pass, CloudWatch Logs, S3 artifact, and Budgets permissions; AWS CLI and SAM CLI; Python 3.12 Lambda runtime. Check account identity, region, Amplify app and branch, existing stacks, and billing budget before deploying. Use a separate CloudFormation stack in the website's region if available. Do not merge this setup PR as a side effect of deployment.

From `academic_mcp`, run `sam validate --lint`, `sam build`, and `sam deploy --no-confirm-changeset` with explicit `--stack-name`, `--region`, `--profile`, `--capabilities CAPABILITY_IAM`, and the default blank `GitHubSecretArn`. Record the stack outputs. The generated Lambda execution role gets basic logging only. Give the day-to-day client identity `lambda:InvokeFunction` on the exact function ARN; keep deployment permissions separate. Do not add reserved concurrency without checking the account quota: an account with quota 10 cannot reserve one slot because AWS requires 10 unreserved slots.

The first deployment in account `851725343143` is stack `academic-mcp` in `us-east-2`. It outputs function `academic-mcp-AcademicTools-vYEC2HqRUQUe`. The day-to-day `academic-mcp` and default CLI profiles use Identity Center permission set `AcademicMcpInvoke`, which invokes only this function. A temporary `AcademicMcpBootstrapAdmin` assignment was removed after deployment and the role is not for normal use. The region-local SAM artifact bucket is `aws-sam-cli-managed-default-samclisourcebucket-g8fnhcmboihx`. The stack is tagged `Project=academic-mcp`, `Owner=antolonappan`, `Environment=private`. Claude Desktop and local Codex have an `academic_website` stdio server entry; both point to the project virtual environment and `bridge.py`.

The separate `so-builders-panel` application in `us-east-1` was removed at the owner's request after inventory. Its Amplify app, CloudFormation stack, API, Lambda, Cognito pool, seven DynamoDB tables, log group, and Virginia SAM artifact bucket/stack were deleted. The Ohio website, MCP stack, and budget were verified afterward. The temporary administrator assignment used for cleanup was removed again.

The tool set includes listing selected publications, arXiv and INSPIRE discovery, one-paper DOI/author/journal preview, exact arXiv-ID duplicate check, and INSPIRE citation preview. `stage_publication` and `prepare_publication_update` are present but return a disabled error until a secret ARN is explicitly supplied on a subsequent deployment. Figure refresh and citation updates run only in a draft workflow. Do not claim the remote ChatGPT path works on the local IAM bridge.

## Costs and alerts

At 1,000 requests/month averaging 2 seconds with 128 MB Lambda memory, duration is 250 GB-seconds. Lambda's standard free tier, if available, covers this and 1 million requests. Without an available free tier, Lambda request and compute costs are approximately $0.005 for this example before logs and S3. CloudWatch logs and SAM's S3 artifact add usage-based costs, normally cents or less for light use; other account consumption can exhaust free tiers. The `$5` monthly account-wide AWS Budget `academic-mcp-account-monthly-5usd` emails `mail@antolonappan.me` when actual spend exceeds 80%. Budgets alerting does not stop spend. December 2026 account spend was about `$0.76` before this stack, chiefly Route 53 and Amplify.

AgentCore Gateway is an optional later phase. Its listed rate is $0.005 per 1,000 API invocations, plus any search/indexing and data transfer usage. A Gateway with IAM inbound authorization is useful for SigV4-capable clients; ChatGPT's remote MCP connector needs an OAuth-compatible remote flow. Creating Gateway with `NONE` authorization is prohibited. An OAuth identity provider may add separate costs and setup work.

Pricing sources: https://aws.amazon.com/lambda/pricing/ , https://aws.amazon.com/cloudwatch/pricing/ , https://aws.amazon.com/bedrock/agentcore/pricing/ , https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/ . Recheck before expanding usage.

## Testing

Run `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s academic_mcp/tests -v`, `sam validate --template-file academic_mcp/template.yaml --lint`, and `npm run validate`. After deployment, invoke `list_publications`, `check_duplicates`, `preview_publication`, `find_new_publications`, and `refresh_citations` directly with AWS CLI and through each configured local MCP client. Confirm invalid tool names and malformed IDs return errors. Confirm no Function URL and no `GITHUB_SECRET_ARN` value. Test the GitHub workflow only after the setup PR is merged and owner authorization for staging is granted; inspect its generated draft PR and Amplify preview before merging.

## Maintenance and troubleshooting

Refresh the SSO login with `aws sso login --profile PROFILE` when it expires. Re-run SAM build and deploy after code changes. Monitor Lambda errors, duration, throttles, and CloudWatch logs; logs intentionally omit upstream response bodies and credentials. `InvalidClientTokenId` means the CLI's active credentials are invalid, often because an old default static key was selected instead of the SSO profile. If arXiv or INSPIRE fails, retry later and verify their service status. INSPIRE coverage is incomplete for some astronomy papers; a missing record is not proof that the paper or DOI is absent. If the workflow fails to open a PR, check repository Actions permissions and the run log; a pushed review branch may still exist. Compare generated figures and site diff before approving.

## Remove all new AWS resources

1. Disconnect the local `academic_website` MCP entries in Claude and Codex and stop invoking the function.
2. If a Gateway or OAuth identity provider was later created, remove its targets, Gateway, scoped execution role, and provider resources. This initial stack creates none.
3. Delete the `academic-mcp` CloudFormation stack in `us-east-2`. Confirm Lambda, execution role, and log group are deleted. The Ohio SAM artifact bucket is outside that stack. Verify no other Ohio SAM stack uses it, empty it, then delete the Ohio `aws-sam-cli-managed-default` stack to remove the bucket.
4. Delete budget `academic-mcp-account-monthly-5usd` and any later Secrets Manager secret. Remove the `AcademicMcpInvoke` account assignment and permission set. The unassigned bootstrap permission set may also be deleted. Check no MCP-tagged resources or ongoing charges remain.
5. Remove the local virtual environment and related AWS CLI profiles. Keep or close the draft PR according to whether the code should remain in the website repository. Do not delete the existing `webpage` Amplify app or website DNS zone.
6. IAM Identity Center instance `ssoins-6684c85b9c3aebbb` and AWS Organization `o-3vhbcruubp` were created during setup. Remove these only if no other users, applications, or account assignments depend on them; delete the instance before the organization. This also removes the SSO login used by other AWS work, so plan alternate administrative access first.

## Future extensions

Add persistent storage only when a concrete workflow needs it. A small DynamoDB table with on-demand capacity could hold approved paper identity mappings, review state, and audit metadata; use explicit retention and least privilege. Add OAuth-backed AgentCore Gateway only after testing client compatibility, authorization scopes, and costs. Keep website publishing behind the owner-reviewed GitHub PR path.
