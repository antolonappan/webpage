"""Prepare a publication config change on a GitHub Actions review branch."""
import json
import os
import re
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / "lambda"))
from app import paper_id, arxiv, inspire

def stage(path, ident, mode="add", changes=None):
    ident = paper_id(ident)
    if mode not in {"add", "update", "refresh"}:
        raise ValueError("Invalid publication action.")
    changes = changes or {}
    if set(changes) - {"doi", "venue", "date", "figureLimit"}:
        raise ValueError("Unsupported publication field.")
    if "figureLimit" in changes and (type(changes["figureLimit"]) is not int or not 1 <= changes["figureLimit"] <= 10):
        raise ValueError("Figure limit must be between 1 and 10.")
    for key in ("doi", "venue", "date"):
        if key in changes and (not isinstance(changes[key], str) or len(changes[key]) > 160 or any(ord(c) < 32 for c in changes[key])):
            raise ValueError("Invalid publication metadata.")
    if "doi" in changes and changes["doi"] and not re.fullmatch(r"10\.\d{4,9}/\S+", changes["doi"], re.I):
        raise ValueError("Invalid DOI.")
    config = json.loads(path.read_text())
    if not any(p["arxivId"] == ident for p in arxiv(id_list=ident, max_results=1)):
        raise ValueError("Cannot verify paper authorship in arXiv.")
    existing = next((p for p in config["papers"] if p["arxivId"] == ident), None)
    if mode == "add":
        if existing:
            return False
        existing = {"arxivId": ident}
        config["papers"].insert(0, existing)
    elif existing is None:
        raise ValueError("Paper is not listed; add it first.")
    if mode == "refresh":
        record = inspire(ident)
        if record["citations"] is not None:
            existing["citationCount"] = record["citations"]
            existing["citationSource"] = record["sourceUrl"]
    else:
        existing.update(changes)
    next_text = json.dumps(config, indent=4, ensure_ascii=False) + "\n"
    changed = next_text != path.read_text()
    if changed:
        path.write_text(next_text)
    return changed

if __name__ == "__main__":
    changes = {key: os.environ[env] for key, env in (("doi", "DOI"), ("venue", "VENUE"), ("date", "DATE")) if os.environ.get(env)}
    if os.environ.get("FIGURE_LIMIT"):
        changes["figureLimit"] = int(os.environ["FIGURE_LIMIT"])
    stage(Path("data/research/config.json"), sys.argv[1], os.environ.get("MODE", "add"), changes)
