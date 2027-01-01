"""Add a single ID to the website's source config on a review branch."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / "lambda"))
from app import paper_id, arxiv

def stage(path, ident):
    ident = paper_id(ident)
    config = json.loads(path.read_text())
    if any(p["arxivId"] == ident for p in config["papers"]):
        return False
    if not any(p["arxivId"] == ident for p in arxiv(id_list=ident, max_results=1)):
        raise ValueError("Cannot verify paper authorship in arXiv.")
    config["papers"].insert(0, {"arxivId": ident})
    path.write_text(json.dumps(config, indent=4, ensure_ascii=False) + "\n")
    return True

if __name__ == "__main__":
    changed = stage(Path("data/research/config.json"), sys.argv[1])
    if not changed:
        print("Already listed; no changes.")
        sys.exit(3)
