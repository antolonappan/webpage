"""Private, narrowly scoped Lambda backend for antolonappan/webpage."""
import json
import os
import re
import unicodedata
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

REPO = "antolonappan/webpage"
CONFIG = f"https://raw.githubusercontent.com/{REPO}/main/data/research/config.json"
ARXIV = "https://export.arxiv.org/api/query"
ID = re.compile(r"[0-9]{4}\.[0-9]{4,5}")
NS = {"a": "http://www.w3.org/2005/Atom"}

def request(url, *, data=None, token=None):
    headers = {"User-Agent": "AntoAcademicMCP/1.0 (antolonappan.me)"}
    if token:
        headers.update({"Authorization": f"Bearer {token}",
                        "Accept": "application/vnd.github+json",
                        "X-GitHub-Api-Version": "2022-11-28",
                        "Content-Type": "application/json"})
    with urlopen(Request(url, data=data, headers=headers), timeout=12) as resp:
        return resp.read(4_000_001)

def paper_id(value):
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError("Expected an unversioned modern arXiv ID, e.g. 2609.09149.")
    return value

def configured():
    return json.loads(request(CONFIG))["papers"]

def is_author(name):
    words = re.findall(r"[a-z]+", unicodedata.normalize("NFKD", name).lower())
    return "anto" in words and "lonappan" in words

def arxiv(**params):
    root = ET.fromstring(request(ARXIV + "?" + urlencode(params)))
    result = []
    for entry in root.findall("a:entry", NS):
        ident = entry.findtext("a:id", "", NS).rsplit("/", 1)[-1]
        ident = re.sub(r"v\d+$", "", ident)
        if not ID.fullmatch(ident):
            continue
        authors = [a.findtext("a:name", "", NS) for a in entry.findall("a:author", NS)]
        if not any(is_author(name) for name in authors):
            continue
        result.append({"arxivId": ident,
                       "title": " ".join(entry.findtext("a:title", "", NS).split()),
                       "authors": authors,
                       "published": entry.findtext("a:published", "", NS),
                       "url": "https://arxiv.org/abs/" + ident})
    return result

def preview(ident):
    ident = paper_id(ident)
    matches = [p for p in arxiv(id_list=ident, max_results=1) if p["arxivId"] == ident]
    if not matches:
        raise ValueError("Paper not found or Anto Lonappan not matched in arXiv authors.")
    return {**matches[0], "already_listed": any(p["arxivId"] == ident for p in configured())}

def dispatch(ident):
    candidate = preview(ident)
    if candidate["already_listed"]:
        raise ValueError("Paper already listed.")
    arn = os.environ.get("GITHUB_SECRET_ARN")
    if not arn:
        raise ValueError("Staging is disabled until the owner configures a GitHub token.")
    import boto3
    token = boto3.client("secretsmanager").get_secret_value(SecretId=arn)["SecretString"]
    request(f"https://api.github.com/repos/{REPO}/actions/workflows/academic-mcp.yml/dispatches",
            data=json.dumps({"ref": "main", "inputs": {"arxiv_id": ident}}).encode(), token=token)
    return {"status": "workflow_dispatched", "paper": candidate,
            "review": f"https://github.com/{REPO}/actions/workflows/academic-mcp.yml",
            "note": "Not published. Check the workflow result and review the draft PR."}

def handle(tool, args):
    expected = {"list_publications": set(), "find_new_publications": {"limit"},
                "preview_publication": {"arxiv_id"}, "stage_publication": {"arxiv_id"}}
    if tool not in expected or not isinstance(args, dict) or set(args) != expected[tool]:
        raise ValueError("Invalid tool or arguments.")
    if tool == "list_publications":
        return {"papers": configured()}
    if tool == "find_new_publications":
        limit = args["limit"]
        if type(limit) is not int or not 1 <= limit <= 30:
            raise ValueError("Limit must be an integer from 1 to 30.")
        existing = {p["arxivId"] for p in configured()}
        candidates = arxiv(search_query="au:Lonappan", start=0,
                           max_results=50, sortBy="submittedDate", sortOrder="descending")
        return {"candidates": [p for p in candidates if p["arxivId"] not in existing][:limit],
                "note": "Recent arXiv search; name match is not unique identity verification. Review selection."}
    if tool == "preview_publication":
        return preview(args["arxiv_id"])
    return dispatch(args["arxiv_id"])

def lambda_handler(event, context):
    # Gateway supplies the tool name in client context. Direct AWS-IAM invocation
    # is also supported by the local stdio MCP bridge.
    custom = getattr(getattr(context, "client_context", None), "custom", None) or {}
    name = custom.get("bedrockAgentCoreToolName")
    try:
        if name:
            return handle(name.split("___", 1)[-1], event)
        return handle(event.get("tool"), event.get("arguments"))
    except ValueError as exc:
        return {"error": str(exc)}
    except Exception:
        # Do not log or return upstream credentials/response bodies.
        return {"error": "Upstream request failed. Check service configuration and try later."}
