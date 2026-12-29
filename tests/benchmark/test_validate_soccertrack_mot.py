from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from scripts.benchmark.validate_soccertrack_mot import validate_sequence


class ValidateSoccerTrackMotTests(unittest.TestCase):
    def make_sequence(self, rows: str, seq_length: int = 3) -> Path:
        root = Path(tempfile.mkdtemp())
        (root / "gt").mkdir()
        (root / "seqinfo.ini").write_text(
            "[Sequence]\nname=sample\nframeRate=25\nseqLength="
            + str(seq_length)
            + "\nimWidth=1920\nimHeight=1080\n",
            encoding="utf-8",
        )
        (root / "gt" / "gt.txt").write_text(rows, encoding="utf-8")
        self.addCleanup(lambda: __import__("shutil").rmtree(root, ignore_errors=True))
        return root

    def test_accepts_nine_column_row_and_preserves_confidence_ignore_flag(self) -> None:
        root = self.make_sequence("1,7,10,20,30,40,0,1,0.5\n")
        result = validate_sequence(root)
        self.assertEqual(result["rows"], 1)
        self.assertEqual(result["ignored_rows_preserved"], 1)
        self.assertEqual(result["status"], "SCHEMA_VALIDATION_ONLY_NOT_TRACKING_SCORE")

    def test_accepts_optional_tenth_column(self) -> None:
        root = self.make_sequence("2,8,10,20,30,40,1,1,1,0\n")
        self.assertEqual(validate_sequence(root)["rows"], 1)

    def test_accepts_ignore_class_minus_one(self) -> None:
        root = self.make_sequence("1,7,10,20,30,40,1,-1,0.5\n")
        result = validate_sequence(root)
        self.assertEqual(result["rows"], 1)
        self.assertEqual(result["ignored_rows_preserved"], 1)

    def test_preserves_boxes_extending_beyond_image_bounds(self) -> None:
        root = self.make_sequence("1,7,-10,20,2000,40,1,1,1\n")
        self.assertEqual(validate_sequence(root)["rows"], 1)

    def test_rejects_zero_indexed_frame(self) -> None:
        root = self.make_sequence("0,7,10,20,30,40,1,1,1\n")
        with self.assertRaisesRegex(ValueError, "frame outside"):
            validate_sequence(root)

    def test_rejects_non_finite_geometry(self) -> None:
        root = self.make_sequence("1,7,nan,20,30,40,1,1,1\n")
        with self.assertRaisesRegex(ValueError, "non-finite"):
            validate_sequence(root)

    def test_rejects_non_positive_ground_truth_id(self) -> None:
        root = self.make_sequence("1,-1,10,20,30,40,1,1,1\n")
        with self.assertRaisesRegex(ValueError, "track id must be positive"):
            validate_sequence(root)

    def test_rejects_unknown_class(self) -> None:
        root = self.make_sequence("1,7,10,20,30,40,1,2,1\n")
        with self.assertRaisesRegex(ValueError, "class 1 or ignore class -1"):
            validate_sequence(root)


if __name__ == "__main__":
    unittest.main()
