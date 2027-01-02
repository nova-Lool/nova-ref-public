from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from scripts.benchmark.run_trackeval_reference import evaluate_with_trackeval


TRACK_EVAL_ROOT = Path(os.environ.get("TRACKEVAL_ROOT", "TrackEval"))


@unittest.skipUnless((TRACK_EVAL_ROOT / "trackeval" / "__init__.py").is_file(),
                     "Pinned TrackEval checkout is not available.")
class OfficialTrackEvalReferenceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.gt = self.root / "gt.txt"
        self.pred = self.root / "pred.txt"

    def tearDown(self) -> None:
        self.temp.cleanup()

    def evaluate(self, gt: str, pred: str) -> dict[str, object]:
        self.gt.write_text(gt, encoding="utf-8")
        self.pred.write_text(pred, encoding="utf-8")
        return evaluate_with_trackeval(self.gt, self.pred, TRACK_EVAL_ROOT)

    def test_perfect_tracks_score_one_in_official_reference(self) -> None:
        report = self.evaluate(
            "1,1,0,0,10,10,1,1,1\n2,1,1,0,10,10,1,1,1\n",
            "1,1,0,0,10,10,1,-1,-1,-1\n2,1,1,0,10,10,1,-1,-1,-1\n",
        )
        metrics = report["sequence_metrics"]
        self.assertAlmostEqual(metrics["HOTA"], 1.0, places=6)
        self.assertAlmostEqual(metrics["DetA"], 1.0, places=6)
        self.assertAlmostEqual(metrics["AssA"], 1.0, places=6)
        self.assertAlmostEqual(metrics["MOTA"], 1.0, places=6)
        self.assertAlmostEqual(metrics["IDF1"], 1.0, places=6)
        self.assertEqual(report["production_approval"], "NOT_APPROVED")

    def test_identity_switch_is_visible_in_official_metrics(self) -> None:
        report = self.evaluate(
            "1,1,0,0,10,10,1,1,1\n2,1,0,0,10,10,1,1,1\n",
            "1,10,0,0,10,10,1,-1,-1,-1\n2,11,0,0,10,10,1,-1,-1,-1\n",
        )
        metrics = report["sequence_metrics"]
        self.assertLess(metrics["HOTA"], 1.0)
        self.assertLess(metrics["MOTA"], 1.0)
        self.assertLess(metrics["IDF1"], 1.0)


if __name__ == "__main__":
    unittest.main()
