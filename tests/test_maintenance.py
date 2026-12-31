import datetime
import io
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from check_evidence import check, inventory, review_queue  # noqa: E402
from fetch_github_facts import changes, fetch  # noqa: E402


class MaintenanceTests(unittest.TestCase):
    def test_review_interval_includes_boundary_and_future_dates(self):
        data = {"sources": [{"id": "due", "accessed": "2026-01-01"},
                            {"id": "current", "accessed": "2026-01-02"}],
                "workflows": [{"id": "future", "reviewed": "2026-07-01"}]}
        queue = list(review_queue(data, datetime.date(2026, 6, 30)))
        self.assertEqual(len(queue), 2)
        self.assertIn("sources/due", queue[0])
        self.assertIn("workflows/future", queue[1])

    def test_pinned_samples_and_images_are_deduplicated(self):
        doc = json.loads((ROOT / "data/workflows.json").read_text(encoding="utf-8"))
        targets = inventory(doc)
        self.assertEqual(sum(value == "jpeg" for value in targets.values()), 2)
        self.assertEqual(sum(len(value or "") == 64 for value in targets.values()), 2)

    @patch("check_evidence.urllib.request.urlopen")
    def test_successful_http_response_can_still_be_invalid(self, urlopen):
        url = "https://example.org/sample"
        for mode in ("jpeg", "0" * 64):
            stream = io.BytesIO(b"<html>Not found</html>")
            stream.url = url
            urlopen.return_value = stream
            self.assertIn(url, check((url, mode)))

    def test_review_flags_and_routine_changes(self):
        old = {"a/b": {"name": "A/B", "license": "MIT", "archived": False}}
        fresh = {"a/b": dict(old["a/b"], stars=5)}
        self.assertEqual(changes(old, fresh, []), [])
        fresh["a/b"].update(name="A/C", archived=True, license=None)
        result = changes(old, fresh, ["d/e"])
        self.assertEqual([s.split(":")[0] for s in result],
                         ["Unavailable", "Moved", "Newly archived", "Licence change"])

    @patch("fetch_github_facts.graphql", return_value={"errors": [{"type": "RATE_LIMITED"}]})
    def test_api_failures_are_not_classified_as_missing(self, graphql):
        with self.assertRaisesRegex(SystemExit, "RATE_LIMITED"):
            fetch(["a/b"], "test")
