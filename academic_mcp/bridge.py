"""Local MCP transport; all research operations execute in AWS Lambda via IAM."""
import json
import os
import boto3
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("Anto Research Website")

def call(tool, **arguments):
    client = boto3.Session().client("lambda")
    response = client.invoke(FunctionName=os.environ["ACADEMIC_LAMBDA"],
                             InvocationType="RequestResponse",
                             Payload=json.dumps({"tool": tool, "arguments": arguments}).encode())
    data = json.load(response["Payload"])
    if response.get("FunctionError") or "error" in data:
        raise RuntimeError(data.get("error", "AWS Lambda failed"))
    return data

@mcp.tool()
def list_publications() -> dict:
    """List selected publications currently configured on the website."""
    return call("list_publications")

@mcp.tool()
def find_new_publications(limit: int = 10) -> dict:
    """Find recent arXiv papers by Anto not already listed; review candidates."""
    return call("find_new_publications", limit=limit)

@mcp.tool()
def preview_publication(arxiv_id: str) -> dict:
    """Validate an arXiv ID and preview title/authors without changing anything."""
    return call("preview_publication", arxiv_id=arxiv_id)

@mcp.tool()
def stage_publication(arxiv_id: str) -> dict:
    """Request a draft publication PR only after the user's approval; never merges."""
    return call("stage_publication", arxiv_id=arxiv_id)

if __name__ == "__main__":
    mcp.run(transport="stdio")
