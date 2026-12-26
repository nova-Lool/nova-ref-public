import copy
import json
import unittest
from pathlib import Path
from validate_ifab_registry import validate_registry

REGISTRY = json.loads(Path("law_registry/ifab_laws_2026_27.json").read_text(encoding="utf-8"))

class IfabRegistryTests(unittest.TestCase):
    def test_official_metadata_registry_is_valid(self):
        self.assertEqual(validate_registry(REGISTRY), [])

    def test_rejects_non_ifab_source(self):
        data = copy.deepcopy(REGISTRY)
        data["current_edition"]["official_english_pdf_url"] = "https://example.com/laws.pdf"
        self.assertTrue(any("official_english_pdf_url" in e for e in validate_registry(data)))

    def test_rejects_wrong_effective_date(self):
        data = copy.deepcopy(REGISTRY)
        data["current_edition"]["effective_from"] = "2026-06-30"
        self.assertTrue(any("effective_from" in e for e in validate_registry(data)))

    def test_requires_all_seventeen_laws(self):
        data = copy.deepcopy(REGISTRY)
        data["laws"].pop()
        self.assertTrue(any("Law 1..17" in e for e in validate_registry(data)))

    def test_prevents_copying_law_text_into_registry(self):
        data = copy.deepcopy(REGISTRY)
        data["current_edition"]["content_storage_status"] = "full_text_copied"
        self.assertTrue(any("law text" in e for e in validate_registry(data)))

if __name__ == "__main__":
    unittest.main()
