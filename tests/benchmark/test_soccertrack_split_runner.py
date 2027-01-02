from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.benchmark.evaluate_soccertrack_split import evaluate_split


class SoccerTrackSplitRunnerPreflightTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.dataset = self.root / "dataset"
        self.dataset.mkdir()
        self.predictions = self.root / "predictions"
        self.predictions.mkdir()
        payload = b"synthetic annotation fixture only"
        (self.dataset / "train.txt").write_bytes(payload)
        self.manifest = {
            "schemaVersion": 1,
            "datasetId": "soccertrack-v2",
            "datasetRevision": "a" * 40,
            "license": "CC-BY-4.0",
            "officialSplits": {
                "train": ["train-match"],
                "validation": ["validation-match"],
                "test": ["test-match"],
            },
            "files": [{
                "path": "train.txt",
                "matchId": "train-match",
                "split": "TRAIN",
                "role": "MOT_GT",
                "bytes": len(payload),
                "sha256": hashlib.sha256(payload).hexdigest(),
            }],
        }
        self.manifest_path = self.root / "manifest.json"
        self.manifest_path.write_text(json.dumps(self.manifest), encoding="utf-8")

    def test_rejects_missing_model_checkpoint_hash(self):
        with self.assertRaisesRegex(ValueError, "model_sha256"):
            evaluate_split(
                self.manifest_path, self.dataset, self.predictions,
                "VALIDATION", "not-a-hash", "Android physical device",
            )

    def test_rejects_empty_device_description(self):
        with self.assertRaisesRegex(ValueError, "device"):
            evaluate_split(
                self.manifest_path, self.dataset, self.predictions,
                "VALIDATION", "b" * 64, " ",
            )

    def test_rejects_partially_labelled_split_before_trackeval(self):
        with self.assertRaisesRegex(ValueError, "not fully labelled locally"):
            evaluate_split(
                self.manifest_path, self.dataset, self.predictions,
                "VALIDATION", "b" * 64, "Android physical device",
            )

    def test_rejects_train_or_unknown_split(self):
        with self.assertRaisesRegex(ValueError, "VALIDATION or TEST"):
            evaluate_split(
                self.manifest_path, self.dataset, self.predictions,
                "TRAIN", "b" * 64, "Android physical device",
            )


if __name__ == "__main__":
    unittest.main()
