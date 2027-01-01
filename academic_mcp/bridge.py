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
    """Preview arXiv and INSPIRE DOI, author, journal and citation metadata."""
    return call("preview_publication", arxiv_id=arxiv_id)

@mcp.tool()
def check_duplicates(arxiv_id: str) -> dict:
    """Check whether an exact arXiv identifier already exists in the site config."""
    return call("check_duplicates", arxiv_id=arxiv_id)

@mcp.tool()
def refresh_citations(arxiv_id: str) -> dict:
    """Preview current INSPIRE-HEP citation counts; does not edit the website."""
    return call("refresh_citations", arxiv_id=arxiv_id)

@mcp.tool()
def stage_publication(arxiv_id: str) -> dict:
    """Request a draft publication PR only after the user's approval; never merges."""
    return call("stage_publication", arxiv_id=arxiv_id)

@mcp.tool()
def prepare_publication_update(arxiv_id: str, mode: str = "update", doi: str = "", venue: str = "", date: str = "", figure_limit: int = 0) -> dict:
    """After approval, draft metadata/figure edits; mode=refresh updates INSPIRE citations and paper figures."""
    return call("prepare_publication_update", arxiv_id=arxiv_id, mode=mode, doi=doi,
                venue=venue, date=date, figure_limit=figure_limit)

if __name__ == "__main__":
    mcp.run(transport="stdio")
