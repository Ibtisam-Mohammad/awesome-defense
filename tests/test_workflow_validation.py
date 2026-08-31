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


if __name__ == "__main__":
    unittest.main()
