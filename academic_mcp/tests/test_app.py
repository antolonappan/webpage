import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lambda"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import stage

PAPER = {"arxivId": "2611.31235", "title": "Test", "authors": ["Anto I. Lonappan"]}
class Tests(unittest.TestCase):
    def test_invalid(self):
        for value in ["../foo", "2611.31235v1", "2611.31235; cat secrets", None]:
            with self.assertRaises(ValueError):
                app.paper_id(value)
    def test_author(self):
        self.assertTrue(app.is_author("Anto Idicherian Lonappan"))
        self.assertTrue(app.is_author("A. I. Lonappan"))
        self.assertFalse(app.is_author("Other Lonappan"))
    @patch.object(app, "configured", return_value=[PAPER])
    @patch.object(app, "arxiv", return_value=[PAPER])
    def test_duplicate(self, *_):
        with self.assertRaisesRegex(ValueError, "already listed"):
            app.dispatch(PAPER["arxivId"])
    @patch.object(app, "arxiv", return_value=[])
    def test_not_author(self, _):
        with self.assertRaisesRegex(ValueError, "not found"):
            app.preview(PAPER["arxivId"])
    @patch.object(app, "configured", return_value=[])
    @patch.object(app, "arxiv", return_value=[PAPER])
    @patch.dict("os.environ", {"GITHUB_SECRET_ARN": ""})
    def test_read_only_default(self, *_):
        with self.assertRaisesRegex(ValueError, "disabled"):
            app.dispatch(PAPER["arxivId"])
    def test_invalid_tool(self):
        self.assertIn("error", app.lambda_handler({"tool":"run_shell","arguments":{}},None))
    @patch.object(stage, "arxiv", return_value=[PAPER])
    def test_config_update(self, _):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"config.json"
            p.write_text(json.dumps({"profile":{"x":1},"papers":[{"arxivId":"2504.13154","doi":"existing"}]}))
            self.assertTrue(stage.stage(p,PAPER["arxivId"]))
            out=json.loads(p.read_text())
            self.assertEqual(out["papers"][0],{"arxivId":PAPER["arxivId"]})
            self.assertEqual(out["papers"][1]["doi"],"existing")
            self.assertFalse(stage.stage(p,PAPER["arxivId"]))
            self.assertEqual(out["profile"],{"x":1})
    @patch.object(stage, "arxiv", return_value=[PAPER])
    @patch.object(stage, "inspire", return_value={"citations": 17, "sourceUrl": "https://inspirehep.net/api/arxiv/2611.31235"})
    def test_reviewed_update_and_refresh(self, *_):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"config.json"
            p.write_text(json.dumps({"papers": [{"arxivId": PAPER["arxivId"]}]}))
            self.assertTrue(stage.stage(p, PAPER["arxivId"], "update", {"doi": "10.1234/test", "figureLimit": 2}))
            self.assertTrue(stage.stage(p, PAPER["arxivId"], "refresh"))
            paper = json.loads(p.read_text())["papers"][0]
            self.assertEqual(paper["citationCount"], 17)
            self.assertEqual(paper["figureLimit"], 2)
            self.assertEqual(paper["doi"], "10.1234/test")
    @patch.object(app, "configured", return_value=[PAPER])
    @patch.object(app, "arxiv", return_value=[PAPER,{"arxivId":"2601.12345"}])
    @patch.object(app, "request", return_value=b'{"hits":{"hits":[]}}')
    def test_discovery(self,*_):
        self.assertEqual(app.handle("find_new_publications",{"limit":10})["candidates"],[{"arxivId":"2601.12345"}])
    @patch.object(app, "configured", return_value=[PAPER])
    def test_exact_duplicate(self, _):
        self.assertTrue(app.handle("check_duplicates", {"arxiv_id": PAPER["arxivId"]})["alreadyListed"])
        self.assertFalse(app.handle("check_duplicates", {"arxiv_id": "2601.12345"})["alreadyListed"])
    @patch.object(app, "request")
    def test_inspire_metadata(self, fetch):
        fetch.return_value = json.dumps({"id": PAPER["arxivId"], "metadata": {
            "arxiv_eprints": [{"value": PAPER["arxivId"]}], "titles": [{"title": "Test"}],
            "authors": [{"full_name": "Lonappan, Anto"}], "dois": [{"value": "10.1234/test"}],
            "publication_info": [{"journal_title": "Phys.Rev.D", "year": 2026}],
            "citation_count": 9}}).encode()
        record = app.inspire(PAPER["arxivId"])
        self.assertEqual(record["doi"], "10.1234/test")
        self.assertEqual(record["citations"], 9)
if __name__=="__main__":
    unittest.main()
