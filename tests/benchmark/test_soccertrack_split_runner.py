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


import os

from scripts.benchmark.evaluate_soccertrack_split import evaluate_split

TRACK_EVAL_ROOT = Path(os.environ.get("TRACKEVAL_ROOT", "TrackEval"))


@unittest.skipUnless(
    (TRACK_EVAL_ROOT / "trackeval" / "__init__.py").is_file(),
    "Pinned TrackEval checkout is not available.",
)
class SoccerTrackMultiSequenceTrackEvalIntegrationTests(unittest.TestCase):
    def test_two_validation_matches_return_official_combined_metrics(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            dataset = root / "dataset"
            predictions = root / "predictions"
            dataset.mkdir()
            predictions.mkdir()
            entries = []
            for match_id, offset in (("match-a", 0), ("match-b", 100)):
                gt = dataset / f"{match_id}.txt"
                pred = predictions / f"{match_id}.txt"
                gt.write_text(
                    f"1,1,{offset},0,10,10,1,1,1\\n"
                    f"2,1,{offset + 1},0,10,10,1,1,1\\n",
                    encoding="utf-8",
                )
                pred.write_text(
                    f"1,7,{offset},0,10,10,1\\n"
                    f"2,7,{offset + 1},0,10,10,1\\n",
                    encoding="utf-8",
                )
                payload = gt.read_bytes()
                entries.append({
                    "path": gt.name,
                    "matchId": match_id,
                    "split": "VALIDATION",
                    "role": "MOT_GT",
                    "bytes": len(payload),
                    "sha256": hashlib.sha256(payload).hexdigest(),
                })
            manifest = {
                "schemaVersion": 1,
                "datasetId": "soccertrack-v2",
                "datasetRevision": "a" * 40,
                "license": "CC-BY-4.0",
                "officialSplits": {
                    "train": ["train-match"],
                    "validation": ["match-a", "match-b"],
                    "test": ["test-match"],
                },
                "files": entries,
            }
            manifest_path = root / "manifest.json"
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            report = evaluate_split(
                manifest_path, dataset, predictions, "VALIDATION",
                "b" * 64, "CI synthetic fixture; not a physical device",
                TRACK_EVAL_ROOT,
            )
            self.assertEqual(report["protocol"], "OFFICIAL_TRACKEVAL_SOCCERTRACK_MULTI_SEQUENCE")
            self.assertEqual(set(report["per_match_metrics"]), {"match-a", "match-b"})
            self.assertEqual(report["combined_metrics"]["HOTA"], 1.0)
            self.assertEqual(report["combined_metrics"]["MOTA"], 1.0)
            self.assertEqual(report["combined_metrics"]["IDF1"], 1.0)
            self.assertEqual(report["referee_decision_validation"], "NOT_SUPPORTED_BY_MOT_TRACKING_DATA")
            self.assertEqual(report["production_approval"], "NOT_APPROVED")


if __name__ == "__main__":
    unittest.main()
