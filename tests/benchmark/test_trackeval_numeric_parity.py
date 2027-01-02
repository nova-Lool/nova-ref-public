from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from scripts.benchmark.evaluate_mot_tracking import evaluate as evaluate_nova_ref
from scripts.benchmark.run_trackeval_reference import evaluate_with_trackeval


TRACK_EVAL_ROOT = Path(os.environ.get("TRACKEVAL_ROOT", "TrackEval"))
TOLERANCE = 1e-6


@unittest.skipUnless(
    (TRACK_EVAL_ROOT / "trackeval" / "__init__.py").is_file(),
    "Pinned TrackEval checkout is not available.",
)
class MotTrackingNumericalParityTests(unittest.TestCase):
    """Compare the diagnostic evaluator with the pinned official implementation.

    Fixtures are deliberately small and synthetic. Passing these cases does not
    establish parity for all MOTChallenge edge cases or certify benchmark use.
    """

    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.gt = self.root / "gt.txt"
        self.pred = self.root / "pred.txt"

    def tearDown(self) -> None:
        self.temp.cleanup()

    def compare(self, name: str, gt: str, pred: str) -> None:
        self.gt.write_text(gt, encoding="utf-8")
        self.pred.write_text(pred, encoding="utf-8")
        nova = evaluate_nova_ref(self.gt, self.pred)
        official = evaluate_with_trackeval(self.gt, self.pred, TRACK_EVAL_ROOT)
        reference = official["sequence_metrics"]
        pairs = {
            "HOTA": (float(nova["hota"]), float(reference["HOTA"])),
            "DetA": (float(nova["det_a"]), float(reference["DetA"])),
            "AssA": (float(nova["ass_a"]), float(reference["AssA"])),
            "MOTA": (float(nova["mota_iou_0_50"]), float(reference["MOTA"])),
            "IDF1": (float(nova["idf1_iou_0_50"]), float(reference["IDF1"])),
        }
        for metric, (actual, expected) in pairs.items():
            with self.subTest(fixture=name, metric=metric):
                self.assertAlmostEqual(
                    actual,
                    expected,
                    delta=TOLERANCE,
                    msg=(
                        f"{name} {metric} differs: NOVA_REF={actual:.12f}, "
                        f"TrackEval={expected:.12f}, delta={abs(actual - expected):.12g}"
                    ),
                )

    def test_perfect_two_object_tracking(self) -> None:
        self.compare(
            "perfect_two_objects",
            "1,1,0,0,10,10,1,1,1\n"
            "1,2,30,0,10,10,1,1,1\n"
            "2,1,1,0,10,10,1,1,1\n"
            "2,2,31,0,10,10,1,1,1\n"
            "3,1,2,0,10,10,1,1,1\n"
            "3,2,32,0,10,10,1,1,1\n",
            "1,1,0,0,10,10,1\n"
            "1,2,30,0,10,10,1\n"
            "2,1,1,0,10,10,1\n"
            "2,2,31,0,10,10,1\n"
            "3,1,2,0,10,10,1\n"
            "3,2,32,0,10,10,1\n",
        )

    def test_identity_switch(self) -> None:
        self.compare(
            "identity_switch",
            "1,1,0,0,10,10,1,1,1\n"
            "2,1,1,0,10,10,1,1,1\n"
            "3,1,2,0,10,10,1,1,1\n",
            "1,10,0,0,10,10,1\n"
            "2,10,1,0,10,10,1\n"
            "3,11,2,0,10,10,1\n",
        )

    def test_missed_detection_and_false_positive(self) -> None:
        self.compare(
            "miss_and_false_positive",
            "1,1,0,0,10,10,1,1,1\n"
            "2,1,1,0,10,10,1,1,1\n"
            "3,1,2,0,10,10,1,1,1\n",
            "1,10,0,0,10,10,1\n"
            "3,10,2,0,10,10,1\n"
            "3,20,50,50,10,10,1\n",
        )


if __name__ == "__main__":
    unittest.main()
