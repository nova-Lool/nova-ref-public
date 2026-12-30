from __future__ import annotations

import unittest

from scripts.benchmark.probe_trackbench_viewer_api import extract_split_row_count


class TrackBenchViewerSizeResponseTests(unittest.TestCase):
    def test_reads_scoped_config_split_num_rows(self):
        payload = {"config": "boxes", "splits": [{"split": "train", "num_rows": 1_316_524}]}
        self.assertEqual(extract_split_row_count(payload, "boxes", "train"), 1_316_524)

    def test_reads_multi_config_split_num_rows(self):
        payload = {"configs": [{"config": "boxes", "splits": [{"split": "train", "num_rows": 42}]}]}
        self.assertEqual(extract_split_row_count(payload, "boxes", "train"), 42)

    def test_ignores_other_config_and_split(self):
        payload = {
            "configs": [
                {"config": "other", "splits": [{"split": "train", "num_rows": 99}]},
                {"config": "boxes", "splits": [{"split": "test", "num_rows": 88}]},
            ]
        }
        self.assertIsNone(extract_split_row_count(payload, "boxes", "train"))

    def test_rejects_boolean_and_non_integer_counts(self):
        payload = {"splits": [{"split": "train", "num_rows": True}]}
        self.assertIsNone(extract_split_row_count(payload, "boxes", "train"))

    def test_supports_legacy_num_examples_alias(self):
        payload = {"splits": [{"split": "train", "num_examples": 7}]}
        self.assertEqual(extract_split_row_count(payload, "boxes", "train"), 7)


if __name__ == "__main__":
    unittest.main()
