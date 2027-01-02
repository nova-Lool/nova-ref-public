from __future__ import annotations

import hashlib
import tempfile
import unittest
from pathlib import Path

from scripts.benchmark.validate_football_benchmark_intake import validate_manifest


def fixture(root: Path):
    data = b"synthetic MOT fixture; not real match footage"
    (root / "118577").mkdir()
    (root / "118577" / "gt.txt").write_bytes(data)
    return {
        "schemaVersion": 1,
        "datasetId": "soccertrack-v2",
        "datasetRevision": "a" * 40,
        "license": "CC-BY-4.0",
        "officialSplits": {
            "train": ["117092", "118575", "118576", "118577", "118578", "128058"],
            "validation": ["117093", "132877"],
            "test": ["128057", "132831"],
        },
        "files": [{
            "path": "118577/gt.txt",
            "matchId": "118577",
            "split": "TRAIN",
            "role": "MOT_GT",
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }],
    }


class FootballBenchmarkIntakeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.manifest = fixture(self.root)

    def test_verifies_local_hash_size_license_revision_and_split(self):
        result = validate_manifest(self.manifest, self.root)
        self.assertEqual(result["status"], "LOCAL_FILES_AND_MATCH_SPLITS_VERIFIED")
        self.assertEqual(result["verifiedFiles"], 1)
        self.assertEqual(result["networkAccess"], "NONE")
        self.assertEqual(result["refereeDecisionValidation"], "NOT_SUPPORTED_BY_MOT_DATA")

    def test_rejects_mutated_file_hash(self):
        (self.root / "118577" / "gt.txt").write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError, "size mismatch|SHA-256 mismatch"):
            validate_manifest(self.manifest, self.root)

    def test_rejects_unpinned_dataset_revision(self):
        self.manifest["datasetRevision"] = "v1.2"
        with self.assertRaisesRegex(ValueError, "immutable"):
            validate_manifest(self.manifest, self.root)

    def test_rejects_match_leakage_between_splits(self):
        self.manifest["officialSplits"]["test"].append("118577")
        with self.assertRaisesRegex(ValueError, "split leakage"):
            validate_manifest(self.manifest, self.root)

    def test_rejects_file_declared_in_wrong_split(self):
        self.manifest["files"][0]["split"] = "TEST"
        with self.assertRaisesRegex(ValueError, "not listed in official"):
            validate_manifest(self.manifest, self.root)

    def test_rejects_path_traversal(self):
        self.manifest["files"][0]["path"] = "../secret.txt"
        with self.assertRaisesRegex(ValueError, "stay inside"):
            validate_manifest(self.manifest, self.root)

    def test_rejects_duplicate_file_paths(self):
        self.manifest["files"].append(dict(self.manifest["files"][0]))
        with self.assertRaisesRegex(ValueError, "duplicate file path"):
            validate_manifest(self.manifest, self.root)

    def test_rejects_non_cc_by_dataset_license(self):
        self.manifest["license"] = "UNKNOWN"
        with self.assertRaisesRegex(ValueError, "license"):
            validate_manifest(self.manifest, self.root)


if __name__ == "__main__":
    unittest.main()
