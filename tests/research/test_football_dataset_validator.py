import tempfile
import unittest
from pathlib import Path

from research.football_dataset.validate_dataset import validate


class DatasetValidatorTests(unittest.TestCase):
    def make_dataset(self, root: Path):
        for split in ("train", "val"):
            (root / "images" / split).mkdir(parents=True)
            (root / "labels" / split).mkdir(parents=True)
        (root / "images" / "train" / "a.jpg").write_bytes(b"train-image")
        (root / "labels" / "train" / "a.txt").write_text("0 0.5 0.5 0.1 0.1\n1 0.4 0.4 0.2 0.3\n", encoding="utf-8")
        (root / "images" / "val" / "b.jpg").write_bytes(b"val-image")
        (root / "labels" / "val" / "b.txt").write_text("2 0.2 0.2 0.05 0.08\n", encoding="utf-8")

    def test_valid_structure_passes_without_network(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "dataset"
            self.make_dataset(root)
            result = validate(root)
            self.assertEqual(result["status"], "PASS")
            self.assertEqual(result["splits"]["train"]["boxes"], 2)
            self.assertEqual(result["splits"]["val"]["class_boxes"]["referee"], 1)
            self.assertEqual(result["network_access"], "none")
            self.assertEqual(result["media_upload"], "none")

    def test_invalid_box_fails(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "dataset"
            self.make_dataset(root)
            (root / "labels" / "val" / "b.txt").write_text("0 0.5 0.5 1.2 0.1\n", encoding="utf-8")
            self.assertEqual(validate(root)["status"], "FAIL")

    def test_exact_duplicate_across_splits_fails(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "dataset"
            self.make_dataset(root)
            (root / "images" / "val" / "b.jpg").write_bytes(b"train-image")
            result = validate(root)
            self.assertEqual(result["status"], "FAIL")
            self.assertEqual(result["cross_split_exact_duplicate_groups"], 1)


if __name__ == "__main__":
    unittest.main()
