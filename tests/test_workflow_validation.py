import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_site_data import build_catalog  # noqa: E402


class WorkflowValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.document = json.loads(
            (ROOT / "data" / "workflows.json").read_text(encoding="utf-8")
        )

    def build_with(self, document):
        with tempfile.TemporaryDirectory() as temporary_directory:
            workflow_path = Path(temporary_directory) / "workflows.json"
            workflow_path.write_text(
                json.dumps(document, ensure_ascii=True),
                encoding="utf-8",
            )
            return build_catalog(
                ROOT / "README.md",
                ROOT / "data" / "tags.json",
                workflow_path,
            )

    def test_unknown_evidence_reference_is_rejected(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["stages"][0]["evidence"] = ["missing-source"]

        with self.assertRaisesRegex(ValueError, "references unknown sources"):
            self.build_with(document)

    def test_resource_absent_from_readme_is_rejected(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["stages"][0]["resourceUrl"] = (
            "https://github.com/example/not-in-the-catalogue"
        )

        with self.assertRaisesRegex(ValueError, "not in README.md"):
            self.build_with(document)

    def test_missing_adjacent_handoff_is_rejected(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["handoffs"].pop()

        with self.assertRaisesRegex(ValueError, "one handoff between each adjacent stage"):
            self.build_with(document)

    def test_unknown_source_evidence_class_is_rejected(self):
        document = copy.deepcopy(self.document)
        document["sources"][0]["evidenceClass"] = "unreviewed"

        with self.assertRaisesRegex(ValueError, "unknown evidence class"):
            self.build_with(document)

    def test_one_source_cannot_establish_a_format_match(self):
        document = copy.deepcopy(self.document)
        handoff = document["workflows"][0]["handoffs"][0]
        handoff["evidence"] = handoff["evidence"][:1]
        with self.assertRaisesRegex(ValueError, "two distinct sources"):
            self.build_with(document)

    def test_usage_reports_require_a_named_user_and_context(self):
        document = copy.deepcopy(self.document)
        source = document["sources"][0]
        source["evidenceClass"] = "usage-report"
        with self.assertRaisesRegex(ValueError, "public usage report"):
            self.build_with(document)
        source["type"] = "public-usage-report"
        with self.assertRaisesRegex(ValueError, "organisation"):
            self.build_with(document)

    def test_sample_data_requires_absolute_https_url(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["sampleData"][0]["url"] = "./sample.zip"

        with self.assertRaisesRegex(ValueError, "absolute HTTPS URL"):
            self.build_with(document)

    def test_long_map_label_is_rejected(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["handoffs"][0]["mapLabel"] = "Photos with GPS positions in JPG"

        with self.assertRaisesRegex(ValueError, "fits on a diagram arrow"):
            self.build_with(document)

    def test_usage_does_not_establish_compatibility(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["handoffs"][0]["evidence"] = ["hot-cligeos"]
        with self.assertRaisesRegex(ValueError, "unknown sources"):
            self.build_with(document)

    def test_documentation_cannot_be_used_as_a_report(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["stages"][0]["usageReports"] = ["qgc-survey"]
        with self.assertRaisesRegex(ValueError, "usageReports"):
            self.build_with(document)

    def test_reproduction_requires_an_identifiable_sample(self):
        document = copy.deepcopy(self.document)
        workflow = next(w for w in document["workflows"] if w["id"] == "wntr-net1-pressure")
        del workflow["sampleData"][0]["sha256"]
        with self.assertRaisesRegex(ValueError, "one pinned sample"):
            self.build_with(document)

    def test_requirements_must_be_sourced(self):
        document = copy.deepcopy(self.document)
        document["workflows"][0]["requirements"][0]["evidence"] = []
        with self.assertRaisesRegex(ValueError, "requirements"):
            self.build_with(document)

    def test_compatibility_edges_resolve_adjacent_resources(self):
        catalog = self.build_with(copy.deepcopy(self.document))

        self.assertEqual(len(catalog["compatibility"]), sum(len(w["stages"]) - 1 for w in catalog["workflows"]))
        for edge in catalog["compatibility"]:
            workflow = next(
                item for item in catalog["workflows"] if item["id"] == edge["workflowId"]
            )
            handoff = next(
                item
                for item in workflow["handoffs"]
                if item["fromResourceId"] == edge["fromResourceId"]
                and item["toResourceId"] == edge["toResourceId"]
            )
            self.assertEqual(handoff["artifact"], edge["artifact"])
            self.assertEqual(handoff["mapLabel"], edge["mapLabel"])


if __name__ == "__main__":
    unittest.main()
