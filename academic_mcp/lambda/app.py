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
INSPIRE = "https://inspirehep.net/api"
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

def inspire(ident):
    """Get curated metadata and citation counts for an exact arXiv identifier."""
    ident = paper_id(ident)
    record = json.loads(request(f"{INSPIRE}/arxiv/{ident}"))
    metadata = record.get("metadata", {})
    ids = [re.sub(r"v\d+$", "", p.get("value", "")) for p in metadata.get("arxiv_eprints", [])]
    if ident not in ids and record.get("id") != ident:
        raise ValueError("INSPIRE record does not match the requested arXiv ID.")
    publication = next((p for p in metadata.get("publication_info", []) if p.get("journal_title")), {})
    dois = [d.get("value") for d in metadata.get("dois", []) if d.get("value")]
    return {"arxivId": ident,
            "title": metadata.get("titles", [{}])[0].get("title", ""),
            "authors": [a.get("full_name", "") for a in metadata.get("authors", [])],
            "doi": dois[0] if dois else "", "dois": dois,
            "journal": publication.get("journal_title", ""),
            "journalVolume": publication.get("journal_volume", ""),
            "journalYear": publication.get("year"),
            "journalArticle": publication.get("artid", ""),
            "citations": metadata.get("citation_count"),
            "citationsWithoutSelf": metadata.get("citation_count_without_self_citations"),
            "source": "INSPIRE-HEP", "sourceUrl": f"{INSPIRE}/arxiv/{ident}"}

def is_author(name):
    words = re.findall(r"[a-z]+", unicodedata.normalize("NFKD", name).lower())
    return "lonappan" in words and ("anto" in words or ("a" in words and "i" in words))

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
    current = next((p for p in configured() if p["arxivId"] == ident), None)
    paper = {**matches[0], "already_listed": current is not None, "website_config": current}
    try:
        paper["inspire"] = inspire(ident)
    except Exception:
        paper["inspire"] = None
        paper["inspire_note"] = "INSPIRE record unavailable; verify DOI and journal metadata manually."
    return paper

def discover(limit):
    if type(limit) is not int or not 1 <= limit <= 30:
        raise ValueError("Limit must be an integer from 1 to 30.")
    existing = {p["arxivId"] for p in configured()}
    found = {}
    errors = []
    try:
        for paper in arxiv(search_query="au:Lonappan", start=0,
                           max_results=50, sortBy="submittedDate", sortOrder="descending"):
            found[paper["arxivId"]] = paper
    except Exception:
        errors.append("arXiv unavailable")
    try:
        query = urlencode({"q": "a Lonappan", "size": 50, "sort": "mostrecent",
                           "fields": "titles,authors.full_name,arxiv_eprints,dois,publication_info,citation_count"})
        hits = json.loads(request(f"{INSPIRE}/literature?{query}"))["hits"]["hits"]
        for hit in hits:
            md = hit["metadata"]
            if not any(is_author(a.get("full_name", "")) for a in md.get("authors", [])):
                continue
            for entry in md.get("arxiv_eprints", []):
                ident = re.sub(r"v\d+$", "", entry.get("value", ""))
                if ID.fullmatch(ident):
                    found.setdefault(ident, {"arxivId": ident,
                                             "title": md.get("titles", [{}])[0].get("title", ""),
                                             "authors": [a.get("full_name", "") for a in md.get("authors", [])],
                                             "doi": next((d.get("value", "") for d in md.get("dois", [])), ""),
                                             "url": f"https://arxiv.org/abs/{ident}", "source": "INSPIRE-HEP"})
    except Exception:
        errors.append("INSPIRE-HEP unavailable")
    if len(errors) == 2:
        raise RuntimeError("Both publication sources are unavailable.")
    return {"candidates": [p for ident, p in found.items() if ident not in existing][:limit],
            "sourceErrors": errors,
            "note": "Limited search; author-name matching is not identity proof. Review each paper."}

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

def dispatch_update(ident, mode, doi, venue, date, figure_limit):
    ident = paper_id(ident)
    if mode not in ("update", "refresh"):
        raise ValueError("Invalid update mode.")
    if mode == "refresh" and (doi or venue or date or figure_limit):
        raise ValueError("Refresh mode cannot include metadata overrides.")
    for value in (doi, venue, date):
        if not isinstance(value, str) or len(value) > 160 or any(ord(c) < 32 for c in value):
            raise ValueError("Invalid metadata value.")
    if doi and not re.fullmatch(r"10\.\d{4,9}/\S+", doi, re.I):
        raise ValueError("Invalid DOI.")
    if type(figure_limit) is not int or not 0 <= figure_limit <= 10:
        raise ValueError("Figure limit must be 0 or between 1 and 10.")
    candidate = preview(ident)
    if not candidate["already_listed"]:
        raise ValueError("Paper is not listed; add it first.")
    arn = os.environ.get("GITHUB_SECRET_ARN")
    if not arn:
        raise ValueError("Staging is disabled until the owner configures a GitHub token.")
    import boto3
    token = boto3.client("secretsmanager").get_secret_value(SecretId=arn)["SecretString"]
    inputs = {"arxiv_id": ident, "mode": mode, "doi": doi, "venue": venue,
              "date": date, "figure_limit": str(figure_limit) if figure_limit else ""}
    request(f"https://api.github.com/repos/{REPO}/actions/workflows/academic-mcp.yml/dispatches",
            data=json.dumps({"ref": "main", "inputs": inputs}).encode(), token=token)
    return {"status": "workflow_dispatched", "inputs": inputs,
            "review": f"https://github.com/{REPO}/actions/workflows/academic-mcp.yml",
            "note": "Not published. Check the workflow result and review the draft PR."}

def handle(tool, args):
    expected = {"list_publications": set(), "find_new_publications": {"limit"},
                "preview_publication": {"arxiv_id"}, "stage_publication": {"arxiv_id"},
                "check_duplicates": {"arxiv_id"}, "refresh_citations": {"arxiv_id"},
                "prepare_publication_update": {"arxiv_id", "mode", "doi", "venue", "date", "figure_limit"}}
    if tool not in expected or not isinstance(args, dict) or set(args) != expected[tool]:
        raise ValueError("Invalid tool or arguments.")
    if tool == "list_publications":
        return {"papers": configured()}
    if tool == "find_new_publications":
        return discover(args["limit"])
    if tool == "preview_publication":
        return preview(args["arxiv_id"])
    if tool == "check_duplicates":
        ident = paper_id(args["arxiv_id"])
        matches = [p for p in configured() if p["arxivId"] == ident]
        return {"arxivId": ident, "alreadyListed": bool(matches), "matches": matches}
    if tool == "refresh_citations":
        ident = paper_id(args["arxiv_id"])
        return {"arxivId": ident, "websiteListed": any(p["arxivId"] == ident for p in configured()),
                "inspire": inspire(ident), "note": "Citation preview only; website content is unchanged."}
    if tool == "prepare_publication_update":
        return dispatch_update(args["arxiv_id"], args["mode"], args["doi"], args["venue"], args["date"], args["figure_limit"])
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
