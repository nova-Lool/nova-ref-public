from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from scripts.benchmark.evaluate_mot_tracking import evaluate, _maximum_assignment


class MotTrackingEvaluatorTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.gt = self.root / "gt.txt"
        self.pred = self.root / "pred.txt"

    def tearDown(self) -> None:
        self.temp.cleanup()

    def write(self, gt: str, pred: str) -> dict[str, object]:
        self.gt.write_text(gt, encoding="utf-8")
        self.pred.write_text(pred, encoding="utf-8")
        return evaluate(self.gt, self.pred)

    def test_hungarian_assignment_handles_rectangular_matrices(self) -> None:
        self.assertEqual(_maximum_assignment([[0.9, 0.1], [0.2, 0.8], [0.1, 0.7]]), [(0, 0), (1, 1)])
        self.assertEqual(_maximum_assignment([[0.9, 0.1, 0.2], [0.2, 0.8, 0.1]]), [(0, 0), (1, 1)])

    def test_perfect_tracking_scores_one(self) -> None:
        report = self.write(
            "1,1,0,0,10,10,1,1,1\n2,1,1,0,10,10,1,1,1\n",
            "1,1,0,0,10,10,1\n2,1,1,0,10,10,1\n",
        )
        self.assertAlmostEqual(report["hota"], 1.0)
        self.assertAlmostEqual(report["idf1_iou_0_50"], 1.0)
        self.assertAlmostEqual(report["mota_iou_0_50"], 1.0)
        self.assertEqual(report["production_approval"], "NOT_APPROVED")

    def test_identity_switch_reduces_association_and_counts_switch(self) -> None:
        report = self.write(
            "1,1,0,0,10,10,1,1,1\n2,1,0,0,10,10,1,1,1\n",
            "1,5,0,0,10,10,1\n2,6,0,0,10,10,1\n",
        )
        self.assertEqual(report["id_switches_iou_0_50"], 1)
        self.assertLess(report["idf1_iou_0_50"], 1.0)
        self.assertLess(report["hota"], 1.0)

    def test_ignore_region_suppresses_overlapping_prediction(self) -> None:
        report = self.write(
            "1,99,0,0,10,10,0,-1,1\n1,1,20,20,10,10,1,1,1\n",
            "1,7,0,0,10,10,1\n1,1,20,20,10,10,1\n",
        )
        self.assertEqual(report["predictions_suppressed_by_ignore_regions"], 1)
        self.assertEqual(report["fp_iou_0_50"], 0)
        self.assertEqual(report["tp_iou_0_50"], 1)

    def test_false_positive_and_false_negative_are_counted(self) -> None:
        report = self.write(
            "1,1,0,0,10,10,1,1,1\n",
            "1,2,50,50,10,10,1\n",
        )
        self.assertEqual(report["tp_iou_0_50"], 0)
        self.assertEqual(report["fp_iou_0_50"], 1)
        self.assertEqual(report["fn_iou_0_50"], 1)

    def test_rejects_empty_nonignored_ground_truth(self) -> None:
        self.gt.write_text("1,99,0,0,10,10,0,-1,1\n", encoding="utf-8")
        self.pred.write_text("", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "no non-ignored"):
            evaluate(self.gt, self.pred)

    def test_rejects_malformed_prediction_rows(self) -> None:
        self.gt.write_text("1,1,0,0,10,10,1,1,1\n", encoding="utf-8")
        self.pred.write_text("1,1,0,0,10,10\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "expected"):
            evaluate(self.gt, self.pred)


if __name__ == "__main__":
    unittest.main()
